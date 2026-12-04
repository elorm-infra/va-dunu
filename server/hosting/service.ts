import type { ProfessionalApplication,ProfessionalApplicationInput } from '../../packages/core/src/hosting/onboarding.ts';
import { hostingPage, HOSTING_PAGE_SIZE } from '../../packages/core/src/hosting/directory.ts';
import type { HostingBusinessCard, HostingRequestSummary, HostingPage } from '../../packages/core/src/hosting/directory.ts';
import { hostingRequestSummary } from '../../packages/core/src/hosting/directory.ts';
import { createHash, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { createHostingRequest, isHostingMenuId, transitionHostingRequest, HostingRuleError } from '../../packages/core/src/hosting/request.ts';
import type { HostingAction, HostingActor, HostingRequest } from '../../packages/core/src/hosting/request.ts';

// Isolated repository for integration qualification. No HTTP routes or production database connection.
export function initializeHostingRepository(db: DatabaseSync): void {
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS hosting_businesses (
      id TEXT PRIMARY KEY, city TEXT NOT NULL, capacity INTEGER NOT NULL CHECK(capacity > 0),
      livefire INTEGER NOT NULL CHECK(livefire IN (0,1)),
      verified INTEGER NOT NULL CHECK(verified IN (0,1))
    );
    CREATE TABLE IF NOT EXISTS hosting_profiles (
      business_id TEXT PRIMARY KEY REFERENCES hosting_businesses(id),
      display_name TEXT NOT NULL CHECK(length(trim(display_name)) BETWEEN 1 AND 100),
      published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1))
    );
    CREATE TABLE IF NOT EXISTS hosting_applications (
      id TEXT PRIMARY KEY, applicant TEXT NOT NULL UNIQUE,
      fingerprint TEXT NOT NULL, payload TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS hosting_memberships (
      business_id TEXT NOT NULL REFERENCES hosting_businesses(id), subject TEXT NOT NULL,
      active INTEGER NOT NULL CHECK(active IN (0,1)), PRIMARY KEY(business_id, subject)
    );
    CREATE TABLE IF NOT EXISTS hosting_requests (
      id TEXT PRIMARY KEY, host_id TEXT NOT NULL, business_id TEXT NOT NULL REFERENCES hosting_businesses(id),
      version INTEGER NOT NULL CHECK(version >= 0), payload TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS hosting_requests_host ON hosting_requests(host_id);
    CREATE INDEX IF NOT EXISTS hosting_requests_business ON hosting_requests(business_id);
    CREATE TABLE IF NOT EXISTS hosting_idempotency (
      subject TEXT NOT NULL, key TEXT NOT NULL, fingerprint TEXT NOT NULL,
      request_id TEXT NOT NULL REFERENCES hosting_requests(id), response TEXT NOT NULL,
      PRIMARY KEY(subject, key)
    );
    CREATE TABLE IF NOT EXISTS hosting_audit (
      request_id TEXT NOT NULL REFERENCES hosting_requests(id), version INTEGER NOT NULL,
      subject TEXT NOT NULL, action TEXT NOT NULL, occurred_at INTEGER NOT NULL,
      PRIMARY KEY(request_id, version)
    );
  `);
}
export interface HostingIdentity { subject: string }
export interface HostingBoundary {
  // Implement with a verified, non-anonymous session; never decode an unverified JWT.
  verifyIdentity: (token: string) => Promise<HostingIdentity | null>;
  // Trusted server pricing policy, not client-provided fee or tax values.
  priceQuote: (input: { subtotalCents: number; city: string; guests: number }) => { feesCents: number; taxCents: number };
  allowPlanningMenu?: boolean;
  clock?: () => number;
  newId?: () => string;
}
type Row = { id: string; host_id: string; business_id: string; version: number; payload: string };
type Business = { id: string; city: string; capacity: number; livefire: number; verified: number };
type Replay = { fingerprint: string; request_id: string; response: string };
type PublicAction = Exclude<HostingAction, { type: 'expire' }>;
export function requireRule(ok: unknown, code: HostingRuleError['code'], message: string): asserts ok {
  if (!ok) throw new HostingRuleError(code, message);
}
export function obj(value: unknown, allowed: string[]): Record<string, unknown> {
  requireRule(value && typeof value === 'object' && !Array.isArray(value), 'INVALID', 'Invalid command.');
  const record = value as Record<string, unknown>;
  requireRule(Object.keys(record).every(k => allowed.includes(k)), 'INVALID', 'Unexpected command fields.');
  return record;
}
export function requestMenu(value: unknown, allowed: boolean | undefined): string | undefined {
  if (value === undefined) return undefined;
  requireRule(allowed, 'INVALID', 'Menu preferences are not enabled in this workspace.');
  requireRule(isHostingMenuId(value), 'INVALID', 'Choose a known menu.');
  return value;
}
export function str(value: unknown, max: number): string {
  requireRule(typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max, 'INVALID', 'Invalid text field.');
  return value.trim();
}
export function int(value: unknown, min: number, max: number): number {
  requireRule(typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max, 'INVALID', 'Invalid numeric field.');
  return value;
}
export function applicationInput(input:unknown):ProfessionalApplicationInput{
  const p=obj(input,['displayName','city','capacity','livefire','specialty','acknowledgesReview']);
  requireRule(typeof p.livefire==='boolean'&&p.acknowledgesReview===true,'INVALID','Review acknowledgement required.');
  return {displayName:str(p.displayName,100),city:str(p.city,128),capacity:int(p.capacity,1,500),livefire:p.livefire,specialty:str(p.specialty,500),acknowledgesReview:true};
}
export function directoryInput(input:unknown){
  const p=obj(input,['city','guests','service','cursor']);
  const city=str(p.city,128),guests=int(p.guests,1,500);
  requireRule(p.service==='dropoff'||p.service==='livefire','INVALID','Unsupported service.');
  return {city,guests,service:p.service,cursor:pageCursor(p.cursor)};
}
export function pageCursor(value:unknown):string{
  if(value===undefined||value==='')return '';
  const cursor=str(value,128);
  requireRule(/^[A-Za-z0-9_-]+$/.test(cursor),'INVALID','Invalid cursor.');
  return cursor;
}
export function listInput(scope:unknown,cursor:unknown){
  requireRule(scope==='host'||scope==='cook','INVALID','Invalid request list.');
  return {scope,cursor:pageCursor(cursor)};
}
export function digest(value: unknown): string { return createHash('sha256').update(JSON.stringify(value)).digest('hex'); }
function requestFrom(row: Row): HostingRequest {
  const r = JSON.parse(row.payload) as HostingRequest;
  requireRule(r.id === row.id && r.hostId === row.host_id && r.cookId === row.business_id && r.version === row.version, 'INVALID', 'Inconsistent stored request.');
  return r;
}

export function createHostingService(db: DatabaseSync, boundary: HostingBoundary) {
  const clock = boundary.clock ?? Date.now;
  const newId = boundary.newId ?? randomUUID;
  async function subject(token: string): Promise<string> {
    requireRule(typeof token === 'string' && token.length > 0, 'FORBIDDEN', 'Authentication required.');
    let identity: HostingIdentity | null;
    try { identity = await boundary.verifyIdentity(token); }
    catch { throw new HostingRuleError('FORBIDDEN', 'Authentication unavailable.'); }
    requireRule(identity && typeof identity.subject === 'string' && identity.subject.trim().length > 0, 'FORBIDDEN', 'Authentication required.');
    return identity.subject;
  }
  function atomic<T>(fn: () => T): T {
    db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  function business(id: string): Business | undefined {
    return db.prepare('SELECT * FROM hosting_businesses WHERE id = ?').get(id) as Business | undefined;
  }
  function published(id:string):boolean {
    return Boolean(db.prepare('SELECT 1 FROM hosting_profiles WHERE business_id=? AND published=1').get(id));
  }
  function member(id: string, who: string): boolean {
    return Boolean(db.prepare('SELECT 1 FROM hosting_memberships m JOIN hosting_businesses b ON b.id=m.business_id WHERE m.business_id=? AND m.subject=? AND m.active=1 AND b.verified=1').get(id, who));
  }
  function row(id: string): Row {
    const r = db.prepare('SELECT * FROM hosting_requests WHERE id=?').get(id) as Row | undefined;
    requireRule(r, 'FORBIDDEN', 'Request unavailable.');
    return r;
  }
  function readable(r: HostingRequest, who: string): boolean {
    return r.hostId === who || (r.status !== 'draft' && member(r.cookId, who));
  }
  function replay(who: string, key: string, fingerprint: string, requestId?: string): HostingRequest | undefined {
    const saved = db.prepare('SELECT fingerprint, request_id, response FROM hosting_idempotency WHERE subject=? AND key=?').get(who,key) as Replay | undefined;
    if (!saved) return undefined;
    requireRule(saved.fingerprint === fingerprint && (!requestId || requestId === saved.request_id), 'STALE', 'Idempotency key already used for another command.');
    requireRule(readable(requestFrom(row(saved.request_id)), who), 'FORBIDDEN', 'Request unavailable.');
    return JSON.parse(saved.response) as HostingRequest;
  }
  function record(r: HostingRequest, who: string, key: string, fingerprint: string, action: string, now: number) {
    db.prepare('INSERT INTO hosting_audit VALUES (?,?,?,?,?)').run(r.id,r.version,who,action,now);
    db.prepare('INSERT INTO hosting_idempotency VALUES (?,?,?,?,?)').run(who,key,fingerprint,r.id,JSON.stringify(r));
  }
  return {
    async getApplication(token:string):Promise<ProfessionalApplication|null>{
      const who=await subject(token);
      return atomic(()=>{
        const row=db.prepare('SELECT payload FROM hosting_applications WHERE applicant=?').get(who) as {payload:string}|undefined;
        return row?JSON.parse(row.payload) as ProfessionalApplication:null;
      });
    },
    async applyProfessional(token:string,raw:unknown):Promise<ProfessionalApplication>{
      const who=await subject(token),input=applicationInput(raw),fingerprint=digest(input);
      return atomic(()=>{
        const existing=db.prepare('SELECT payload,fingerprint FROM hosting_applications WHERE applicant=?').get(who) as {payload:string;fingerprint:string}|undefined;
        if(existing){requireRule(existing.fingerprint===fingerprint,'STALE','An application already exists.');return JSON.parse(existing.payload) as ProfessionalApplication;}
        const r:ProfessionalApplication={...input,id:newId(),status:'submitted',version:0,businessId:null};
        db.prepare('INSERT INTO hosting_applications VALUES (?,?,?,?)').run(r.id,who,fingerprint,JSON.stringify(r));
        return r;
      });
    },
    async editProfessional(token:string,expectedVersion:unknown,raw:unknown):Promise<ProfessionalApplication>{
      const who=await subject(token),version=int(expectedVersion,0,2147483646),input=applicationInput(raw);
      return atomic(()=>{
        const row=db.prepare('SELECT payload FROM hosting_applications WHERE applicant=?').get(who) as {payload:string}|undefined;
        requireRule(row,'FORBIDDEN','Application unavailable.');
        const current=JSON.parse(row.payload) as ProfessionalApplication;
        requireRule(current.version===version,'STALE','Application changed; refresh.');
        requireRule(current.status==='submitted','TRANSITION','Applications can only be edited while awaiting review.');
        const next={...current,...input,version:version+1};
        db.prepare('UPDATE hosting_applications SET payload=?,fingerprint=? WHERE applicant=?').run(JSON.stringify(next),digest(input),who);
        return next;
      });
    },
    async discover(token:string,input:unknown):Promise<HostingPage<HostingBusinessCard>>{
      await subject(token);
      const {city,guests,service,cursor}=directoryInput(input);
      return atomic(()=>{
        const rows=db.prepare("SELECT b.id,p.display_name AS displayName,b.city,b.capacity,b.livefire FROM hosting_businesses b JOIN hosting_profiles p ON p.business_id=b.id WHERE b.verified=1 AND p.published=1 AND lower(b.city)=lower(?) AND b.capacity>=? AND (?<>'livefire' OR b.livefire=1) AND b.id>? ORDER BY b.id LIMIT ?").all(city,guests,service,cursor,HOSTING_PAGE_SIZE+1) as unknown as (Omit<HostingBusinessCard,'livefire'>&{livefire:number})[];
        return hostingPage(rows.map(r=>({...r,livefire:r.livefire===1})));
      });
    },
    async list(token:string,scopeInput:unknown,cursorInput?:unknown):Promise<HostingPage<HostingRequestSummary>>{
      const who=await subject(token),{scope,cursor}=listInput(scopeInput,cursorInput);
      return atomic(()=>{
        const rows=(scope==='host'?
          db.prepare("SELECT * FROM hosting_requests WHERE host_id=? AND id>? ORDER BY id LIMIT ?").all(who,cursor,HOSTING_PAGE_SIZE+1):
          db.prepare("SELECT r.* FROM hosting_requests r JOIN hosting_memberships m ON m.business_id=r.business_id JOIN hosting_businesses b ON b.id=r.business_id WHERE m.subject=? AND m.active=1 AND b.verified=1 AND json_extract(r.payload,'$.status')<>'draft' AND r.id>? ORDER BY r.id LIMIT ?").all(who,cursor,HOSTING_PAGE_SIZE+1)) as unknown as Row[];
        return hostingPage(rows.map(r=>hostingRequestSummary(requestFrom(r))));
      });
    },
    async create(token: string, input: unknown, idempotencyKey: string): Promise<HostingRequest> {
      const who = await subject(token);
      const p = obj(input,['cookId','city','guests','eventDate','service','menuId']);
      const menuId = requestMenu(p.menuId, boundary.allowPlanningMenu);
      const cookId = str(p.cookId,128), city = str(p.city,128), guests = int(p.guests,1,500), eventDate = str(p.eventDate,10);
      requireRule(p.service === 'dropoff' || p.service === 'livefire', 'INVALID', 'Unsupported service.');
      const service = p.service as 'dropoff' | 'livefire';
      const key = str(idempotencyKey,128), fingerprint = digest(['create',cookId,city,guests,eventDate,service,...(menuId ? [menuId] : [])]);
      return atomic(() => {
        const b = business(cookId);
        requireRule(b?.verified === 1 && published(cookId) && b.city.toLowerCase() === city.toLowerCase() && b.capacity >= guests && (service !== 'livefire' || b.livefire === 1), 'FORBIDDEN', 'Business unavailable for this request.');
        const existing = replay(who,key,fingerprint);
        if (existing) return existing;
        const r = createHostingRequest({id:newId(),hostId:who,cookId,city,guests,eventDate,service,menuId},{role:'host',id:who});
        db.prepare('INSERT INTO hosting_requests VALUES (?,?,?,?,?)').run(r.id,r.hostId,r.cookId,r.version,JSON.stringify(r));
        record(r,who,key,fingerprint,'create',clock());
        return r;
      });
    },
    async read(token: string, requestId: string): Promise<HostingRequest> {
      const who = await subject(token);
      return atomic(() => {
        const r = requestFrom(row(str(requestId,128)));
        requireRule(readable(r,who),'FORBIDDEN','Request unavailable.');
        return r;
      });
    },
    async act(token: string, requestId: string, raw: unknown, expected: number, idempotencyKey: string): Promise<HostingRequest> {
      const who = await subject(token), id = str(requestId,128), version = int(expected,0,Number.MAX_SAFE_INTEGER), key = str(idempotencyKey,128);
      const preliminary = obj(raw,['type','quote','quoteRevision']);
      const type = preliminary.type;
      requireRule(type === 'submit' || type === 'quote' || type === 'accept' || type === 'decline' || type === 'cancel','INVALID','Unsupported action.');
      const fields = type === 'quote' ? ['type','quote'] : type === 'accept' ? ['type','quoteRevision'] : ['type'];
      const command = obj(raw,fields);
      const quoteInput = type === 'quote' ? obj(command.quote,['subtotalCents','inclusions','cancellationTerms','expiresAt']) : undefined;
      const proposal = quoteInput ? {
        subtotalCents:int(quoteInput.subtotalCents,1,100000000),
        inclusions:str(quoteInput.inclusions,4000),cancellationTerms:str(quoteInput.cancellationTerms,4000),
        expiresAt:int(quoteInput.expiresAt,1,Number.MAX_SAFE_INTEGER)
      } : undefined;
      const revision = type === 'accept' ? int(command.quoteRevision,1,Number.MAX_SAFE_INTEGER) : undefined;
      const fingerprint = digest(['act',id,version,type,proposal,revision]);
      return atomic(() => {
        const current = requestFrom(row(id));
        const isCook = type === 'quote' || type === 'decline';
        requireRule(isCook ? current.status !== 'draft' && member(current.cookId,who) : current.hostId === who, 'FORBIDDEN', 'Request unavailable.');
        if (type === 'submit' || type === 'quote' || type === 'accept') {
          const b=business(current.cookId);
          requireRule(b?.verified === 1 && (type!=='submit'||published(current.cookId)) && b.capacity >= current.guests && b.city.toLowerCase() === current.city.toLowerCase() && (current.service !== 'livefire' || b.livefire === 1),'FORBIDDEN','Business unavailable.');
        }
        const existing = replay(who,key,fingerprint,id);
        if (existing) return existing;
        const actor: HostingActor = isCook ? {role:'cook',id:current.cookId} : {role:'host',id:who};
        let action: PublicAction;
        if (type === 'quote' && proposal) {
          const price = boundary.priceQuote({subtotalCents:proposal.subtotalCents,city:current.city,guests:current.guests});
          action = {type:'quote',quote:{...proposal,feesCents:price.feesCents,taxCents:price.taxCents,currency:'USD'}};
        } else if (type === 'accept' && revision !== undefined) action = {type:'accept',quoteRevision:revision};
        else if (type === 'submit' || type === 'decline' || type === 'cancel') action = {type};
        else throw new HostingRuleError('INVALID','Invalid action.');
        const now=clock();
        const next=transitionHostingRequest(current,actor,action,version,now);
        const result=db.prepare('UPDATE hosting_requests SET version=?, payload=? WHERE id=? AND version=?').run(next.version,JSON.stringify(next),id,version);
        requireRule(Number(result.changes)===1,'STALE','Request changed; reload before continuing.');
        record(next,who,key,fingerprint,type,now);
        return next;
      });
    }
  };
}
