import {pathToFileURL} from 'node:url';
import {scope,requireValue} from './config.mjs';

// Never enable Playwright tracing, HAR, screenshots, video, storage-state export,
// console forwarding or request logging in this real-credential suite.
export async function qualifyHosted({origin,identities,tokens,run,oidc,revokeCook,evidence}){
  const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
  const browser=await chromium.launch({headless:true,env:Object.fromEntries(['PATH','HOME','TMPDIR','DISPLAY'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]))});
  const contexts=[];
  async function api(role,path,method='GET',body){
    const response=await fetch(origin+'/api/hosting/v1/'+path,{method,redirect:'error',signal:AbortSignal.timeout(20000),headers:{
      'x-vercel-trusted-oidc-idp-token':await oidc(),...(role?{authorization:'Bearer '+tokens[role]}:{}),
      ...(body?{'content-type':'application/json','idempotency-key':'vdq-'+run+'-'+crypto.randomUUID()}: {})
    },...(body?{body:JSON.stringify(body)}:{})});
    requireValue(response.headers.get('content-type')?.includes('application/json'),'API_NOT_JSON');
    return {status:response.status,body:await response.json()};
  }
  async function pageFor(role,path){
    const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});contexts.push(context);
    // Supply OIDC ONLY to the attested preview, never Supabase or redirects.
    await context.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.origin===origin){
        const response=await route.fetch({maxRedirects:0,headers:{...request.headers(),'x-vercel-trusted-oidc-idp-token':await oidc()}});
        return route.fulfill({response});
      }
      if(url.origin===scope.auth&&url.pathname.startsWith('/auth/v1/'))return route.continue();
      return route.abort();
    });
    const page=await context.newPage();page.setDefaultTimeout(20000);
    await page.goto(origin+path,{waitUntil:'domcontentloaded'});
    await page.getByLabel('Email',{exact:true}).fill(identities[role].email);
    await page.getByLabel('Password',{exact:true}).fill(identities[role].password);
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    return page;
  }
  const click=(page,name)=>page.getByRole('button',{name,exact:typeof name==='string'}).click();
  const visible=(page,text)=>page.getByText(text,{exact:true}).waitFor({state:'visible'});
  const expect=async(role,path,status,method,body)=>{const r=await api(role,path,method,body);requireValue(r.status===status,'API_EXPECTED_'+status+'_GOT_'+r.status);return r.body;};
  try{
    for(const path of ['requests?scope=host','directory?city=Washington+DC&guests=24&service=dropoff','professional/application'])await expect(null,path,401);
    await expect('host','requests?scope=host',200);await expect('cook','requests?scope=cook',200);
    await expect('outsider','requests?scope=host',403);
    evidence('protected-routes-and-admission');
    const outsider=await pageFor('outsider','/mobile/partners');
    await visible(outsider,'Sign-in unavailable');
    requireValue(await outsider.getByLabel('Password',{exact:true}).inputValue()==='','PASSWORD_NOT_CLEARED');
    const applicant=await pageFor('applicant','/mobile/chef-studio');
    await visible(applicant,'Enquiry inbox');
    const application=await expect('applicant','professional/application',201,'POST',{displayName:'Qualification Applicant '+run,city:'Washington DC',capacity:40,livefire:false,specialty:'Synthetic test menu',acknowledgesReview:true});
    requireValue(application.application.status==='submitted','APPLICANT_SELF_PUBLISHED');
    await expect('applicant','professional/application',400,'POST',{displayName:'Qualification Applicant '+run,city:'Washington DC',capacity:40,livefire:false,specialty:'Synthetic',acknowledgesReview:true,status:'published'});
    evidence('applicant-and-outsider');
    const host=await pageFor('host','/mobile/partners');
    const cook=await pageFor('cook','/mobile/chef-studio');
    await host.getByLabel('Event date',{exact:true}).fill(new Date(Date.now()+7*86400000).toISOString().slice(0,10));
    await click(host,'Find eligible cooks');await click(host,new RegExp('Qualification Kitchen '+run));
    await click(host,'Create draft');await click(host,'Send enquiry');await visible(host,'Awaiting a quote');
    const list=await expect('host','requests?scope=host',200);
    requireValue(list.items.length===1,'RUN_REQUEST_COUNT');const id=list.items[0].id;
    await expect('applicant','requests/'+id,403);await expect('outsider','requests/'+id,403);
    await expect('applicant','requests/'+id+'/actions',403,'POST',{expectedVersion:1,action:{type:'decline'}});
    await click(cook,'Refresh list');await click(cook,/Washington DC · 24 guests/);
    async function quote(amount,label){
      await cook.getByLabel('Food and service (USD)',{exact:true}).fill(amount);
      await cook.getByLabel('Inclusions',{exact:true}).fill(label);
      await cook.getByLabel('Cancellation terms',{exact:true}).fill('Synthetic qualification only');
      await click(cook,'Send quote');
    }
    await quote('450.00','Qualification menu');await visible(cook,'Quote 1');
    await click(host,'Refresh request');
    await host.getByRole('button',{name:'Accept quote · $450.00',exact:true}).waitFor();
    await quote('500.00','Qualification revised menu');await visible(cook,'Quote 2');
    await click(host,'Accept quote · $450.00');await visible(host,'Request changed');
    await click(host,'Refresh request');await click(host,'Accept quote · $500.00');
    await visible(host,'Quote accepted — not booked or paid');
    await click(cook,'Refresh request');await visible(cook,'Quote accepted — not booked or paid');
    const accepted=(await expect('host','requests/'+id,200)).request;
    requireValue(accepted.status==='accepted'&&accepted.acceptedQuoteRevision===2&&!('payment' in accepted)&&!('booking' in accepted),'ACCEPTANCE_INVALID');
    requireValue(accepted.quotes.every(q=>q.feesCents===0&&q.taxCents===0),'NON_SYNTHETIC_PRICING');
    evidence('browser-marketplace-quote-revision-and-acceptance');
    await revokeCook();await expect('cook','requests/'+id,403);
    const revoked=await expect('cook','requests?scope=cook',200);requireValue(revoked.items.length===0,'REVOKED_INBOX_VISIBLE');
    await click(cook,'Refresh request');await visible(cook,'Sign-in unavailable');
    await expect('host','requests/'+id,200);await expect('applicant','requests/'+id,403);
    await click(host,'Sign out');await host.getByRole('button',{name:'Sign in',exact:true}).waitFor();
    evidence('isolation-membership-revocation-and-logout');
  }finally{for(const context of contexts)await context.close();await browser.close();}
}
