import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
const native=process.argv.includes('--native');
const child=spawn(process.execPath,['scripts/hosting-ui.mjs'],{stdio:'inherit',env:{...process.env,VA_DUNU_NATIVE_QUALIFICATION:native?'true':'false'}});
const origin='http://127.0.0.1:4178';
let exited=false;
child.once('exit',()=>{exited=true;});
try{
  let ready=false;
  for(let i=0;i<60&&!exited;i++){
    try{const r=await fetch(origin+'/qualification/hosting/index.html');if(r.ok){assert.match(await r.text(),/Va Dunu/);ready=true;break;}}
    catch{}
    await delay(250);
  }
  assert.ok(ready&&!exited,'Qualification server did not start');
  for(const path of ['/qualification/hosting/main.tsx','/src/components/hosting/HostingRequestWorkspace.tsx','/src/components/hosting/ProfessionalOnboarding.tsx']){
    const r=await fetch(origin+path);assert.equal(r.status,200);assert.match(r.headers.get('content-type')||'',/javascript/);
  }
  const root=origin+'/api/hosting/v1/requests';
  const input={cookId:'qualification-business',city:'Washington DC',guests:24,eventDate:'2027-01-10',service:'dropoff'};
  const send=(url,who,key,payload,extra={})=>fetch(url,{method:'POST',headers:{Authorization:'Bearer '+who,'Content-Type':'application/json','Idempotency-Key':key,...extra},body:JSON.stringify(payload)});
  assert.equal((await send(root,'fixture-host','cross-origin',input,{Origin:'https://untrusted.invalid'})).status,403);
  const expoOrigin='http://127.0.0.1:8081';
  const preflight=await fetch(root,{method:'OPTIONS',headers:{Origin:expoOrigin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type,idempotency-key'}});
  assert.equal(preflight.status,native?204:403);
  assert.equal(preflight.headers.get('access-control-allow-origin'),native?expoOrigin:null);
  const hostile=await fetch(root,{method:'OPTIONS',headers:{Origin:'https://untrusted.invalid','Access-Control-Request-Method':'POST'}});
  assert.equal(hostile.status,403);assert.equal(hostile.headers.get('access-control-allow-origin'),null);
  if(native){
    const browserRead=await fetch(root+'?scope=host',{headers:{Origin:expoOrigin,Authorization:'Bearer fixture-host'}});
    assert.equal(browserRead.status,200);assert.equal(browserRead.headers.get('access-control-allow-origin'),expoOrigin);
    assert.equal((await fetch(root+'?scope=host',{headers:{Origin:expoOrigin}})).status,401);
  }
  const get=(url,who)=>fetch(url,{headers:{Authorization:'Bearer '+who}});
  const directory=await get(origin+'/api/hosting/v1/directory?city=Washington+DC&guests=24&service=livefire','fixture-host');
  assert.equal(directory.status,200);
  assert.deepEqual((await directory.json()).items.map(b=>b.id),['qualification-business']);
  const application=origin+'/api/hosting/v1/professional/application';
  const profile={displayName:'Sample new kitchen',city:'Washington DC',capacity:40,livefire:false,specialty:'Ghanaian catering',acknowledgesReview:true};
  const submitted=await send(application,'fixture-applicant','application',profile);
  assert.equal(submitted.status,201);
  assert.equal((await submitted.json()).application.status,'submitted');
  assert.equal((await (await get(application,'fixture-host')).json()).application,null);
  assert.equal((await send(application,'fixture-applicant','application',{...profile,status:'published'})).status,400);
  const editProfile=(actor,version,fields)=>fetch(application,{method:'PATCH',headers:{
    Authorization:'Bearer '+actor,'Content-Type':'application/json',
  },body:JSON.stringify({expectedVersion:version,application:fields})});
  const changes={...profile,displayName:'Updated synthetic kitchen'};
  assert.equal((await get(application,'fixture-outsider')).status,403);
  assert.equal((await editProfile('fixture-outsider',0,changes)).status,403);
  assert.equal((await editProfile('fixture-host',0,changes)).status,403);
  const changed=await editProfile('fixture-applicant',0,changes);
  assert.equal(changed.status,200);
  assert.equal(changed.headers.get('cache-control'),'no-store');
  assert.equal((await changed.json()).application.version,1);
  assert.equal((await editProfile('fixture-applicant',0,profile)).status,409);
  const current=(await (await get(application,'fixture-applicant')).json()).application;
  assert.equal(current.displayName,changes.displayName);
  assert.equal(current.status,'submitted');
  const created=await send(root,'fixture-host','create',input);
  assert.equal(created.status,201);const {request}=await created.json();
  const url=root+'/'+request.id+'/actions';
  assert.equal((await (await get(root+'?scope=cook','fixture-cook')).json()).items.length,0);
  assert.equal((await send(url,'fixture-host','submit',{expectedVersion:0,action:{type:'submit'}})).status,200);
  assert.equal((await (await get(root+'?scope=cook','fixture-cook')).json()).items[0].id,request.id);
  const q=await send(url,'fixture-cook','quote',{expectedVersion:1,action:{type:'quote',quote:{subtotalCents:45000,inclusions:'Dinner',cancellationTerms:'Refund before cutoff',expiresAt:Date.now()+3600000}}});
  assert.equal(q.status,200);assert.equal((await q.json()).request.quotes[0].totalCents,52200);
  const accepted=await send(url,'fixture-host','accept',{expectedVersion:2,action:{type:'accept',quoteRevision:1}});
  assert.equal(accepted.status,200);assert.equal((await accepted.json()).request.status,'accepted');
  console.log('Loopback workspace startup, module transforms, profile isolation and versioning, and two-party HTTP journey passed.');
}finally{
  if(!exited){const stopped=once(child,'exit');child.kill('SIGTERM');await Promise.race([stopped,delay(3000)]);if(!exited)child.kill('SIGKILL');}
}
