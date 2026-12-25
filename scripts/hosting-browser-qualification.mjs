import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, mkdir, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

if(!process.env.PLAYWRIGHT_MODULE)throw new Error('Set PLAYWRIGHT_MODULE to the pinned Playwright module path.');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const children=[];
function start(command,args,options={}){
  const child=spawn(command,args,{stdio:'inherit',...options});
  children.push(child);return child;
}
async function ready(url,child,seconds=120){
  for(let i=0;i<seconds*4;i++){
    if(child.exitCode!==null)throw new Error('Qualification process exited: '+child.exitCode);
    try{if((await fetch(url,{signal:AbortSignal.timeout(2000)})).ok)return;}catch{}
    await delay(250);
  }
  throw new Error('Timed out waiting for '+url);
}
const dir=resolve('qualification-screenshots');await mkdir(dir,{recursive:true});
const fixture='http://127.0.0.1:4178',expo='http://127.0.0.1:8081';
const fixtureChild=start(process.execPath,['scripts/hosting-ui.mjs'],{env:{...process.env,VA_DUNU_NATIVE_QUALIFICATION:'true'}});
let browser,staticServer;
const visible=async locator=>locator.waitFor({state:'visible',timeout:30000});
const click=async(page,name)=>page.getByRole('button',{name,exact:typeof name==='string'}).click();
async function shot(page,name){await page.screenshot({path:resolve(dir,name+'.png'),animations:'disabled',fullPage:true});}
try{
  await ready(fixture+'/qualification/hosting/',fixtureChild);
  const expoChild=start(process.execPath,['node_modules/expo/bin/cli','start','--web','--localhost','--port','8081'],{
    cwd:'apps/mobile',env:{...process.env,CI:'1',EXPO_NO_BROWSER:'1',EXPO_PUBLIC_HOSTING_QUALIFICATION:'true',EXPO_WEB_BASE_URL:''}
  });
  await ready(expo+'/hosting-qualification',expoChild,180);
  browser=await chromium.launch({channel:'chrome',headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,reducedMotion:'reduce'});
  const native=await context.newPage(),web=await context.newPage();
  native.setDefaultTimeout(30000);web.setDefaultTimeout(30000);
  await native.goto(expo+'/hosting-qualification',{waitUntil:'domcontentloaded',timeout:180000});
  await visible(native.getByText('LOCAL SYNTHETIC ACCOUNTS',{exact:true}));
  await native.getByLabel('Event date',{exact:true}).fill('2027-02-15');
  await click(native,'Find eligible cooks');
  await click(native,/Sample — Accra Table Kitchen/);
  await shot(native,'01-native-discovery');
  // Real server commits the draft; intentionally drop only its response to exercise same-key retry.
  const keys=[];
  let dropped=false;
  await native.route('**/api/hosting/v1/requests',async route=>{
    if(route.request().method()!=='POST')return route.continue();
    keys.push(route.request().headers()['idempotency-key']);
    if(!dropped){dropped=true;const response=await route.fetch();assert.equal(response.status(),201);await route.abort('failed');}
    else await route.continue();
  });
  await click(native,'Create draft');
  await visible(native.getByText('Outcome uncertain',{exact:true}));
  assert.equal(await native.getByRole('button',{name:'Cook account',exact:true}).isDisabled(),true);
  await click(native,'Retry same action');
  await visible(native.getByRole('button',{name:'Send enquiry',exact:true}));
  assert.equal(keys.length,2);assert.ok(keys[0]);assert.equal(keys[0],keys[1]);
  await native.unroute('**/api/hosting/v1/requests');
  await click(native,'Send enquiry');
  await visible(native.getByText('Awaiting a quote',{exact:true}).first());
  await shot(native,'02-native-submitted');

  // Cross-client journey: the web cook discovers and quotes the native host's request.
  await web.goto(fixture+'/qualification/hosting/',{waitUntil:'domcontentloaded'});
  await click(web,'New professional');
  await web.getByLabel('Business / kitchen name',{exact:true}).fill('Synthetic Yam Kitchen');
  await web.getByLabel('Culinary specialty',{exact:true}).fill('Synthetic small gatherings');
  await web.getByRole('checkbox',{name:/I understand that identity/}).check();
  await click(web,'Submit for review');
  await visible(web.getByRole('heading',{name:'Submitted for review'}));
  await click(web,'Edit application');
  const applicantName=web.getByLabel('Business / kitchen name',{exact:true});
  assert.equal(await applicantName.inputValue(),'Synthetic Yam Kitchen');
  await applicantName.fill('Synthetic Yam Kitchen Revised');
  await click(web,'Save changes for review');
  await visible(web.getByText('Synthetic Yam Kitchen Revised',{exact:true}));
  await click(web,'Refresh application status');
  await visible(web.getByText('Synthetic Yam Kitchen Revised',{exact:true}));
  await click(web,'Cook account');await click(web,'Refresh enquiries');
  await click(web,/Washington DC · 24 guests/);
  await web.getByLabel('Food and service (USD)',{exact:true}).fill('450.00');
  await web.getByLabel('What is included',{exact:true}).fill('Jollof, grilled chicken and vegetables');
  await web.getByLabel('Cancellation terms',{exact:true}).fill('Refund before agreed cutoff');
  await click(web,'Send quote');
  await visible(web.getByText('Status: Quote received',{exact:true}));
  await shot(web,'03-web-cook-quote');

  await click(native,'Refresh request');
  const oldAccept=native.getByRole('button',{name:'Accept quote · $522.00',exact:true});
  await visible(oldAccept);
  await shot(native,'04-native-quote');
  await oldAccept.scrollIntoViewIfNeeded();
  await shot(native,'04b-native-quote-action');

  // Second native session represents the cook. Revise the web quote while the host
  // still has the previous quote open; the host must not accept stale terms.
  const nativeCook=await context.newPage();
  nativeCook.setDefaultTimeout(30000);
  await nativeCook.goto(expo+'/hosting-qualification',{waitUntil:'domcontentloaded'});
  await visible(nativeCook.getByText('LOCAL SYNTHETIC ACCOUNTS',{exact:true}));
  await click(nativeCook,'Cook account');await click(nativeCook,'Refresh list');
  await click(nativeCook,/Quote received.*Washington DC/);
  await nativeCook.getByLabel('Food and service (USD)',{exact:true}).fill('500.00');
  await nativeCook.getByLabel('Inclusions',{exact:true}).fill('Revised menu: Jollof, grilled chicken and vegetables');
  await nativeCook.getByLabel('Cancellation terms',{exact:true}).fill('Refund before agreed cutoff');
  await click(nativeCook,'Send quote');
  await visible(nativeCook.getByText('Quote 2',{exact:true}));
  await shot(nativeCook,'04c-native-cook-revision');
  await oldAccept.click();
  await visible(native.getByText('Request changed',{exact:true}));
  assert.equal(await oldAccept.isDisabled(),true);
  await shot(native,'04d-native-stale-quote');
  await click(native,'Refresh request');
  const revisedAccept=native.getByRole('button',{name:'Accept quote · $580.00',exact:true});
  await visible(revisedAccept);
  await revisedAccept.scrollIntoViewIfNeeded();
  await shot(native,'04e-native-revised-quote');
  await revisedAccept.click();
  await visible(native.getByText('Quote accepted — not booked or paid',{exact:true}).first());
  await shot(native,'05-native-accepted');
  const darkContext=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,colorScheme:'dark',reducedMotion:'reduce'});
  try{
    const dark=await darkContext.newPage();
    await dark.goto(expo+'/hosting-qualification',{waitUntil:'domcontentloaded'});
    await visible(dark.getByText('LOCAL SYNTHETIC ACCOUNTS',{exact:true}));
    assert.equal(await dark.evaluate(()=>matchMedia('(prefers-color-scheme: dark)').matches),true);
    await click(dark,'Refresh list');
    await click(dark,/Quote accepted — not booked or paid.*Washington DC/);
    const title=dark.getByText('Quote 2',{exact:true});
    await visible(title);
    const color=await title.evaluate(element=>getComputedStyle(element).color);
    await shot(dark,'05b-native-accepted-dark');
    assert.equal(color,'rgb(244, 244, 238)','Dark palette foreground must be rendered on quote heading');
  }finally{await darkContext.close();}
  await click(native,'Cook account');await click(native,'Refresh list');
  await click(native,/Quote accepted — not booked or paid.*Washington DC/);
  await visible(native.getByText('Quote accepted — not booked or paid',{exact:true}).first());
  await shot(native,'06-native-cook-inbox');
  const list=await fetch(fixture+'/api/hosting/v1/requests?scope=host',{headers:{Authorization:'Bearer fixture-host'}}).then(r=>r.json());
  assert.equal(list.items.length,1);assert.equal(list.items[0].status,'accepted');
  const detail=await fetch(fixture+'/api/hosting/v1/requests/'+list.items[0].id,{headers:{Authorization:'Bearer fixture-host'}}).then(r=>r.json());
  assert.equal(detail.request.acceptedQuoteRevision,2);assert.equal(detail.request.quotes.length,2);assert.equal(detail.request.quotes[1].totalCents,58000);

  // Serve the actual assembled production export with a bounded mobile SPA fallback.
  const root=resolve('dist');
  const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.woff2':'font/woff2','.ttf':'font/ttf','.svg':'image/svg+xml'};
  staticServer=createServer(async(req,res)=>{
    try{
      const path=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname).replace(/^\/va-dunu(?=\/|$)/,'');
      let file=resolve(root,'.'+path);
      if(file!==root&&!file.startsWith(root+sep)){res.writeHead(403);res.end();return;}
      try{if((await stat(file)).isDirectory())file=resolve(file,'index.html');await stat(file);}
      catch{if(path.startsWith('/mobile/')&&!extname(path))file=resolve(root,'mobile/index.html');else throw new Error('not found');}
      res.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream'});res.end(await readFile(file));
    }catch{res.writeHead(404);res.end();}
  });
  await new Promise((ok,fail)=>{staticServer.once('error',fail);staticServer.listen(4179,'127.0.0.1',ok);});
  const prod=await context.newPage();let fixtureCalls=0;
  prod.on('request',r=>{if(r.url().includes('/api/hosting/v1/'))fixtureCalls++;});
  await prod.goto('http://127.0.0.1:4179/va-dunu/mobile/hosting-qualification',{waitUntil:'domcontentloaded'});
  await visible(prod.getByText('Screen not found',{exact:true}));
  assert.equal(await prod.getByRole('button',{name:'Host account',exact:true}).count(),0);
  assert.equal(fixtureCalls,0);
  await shot(prod,'07-production-gate');
  await prod.goto('http://127.0.0.1:4179/va-dunu/mobile/design-reference',{waitUntil:'domcontentloaded'});
  await visible(prod.getByText('Screen not found',{exact:true}));
  assert.equal(fixtureCalls,0);
  // Actual assembled public export must not render either invitation-only shell.
  await prod.goto('http://127.0.0.1:4179/va-dunu/mobile/partners',{waitUntil:'domcontentloaded'});
  await visible(prod.getByText('Good food. Great company.',{exact:true}));
  assert.equal(await prod.getByRole('button',{name:'Sign in',exact:true}).count(),0);
  await prod.goto('http://127.0.0.1:4179/va-dunu/mobile/chef-studio',{waitUntil:'domcontentloaded'});
  await visible(prod.getByText('Professional access is not open yet',{exact:true}));
  assert.equal(await prod.getByRole('button',{name:'Sign in',exact:true}).count(),0);
  assert.equal(fixtureCalls,0);
  console.log('Browser-driven cross-client journey, native quote revision, stale quote refusal, dark mode, lost-response retry, and production gate passed.');
}finally{
  if(browser)await browser.close();
  if(staticServer)await new Promise(ok=>staticServer.close(ok));
  for(const child of children)if(child.exitCode===null)child.kill('SIGTERM');
  await delay(300);for(const child of children)if(child.exitCode===null)child.kill('SIGKILL');
}
