import assert from 'node:assert/strict';
import { after,test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { createServer } from 'vite';
const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false}});
after(()=>vite.close());
const {createHostingClient}=await vite.ssrLoadModule('/packages/core/src/hosting/client.ts');
const {initializeHostingRepository,createHostingService}=await vite.ssrLoadModule('/server/hosting/service.ts');
const {createHostingRequestHandler}=await vite.ssrLoadModule('/server/hosting/http.ts');
test('shared client completes the host/cook journey and preserves retry keys',async()=>{
  const db=new DatabaseSync(':memory:');
  try{
    initializeHostingRepository(db);
    db.exec("INSERT INTO hosting_businesses VALUES ('business-a','Washington DC',100,1,1); INSERT INTO hosting_memberships VALUES ('business-a','cook-a',1)");
    db.exec("INSERT INTO hosting_profiles VALUES ('business-a','Fixture A',1)");
    const service=createHostingService(db,{verifyIdentity:async token=>({subject:token}),clock:()=>1000,priceQuote:()=>({feesCents:5000,taxCents:2500})});
    const handler=createHostingRequestHandler(service,{enabled:true});
    let interrupt=true;
    const fetchImpl=async(url,options)=>{
      const response=await handler(new Request(url,options));
      if(interrupt&&options.method==='POST'){interrupt=false;throw Error('lost response');}
      return response;
    };
    const client=who=>createHostingClient({apiOrigin:'https://qualification.invalid',token:async()=>who,fetchImpl});
    const host=client('host-a'),cook=client('cook-a'),other=client('other');
    const input={cookId:'business-a',city:'Washington DC',guests:24,eventDate:'2027-01-10',service:'dropoff'};
    await assert.rejects(host.create(input,'create'),{status:0});
    const r=await host.create(input,'create');
    assert.equal(db.prepare('SELECT count(*) n FROM hosting_requests').get().n,1);
    await assert.rejects(cook.read(r.id),{status:403});
    const s=await host.act(r.id,0,{type:'submit'},'submit');
    await assert.rejects(other.read(r.id),{status:403});
    const q=await cook.act(r.id,s.version,{type:'quote',quote:{subtotalCents:45000,inclusions:'Dinner',cancellationTerms:'Refund terms',expiresAt:2000}},'quote');
    assert.equal(q.quotes[0].totalCents,52500);
    const a=await host.act(r.id,q.version,{type:'accept',quoteRevision:1},'accept');
    assert.equal(a.status,'accepted');
    await assert.rejects(host.act(r.id,q.version,{type:'accept',quoteRevision:1},'stale'),{status:409});
    assert.equal((await host.read(r.id)).status,'accepted');
    await assert.rejects(createHostingClient({token:async()=>'',fetchImpl}).read(r.id),{status:401});
  }finally{db.close();}
});

test('pilot access denial invalidates the shell but transient errors do not',async()=>{
  for(const status of [401,403,409,503]){
    let denied=0;
    const client=createHostingClient({token:async()=>'fixture',onAccessDenied:()=>denied++,fetchImpl:async()=>new Response(null,{status})});
    await assert.rejects(client.list('host'),{status});
    assert.equal(denied,status===401||status===403?1:0);
  }
  let denied=0,calls=0;
  const expired=createHostingClient({token:async()=>{throw Error('Expired');},onAccessDenied:()=>denied++,fetchImpl:async()=>{calls++;return Response.json({});}});
  await assert.rejects(expired.list('host'),{status:401});
  assert.equal(denied,1);assert.equal(calls,0);
});

test('malformed successful responses cannot surface an accepted or unbalanced quote',async()=>{
  const quote={revision:1,subtotalCents:45000,feesCents:5000,taxCents:2500,totalCents:52500,
    currency:'USD',inclusions:'Dinner',cancellationTerms:'Refund terms',expiresAt:3000};
  const accepted={id:'r',hostId:'host',cookId:'cook',city:'Washington DC',guests:12,
    eventDate:'2027-01-10',service:'dropoff',status:'accepted',version:3,quotes:[quote],acceptedQuoteRevision:1};
  let payload;
  const client=createHostingClient({token:async()=>'fixture',fetchImpl:async()=>Response.json({request:payload})});
  for (const broken of [
    {...accepted,acceptedQuoteRevision:undefined},
    {...accepted,acceptedQuoteRevision:2},
    {...accepted,quotes:[]},
    {...accepted,status:'quoted'},
    {...accepted,status:'quoted',acceptedQuoteRevision:undefined,quotes:[]},
    {...accepted,quotes:[{...quote,totalCents:50000}]},
    {...accepted,quotes:[{...quote,taxCents:-1,totalCents:49999}]},
    {...accepted,acceptedQuoteRevision:2,quotes:[quote,{...quote,revision:1}]},
  ]) {
    payload=broken;
    await assert.rejects(client.read('r'),{status:0,message:/response could not be verified/i});
    await assert.rejects(client.act('r',2,{type:'accept',quoteRevision:1},'same-key'),{status:0});
  }
  payload={...accepted,debug:'not a wire field',quotes:[{...quote,supplierNotes:'not a wire field'}]};
  assert.deepEqual(await client.read('r'),accepted);
});

test('server uses the same contract and refuses to serialize an inconsistent persisted request',async()=>{
  const request={id:'r',hostId:'host',cookId:'cook',city:'Washington DC',guests:12,
    eventDate:'2027-01-10',service:'dropoff',status:'accepted',version:3,quotes:[]};
  const handler=createHostingRequestHandler({read:async()=>request},{enabled:true});
  const response=await handler(new Request('https://qualification.invalid/api/hosting/v1/requests/r',
    {headers:{authorization:'Bearer fixture'}}));
  assert.equal(response.status,503);
  assert.deepEqual(await response.json(),{error:'Hosting requests are unavailable.'});
});

test('shared client aborts hung requests after timeoutMs with status 0',async()=>{
  let aborted=false;
  const fetchImpl=(_url,init)=>new Promise((_resolve,reject)=>{
    init.signal.addEventListener('abort',()=>{
      aborted=true;
      const err=new Error('Aborted');
      err.name='AbortError';
      reject(err);
    });
  });
  const client=createHostingClient({token:async()=>'fixture',fetchImpl,timeoutMs:25});
  await assert.rejects(client.read('req-1'),{name:'HostingClientError',status:0,message:/timed out/i});
  assert.equal(aborted,true);
});

test('shared client parses and sanitizes HTTP 400 validation payloads with safe fallback',async()=>{
  const specific=createHostingClient({
    token:async()=>'fixture',
    fetchImpl:async()=>Response.json({error:'Invalid event date.',code:'INVALID'},{status:400}),
  });
  await assert.rejects(specific.read('req-1'),{
    name:'HostingClientError',
    status:400,
    code:'INVALID',
    message:'Invalid event date.',
  });

  const noisy=createHostingClient({
    token:async()=>'fixture',
    fetchImpl:async()=>Response.json({error:`\x00Invalid\n\t  ${'x'.repeat(240)}`,code:'INVALID'},{status:400}),
  });
  await assert.rejects(noisy.read('req-1'),(err)=>{
    assert.equal(err.status,400);
    assert.equal(err.message.length,200);
    assert.equal(/\p{Cc}/u.test(err.message),false);
    assert.ok(err.message.startsWith('Invalid '));
    return true;
  });

  const malformed=createHostingClient({
    token:async()=>'fixture',
    fetchImpl:async()=>new Response('not-json',{status:400}),
  });
  await assert.rejects(malformed.read('req-1'),{
    name:'HostingClientError',
    status:400,
    message:'Check the request details.',
  });
});

