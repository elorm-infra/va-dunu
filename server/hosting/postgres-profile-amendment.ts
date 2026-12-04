import type { Sql, TransactionSql } from 'postgres';
import { HostingRuleError } from '../../packages/core/src/hosting/request.ts';
import type { HostingIdentity } from './service.ts';
import { amendmentDirectoryCard, transitionProfileAmendment, type ProfileAmendmentAction, type ProfileAmendmentState } from './profile-amendment.ts';

type Verify = (token: string) => Promise<HostingIdentity | null>;
type Details = ProfileAmendmentState['current'];
type Event = {
  revision: number; actor: string; status: NonNullable<ProfileAmendmentState['amendment']>['status'];
  proposed_name: string; proposed_city: string; proposed_capacity: number; proposed_livefire: boolean;
  base_listing: Details; listing_revision: number; review_reference: string | null;
};
type Application = { id: string; applicant: string; business_id: string; status: string };
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
function ensure(condition: unknown, code: HostingRuleError['code'], message: string): asserts condition {
  if (!condition) throw new HostingRuleError(code, message);
}
async function identity(verify: Verify, token: string) {
  let result: HostingIdentity | null = null;
  try { if (token) result = await verify(token); } catch { /* deny without transport details */ }
  ensure(result && UUID.test(result.subject), 'FORBIDDEN', 'Profile action unavailable.');
  return result.subject.toLowerCase();
}
function same(a: Details, b: Details) {
  return a.displayName === b.displayName && a.city === b.city && a.capacity === b.capacity && a.livefire === b.livefire;
}
function result(s: ProfileAmendmentState) {
  return {
    listing: amendmentDirectoryCard(s), revision: s.revision,
    amendment: s.amendment ? { status: s.amendment.status, proposed: s.amendment.proposed } : null,
  };
}

async function state(tx: TransactionSql, app: Application) {
  const [listing] = await tx<(Details & { verified: boolean; published: boolean })[]>`SELECT
    p.display_name AS "displayName",b.city,b.capacity,b.livefire,b.verified,p.published
    FROM hosting_private.businesses b JOIN hosting_private.profiles p ON b.id=p.business_id WHERE b.id=${app.business_id}`;
  ensure(app.status === 'published' && listing?.published && listing.verified, 'FORBIDDEN', 'Profile action unavailable.');
  const [event] = await tx<Event[]>`SELECT * FROM hosting_private.profile_amendment_events
    WHERE application_id=${app.id}::uuid ORDER BY revision DESC LIMIT 1`;
  const current = { displayName: listing.displayName, city: listing.city, capacity: listing.capacity, livefire: listing.livefire };
  const existing: ProfileAmendmentState = { ownerId: app.applicant, businessId: app.business_id, visibility: 'published',
    current, listingRevision: event?.listing_revision ?? 0, revision: event?.revision ?? 0, amendment: null };
  if (event) {
    const { proposed_name: displayName, proposed_city: city, proposed_capacity: capacity, proposed_livefire: livefire } = event;
    const proposed = { displayName, city, capacity, livefire };
    existing.amendment = { proposed, status: event.status, baseListingRevision: event.listing_revision,
      ...(event.status === 'approved' && event.review_reference ? { reviewed: { operatorId: event.actor, reference: event.review_reference } } : {}) };
  }
  return { existing, base: event?.base_listing };
}

async function atomic<T>(sql: Sql, who: string, role: 'runtime' | 'operator', run: (tx: TransactionSql) => Promise<T>) {
  try {
    return await sql.begin(async tx => {
      if (role === 'runtime') {
        await tx`SET LOCAL ROLE va_dunu_hosting_runtime`;
        await tx`SELECT set_config('va_dunu.subject',${who},true)`;
      } else await tx`SET LOCAL ROLE va_dunu_hosting_operator`;
      await tx`SET LOCAL statement_timeout='5s'`;
      await tx`SET LOCAL lock_timeout='2s'`;
      return run(tx);
    }) as T;
  } catch (err) {
    const code = err && typeof err === 'object' && 'code' in err ? err.code : undefined;
    if (code === '42501') throw new HostingRuleError('FORBIDDEN','Profile action unavailable.');
    if (code === '23505' || code === '40001' || code === '40P01' || code === '55P03') throw new HostingRuleError('STALE','Profile busy or changed; refresh before continuing.');
    if (code === '23514' || code === '23503') throw new HostingRuleError('TRANSITION','The listing can no longer be changed this way.');
    throw err;
  }
}
async function lock(tx: TransactionSql, applicationId: string) {
  await tx`SELECT pg_advisory_xact_lock(hashtextextended(${'va-dunu:profile-amendment:'+applicationId},0))`;
}

