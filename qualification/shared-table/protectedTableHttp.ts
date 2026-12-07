// Unmounted qualification transport. Never import this into the public router.
import { protectedSharedTableAdmission } from './protectedAdmission.mjs';
import { parseReviewedMenu, type ReviewedMenu } from '../../packages/core/src/gathering/reviewedMenu.ts';

const prefix = '/api/shared-table-rehearsal';
const cookieName = '__Host-vd-table-rehearsal';
const code = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v);
const key = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v);
const coverage = new Set(['host','open','covered','cook-not-confirmed','needs-reconfirmation']);
type Claim = { kind: 'claim'; slotId: string; revision: number; method: 'cook' };
type PublicMenu = { occasion: string; serveAt?: string; slots: readonly {
  id: string; dish: string; portions: number; bringBy: string; coverage: string;
}[] };
type GuestMenu = Omit<PublicMenu,'slots'> & {
  slots: readonly (PublicMenu['slots'][number] & {revision:number; mine:boolean})[];
};
type Result<T> = { ok: false; reason?: string } | ({ ok: true } & T);
type Repository = {
  // A hosted repository must also enforce current admission at the write boundary.
  // These fixture calls exercise atomic ownership, session and revision checks.
  publish(token: string, intent: string, menu: ReviewedMenu, admittedKey: string): Promise<Result<{ readLink: string }>>;
  read(ref: string): Promise<Result<{ menu: PublicMenu }>>;
  guestMenu(session: string, readRef: string, admittedKey: string): Promise<Result<{ menu: GuestMenu }>>;
  redeem(pass: string, admittedKey: string): Promise<Result<{ session: string }>>;
  claim(session: string, intent: string, command: Claim, admittedKey: string): Promise<Result<object>>;
};
type AdmissionFacts = {
  enabled?: unknown;
  approval?: { repository?: unknown; ref?: unknown; commit?: unknown; start?: unknown; end?: unknown;
    origin?: unknown; deploymentId?: unknown; run?: unknown };
  deployment?: object;
  run?: object;
};
type Dependencies = {
  readTrustedAdmission(): Promise<AdmissionFacts>;
  now(): number;
  repository: Repository;
};

function json(status: number, value: object, cookie?: string) {
  const headers: Record<string,string> = {
    'cache-control':'no-store', 'referrer-policy':'no-referrer', 'x-content-type-options':'nosniff',
  };
  if (cookie) headers['set-cookie'] = cookie;
  return Response.json(value, {status,headers});
}
const deny = (status: number) => json(status,{ok:false});
const hasKeys = (row: Record<string,unknown>, keys: readonly string[]) =>
  Object.keys(row).length === keys.length && keys.every(k => Object.hasOwn(row,k));

