// Local rehearsal only: one disposable SQLite server and synthetic actors.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

if(!process.env.PLAYWRIGHT_MODULE)throw Error('Pinned Playwright module required.');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const origin='http://127.0.0.1:4178',app='/qualification/hosting/', base='/api/hosting/v1';
const host='fixture-host',cook='fixture-cook',date=new Date(Date.now()+7*86400000).toISOString().slice(0,10);
let child,browser;
async function start(flag){
  child=spawn(process.execPath,['scripts/hosting-ui.mjs'],{stdio:'inherit',env:{...process.env,VA_DUNU_BOOKING_QUALIFICATION:flag?'true':'false'}});
  for(let i=0;i<60&&child.exitCode===null;i++){
    try{if((await fetch(origin+app)).ok)return;}catch{}
    await delay(250);
  }
  throw Error('Synthetic fixture was not ready.');
}
async function stop(){
  if(child?.exitCode===null){const exit=once(child,'exit');child.kill('SIGTERM');await exit;}
  child=null;
}
const api=(path,actor,body,key)=>fetch(origin+base+path,{
  method:body?'POST':'GET',
  headers:{...(actor?{Authorization:'Bearer '+actor}:{}),...(body?{'Content-Type':'application/json','Idempotency-Key':key}: {})},
  ...(body?{body:JSON.stringify(body)}:{})
});
async function accepted(tag,enabled=true){
  const input={cookId:'qualification-business',city:'Washington DC',guests:24,eventDate:date,service:'livefire'};
  const draft=await api('/requests',host,input,tag+'-draft');
  assert.equal(draft.status,201);
  const {request}=await draft.json();
  const booking='/qualification/service/'+request.id, action='/requests/'+request.id+'/actions';
  const details={type:'confirm',quoteRevision:1,evidenceReference:'fixture-confirm-consent'};
  assert.equal((await api(booking,host,details,tag+'-too-early')).status,enabled?409:404,'schedule confirmation requires an accepted quote and an enabled fixture');
  assert.equal((await api(action,host,{expectedVersion:0,action:{type:'submit'}},tag+'-submit')).status,200);
  const r=await api(action,cook,{expectedVersion:1,action:{type:'quote',quote:{subtotalCents:12345,inclusions:'Fixture dinner',cancellationTerms:'Fixture cancellation terms',expiresAt:Date.now()+3600000}}},tag+'-quote');
  assert.equal(r.status,200);
  assert.equal((await api(action,host,{expectedVersion:2,action:{type:'accept',quoteRevision:1}},tag+'-accept')).status,200);
  if(enabled)assert.equal((await (await api(booking,host)).json()).service,null,'acceptance is not a schedule confirmation');
  return {request,booking,details};
}
try{
  await start(false);
  assert.equal((await api('/qualification/service/aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',host)).status,404);
  const normalAccepted=await accepted('default-off',false);
  assert.equal((await api(normalAccepted.booking+'/review',host)).status,404);
  assert.equal((await api(normalAccepted.booking+'/repeat',host,{date,expectedRevision:3},'held-repeat')).status,404);
  const chrome=process.env.VA_DUNU_CHROMIUM;
  browser=await chromium.launch(chrome?{executablePath:chrome,args:['--no-sandbox','--disable-dev-shm-usage']}:{channel:'chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  async function open(page,role,enabled=true){
    await page.goto(origin+app);
    if(role==='cook')await page.getByRole('button',{name:'Cook account',exact:true}).click();
    await page.getByRole('button',{name:role==='host'?'Refresh requests':'Refresh enquiries',exact:true}).click();
    await page.getByRole('button',{name:/Washington DC · 24 guests/}).click();
    await page.getByText('Status: Quote accepted — not booked or paid',{exact:true}).waitFor();
    const panel=page.getByRole('region',{name:'Synthetic service qualification'});
    if(enabled)await panel.waitFor();
    else assert.equal(await panel.count(),0,'accepted quotes in the normal shell must not reveal service rehearsal');
    return panel;
  }
  const normal=await context.newPage();
  await open(normal,'host',false);
  await normal.close();
  await stop();
  await start(true);
  const {request,booking,details}=await accepted('browser');
  assert.equal((await api(booking,'fixture-applicant')).status,403);
  assert.equal((await api(booking,cook,details,'forbidden-confirm')).status,403);
  assert.equal((await api(booking,host,{...details,quoteRevision:2},'stale-quote')).status,409);
  const hostPage=await context.newPage(),cookPage=await context.newPage();
  const hostPanel=await open(hostPage,'host'),cookPanel=await open(cookPage,'cook');
  assert.equal(await cookPanel.getByRole('button',{name:'Confirm synthetic schedule'}).count(),0);
  const action=(panel,name)=>panel.getByRole('button',{name,exact:true});
  const fill=(panel,value)=>panel.getByLabel('Synthetic evidence reference').fill(value);
  const status=(panel,value)=>panel.getByRole('status').filter({hasText:value}).waitFor();
  const keys=[];
  await hostPage.route('**'+booking,async route=>{
    if(route.request().method()!=='POST')return route.continue();
    keys.push(route.request().headers()['idempotency-key']);
    if(keys.length===1){const committed=await route.fetch();assert.equal(committed.status(),200);return route.abort('failed');}
    return route.continue();
  });
  await fill(hostPanel,'fixture-host-consent');
  await action(hostPanel,'Confirm synthetic schedule').click();
  await action(hostPanel,'Retry same service command').click();
  await status(hostPanel,'Schedule confirmed');
  assert.equal(keys.length,2);assert.equal(keys[0],keys[1]);
  const early={rating:5,note:'Fixture honest synthetic note'};
  assert.equal((await api(booking+'/review',host,early,'early-review')).status,409);
  assert.equal((await api(booking+'/repeat',host,{date,expectedRevision:0},'early-repeat')).status,409);
  await hostPage.unroute('**'+booking);
  assert.equal((await api(booking,host,{type:'complete',expectedRevision:0,evidenceReference:'fixture-too-early'},'complete-too-early')).status,409);
  assert.equal((await api(booking,host,{type:'prepare',expectedRevision:0,evidenceReference:'fixture-wrong-role'},'wrong-prep-role')).status,403);
  await action(cookPanel,'Refresh service status').click();
  await status(cookPanel,'Schedule confirmed');
  await fill(cookPanel,'fixture-prep-check');
  await action(cookPanel,'Start preparation').click();
  await status(cookPanel,'Preparation started');
  assert.equal((await api(booking,cook,{type:'handoff',expectedRevision:0,evidenceReference:'fixture-stale-handoff'},'stale-handoff')).status,409);
  await fill(cookPanel,'fixture-handoff-check');
  await action(cookPanel,'Record handoff').click();
  await status(cookPanel,'Handoff recorded');
  assert.equal((await api(booking,host,{type:'cancel',expectedRevision:2,evidenceReference:'fixture-late-cancel'},'late-cancel')).status,409);
  await action(hostPanel,'Refresh service status').click();
  await status(hostPanel,'Handoff recorded');
  await fill(hostPanel,'fixture-receipt-check');
  await action(hostPanel,'Confirm service completion').click();
  await status(hostPanel,'Service completed');
  await hostPanel.getByText(/Eligible to plan a new gathering/).waitFor();
  const snapshot=(await (await api(booking,host)).json()).service;
  assert.equal(snapshot.mode,'synthetic');
  assert.equal(snapshot.revision,3);
  assert.equal(snapshot.canPlanAgain,true);
  assert.equal(snapshot.requestId,request.id);
  assert.deepEqual(snapshot.milestones.map(x=>[x.status,x.actorRole]),[['schedule_confirmed','host'],['in_preparation','cook'],['handed_off','cook'],['completed','host']]);
  for(const forbidden of ['hostId','subject','cookBusinessId','payment','confirmedBooking'])assert.equal(JSON.stringify(snapshot).includes(forbidden),false);
  const hostFollow=hostPanel.getByRole('region',{name:'Synthetic follow-up'});
  await action(cookPanel,'Refresh service status').click();
  await status(cookPanel,'Service completed');
  const cookFollow=cookPanel.getByRole('region',{name:'Synthetic follow-up'});
  await cookFollow.waitFor();
  assert.equal(await cookFollow.getByRole('button',{name:'Send synthetic review for moderation'}).count(),0);
  assert.equal((await api(booking+'/review',cook,early,'cook-cannot-review')).status,403);
  await hostFollow.getByLabel('Synthetic rating').selectOption('4');
  await hostFollow.getByLabel('Synthetic review note').fill('Fixture moderated service rehearsal');
  await action(hostFollow,'Send synthetic review for moderation').click();
  await status(hostFollow,'Review held for moderation.');
  assert.deepEqual(await (await api(booking+'/review',cook)).json(),{ownStatus:null,published:null});
  assert.equal((await api(booking+'/review',host,early,'second-review-same-service')).status,409);
  assert.equal((await api(booking+'/review','fixture-applicant')).status,403);
  const moderation={decision:'approved',reference:'fixture-moderator-receipt',expectedRevision:0};
  assert.equal((await api(booking+'/moderate-review',host,moderation,'host-cannot-moderate')).status,403);
  assert.equal((await api(booking+'/moderate-review','fixture-service-review-operator',{...moderation,expectedRevision:4},'stale-moderation')).status,409);
  assert.equal((await api(booking+'/moderate-review','fixture-service-review-operator',moderation,'separate-moderation')).status,200);
  await action(cookFollow,'Refresh review status').click();
  await cookFollow.getByText('Synthetic review · 4/5 · Fixture moderated service rehearsal',{exact:true}).waitFor();
  assert.deepEqual(Object.keys((await (await api(booking+'/review',cook)).json()).published).sort(),['mode','note','rating']);

  assert.equal((await api(booking+'/repeat',host,{date,expectedRevision:3},'original-date')).status,400);
  const newDate=new Date(Date.parse(date+'T00:00:00Z')+2*86400000).toISOString().slice(0,10);
  assert.equal((await api(booking+'/repeat',cook,{date:newDate,expectedRevision:3},'cook-cannot-repeat')).status,403);
  const repeatKeys=[];
  await hostPage.route('**'+booking+'/repeat',async route=>{
    if(route.request().method()!=='POST')return route.continue();
    repeatKeys.push(route.request().headers()['idempotency-key']);
    if(repeatKeys.length===1){const committed=await route.fetch();assert.equal(committed.status(),201);return route.abort('failed');}
    return route.continue();
  });
  await hostFollow.getByLabel('New gathering date').fill(newDate);
  await action(hostFollow,'Create new gathering draft').click();
  await action(hostFollow,'Retry same gathering draft').click();
  await status(hostFollow,'New gathering draft ready in My requests.');
  assert.equal(repeatKeys.length,2);assert.equal(repeatKeys[0],repeatKeys[1]);
  await hostPage.unroute('**'+booking+'/repeat');
  const old=(await (await api('/requests/'+request.id,host)).json()).request;
  const results=(await (await api('/requests?scope=host',host)).json()).items;
  assert.equal(old.status,'accepted');
  assert.equal(old.acceptedQuoteRevision,1);
  assert.equal(results.length,2);
  const repeat=results.find(item=>item.id!==old.id);
  assert.equal(repeat.status,'draft');
  assert.equal(repeat.eventDate,newDate);
  assert.deepEqual((await (await api('/requests/'+repeat.id,host)).json()).request.quotes,[]);
  assert.equal((await (await api('/qualification/service/'+repeat.id,host)).json()).service,null);
  const cancellation=await accepted('cancel');
  assert.equal((await api(cancellation.booking,host,cancellation.details,'cancel-confirm')).status,200);
  const cancelled=await api(cancellation.booking,host,{type:'cancel',expectedRevision:0,evidenceReference:'fixture-cancelled'},'cancel-before-handoff');
  assert.equal(cancelled.status,200);
  assert.equal((await cancelled.json()).service.canPlanAgain,false);
  assert.equal((await api(cancellation.booking,cook,{type:'prepare',expectedRevision:1,evidenceReference:'fixture-reopen'},'prepare-cancelled')).status,409);
  console.log('Synthetic accepted quote, explicit confirmation, lost-response replay, role checks, service milestones, terminal states, independent review moderation, and separate new gathering draft passed.');
}finally{
  if(browser)await browser.close();
  await stop();
}
