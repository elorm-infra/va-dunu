import assert from 'node:assert/strict';
import test from 'node:test';
import { createProtectedForgeOrderHttp } from '../server/forge/order-protected-http.mjs';
import { ForgeOrderError } from '../server/forge/order-postgres.mjs';
import { handleApiRequest } from '../server/handler.mjs';
import { fixtureAuthority } from './fixtures/forge-order-session.mjs';

const actor='77777777-0000-4000-8000-000000000001';
const orderId='88888888-0000-4000-8000-000000000001';
const root='/api/forge/private/v1';
const authority=fixtureAuthority();
const valid=authority.issue(actor);
function request(path,{type='application/json',method='POST',headers={},token=valid,body={},origin=authority.origin}={}) {
  return new Request(origin+root+path,{
    method, headers:{
      ...(type?{'Content-Type':type}:{}), ...(token?{Authorization:'Bearer '+token}:{}), ...headers,
    },
    ...(method==='POST'?{body:typeof body==='string'?body:JSON.stringify(body)}:{}),
  });
}
async function check(handler,req,status,code) {
  const result=await handler(req);
  assert.equal(result.status,status);
  assert.equal(result.headers.get('cache-control'),'no-store');
  assert.equal(result.headers.get('access-control-allow-origin'),null);
  const reply=await result.json();
  if (code) assert.deepEqual(reply,{code});
  return reply;
}
function synthetic(t) {
  const quote=t.mock.fn(()=>({id:orderId}));
  const place=t.mock.fn(()=>({order:{id:orderId},replayed:false}));
  const get=t.mock.fn(()=>({id:orderId}));
  const cancel=t.mock.fn(()=>({id:orderId,state:'cancelled'}));
  const verifySession=t.mock.fn(authority.verifySession);
  return {enabled:true,...authority,verifySession,repository:{quote,place,get,cancel}};
}

test('default off and live catch-all do not load Forge sessions or repository',async t=>{
  const deps=synthetic(t);
  await check(createProtectedForgeOrderHttp({...deps,enabled:false}),request('/quotes'),503,'FORGE_ORDERING_UNAVAILABLE');
  await check(createProtectedForgeOrderHttp({...deps,origin:'http://not-loopback.invalid'}),request('/quotes'),503,'FORGE_ORDERING_UNAVAILABLE');
  assert.equal(deps.verifySession.mock.callCount(),0);
  assert.equal(deps.repository.quote.mock.callCount(),0);
  let status, payload;
  await handleApiRequest({url:root+'/quotes',method:'POST',body:{sku:'fixture',quantity:1}}, {
    writeHead(code){status=code;},end(raw){payload=JSON.parse(raw);},
  }, {env:{NODE_ENV:'production'},store:new Proxy({}, {get(){assert.fail('store used');}})});
  assert.equal(status,503);
  assert.equal(payload.code,'COMMERCE_DISABLED');
});

test('signed session must match issuer, audience, actor, time, role and operation scope',async t=>{
  const deps=synthetic(t),handler=createProtectedForgeOrderHttp(deps);
  const q={sku:'fixture',quantity:1};
  const quotePath='/quotes';
  for (const token of [null,'x'.repeat(40),valid.slice(0,-8)+'XXXXXXXX',
    authority.issue(actor,{iss:'https://wrong.invalid'}),authority.issue(actor,{aud:'wrong'}),
    authority.issue('00000000-0000-0000-0000-000000000000'),authority.issue('not-a-principal'),
    authority.issue(actor,{exp:Math.floor(authority.now()/1000)}),
    authority.issue(actor,{nbf:Math.floor(authority.now()/1000)+1}),
  ]) await check(handler,request(quotePath,{token,body:q}),401,'AUTHENTICATION_REQUIRED');
  for (const options of [{role:'ops'},{market:'evil market'},{scopes:['forge:order:read']},{scopes:'forge:order:write'}]) {
    await check(handler,request(quotePath,{token:authority.issue(actor,options),body:q}),403,'SHOPPER_SCOPE_REQUIRED');
  }
  const readOnly=authority.issue(actor,{scopes:['forge:order:read']});
  await check(handler,request('/orders/'+orderId,{token:readOnly,method:'GET'}),200);
  await check(handler,request('/orders/'+orderId+'/cancel',{token:readOnly,body:{}}),403,'SHOPPER_SCOPE_REQUIRED');
  await check(handler,request('/orders/'+orderId,{token:authority.issue(actor,{scopes:['forge:order:write']}),method:'GET'}),403,'SHOPPER_SCOPE_REQUIRED');
  await check(handler,request(quotePath,{headers:{Origin:'https://outside.invalid'},body:q}),403,'ORIGIN_DENIED');
  await check(handler,request(quotePath,{headers:{'Sec-Fetch-Site':'cross-site'},body:q}),403,'ORIGIN_DENIED');
  await check(handler,request(quotePath,{origin:'https://outside.invalid',body:q}),403,'ORIGIN_DENIED');
  await check(handler,request('/events',{body:{}}),404,'ROUTE_NOT_FOUND');
  assert.equal(deps.repository.quote.mock.callCount(),0);
  assert.equal(deps.repository.cancel.mock.callCount(),0);
});