async function body(request: Request): Promise<Record<string,unknown> | null> {
  if (!request.body || request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json') return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8',{fatal:true});
  let size = 0, text = '';
  try {
    for (;;) {
      const {value,done} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 8192) { await reader.cancel(); return null; }
      text += decoder.decode(value,{stream:true});
    }
    const row: unknown = JSON.parse(text + decoder.decode());
    return row !== null && typeof row === 'object' && !Array.isArray(row) ? row as Record<string,unknown> : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

/** Local first-slice routing only. No hosted admission/lease or persistence wiring. */
export function createProtectedTableHttp({readTrustedAdmission, now, repository}: Dependencies) {
  async function lease() {
    const facts = await readTrustedAdmission();
    const admission = protectedSharedTableAdmission({...facts,now:now()});
    if (!admission.admitted || !facts.approval) return null;
    return {origin:admission.origin, key:JSON.stringify([admission.commit,admission.origin,
      facts.approval.deploymentId,facts.approval.run,facts.approval.start,admission.endsAt])};
  }

  return async function handle(request: Request): Promise<Response> {
    try {
      const first = await lease();
      if (!first) return deny(404);
      const url = new URL(request.url);
      if (request.method !== 'POST' || url.search || url.origin !== first.origin ||
          request.headers.get('origin') !== first.origin) return deny(404);
      const op = url.pathname.slice(prefix.length + 1);
      if (!url.pathname.startsWith(prefix + '/') || !['publish','menu','join','guest-menu','claim'].includes(op)) return deny(404);
      const input = await body(request);
      if (!input) return deny(400);
      const stillCurrent = async () => first.key === (await lease())?.key;
      if (!await stillCurrent()) return deny(404);

      if (op === 'publish') {
        const authorization = request.headers.get('authorization');
        const token = authorization?.match(/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/)?.[1];
        const menu = parseReviewedMenu(input.menu);
        if (!hasKeys(input,['intent','menu']) || !key(input.intent) || !menu) return deny(400);
        if (!token || token.length > 8192) return deny(403);
        const result = await repository.publish(token,input.intent,menu,first.key);
        if ((!result.ok && result.reason === 'admission-closed') || !await stillCurrent()) return deny(404);
        return result.ok && code(result.readLink) ? json(200,{ok:true,readLink:result.readLink}) : deny(403);
      }
      if (op === 'menu') {
        if (!hasKeys(input,['readRef']) || !code(input.readRef)) return deny(400);
        const result = await repository.read(input.readRef);
        if (!result.ok || !await stillCurrent()) return deny(404);
        const {occasion,serveAt,slots} = result.menu;
        return json(200,{ok:true,menu:{occasion,serveAt,slots:slots.map(slot => ({
          id:slot.id,dish:slot.dish,portions:slot.portions,bringBy:slot.bringBy,
          coverage:coverage.has(slot.coverage) ? slot.coverage : 'unavailable',
        }))}});
      }
      if (op === 'join') {
        if (!hasKeys(input,['pass']) || !code(input.pass)) return deny(400);
        const result = await repository.redeem(input.pass,first.key);
        if ((!result.ok && result.reason === 'admission-closed') || !await stillCurrent()) return deny(404);
        return result.ok && code(result.session)
          ? json(200,{ok:true},`${cookieName}=${result.session}; Path=/; Secure; HttpOnly; SameSite=Strict`)
          : deny(403);
      }
      const field = cookieName + '=';
      const cookies = request.headers.get('cookie')?.split(';').map(x => x.trim()).filter(x => x.startsWith(field));
      const session = cookies?.length === 1 ? cookies[0]?.slice(field.length) : null;
      if (!code(session)) return deny(403);
      if (op === 'guest-menu') {
        if (!hasKeys(input,['readRef']) || !code(input.readRef)) return deny(400);
        const result = await repository.guestMenu(session,input.readRef,first.key);
        if (!await stillCurrent()) return deny(404);
        if (!result.ok) return deny(result.reason === 'admission-closed' ? 404 : 403);
        const {occasion,serveAt,slots} = result.menu;
        if (slots.some(slot => !Number.isSafeInteger(slot.revision) || slot.revision < 1)) return deny(404);
        return json(200,{ok:true,menu:{occasion,serveAt,slots:slots.map(slot=>({
          id:slot.id,dish:slot.dish,portions:slot.portions,bringBy:slot.bringBy,
          coverage:coverage.has(slot.coverage) ? slot.coverage : 'unavailable',
          revision:slot.revision,mine:slot.mine === true,
        }))}});
      }
      if (!hasKeys(input,['intent','slotId','revision']) || !key(input.intent) || !key(input.slotId) ||
          typeof input.revision !== 'number' || !Number.isSafeInteger(input.revision) || input.revision < 1) return deny(400);
      const result = await repository.claim(session,input.intent,
        {kind:'claim',slotId:input.slotId,revision:input.revision,method:'cook'},first.key);
      if ((!result.ok && result.reason === 'admission-closed') || !await stillCurrent()) return deny(404);
      return result.ok ? json(200,{ok:true}) : deny(409);
    } catch {
      return deny(404);
    }
  };
}
