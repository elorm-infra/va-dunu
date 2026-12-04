// Explicit synthetic fixture only. The app uses a disposable loopback SQLite DB.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
if(!process.env.PLAYWRIGHT_MODULE)throw Error('Pinned Playwright module required.');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const origin='http://127.0.0.1:4178';
const app='/qualification/hosting/';
const amendment='/api/hosting/v1/professional/amendment';
const review='/api/hosting/v1/qualification/profile-amendment-review';
const owner='fixture-cook', operator='fixture-amendment-operator', host='fixture-host';
const request=(path,actor,body)=>fetch(origin+path,{method:body?'POST':'GET',headers:{...(actor?{Authorization:'Bearer '+actor}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
const checks={business:true,foodSafety:true,insurance:true,serviceArea:true};
async function start(enabled){
  const child=spawn(process.execPath,['scripts/hosting-ui.mjs'],{stdio:'inherit',env:{...process.env,VA_DUNU_PROFILE_AMENDMENT_QUALIFICATION:enabled?'true':'false'}});
  for(let i=0;i<60&&child.exitCode===null;i++){
    try{if((await fetch(origin+app)).ok)return child;}catch{}
    await delay(250);
  }
  child.kill();throw Error('Qualification fixture did not start.');
}
async function stop(child){
  if(child.exitCode===null){const exit=once(child,'exit');child.kill('SIGTERM');await exit;}
}
let fixture,browser;
try {
  fixture=await start(false);
  assert.equal((await request(amendment,owner)).status,404,'default must not register the amendment route');
  assert.equal((await request(review,operator,{type:'publish'})).status,404);
  await stop(fixture);
  fixture=await start(true);
  assert.equal((await request(amendment,null)).status,401);
  for (const actor of [host,'fixture-outsider',operator]) {
    assert.equal((await request(amendment,actor)).status,403);
    assert.equal((await request(amendment,actor,{type:'withdraw',expectedRevision:0})).status,403);
  }
  assert.equal((await request(review,owner,{type:'approve',expectedRevision:0,reference:'refused',checks})).status,403);
  const registered=await request(amendment,owner);assert.equal(registered.headers.get('cache-control'),'no-store');
  const {listing}=await registered.json();assert.equal(listing.displayName,'Sample — Accra Table Kitchen');
  const directory=async({city='Washington DC',guests=24}={})=>(await (await request('/api/hosting/v1/directory?'+new URLSearchParams({city,guests:String(guests),service:'livefire'}),host)).json()).items;
  assert.deepEqual(await directory(),[listing]);
  const draftPath='/api/hosting/v1/requests';
  const draftResponse=await fetch(origin+draftPath,{method:'POST',headers:{Authorization:'Bearer '+host,'Content-Type':'application/json','Idempotency-Key':'held-amendment-draft'},body:JSON.stringify({cookId:listing.id,city:listing.city,guests:24,eventDate:'2027-02-15',service:'livefire'})});
  assert.equal(draftResponse.status,201);
  const {request:draft}=await draftResponse.json();

  browser=await chromium.launch(process.env.VA_DUNU_CHROMIUM?{executablePath:process.env.VA_DUNU_CHROMIUM,args:['--no-sandbox','--disable-dev-shm-usage']}:{channel:'chrome',headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  await page.goto(origin+app);
  const button=(name)=>page.getByRole('button',{name,exact:true});
  const heading=(name)=>page.getByRole('heading',{name,exact:true});
  async function submit(name) {
    await page.getByLabel('Business / kitchen name').fill(name);
    await page.getByLabel('Maximum guests').fill('125');
    await button('Send change for review').click();
    await heading('Change submitted for review').waitFor();
  }
  await button('Published cook profile').click();
  await page.getByRole('region',{name:'What hosts see'}).getByText(listing.displayName,{exact:true}).waitFor();
  await submit('Abandoned synthetic profile change');
  assert.deepEqual(await directory(),[listing]);
  const pending=await (await request(amendment,owner)).json();
  assert.deepEqual(Object.keys(pending).sort(),['amendment','listing','revision']);
  assert.deepEqual(Object.keys(pending.amendment).sort(),['proposed','status']);
  await button('Withdraw proposed change').click();
  await heading('Proposed change withdrawn').waitFor();
  assert.equal((await request(review,operator,{type:'approve',expectedRevision:1,reference:'stale-approval',checks})).status,409);
  assert.deepEqual(await directory(),[listing]);

  await submit('Reviewed synthetic profile change');
  assert.equal((await request(review,operator,{type:'publish',expectedRevision:3,reference:'premature'})).status,409);
  assert.equal((await request(review,operator,{type:'approve',expectedRevision:3,reference:'review-3',checks})).status,200);
  await button('Refresh change status').click();
  await heading('Change approved, not published').waitFor();
  assert.deepEqual(await directory(),[listing]);
  const competing=await Promise.all(['publish-a','publish-b'].map(reference=>request(review,operator,{type:'publish',expectedRevision:4,reference})));
  assert.deepEqual(competing.map(r=>r.status).sort(),[200,409]);
  await button('Refresh change status').click();
  await heading('Published profile updated').waitFor();
  const updated={...listing,displayName:'Reviewed synthetic profile change',capacity:125};
  assert.deepEqual(await directory({guests:120}),[updated]);
  await page.getByRole('region',{name:'What hosts see'}).getByText(updated.displayName,{exact:true}).waitFor();
  const prior=(await (await request(draftPath+'/'+draft.id,host)).json()).request;
  assert.deepEqual(prior,draft,'publishing a listing amendment must not edit prior enquiries');
  await button('Host account').click();
  assert.equal(await heading('Update a published cook profile').count(),0);
  console.log('Default-off route, role isolation, applicant submit/withdraw, approval without publication, duplicate publish refusal, current directory, and prior enquiry continuity passed.');
}finally{
  if(browser)await browser.close();
  if(fixture)await stop(fixture);
}
