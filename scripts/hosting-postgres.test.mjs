import assert from 'node:assert/strict';
import { after,test } from 'node:test';
import postgres from 'postgres';
import { createServer } from 'vite';
if(process.env.PGDATABASE!=='va_dunu_qualification'||process.env.PGHOST!=='127.0.0.1')throw new Error('Refusing non-disposable database.');
const admin=postgres({max:1});
const runtime=postgres({host:'127.0.0.1',port:Number(process.env.PGPORT||5432),database:'va_dunu_qualification',username:'va_dunu_qualification_login',password:'qualification-runtime-only',max:4,prepare:false});
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false}});
after(async()=>{await runtime.end({timeout:2});await admin.end({timeout:2});await vite.close();});
const {createPostgresHostingService}=await vite.ssrLoadModule('/server/hosting/postgres.ts');
const {createHostingRequestHandler}=await vite.ssrLoadModule('/server/hosting/http.ts');
const host='11111111-1111-4111-8111-111111111111',cook='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';
const subjects={host,cook,other};
const service=createPostgresHostingService(runtime,{verifyIdentity:async token=>subjects[token]?{subject:subjects[token]}:null,priceQuote:()=>({feesCents:5000,taxCents:2500})});
const handler=createHostingRequestHandler(service,{enabled:true});
const root='https://staging.invalid/api/hosting/v1/requests';
const req=(method,url,who,payload,key='key')=>new Request(url,{method,headers:{authorization:'Bearer '+who,...(payload===undefined?{}:{'content-type':'application/json','idempotency-key':key})},...(payload===undefined?{}:{body:JSON.stringify(payload)})});
const input={cookId:'pg-business',city:'Washington DC',guests:24,eventDate:'2027-01-10',service:'dropoff'};
const quote={type:'quote',quote:{subtotalCents:45000,inclusions:'Dinner',cancellationTerms:'Refund before cutoff',expiresAt:Date.now()+3600000}};
test('real Postgres HTTP journey, concurrent retries, tenant isolation and rollback',async()=>{
  await admin`INSERT INTO hosting_private.businesses VALUES ('pg-business','Washington DC',100,true,true)`;
  await admin`INSERT INTO hosting_private.memberships VALUES ('pg-business',${cook}::uuid,true)`;
  // Runtime login has no direct schema usage until it assumes its restricted role.
  await assert.rejects(runtime`SELECT * FROM hosting_private.requests`,{code:'42501'});
  const created=await Promise.all([handler(req('POST',root,'host',input,'create')),handler(req('POST',root,'host',input,'create'))]);
  for(const response of created)assert.equal(response.status,201);
  const [a,b]=await Promise.all(created.map(async r=>(await r.json()).request));
  assert.equal(a.id,b.id);
  const [receipt]=await admin`SELECT jsonb_typeof(response) AS kind FROM hosting_private.idempotency WHERE request_id=${a.id}::uuid`;
  assert.equal(receipt.kind,'object');
  const url=root+'/'+a.id;
  assert.equal((await handler(req('GET',url,'cook'))).status,403);
  assert.equal((await handler(req('GET',url,'other'))).status,403);
  assert.equal((await handler(req('POST',url+'/actions','host',{expectedVersion:0,action:{type:'submit'}},'submit'))).status,200);
  assert.equal((await handler(req('POST',url+'/actions','other',{expectedVersion:1,action:quote},'other-quote'))).status,403);
  const q=await handler(req('POST',url+'/actions','cook',{expectedVersion:1,action:quote},'quote'));
  assert.equal(q.status,200);
  assert.equal((await q.json()).request.quotes[0].totalCents,52500);
  const action={expectedVersion:2,action:{type:'accept',quoteRevision:1}};
  const attempts=await Promise.all([handler(req('POST',url+'/actions','host',action,'accept-a')),handler(req('POST',url+'/actions','host',action,'accept-b'))]);
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409]);
  const accepted=(await attempts.find(r=>r.status===200).json()).request;
  assert.equal(accepted.status,'accepted');
  assert.equal('payment' in accepted,false);
  assert.equal('booking' in accepted,false);
  const [audit]=await admin`SELECT count(*)::int AS n FROM hosting_private.audit WHERE request_id=${a.id}::uuid`;
  assert.equal(audit.n,4);
  await admin`UPDATE hosting_private.memberships SET active=false WHERE business_id='pg-business'`;
  assert.equal((await handler(req('GET',url,'cook'))).status,403);
  assert.equal((await handler(req('GET',url,'host'))).status,200);
  // Reuse the pooled connection with another identity: transaction-local GUC must not leak.
  assert.equal((await handler(req('GET',url,'other'))).status,403);
  await admin`UPDATE hosting_private.memberships SET active=true WHERE business_id='pg-business'`;
  const draft=(await (await handler(req('POST',root,'host',input,'create-rollback'))).json()).request;
  await admin.unsafe("CREATE FUNCTION hosting_private.qualification_reject_audit() RETURNS trigger LANGUAGE plpgsql AS $test$ BEGIN IF NEW.action='submit' THEN RAISE EXCEPTION 'qualification audit failure'; END IF; RETURN NEW; END $test$");
  await admin.unsafe('CREATE TRIGGER qualification_reject_audit BEFORE INSERT ON hosting_private.audit FOR EACH ROW EXECUTE FUNCTION hosting_private.qualification_reject_audit()');
  try{
    assert.equal((await handler(req('POST',root+'/'+draft.id+'/actions','host',{expectedVersion:0,action:{type:'submit'}},'rollback'))).status,503);
    assert.equal((await service.read('host',draft.id)).status,'draft');
  }finally{
    await admin.unsafe('DROP TRIGGER qualification_reject_audit ON hosting_private.audit');
    await admin.unsafe('DROP FUNCTION hosting_private.qualification_reject_audit()');
  }
  assert.equal((await handler(req('POST',root+'/'+draft.id+'/actions','host',{expectedVersion:0,action:{type:'submit'}},'rollback'))).status,200);
});
