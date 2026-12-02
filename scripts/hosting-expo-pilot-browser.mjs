// Synthetic browser qualification only. No hosted accounts, tokens or network access.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile,stat,mkdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

const host='va-dunu-ci-fixture.vercel.app';
const origin='https://'+host;
const wrongOrigin='https://va-dunu-ci-wrong.vercel.app';
const provider='https://anlqytozkwxhhyugffns.supabase.co';
const fixtureKey='sb_publishable_browser_fixture';
const token='fixture.synthetic.token';
if(!process.env.PLAYWRIGHT_MODULE)throw Error('Pinned Playwright module required.');
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
// Rebuild the actual Expo web export with the same preview build wrapper used by Vercel.
// The previous browser step has already qualified the default public export.
const result=spawnSync(process.execPath,['scripts/build-mobile-vercel.mjs'],{
  env:{...process.env,VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'integration/hosting-native-experience',VERCEL_URL:host,
    VITE_VA_DUNU_HOSTING_PILOT:'true',VITE_VA_DUNU_STAGING_AUTH_URL:provider,VITE_VA_DUNU_STAGING_PUBLISHABLE_KEY:fixtureKey},
  stdio:'inherit'
});
assert.equal(result.status,0,'Fixture Expo export failed');
const root=resolve('apps/mobile/dist');
const dir=resolve('qualification-screenshots');await mkdir(dir,{recursive:true});
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.jpeg':'image/jpeg','.jpg':'image/jpeg','.webp':'image/webp','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.svg':'image/svg+xml','.ico':'image/x-icon'};
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
  let providerCalls=0,logoutCalls=0,admissionCalls=0,denied=true;
  const unexpected=[];
  const json=(route,status,payload,headers={})=>route.fulfill({status,contentType:'application/json',headers:{'cache-control':'no-store',...headers},body:JSON.stringify(payload)});
  await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    // Never allow a browser request to escape this isolated fixture.
    if(url.origin===provider){
      const cors={'access-control-allow-origin':origin,'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'apikey, content-type, authorization, accept'};
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
      if(req.method()==='POST'&&url.pathname==='/auth/v1/token'&&url.searchParams.get('grant_type')==='password'){
        providerCalls++;
        if(req.headers().apikey!==fixtureKey||req.postDataJSON()?.email!=='fixture@example.invalid'||req.postDataJSON()?.password!=='fixture-password')return json(route,400,{},cors);
        return json(route,200,{access_token:token,token_type:'bearer',expires_in:600,refresh_token:'fixture-never-retained'},cors);
      }
      if(req.method()==='POST'&&url.pathname==='/auth/v1/logout'&&req.headers().authorization==='Bearer '+token){logoutCalls++;return route.fulfill({status:204,headers:cors});}
    }else if(url.origin===origin||url.origin===wrongOrigin){
      if(url.pathname==='/api/hosting/v1/requests'&&req.method()==='GET'&&url.origin===origin){
        admissionCalls++;
        if(req.headers().authorization!=='Bearer '+token||!['host','cook'].includes(url.searchParams.get('scope')))return json(route,401,{});
        return denied?json(route,403,{error:'Request unavailable.'}):json(route,200,{items:[],nextCursor:null});
      }
      if(req.method()==='GET'&&url.pathname.startsWith('/mobile')){
        try{
          const path=decodeURIComponent(url.pathname).replace(/^\/mobile(?=\/|$)/,'')||'/';
          let file=resolve(root,'.'+path);
          if(file!==root&&!file.startsWith(root+sep))return route.fulfill({status:403,body:''});
          try{if((await stat(file)).isDirectory())file=resolve(file,'index.html');await stat(file);}
          catch{if(!extname(path))file=resolve(root,'index.html');else return route.fulfill({status:404,body:''});}
          return route.fulfill({status:200,contentType:mime[extname(file)]??'application/octet-stream',body:await readFile(file)});
        }catch{return route.fulfill({status:404,body:''});}
      }
      if(url.pathname==='/favicon.ico')return route.fulfill({status:404,body:''});
    }
    unexpected.push(url.origin+url.pathname);return route.abort();
  });
  const page=await context.newPage();page.setDefaultTimeout(30000);
  const button=name=>page.getByRole('button',{name,exact:true});
  const text=value=>page.getByText(value,{exact:true});
  const visible=locator=>locator.waitFor({state:'visible'});
  const waitForCount=async(get,n)=>{for(let i=0;i<80&&get()<n;i++)await delay(100);assert.equal(get(),n);};
  async function signIn(){
    await page.getByLabel('Email',{exact:true}).fill('fixture@example.invalid');
    await page.getByLabel('Password',{exact:true}).fill('fixture-password');
    await button('Sign in').click();
  }
  await page.goto(origin+'/mobile/partners',{waitUntil:'domcontentloaded'});
  await visible(text('Hosting pilot'));
  await signIn();
  await visible(text('Sign-in unavailable'));
  await waitForCount(()=>logoutCalls,1);
  assert.equal(await button('Find eligible cooks').count(),0);
  assert.equal(await page.getByLabel('Password',{exact:true}).inputValue(),'');
  denied=false;
  await signIn();
  await visible(button('Find eligible cooks'));
  assert.equal(providerCalls,2);assert.equal(admissionCalls,2);
  await page.screenshot({path:resolve(dir,'08-expo-pilot-admitted.png'),animations:'disabled',fullPage:true});
  // An access refusal after admission must unmount all private workspace content.
  denied=true;
  await button('Refresh list').click();
  await visible(text('Sign-in unavailable'));
  assert.equal(await button('Find eligible cooks').count(),0);
  await waitForCount(()=>logoutCalls,2);
  denied=false;
  await page.goto(origin+'/mobile/chef-studio',{waitUntil:'domcontentloaded'});
  await visible(text('Chef Studio pilot'));
  await signIn();
  await visible(text('Enquiry inbox'));
  await button('Sign out').click();
  await visible(button('Sign in'));
  await waitForCount(()=>logoutCalls,3);
  assert.equal(await text('Enquiry inbox').count(),0);
  assert.equal(providerCalls,3);
  // Same bundle on a different host must never expose the pilot.
  await page.goto(wrongOrigin+'/mobile/partners',{waitUntil:'domcontentloaded'});
  await visible(text('Good food. Great company.'));
  assert.equal(await button('Sign in').count(),0);
  assert.equal(providerCalls,3);
  assert.deepEqual(unexpected,[],'Unexpected browser network target');
  console.log('Synthetic Expo preview sign-in, independent invitation refusal, admitted workspace, access invalidation, logout and exact-origin refusal passed.');
}finally{await browser.close();}