async function append(tx: TransactionSql, app: Application, next: ProfileAmendmentState, before: Details, operator?: { id: string; reference: string }) {
  const row = next.amendment!;
  const { displayName, city, capacity, livefire } = row.proposed;
  const base = tx.json(before);
  if (operator) {
    await tx`INSERT INTO hosting_private.profile_amendment_events(application_id,revision,actor,status,proposed_name,proposed_city,proposed_capacity,
      proposed_livefire,base_listing,listing_revision,review_reference) VALUES (${app.id}::uuid,${next.revision},${operator.id}::uuid,${row.status},
      ${displayName},${city},${capacity},${livefire},${base},${next.listingRevision},${operator.reference})`;
  } else {
    await tx`INSERT INTO hosting_private.profile_amendment_events(application_id,revision,status,proposed_name,proposed_city,proposed_capacity,
      proposed_livefire,base_listing,listing_revision) VALUES (${app.id}::uuid,${next.revision},${row.status},${displayName},${city},
      ${capacity},${livefire},${base},${next.listingRevision})`;
  }
}

// This candidate opens no connections and is not registered in Vercel, staging, or a public router.
export function createPostgresProfileAmendmentCandidate(runtime: Sql, operators: Sql, verifyApplicant: Verify, verifyOperator: Verify) {
  async function applicantApp(tx: TransactionSql, who: string) {
    const [app] = await tx<Application[]>`SELECT id,applicant,business_id,status FROM hosting_private.applications WHERE applicant=${who}::uuid`;
    ensure(app?.status === 'published', 'FORBIDDEN', 'Profile action unavailable.');
    return app;
  }
  return {
    async get(token: string) {
      const who = await identity(verifyApplicant, token);
      return atomic(runtime, who, 'runtime', async tx => {
        const app = await applicantApp(tx, who);
        await lock(tx, app.id);
        return result((await state(tx, await applicantApp(tx, who))).existing);
      });
    },
    async propose(token: string, action: Extract<ProfileAmendmentAction, { type: 'submit' | 'withdraw' }>, expected: number) {
      ensure(action.type === 'submit' || action.type === 'withdraw', 'FORBIDDEN', 'Profile action unavailable.');
      const who = await identity(verifyApplicant, token);
      return atomic(runtime, who, 'runtime', async tx => {
        let app = await applicantApp(tx, who);
        await lock(tx, app.id);
        app = await applicantApp(tx, who);
        const { existing: prior } = await state(tx, app);
        const next = transitionProfileAmendment(prior, { kind: 'applicant', id: who }, action, expected);
        await append(tx, app, next, prior.current);
        return result(next);
      });
    },
    async review(token: string, applicationId: string, action: Extract<ProfileAmendmentAction, { type: 'approve' | 'reject' | 'publish' }>, expected: number) {
      ensure(['approve','reject','publish'].includes(action.type), 'FORBIDDEN', 'Profile action unavailable.');
      const who = await identity(verifyOperator, token);
      ensure(UUID.test(applicationId), 'INVALID', 'Invalid application reference.');
      return atomic(operators, who, 'operator', async tx => {
        await lock(tx, applicationId.toLowerCase());
        // Match the existing onboarding operator's lock order. A withdrawn listing
        // cannot be revived and an in-flight withdrawal can't be silently undone.
        const [app] = await tx<Application[]>`SELECT id,applicant,business_id,status FROM hosting_private.applications WHERE id=${applicationId}::uuid FOR UPDATE`;
        ensure(app && app.applicant !== who, 'FORBIDDEN', 'Profile action unavailable.');
        const locked = await tx`SELECT b.id FROM hosting_private.businesses b JOIN hosting_private.profiles p
          ON b.id=p.business_id WHERE b.id=${app.business_id} AND b.verified AND p.published FOR UPDATE OF b,p`;
        ensure(locked.length === 1, 'FORBIDDEN', 'Profile action unavailable.');
        const { existing: prior, base } = await state(tx, app);
        if (base && (prior.amendment?.status === 'submitted' || prior.amendment?.status === 'approved'))
          ensure(same(base, prior.current), 'STALE', 'The current listing no longer matches this change.');
        const next = transitionProfileAmendment(prior, { kind: 'operator', id: who }, action, expected);
        await append(tx, app, next, prior.current, { id: who, reference: action.reference.trim() });
        if (action.type === 'publish') {
          const b = await tx`UPDATE hosting_private.businesses SET city=${next.current.city},capacity=${next.current.capacity},
            livefire=${next.current.livefire} WHERE id=${app.business_id} AND verified`;
          const p = await tx`UPDATE hosting_private.profiles SET display_name=${next.current.displayName} WHERE business_id=${app.business_id} AND published`;
          ensure(b.count === 1 && p.count === 1, 'STALE', 'The listing changed; refresh before publishing.');
        }
        return result(next);
      });
    },
  };
}
