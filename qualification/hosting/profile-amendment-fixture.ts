import type { DatabaseSync } from 'node:sqlite';
import { HostingRuleError } from '../../packages/core/src/hosting/request.ts';
import { amendmentDirectoryCard, transitionProfileAmendment, type ProfileAmendmentAction, type ProfileAmendmentState } from '../../server/hosting/profile-amendment.ts';

const applicantPath = '/api/hosting/v1/professional/amendment';
const operatorPath = '/api/hosting/v1/qualification/profile-amendment-review';
const BUSINESS = 'qualification-business';
const OWNER = 'qualification-cook';

export function createAmendmentFixture(db: DatabaseSync) {
  db.exec('CREATE TABLE qualification_profile_amendment (singleton INTEGER PRIMARY KEY CHECK (singleton=1), payload TEXT NOT NULL)');
  const select = db.prepare('SELECT b.id,b.city,b.capacity,b.livefire,b.verified,p.display_name,p.published FROM hosting_businesses b JOIN hosting_profiles p ON p.business_id=b.id WHERE b.id=?');
  const stateRow = db.prepare('SELECT payload FROM qualification_profile_amendment WHERE singleton=1');
  const write = db.prepare('INSERT INTO qualification_profile_amendment VALUES (1,?) ON CONFLICT(singleton) DO UPDATE SET payload=excluded.payload');
  function load(): ProfileAmendmentState {
    const listing = select.get(BUSINESS);
    if (!listing) throw new HostingRuleError('FORBIDDEN', 'Profile unavailable.');
    const current = { displayName: String(listing.display_name), city: String(listing.city), capacity: Number(listing.capacity), livefire: listing.livefire === 1 };
    const visibility = listing.published === 1 && listing.verified === 1 ? 'published' : 'withdrawn';
    const row = stateRow.get();
    if (!row) return { businessId: BUSINESS, ownerId: OWNER, visibility, current, listingRevision: 0, revision: 0, amendment: null };
    const saved = JSON.parse(String(row.payload)) as ProfileAmendmentState;
    if (JSON.stringify(saved.current) !== JSON.stringify(current)) throw new HostingRuleError('STALE', 'Published profile changed outside this fixture.');
    return { ...saved, current, visibility };
  }
  const response = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: {
    'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
  } });
  const fail = (status: number, error: string) => response(status, { error });
  const collect = async (request: Request) => {
    if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') throw new HostingRuleError('INVALID', 'JSON required.');
    const stream = request.body?.getReader();
    if (!stream) throw new HostingRuleError('INVALID', 'Body required.');
    try {
      const decoder = new TextDecoder('utf-8', { fatal: true });
      let bytes = 0, text = '';
      for (;;) {
        const { done, value } = await stream.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 8192) { await stream.cancel(); throw new Error('size'); }
        text += decoder.decode(value, { stream: true });
      }
      const result: unknown = JSON.parse(text + decoder.decode());
      if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error('schema');
      return result as Record<string, unknown>;
    } catch { throw new HostingRuleError('INVALID', 'Invalid JSON.'); }
    finally { stream.releaseLock(); }
  };
  const projected = (s: ProfileAmendmentState) => ({
    listing: amendmentDirectoryCard(s), revision: s.revision,
    amendment: s.amendment ? { proposed: s.amendment.proposed, status: s.amendment.status } : null,
  });
  return async (request: Request): Promise<Response | null> => {
    const url = new URL(request.url);
    if (url.pathname !== applicantPath && url.pathname !== operatorPath) return null;
    const operator = url.pathname === operatorPath;
    const token = request.headers.get('authorization');
    // Never add the operator credential to any frontend or non-synthetic environment.
    if (!token) return fail(401, 'Authentication required.');
    if (token !== (operator ? 'Bearer fixture-amendment-operator' : 'Bearer fixture-cook')) return fail(403, 'Profile action unavailable.');
    if (url.search) return fail(400, 'Invalid query.');
    if ((operator && request.method !== 'POST') || (!operator && !['GET','POST'].includes(request.method))) return fail(405, 'Unsupported action.');
    try {
      if (request.method === 'GET') return response(200, projected(load()));
      const p = await collect(request);
      const expected = p.expectedRevision;
      if (typeof expected !== 'number' || !Number.isInteger(expected)) return fail(400, 'Invalid revision.');
      const exact = (keys: string[]) => Object.keys(p).sort().join(',') === ['expectedRevision','type',...keys].sort().join(',');
      let action: ProfileAmendmentAction;
      if (!operator && p.type === 'submit' && exact(['fields'])) action = { type: 'submit', fields: p.fields };
      else if (!operator && p.type === 'withdraw' && exact([])) action = { type: 'withdraw' };
      else if (operator && typeof p.reference === 'string') {
        if (p.type === 'approve' && exact(['checks','reference'])) action = { type: 'approve', reference: p.reference, checks: p.checks as Extract<ProfileAmendmentAction, { type: 'approve' }>['checks'] };
        else if ((p.type === 'reject' || p.type === 'publish') && exact(['reference'])) action = { type: p.type, reference: p.reference };
        else return fail(400, 'Invalid review action.');
      } else return fail(400, 'Invalid amendment action.');
      db.exec('BEGIN IMMEDIATE');
      try {
        const previous = load();
        const who = operator ? { kind: 'operator' as const, id: 'qualification-independent-operator' } : { kind: 'applicant' as const, id: OWNER };
        const next = transitionProfileAmendment(previous, who, action, expected);
        if (next.listingRevision !== previous.listingRevision) {
          const b = db.prepare('UPDATE hosting_businesses SET city=?,capacity=?,livefire=? WHERE id=? AND verified=1')
            .run(next.current.city, next.current.capacity, Number(next.current.livefire), BUSINESS);
          const card = db.prepare('UPDATE hosting_profiles SET display_name=? WHERE business_id=? AND published=1')
            .run(next.current.displayName, BUSINESS);
          if (b.changes !== 1 || card.changes !== 1) throw new HostingRuleError('STALE', 'Listing visibility changed.');
        }
        write.run(JSON.stringify(next));
        db.exec('COMMIT');
        return response(200, projected(next));
      } catch (err) { db.exec('ROLLBACK'); throw err; }
    } catch (err) {
      if (err instanceof HostingRuleError) return fail(err.code === 'FORBIDDEN' ? 403 : err.code === 'INVALID' ? 400 : 409, err.message);
      return fail(503, 'Unable to update the profile.');
    }
  };
}