test('strict payloads, trusted server market, short responses and sanitized datastore errors',async t=>{
  const deps=synthetic(t),handler=createProtectedForgeOrderHttp(deps);
  const selection={sku:'fixture',quantity:1};
  const options={headers:{Origin:authority.origin},body:selection};
  await check(handler,request('/quotes',{...options,body:{...selection,totalCents:1}}),400,'INVALID_REQUEST');
  await check(handler,request('/quotes',{...options,body:{...selection,market:'somewhere'}}),400,'INVALID_REQUEST');
  await check(handler,request('/quotes',{...options,body:{...selection,actorId:orderId}}),400,'INVALID_REQUEST');
  await check(handler,request('/quotes',{...options,body:{...selection,quantity:'1'}}),400,'INVALID_REQUEST');
  await check(handler,request('/quotes',{...options,body:'x'.repeat(2049)}),413,'PAYLOAD_TOO_LARGE');
  await check(handler,request('/quotes',{...options,body:'{'}),400,'INVALID_JSON');
  await check(handler,request('/quotes',{...options,type:'text/plain'}),415,'JSON_REQUIRED');
  await check(handler,request('/quotes?market=elsewhere',options),400,'INVALID_REQUEST');
  await check(handler,request('/orders',{body:{quoteId:orderId},headers:{'Idempotency-Key':'valid-key, second'}}),400,'INVALID_REQUEST');
  await check(handler,request('/orders',{body:{quoteId:orderId,totalCents:1},headers:{'Idempotency-Key':'valid-key'}}),400,'INVALID_REQUEST');
  await check(handler,request('/orders/'+orderId+'/cancel',{body:{state:'cancelled'}}),400,'INVALID_REQUEST');
  assert.equal(deps.repository.quote.mock.callCount(),0);
  assert.equal(deps.repository.place.mock.callCount(),0);
  assert.equal(deps.repository.cancel.mock.callCount(),0);

  assert.deepEqual(await check(handler,request('/quotes',options),201),{quote:{id:orderId}});
  assert.deepEqual(deps.repository.quote.mock.calls[0].arguments,[actor,{...selection,market:'test-us'}]);
  await check(handler,request('/orders',{body:{quoteId:orderId},headers:{'Idempotency-Key':'valid-key'}}),201);
  assert.deepEqual(deps.repository.place.mock.calls[0].arguments,[actor,{quoteId:orderId,key:'valid-key',market:'test-us'}]);
  deps.repository.get.mock.mockImplementation(()=>{throw new ForgeOrderError('ORDER_NOT_FOUND');});
  await check(handler,request('/orders/'+orderId,{method:'GET'}),404,'ORDER_NOT_FOUND');
  deps.repository.get.mock.mockImplementation(()=>{throw new Error('Raw connection secret');});
  await check(handler,request('/orders/'+orderId,{method:'GET'}),503,'FORGE_ORDERING_UNAVAILABLE');
});
