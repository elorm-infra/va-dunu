import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const origin = 'http://127.0.0.1:4178';
const requests = origin + '/api/hosting/v1/requests';
const app = origin + '/qualification/hosting/';
const start = async (allow) => {
  const child = spawn(process.execPath, ['scripts/hosting-ui.mjs'], {
    stdio: 'inherit', env: { ...process.env, VA_DUNU_PLANNING_MENU_QUALIFICATION: allow ? 'true' : 'false' }
  });
  for (let i = 0; i < 60 && child.exitCode === null; i++) {
    try { if ((await fetch(app)).ok) return child; } catch {}
    await delay(250);
  }
  child.kill(); throw Error('Synthetic workspace unavailable.');
};
const stop = async child => { if (child?.exitCode === null) { const end = once(child, 'exit'); child.kill(); await end; } };
const api = (role, path, body, key='planning-test') => fetch(requests + path, {
  method: body ? 'POST' : 'GET',
  headers: { authorization: 'Bearer fixture-' + role, ...(body ? { 'content-type':'application/json','idempotency-key':key } : {}) },
  ...(body ? {body:JSON.stringify(body)} : {})
});
const seed={cookId:'qualification-business',city:'Washington DC',guests:18,eventDate:'2027-02-13',service:'dropoff',menuId:'HP-02'};
let server, browser;
try {
  server = await start(false);
  const refused=await api('host','',seed);
  assert.equal(refused.status,400);
  assert.match(await refused.text(), /not enabled/);
  await stop(server);
  server = await start(true);
  assert.equal((await api('host','',{...seed,menuId:'unlisted'})).status,400);
  browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
    ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox','--disable-dev-shm-usage'] }
    : { channel:'chrome', headless:true });
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  const host=await context.newPage(),cook=await context.newPage();
  for(const page of [host,cook]){page.setDefaultTimeout(10000);await page.goto(app);}
  const button=(page,name)=>page.getByRole('button',{name,exact:typeof name==='string'});
  await button(host,'Review example gathering plan').click();
  await host.getByText('Your gathering plan is ready to review. Creating a draft does not send it to a cook.',{exact:true}).waitFor();
  assert.equal(await host.getByLabel('City',{exact:true}).inputValue(),'Washington DC');
  assert.equal(await host.getByLabel('Guests',{exact:true}).inputValue(),'18');
  assert.equal(await host.getByLabel('Event date',{exact:true}).inputValue(),'2027-02-13');
  assert.equal(await host.getByLabel('Menu preference',{exact:true}).inputValue(),'HP-02');
  assert.equal((await (await api('host','?scope=host')).json()).items.length,0);
  await host.getByLabel('Guests',{exact:true}).fill('22');
  await host.getByLabel('Menu preference',{exact:true}).selectOption('HP-03');
  await button(host,'Find eligible cooks').click();
  await button(host,/Sample — Accra Table Kitchen/).click();
  await button(host,/^Create draft with/).click();
  await host.getByText('Status: draft',{exact:true}).waitFor();
  const created=(await (await api('host','?scope=host')).json()).items[0];
  assert.equal(created.guests,22);
  assert.equal(created.eventDate,'2027-02-13');
  assert.equal((await api('cook','/'+created.id)).status,403);
  await button(host,'Send request to cook').click();
  await host.getByText('Status: submitted',{exact:true}).waitFor();
  await button(cook,'Cook account').click();
  await button(cook,'Refresh enquiries').click();
  await button(cook,/Washington DC · 22 guests/).click();
  await cook.getByText(/Requested menu: Banku and Tilapia Table/).waitFor();
  assert.equal((await (await api('cook','/'+created.id)).json()).request.menuId,'HP-03');
  assert.equal((await api('applicant','/'+created.id)).status,403);
  await cook.getByLabel('What is included',{exact:true}).fill('Synthetic Banku and Tilapia Table');
  await cook.getByLabel('Cancellation terms',{exact:true}).fill('Synthetic rehearsal only');
  await button(cook,'Send quote').click();
  await cook.getByText('Quote 1',{exact:true}).waitFor();
  await button(host,'Refresh open request').click();
  await button(host,/Accept quote/).click();
  await host.getByText('Status: Quote accepted — not booked or paid',{exact:true}).waitFor();
  const accepted=(await (await api('host','/'+created.id)).json()).request;
  assert.equal(accepted.menuId,'HP-03');
  assert.equal(accepted.acceptedQuoteRevision,1);
  assert.equal('payment' in accepted||'booking' in accepted,false);
  console.log('Protected handoff rehearsal: explicit review, editable details, private draft, cook view after send, and menu survives the accepted quote.');
} finally { await browser?.close();await stop(server); }
