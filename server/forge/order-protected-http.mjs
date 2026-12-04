// Inactive Fetch adapter. The app does not mount this handler or load a session
// verifier, database client, offer, checkout provider, or credentials.
import { ForgeOrderError } from './order-postgres.mjs';

const ROOT = '/api/forge/private/v1';
const MAX_BODY = 2048;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const MARKET = /^[A-Za-z0-9_-]{1,24}$/;
const headers = { 'cache-control':'no-store', 'x-content-type-options':'nosniff' };
const json = (status,payload) => Response.json(payload,{status,headers});
const fail = (status,code) => json(status,{code});
const unavailable = () => fail(503,'FORGE_ORDERING_UNAVAILABLE');
const repoStatuses = Object.freeze({
  INVALID_REQUEST:400, OFFER_UNAVAILABLE:409, QUOTE_NOT_FOUND:404, QUOTE_EXPIRED:409,
  QUOTE_USED:409, IDEMPOTENCY_CONFLICT:409, OUT_OF_STOCK:409, ORDER_NOT_FOUND:404,
  CANCELLATION_UNAVAILABLE:409,
});
class InputError extends Error {
  constructor(status,code) { super(code); this.status=status; this.code=code; }
}
const exactly = (body,fields) => body && typeof body === 'object' && !Array.isArray(body) &&
  Object.keys(body).length === fields.length && fields.every(field=>Object.hasOwn(body,field));

async function jsonBody(request) {
  const type=request.headers.get('content-type') || '';
  if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(type)) throw new InputError(415,'JSON_REQUIRED');
  const length=request.headers.get('content-length');
  if (length!==null && (!/^\d{1,8}$/.test(length) || Number(length)>MAX_BODY)) throw new InputError(413,'PAYLOAD_TOO_LARGE');
  const reader=request.body?.getReader();
  if (!reader) throw new InputError(400,'INVALID_JSON');
  const chunks=[];
  let size=0;
  try {
    for (;;) {
      const { value,done }=await reader.read();
      if (done) break;
      size+=value.byteLength;
      if (size>MAX_BODY) { void reader.cancel().catch(()=>{}); throw new InputError(413,'PAYLOAD_TOO_LARGE'); }
      chunks.push(Buffer.from(value));
    }
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks,size)));
  } catch(error) {
    if (error instanceof InputError) throw error;
    throw new InputError(400,'INVALID_JSON');
  } finally { reader.releaseLock(); }
}

// The caller must inject only mutually appropriate, trusted capabilities.
// verifySession owns cryptographic verification and issuer key management. This
// adapter independently checks the resulting principal and scope. It never
// trusts an actor, role, market or prices in a request body/header/query.
export function createProtectedForgeOrderHttp({
  enabled=false, origin, issuer, audience, verifySession, repository, now=Date.now,
}={}) {
  if (enabled!==true) return async()=>unavailable();
  let canonicalOrigin;
  try {
    const url=new URL(origin);
    canonicalOrigin=url.origin;
    if (origin!==canonicalOrigin || (url.protocol!=='https:' &&
        !(url.protocol==='http:' && url.hostname==='127.0.0.1'))) throw new Error();
  } catch { return async()=>unavailable(); }
  if (typeof issuer!=='string' || issuer.length<8 || typeof audience!=='string' || !audience ||
      typeof verifySession!=='function' || !repository ||
      !['quote','place','get','cancel'].every(name=>typeof repository[name]==='function')) return async()=>unavailable();

  return async request=>{
    try {
      const url=new URL(request.url);
      const submittedOrigin=request.headers.get('origin');
      if (url.origin!==canonicalOrigin || (submittedOrigin!==null && submittedOrigin!==canonicalOrigin) ||
          request.headers.get('sec-fetch-site')==='cross-site') return fail(403,'ORIGIN_DENIED');
      if (url.search || url.hash) return fail(400,'INVALID_REQUEST');
      const subpath=url.pathname.startsWith(ROOT+'/') ? url.pathname.slice(ROOT.length) : '';
      const orderMatch=subpath.match(/^\/orders\/([0-9a-f-]{36})(\/cancel)?$/);
      const method=request.method;
      let action;
      if (subpath==='/quotes' && method==='POST') action='quote';
      else if (subpath==='/orders' && method==='POST') action='place';
      else if (orderMatch && UUID.test(orderMatch[1]) && !orderMatch[2] && method==='GET') action='get';
      else if (orderMatch && UUID.test(orderMatch[1]) && orderMatch[2] && method==='POST') action='cancel';
      else return fail(404,'ROUTE_NOT_FOUND');

      const auth=request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9._~-]{32,8192})$/);
      if (!auth) return fail(401,'AUTHENTICATION_REQUIRED');
      let session;
      try { session=await verifySession(auth[1]); }
      catch { return fail(401,'AUTHENTICATION_REQUIRED'); }
      const timestamp=Math.floor(now()/1000);
      if (!session || session.iss!==issuer || session.aud!==audience || typeof session.sub!=='string' ||
          !UUID.test(session.sub) || session.sub==='00000000-0000-0000-0000-000000000000' ||
          !Number.isSafeInteger(timestamp) || !Number.isSafeInteger(session.exp) || session.exp<=timestamp ||
          (session.nbf!==undefined && (!Number.isSafeInteger(session.nbf) || session.nbf>timestamp))) {
        return fail(401,'AUTHENTICATION_REQUIRED');
      }
      const scope=action==='get' ? 'forge:order:read' : 'forge:order:write';
      if (session.role!=='shopper' || typeof session.market!=='string' || !MARKET.test(session.market) ||
          !Array.isArray(session.scopes) || session.scopes.length>32 || !session.scopes.every(value=>typeof value==='string') ||
          !session.scopes.includes(scope)) return fail(403,'SHOPPER_SCOPE_REQUIRED');

      if (action==='get') return json(200,{order:await repository.get(session.sub,orderMatch[1])});
      const body=await jsonBody(request);
      if (action==='quote') {
        if (!exactly(body,['sku','quantity']) || typeof body.sku!=='string' ||
          !/^[A-Za-z0-9_-]{1,40}$/.test(body.sku) || !Number.isSafeInteger(body.quantity) ||
          body.quantity<1 || body.quantity>4) return fail(400,'INVALID_REQUEST');
        return json(201,{quote:await repository.quote(session.sub,{
          sku:body.sku,quantity:body.quantity,market:session.market,
        })});
      }
      if (action==='place') {
        const key=request.headers.get('idempotency-key');
        if (!exactly(body,['quoteId']) || typeof body.quoteId!=='string' || !UUID.test(body.quoteId) ||
            !key || !/^[A-Za-z0-9_-]{8,80}$/.test(key)) return fail(400,'INVALID_REQUEST');
        const result=await repository.place(session.sub,{quoteId:body.quoteId,key,market:session.market});
        return json(result.replayed ? 200 : 201,result);
      }
      if (!exactly(body,[])) return fail(400,'INVALID_REQUEST');
      return json(200,{order:await repository.cancel(session.sub,orderMatch[1])});
    } catch (error) {
      if (error instanceof InputError) return fail(error.status,error.code);
      if (error instanceof ForgeOrderError && Object.hasOwn(repoStatuses,error.code)) return fail(repoStatuses[error.code],error.code);
      return unavailable();
    }
  };
}
