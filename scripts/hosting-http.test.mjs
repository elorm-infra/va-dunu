import assert from 'node:assert/strict';
import { after,test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'vite';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false}});
after(()=>vite.close());
const {createSupabaseIdentityVerifier}=await vite.ssrLoadModule('/server/hosting/identity.ts');
const {initializeHostingRepository,createHostingService}=await vite.ssrLoadModule('/server/hosting/service.ts');
const {createHostingRequestHandler}=await vite.ssrLoadModule('/server/hosting/http.ts');
const host='11111111-1111-4111-8111-111111111111', cook='22222222-2222-4222-8222-222222222222', stranger='33333333-3333-4333-8333-333333333333';
const user=id=>({id,aud:'authenticated',role:'authenticated',is_anonymous:false,email_confirmed_at:'2026-01-01T00:00:00Z',user_metadata:{role:'admin'}});
const config={projectUrl:'https://example.supabase.co',publishableKey:'sb_publishable_fixture'};
const token='aaa.bbb.ccc';
test('identity adapter validates at configured Auth origin using only publishable key and bearer token',async()=>{
  const verify=createSupabaseIdentityVerifier({...config,fetchImpl:async(url,options)=>{
    assert.equal(String(url),'https://example.supabase.co/auth/v1/user');
    assert.equal(options.headers.Authorization,'Bearer '+token);
    assert.equal(options.headers.apikey,config.publishableKey);
    assert.equal(options.redirect,'error');
    return Response.json(user(host));
  }});
  assert.deepEqual(await verify(token),{subject:host});
  assert.equal(await verify('not-a-jwt'),null);
  for(const bad of ['http://example.supabase.co','https://example.supabase.co.evil.com','https://x:y@example.supabase.co','https://example.supabase.co/path']){
    assert.throws(()=>createSupabaseIdentityVerifier({...config,projectUrl:bad}));
  }
  assert.throws(()=>createSupabaseIdentityVerifier({...config,publishableKey:'sb_secret_fixture'}));
});
test('anonymous, unconfirmed, banned, malformed, invalid and unavailable identity fail closed',async()=>{
  for(const response of [
    ()=>Response.json({...user(host),is_anonymous:true}),
    ()=>Response.json({...user(host),is_anonymous:undefined}),
    ()=>Response.json({...user(host),email_confirmed_at:null}),
    ()=>Response.json({...user(host),banned_until:'2099-01-01T00:00:00Z'}),
    ()=>Response.json({...user(host),id:'spoof'}),
    ()=>Response.json({...user(host),role:'service_role'}),
    ()=>new Response('invalid',{status:200}),
    ()=>new Response('',{status:401}),
    ()=>new Response('',{status:503}),
    ()=>{throw new Error('network unavailable')}
  ]){
    const verify=createSupabaseIdentityVerifier({...config,fetchImpl:async()=>response()});
    assert.equal(await verify(token),null);
  }
});
test('isolated HTTP adapter runs host-to-cook quote acceptance, with disabled and unauthorized routes refused',async()=>{
  const db=new DatabaseSync(':memory:');
  try{
    initializeHostingRepository(db);
    db.prepare('INSERT INTO hosting_businesses VALUES (?,?,?,?,?)').run('business-a','Washington DC',100,1,1);
    db.prepare('INSERT INTO hosting_profiles VALUES (?,?,?)').run('business-a','Fixture A',1);
    db.prepare('INSERT INTO hosting_memberships VALUES (?,?,?)').run('business-a',cook,1);
    const verify=createSupabaseIdentityVerifier({...config,fetchImpl:async(_url,options)=>{
      const id={'Bearer aaa.host.ccc':host,'Bearer aaa.cook.ccc':cook,'Bearer aaa.other.ccc':stranger}[options.headers.Authorization];
      return id?Response.json(user(id)):new Response('',{status:401});
    }});
    const service=createHostingService(db,{verifyIdentity:verify,clock:()=>1000,priceQuote:()=>({feesCents:5000,taxCents:2500})});
    const handler=createHostingRequestHandler(service,{enabled:true});
    const disabled=createHostingRequestHandler(service,{enabled:false});
    const root='https://staging.invalid/api/hosting/v1/requests';
    const req=(method,url,who,payload,key='key')=>new Request(url,{method,headers:{...(who?{authorization:'Bearer aaa.'+who+'.ccc'}:{}),...(payload!==undefined?{'content-type':'application/json','idempotency-key':key}:{})},...(payload!==undefined?{body:JSON.stringify(payload)}:{})});
    const input={cookId:'business-a',city:'Washington DC',guests:24,eventDate:'2027-01-10',service:'dropoff'};
    assert.equal((await disabled(req('POST',root,'host',input))).status,503);
    assert.equal((await handler(req('POST',root,null,input))).status,401);
    assert.equal((await handler(req('POST',root,'host',{...input,hostId:stranger}))).status,400);
    assert.equal((await handler(req('POST',root,'host',{...input,city:'x'.repeat(17000)}))).status,400);
    const created=await handler(req('POST',root,'host',input,'create'));
    assert.equal(created.status,201);
    assert.equal(created.headers.get('cache-control'),'no-store');
    const r=(await created.json()).request, url=root+'/'+r.id;
    assert.equal(r.hostId,host);
    assert.equal((await handler(req('GET',url,'other'))).status,403);
    assert.equal((await handler(req('GET',url,'cook'))).status,403);
    assert.equal((await handler(req('POST',url+'/actions','host',{expectedVersion:0,action:{type:'submit'}},'submit'))).status,200);
    const quote={type:'quote',quote:{subtotalCents:45000,inclusions:'Dinner',cancellationTerms:'Refund before cutoff',expiresAt:2000}};
    assert.equal((await handler(req('POST',url+'/actions','other',{expectedVersion:1,action:quote},'quote'))).status,403);
    const quoted=await handler(req('POST',url+'/actions','cook',{expectedVersion:1,action:quote},'quote'));
    assert.equal(quoted.status,200);
    assert.equal((await quoted.json()).request.quotes[0].totalCents,52500);
    const accepted=await handler(req('POST',url+'/actions','host',{expectedVersion:2,action:{type:'accept',quoteRevision:1}},'accept'));
    assert.equal(accepted.status,200);
    const a=(await accepted.json()).request;
    assert.equal(a.status,'accepted');assert.equal('payment' in a,false);assert.equal('booking' in a,false);
    assert.equal((await handler(req('POST',url+'/actions','host',{expectedVersion:2,action:{type:'accept',quoteRevision:1}},'new-key'))).status,409);
  }finally{db.close();}
});
