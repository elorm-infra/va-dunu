import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import pg from 'postgres';
import { createServer as createVite } from 'vite';
import react from '@vitejs/plugin-react';
import { createDurableIdentityFixture } from '../qualification/shared-table/durableIdentity.mjs';

const require = createRequire(import.meta.url);
const html = await readFile(new URL('../qualification/shared-table/prepared-dish-rehearsal.html', import.meta.url));
const composer = process.env.VA_DUNU_PREPARED_BROWSER_COMPOSER === '1';
const readHtml = await readFile(new URL('../qualification/shared-table/guest-rehearsal.html', import.meta.url));
const appHtml = composer ? await readFile(new URL('../index.html', import.meta.url), 'utf8') : null;
const id = 'fixture-supper', slotId = composer ? 'side' : 'fixture-kelewele';
const stewId = composer ? 'stew' : 'fixture-stew';
const title = 'Sunday table for twelve';
const business = 'fixture-kitchen', host = { role:'host', subject:'fixture-host' }, cook = { role:'cook', subject:'fixture-cook' };
const hostActor = { role:'host', id:host.subject }, cookActor = { role:'cook', id:business };
const now = 1000;
const clock = time => {
  const [h,m] = time.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2,'0')} ${h < 12 ? 'AM' : 'PM'}`;
};
const opaque = () => randomBytes(32).toString('base64url');
const view = (view, status, ...actions) => ({ view, status, actions });
const menuOnly = view('Shared menu', 'Open the separate guest pass to contribute.');
const unassigned = view('Guest view', 'No prepared dish assigned to you.');

test(composer ? 'one published composer menu carries a guest request through acknowledged handoff'
  : 'three independent browser sessions see different actions and one truthful custody transition',
  { timeout:60_000 }, async t => {
  if (process.env.PGHOST !== '127.0.0.1' || process.env.PGDATABASE !== 'va_dunu_shared_table_fixture')
    throw new Error('Use a fresh disposable Shared Table Postgres database on loopback.');
  const sql = pg({ host:'127.0.0.1', port:Number(process.env.PGPORT || 5432),
    database:'va_dunu_shared_table_fixture', ssl:false });
  const vite = await createVite({
    configFile: false,
    base: '/',
    appType: 'custom',
    resolve: {
      alias: {
        '@va-dunu/core': fileURLToPath(new URL('../packages/core/src/index.ts', import.meta.url)),
      },
    },
    plugins: composer ? [react()] : [],
    define: { __VA_DUNU_PILOT_HOST__: JSON.stringify('') },
    server: { middlewareMode: true, hmr: false },
  });
  let browser, server;
  t.after(async () => {
    await browser?.close();
    if (server?.listening) await new Promise(resolve => server.close(resolve));
    await Promise.all([sql.end({ timeout:2 }), vite.close()]);
  });
  const { createSharedTable, editDish } = await vite.ssrLoadModule('/packages/core/src/gathering/sharedTable.ts');
  const { createHostingRequest, transitionHostingRequest } = await vite.ssrLoadModule('/packages/core/src/hosting/request.ts');
  const { bindPreparedRequest, confirmPreparedDish, progressPreparedDish, preparedDishView } =
    await vite.ssrLoadModule('/qualification/shared-table/preparedDishFixture.ts');
  const { projectHostMenu } = await vite.ssrLoadModule('/qualification/shared-table/hostMenuAttention.ts');
  await sql.unsafe(await readFile(new URL('../qualification/shared-table/durable-schema.sql', import.meta.url), 'utf8'));
  const menu = createSharedTable('Sunday supper', [
    { id:slotId, dish:'Kelewele', portions:6, recipeRef:null, bringBy:'18:10', hostOwned:false },
    { id:composer ? 'main' : 'fixture-jollof', dish:'Party Jollof', portions:12, recipeRef:'VD-009', bringBy:'18:30', hostOwned:true },
    { id:stewId, dish:'Red Red', portions:8, recipeRef:null, bringBy:'18:00', hostOwned:false },
    { id:'fixture-cake', dish:'Coconut cake', portions:12, recipeRef:null, bringBy:'17:50', hostOwned:false },
  ]);
  await sql`INSERT INTO shared_table_fixture.tables (id,owner_subject,menu) VALUES (${id},${host.subject},${sql.json(menu)})`;

  const hostProof = opaque(), cookProof = opaque();
  const identity = createDurableIdentityFixture(sql, proof => proof === hostProof ? host.subject : null,
    { publicationKey:randomBytes(32), preparedProgress });
  let guestPass, otherPass, readLink;
  async function admitGuests() {
    ({guestPass} = await identity.issuePass(id, hostProof, 'fixture-guest'));
    ({guestPass:otherPass} = await identity.issuePass(id, hostProof, 'fixture-other-guest'));
  }
  if (!composer) {
    await identity.publish(id, hostProof);
    await admitGuests();
    const { guestPass: stewPass } = await identity.issuePass(id, hostProof, 'fixture-stew-guest');
    const { session:stewSession } = await identity.redeem(id, stewPass);
    assert.equal((await identity.guestAction(id,stewSession,'stew-claim',
      { kind:'claim', slotId:stewId, revision:1, method:'cook' })).ok,true);
  }
  let request, offer, service, previousReceipt, reviewedQuote, reviewedHandoff, held = false, origin;
  const status = scope => {
    if (!service || service.offer.binding.preparedRequestId !== scope.preparedRequestId)
      return offer?.binding.preparedRequestId === scope.preparedRequestId ? 'quoted' : 'requested';
    return preparedDishView(service).status;
  };
  function preparedProgress(scope, revision) {
    const binding = service?.offer.binding;
    if (!binding || binding.tableId !== scope.tableId || binding.preparedRequestId !== scope.preparedRequestId
        || binding.slotId !== 'fixture-kelewele' || scope.slotId !== slotId
        || binding.member !== scope.member || binding.dishRevision !== revision) return undefined;
    const current = preparedDishView(service).status;
    return {schedule_confirmed:'cook-confirmed', in_preparation:'with-cook',
      handed_off:'awaiting-receipt', received:'received'}[current];
  }
  function guestView(current) {
    switch (current) {
      case 'quoted': return view('Your contribution', 'A cook offered. Waiting for the host to confirm.');
      case 'schedule_confirmed': return view('Your contribution', 'Covered. The host confirmed the cook.');
      case 'in_preparation': return view('Your contribution', 'The cook has your dish. Not received yet.');
      case 'handed_off': return view('Your contribution', 'Handed to the host. Waiting for acknowledgment.');
      case 'received': return view('Your contribution', 'Received at the table.');
      default: return view('Your contribution', 'Cook requested. Your dish isn’t covered yet.');
    }
  }
  function assignedView(role, current, dish) {
    const { portions, bringBy } = dish;
    const deadline = clock(bringBy);
    if (role === 'host') {
      switch (current) {
        case 'quoted': return { ...view('Host view', `Quote ready for ${portions} portions, due at ${deadline}.`, 'accept'), reviewedQuote };
        case 'schedule_confirmed': return view('Host view', 'Cook confirmed. Not received yet.');
        case 'in_preparation': return view('Host view', held
          ? 'The cook has the dish. Arrange for the named receiver to be present.' : 'The cook is preparing the dish. Not received yet.');
        case 'handed_off': return { ...view('Host view', 'Check the package before marking it received.', 'receive'), reviewedHandoff };
        case 'received': return view('Host view', `Received: ${portions} portions of kelewele.`);
        default: return view('Host view', 'Cook requested. No quote yet.');
      }
    }
    switch (current) {
      case 'quoted': return view('Cook view', 'Wait for the host to accept before cooking.');
      case 'schedule_confirmed': return view('Cook view', `Host confirmed ${portions} portions, due at ${deadline}.`, 'prepare');
      case 'in_preparation': return view('Cook view', held
        ? 'Hold the dish. The named receiver wasn’t there.' : 'You have the dish. Check the label and receiver.',
      'handoff', 'no-label', 'no-receiver');
      case 'handed_off': return view('Cook view', 'Handed to the host. Await acknowledgment.');
      case 'received': return view('Cook view', 'The host acknowledged receipt.');
      default: return view('Cook view', `The guest requested ${portions} portions of kelewele.`, 'quote');
    }
  }
  const workerOps = new Set(['quote','prepare','handoff','no-label','no-receiver']);
  server = createServer(async (req,res) => {
    const headers = { 'cache-control':'no-store', 'referrer-policy':'no-referrer' };
    const send = (code, result, extra={}) => res.writeHead(code,{ ...headers, 'content-type':'application/json', ...extra }).end(JSON.stringify(result));
    const htmlHeaders = { ...headers, 'content-type':'text/html; charset=utf-8' };
    if (req.method === 'GET' && req.url === (composer ? '/prepared' : '/'))
      return res.writeHead(200,htmlHeaders).end(html);
    if (composer && req.method === 'GET') {
      try {
        const path = new URL(req.url,origin).pathname;
        if (path === '/') return res.writeHead(200,htmlHeaders).end(readHtml);
        if (path === '/index.html') return res.writeHead(200,htmlHeaders)
          .end(await vite.transformIndexHtml('/index.html',appHtml,req.url));
        return vite.middlewares(req,res,() => send(404,{ok:false}));
      } catch { return send(500,{ok:false}); }
    }
    const menuRoutes = ['/publish-reviewed','/view','/redeem','/action'];
    if (req.method !== 'POST' || req.headers.origin !== origin ||
        (req.url !== '/dish-rehearsal' && !(composer && menuRoutes.includes(req.url))))
      return send(403,{ feedback:'Not available.' });
    const parts = []; let len = 0;
    try {
      for await (const part of req) {
        len += part.length;
        if (len > (composer && req.url === '/publish-reviewed' ? 8192 : 1024)) return send(413,{ feedback:'Request too large.' });
        parts.push(part);
      }
      const input = JSON.parse(Buffer.concat(parts).toString());
      const { op, value } = input;
      const cookie = name => (req.headers.cookie ?? '').split(';').map(s=>s.trim())
        .find(s=>s.startsWith(name+'='))?.slice(name.length+1);
      const role = cookie('rehearsal_host') === hostProof ? 'host' : cookie('rehearsal_cook') === cookProof ? 'cook' : null;
      const session = cookie('rehearsal_guest');
      if (composer && req.url === '/publish-reviewed') {
        const published = await identity.publishReviewedDraft(id,cookie('rehearsal_host'),input.intent,input.reviewed);
        return send(published.ok ? 200 : 403,published);
      }
      if (composer && req.url === '/view') {
        const menu = await identity.guestMenu(id,session);
        return send(200,menu.ok ? {...menu,writable:true} : await identity.publicMenu(input.readCode));
      }
      if (composer && req.url === '/redeem') {
        const issued = await identity.redeem(id,input.pass);
        return issued.ok ? send(200,{ok:true},{'set-cookie':`rehearsal_guest=${issued.session}; Path=/; HttpOnly; SameSite=Strict`})
          : send(403,{ok:false});
      }
      if (composer && req.url === '/action') {
        const {kind,slotId:target,revision,method} = input.command ?? {};
        if (kind !== 'claim' || !Number.isSafeInteger(revision) || revision < 1 ||
            !(target === slotId && method === 'request-prepared' || target === stewId && method === 'cook'))
          return send(400,{ok:false});
        const result = await identity.guestAction(id,session,input.intent,{kind,slotId:target,revision,method});
        return send(result.ok ? 200 : 409,result);
      }
      if (op === 'redeem') {
        const issued = await identity.redeem(id, value);
        return issued.ok ? send(200,{ ok:true },{ 'set-cookie':`rehearsal_guest=${issued.session}; Path=/; HttpOnly; SameSite=Strict` })
          : send(403,{ feedback:'Pass unavailable.' });
      }
      if (op === 'view') {
        if (role === 'host') {
          const answer = await identity.withHostPreparedMenu(id, hostProof, (table,scopes) => {
            const prepared = new Map([...scopes].map(([key,scope]) =>
              [key, {stage:status(scope), receiverMissing:held && key === slotId}]));
            const slot = table.slots.find(row => row.id === slotId);
            const detail = scopes.has(slotId) ? assignedView('host',status(scopes.get(slotId)),slot)
              : view('Host view','No current prepared dish.');
            const earlier = service && scopes.get(slotId)?.preparedRequestId !== service.offer.binding.preparedRequestId
              ? preparedDishView(service) : null;
            const receipt = earlier?.status === 'received' ? { dish:earlier.dish, portions:earlier.portions } : previousReceipt;
            if (earlier?.status === 'handed_off') {
              const notice = `Earlier handoff: ${earlier.portions} portions of ${earlier.dish} still need your acknowledgment.`;
              return { ...view('Host view',notice,'receive'), reviewedHandoff, previousReceipt:receipt,
                hostMenu:projectHostMenu(table,prepared) };
            }
            return { ...detail, previousReceipt:receipt, hostMenu:projectHostMenu(table,prepared) };
          });
          return send(200,answer.ok ? answer.decision : menuOnly);
        }
        if (role === 'cook') {
          const answer = await identity.withPreparedRequest(id, hostProof, slotId, (table,scope) => assignedView(role,status(scope),table.slots.find(row => row.id === slotId)));
          return send(200, answer.ok ? answer.decision : view('Cook view','No prepared dish yet.'));
        }
        const personal = await identity.withGuestPreparedRequest(id, session, slotId, (table, scope) => {
          const { portions, bringBy } = table.slots.find(row => row.id === slotId);
          return { ...guestView(status(scope)), currentDish:{portions,bringBy:clock(bringBy)} };
        });
        if (personal.ok) return send(200,personal.decision);
        const change = await identity.guestPreparedChange(id, session, slotId);
        if (change.ok) {
          const {before,after,revision} = change;
          return send(200,{ ...view('Your contribution',
            `The host changed this dish: ${before.portions} portions by ${clock(before.bringBy)} → ${after.portions} portions by ${clock(after.bringBy)}. No cook confirmed for the new plan.`,
          'reconfirm','release'), revision, currentDish:{portions:after.portions,bringBy:clock(after.bringBy)} });
        }
        const shared = await identity.guestMenu(id, session);
        const slot = shared.ok && shared.menu.slots.find(row => row.id === slotId);
        return send(200, !slot ? menuOnly : slot.coverage === 'open'
          ? { ...view('Your contribution','This dish is open.', 'request'), revision:slot.revision,
            currentDish:{portions:slot.portions,bringBy:clock(slot.bringBy)} } : unassigned);
      }
      if (['request','reconfirm','release'].includes(op) && !role) {
        if (!Number.isSafeInteger(value) || value < 1) return send(403,{ feedback:'Review the current dish first.' });
        const command = op === 'request' ? { kind:'claim', slotId, revision:value, method:'request-prepared' }
          : op === 'reconfirm' ? { kind:op, slotId, revision:value } : { kind:op, slotId, reviewedRevision:value };
        const answer = await identity.guestAction(id, session, opaque(), command);
        return send(answer.ok ? 200 : 403, {
          feedback:answer.ok ? (op === 'release' ? 'Released. The host can find another contribution.' : 'Request recorded.')
            : 'That action is no longer available. Check the current dish.',
        });
      }
      if ((workerOps.has(op) && role !== 'cook') || (['accept','receive'].includes(op) && role !== 'host') ||
          (!workerOps.has(op) && !['accept','receive'].includes(op))) return send(403,{ feedback:'Not your action.' });
      // Acquiring new services requires a current claim. Recording an actual
      // transfer does not, but still requires the verified host and a fresh
      // review reference to exactly the recorded handoff.
      if (op === 'receive') {
        const result = await identity.withHostPreparedMenu(id, cookie('rehearsal_host'), table => {
          if (service?.offer.binding.tableId !== id || preparedDishView(service).status !== 'handed_off')
            return 'Can’t do that at this stage.';
          if (!reviewedHandoff || value !== reviewedHandoff) return 'Review this handoff before acknowledging receipt.';
          service = progressPreparedDish(service,table,service.offer.binding,host,null,{
            type:'confirm-received', evidence:'fixture-receipt', handoffEvidence:service.handoff.evidence,
          },2,now+3);
          reviewedHandoff = undefined;
          return '';
        });
        return send(result.ok ? 200 : 409,{ feedback:result.ok ? result.decision : 'No matching handoff.' });
      }
      const result = await identity.withPreparedRequest(id, hostProof, slotId, (table,scope) => {
        // The published composer keeps its real slot ID. At the service test
        // boundary map only this fixed sample slot to the synthetic namespace;
        // keep the same durable request generation and don't relax its guard.
        const fixtureSlotId = 'fixture-kelewele';
        const serviceTable = composer ? { ...table,
          slots:table.slots.map(row => row.id === slotId ? {...row,id:fixtureSlotId} : row),
          contributions:table.contributions.map(row => row.slotId === slotId ? {...row,slotId:fixtureSlotId} : row),
          votes:table.votes.map(row => row.slotId === slotId ? {...row,slotId:fixtureSlotId} : row),
        } : table;
        const serviceScope = composer ? {...scope,slotId:fixtureSlotId} : scope;
        if (op === 'quote' && status(scope) === 'requested') {
          const binding = bindPreparedRequest(serviceTable,serviceScope);
          const requestId = scope.preparedRequestId + '-quote';
          const draft = createHostingRequest({ id:requestId, hostId:host.subject, cookId:business, city:'Fixture City',
            guests:12, eventDate:'2027-01-10', service:'dropoff' },hostActor);
          const submitted = transitionHostingRequest(draft,hostActor,{ type:'submit' },0,now);
          request = transitionHostingRequest(submitted, cookActor, { type:'quote', quote:{
            subtotalCents:3500, feesCents:0, taxCents:0, currency:'USD',
            inclusions:`Synthetic ${binding.dish}, ${binding.portions} portions, bring by ${binding.bringBy}`,
            cancellationTerms:'Rehearsal only', expiresAt:now+100,
          } }, 1, now);
          offer = { requestId, quoteRevision:1, binding };
          reviewedQuote = opaque();
        } else if (op === 'accept' && status(scope) === 'quoted') {
          if (service && preparedDishView(service).status === 'handed_off')
            return 'Acknowledge the previous handoff before accepting another quote.';
          if (value !== reviewedQuote) return 'Review the new quote before accepting.';
          const accepted = transitionHostingRequest(request, hostActor, { type:'accept', quoteRevision:1 }, 2, now);
          const earlier = service && preparedDishView(service);
          if (earlier?.status === 'received') previousReceipt = { dish:earlier.dish, portions:earlier.portions };
          service = confirmPreparedDish(offer,serviceTable,serviceScope,accepted,host,'fixture-confirm',now);
          request = accepted;
          reviewedQuote = undefined;
          held = false;
        } else if (op === 'prepare' && status(scope) === 'schedule_confirmed') {
          service = progressPreparedDish(service,serviceTable,serviceScope,cook,business,{ type:'prepare', evidence:'fixture-prep' },0,now+1);
        } else if (['handoff','no-label','no-receiver'].includes(op) && status(scope) === 'in_preparation') {
          try {
            service = progressPreparedDish(service,serviceTable,serviceScope,cook,business,{
              type:'offer-handoff', evidence:'fixture-handoff',
              packageLabel:op === 'no-label' ? null : { id:'fixture-label-kelewele', preparedRequestId:scope.preparedRequestId },
              verifiedPresentReceiver:op === 'no-receiver' ? null : host.subject,
            },1,now+2);
            reviewedHandoff = opaque();
            held = false;
          } catch (error) {
            if (op === 'no-label' && error.code === 'INVALID') return 'No handoff. Label the package first.';
            if (op === 'no-receiver' && error.code === 'TRANSITION') {
              held = true;
              return 'No handoff. Keep the dish with you.';
            }
            throw error;
          }
        } else return 'Can’t do that at this stage.';
        return '';
      });
      return send(result.ok ? 200 : 409,{ feedback:result.ok ? result.decision : 'No matching request.' });
    } catch (error) {
      if (!(error instanceof SyntaxError)) t.diagnostic(error.message);
      return send(409, { feedback:'The action didn’t complete.' });
    }
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  origin = 'http://127.0.0.1:' + server.address().port;
  const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
  browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
    ? { executablePath:process.env.VA_DUNU_CHROMIUM, args:['--no-sandbox','--disable-dev-shm-usage'] } : { channel:'chrome', headless:true });
  async function pageFor({ width = 390, proof, role, pass, path = composer ? '/prepared' : '/' }={}) {
    const context = await browser.newContext({ viewport:{ width,height:820 }, serviceWorkers:'block' });
    await context.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
    if (role) await context.addCookies([{name:'rehearsal_'+role,value:proof,url:origin,httpOnly:true,sameSite:'Strict'}]);
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    await page.goto(origin + path + (pass ? '#'+pass : ''));
    return page;
  }
  const click = (page, name) => page.getByRole('button',{name,exact:true}).click();
  const sees = (page, text) => page.getByText(text,{exact:true}).waitFor();
  let ownerPage, guest, kitchen, publicPage, other, reader;
  if (composer) {
    ownerPage = await pageFor({proof:hostProof,role:'host',path:'/index.html?table-rehearsal=1&table-publisher=1#/partners'});
    const surface = ownerPage.getByRole('region',{name:'Set the table.'});
    const dish = name => surface.getByRole('listitem',{name,exact:true});
    await surface.getByText('Edit the occasion',{exact:true}).click();
    await surface.getByLabel('Gathering name').fill(title);
    await surface.getByLabel('Serve at',{exact:true}).fill('18:30');
    await click(surface,'Save occasion');
    for (const [name,portions,bringBy] of [['Kelewele',6,'18:10'],['Red Red',8,'18:00']]) {
      await dish(name).getByText('Edit ' + name,{exact:true}).click();
      await dish(name).getByLabel('Portions').fill(String(portions));
      await dish(name).getByLabel('Bring by').fill(bringBy);
      await click(dish(name),'Save dish');
    }
    await click(surface,'Share card');
    await click(surface,'Publish reviewed card');
    await sees(ownerPage,'Reviewed menu published in this rehearsal.');
    readLink = await surface.getByLabel('Last published read-only link').inputValue();
    const snapshot = await identity.publicMenu(new URL(readLink).hash.slice(1));
    assert.deepEqual(snapshot.menu.slots.map(({id,portions,bringBy}) => ({id,portions,bringBy})), [
      {id:'main',portions:12,bringBy:'18:00'}, {id:'stew',portions:8,bringBy:'18:00'},
      {id:'side',portions:6,bringBy:'18:10'}, {id:'sweet',portions:12,bringBy:'17:50'},
    ]);
    await admitGuests();
    [guest, other, publicPage, kitchen, reader] = await Promise.all([
      pageFor({width:320,path:'/' + new URL(readLink).hash}),
      pageFor({path:'/' + new URL(readLink).hash}),
      pageFor({path:'/' + new URL(readLink).hash}),
      pageFor({proof:cookProof,role:'cook'}), pageFor({path:'/' + new URL(readLink).hash}),
    ]);
    for (const page of [guest,other,publicPage,reader]) {
      await sees(page,title);
      await sees(page,'Serve at 18:30');
      await page.getByText(/Kelewele.*6 portions.*18:10/).waitFor();
    }
    for (const [page,pass] of [[guest,guestPass],[other,otherPass]]) {
      const field = page.getByLabel('Your guest pass');
      if (!await field.isVisible()) await page.getByText('Bring a dish',{exact:true}).click();
      await field.fill(pass);
      await click(page,'Use guest pass');
      await sees(page,'Guest access active');
    }
    await click(other,'Bring Red Red');
    await sees(other,'Contribution updated.');
    assert.equal(await publicPage.getByRole('button',{name:'Ask for a cook for Kelewele',exact:true}).count(),0);
    await Promise.all([ownerPage.goto(origin + '/prepared'), publicPage.goto(origin + '/prepared')]);
  } else {
    [guest,ownerPage,kitchen,publicPage,other] = await Promise.all([
      pageFor({width:320,pass:guestPass}), pageFor({proof:hostProof,role:'host'}), pageFor({proof:cookProof,role:'cook'}),
      pageFor(), pageFor({pass:otherPass}),
    ]);
  }
  const refresh = page => click(page,'Refresh status');
  const post = (page, op, value) => page.evaluate(async ({op,value}) => {
    const answer = await fetch('/dish-rehearsal',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({op,value})});
    return { code:answer.status, body:await answer.json() };
  },{op,value});
  async function sharedShows(expected) {
    if (!reader) return;
    await click(reader,'Refresh menu');
    const side = reader.getByRole('listitem',{name:'Kelewele',exact:true});
    await side.getByText(expected).waitFor();
    assert.equal(await reader.getByRole('button',{name:'Ask for a cook for Kelewele'}).count(),0);
    assert(!await reader.getByText(/fixture-|quoteRevision|preparedRequestId|\$35/i).isVisible());
  }
  const hostMenu = ownerPage.getByRole('region',{name:'Your menu at a glance'});
  const group = label => hostMenu.getByRole('region',{name:label,exact:true});
  const row = (region,dish) => region.getByRole('listitem',{name:dish,exact:true});
  const labels = async region => region.getByRole('listitem').evaluateAll(items => items.map(li=>li.getAttribute('aria-label')));
  await sees(publicPage,'Open the separate guest pass to contribute.');
  if (!composer) await row(group('Needs you'),'Coconut cake').getByText('Open dish',{exact:true}).waitFor();
  await row(group('Needs you'),'Kelewele').getByText('Open dish',{exact:true}).waitFor();
  assert.deepEqual(await labels(group('Needs you')), composer ? ['Kelewele'] : ['Coconut cake','Kelewele']);
  await row(group('Covered'),'Party Jollof').getByText('You’re cooking',{exact:true}).waitFor();
  await row(group('Covered'),'Red Red').getByText('Guest is cooking',{exact:true}).waitFor();
  assert.equal((await post(publicPage,'request',1)).code,403);
  if (composer) {
    await click(guest,'Ask for a cook for Kelewele');
    await sees(guest,'Marked as needing a cook. No order was placed.');
    await Promise.all([guest.goto(origin + '/prepared'),other.goto(origin + '/prepared')]);
  } else await click(guest,'Ask a cook to make it');
  await sees(guest,'Cook requested. Your dish isn’t covered yet.');
  await refresh(ownerPage);
  await row(group('Waiting on someone'),'Kelewele').getByText('Cook requested',{exact:true}).waitFor();
  assert.equal(await hostMenu.getByText(composer ? '0 to handle · 1 waiting · 3 covered' : '1 to handle · 1 waiting · 2 covered',{exact:true}).count(),1);
  await refresh(other);
  await sees(other,'No prepared dish assigned to you.');
  assert.equal((await post(other,'quote')).code,403);
  await refresh(kitchen); await click(kitchen,'Offer to cook');
  await sees(kitchen,'Wait for the host to accept before cooking.');
  await refresh(guest); await sees(guest,'A cook offered. Waiting for the host to confirm.');
  await sharedShows(/6 portions · Cook not confirmed/);
  await refresh(ownerPage);
  await row(group('Needs you'),'Kelewele').getByText('Quote ready',{exact:true}).waitFor();
  const originalReview = (await post(ownerPage,'view')).body.reviewedQuote;
  const originalSlotRevision = composer ? 2 : 1;
  assert.ok(originalReview);
  await click(ownerPage,'Accept this rehearsal quote');
  await refresh(guest); await sees(guest,'Covered. The host confirmed the cook.');
  await row(group('Covered'),'Kelewele').getByText('Cook confirmed',{exact:true}).waitFor();
  await sharedShows(/portions · Cook confirmed/);
  await refresh(kitchen); await click(kitchen,'Start preparing');
  await click(kitchen,'Try handoff without a label'); await sees(kitchen,'No handoff. Label the package first.');
  await sharedShows(/6 portions · With the cook/);
  await click(kitchen,'Try handoff without the receiver'); await sees(kitchen,'Hold the dish. The named receiver wasn’t there.');
  await sharedShows(/6 portions · With the cook/);
  await refresh(ownerPage); await sees(ownerPage,'The cook has the dish. Arrange for the named receiver to be present.');
  await row(group('Needs you'),'Kelewele').getByText('Receiver needed',{exact:true}).waitFor();
  assert.deepEqual(await labels(group('Needs you')), composer ? ['Kelewele'] : ['Kelewele','Coconut cake']);
  assert.equal(await row(group('Covered'),'Kelewele').count(), 0);
  assert.equal((await post(ownerPage,'receive')).body.feedback,'Can’t do that at this stage.');
  assert.equal((await post(guest,'receive')).code,403);
  await click(kitchen,'Hand to the host'); await sees(kitchen,'Handed to the host. Await acknowledgment.');
  await refresh(guest); await sees(guest,'Handed to the host. Waiting for acknowledgment.');
  await sharedShows(/6 portions · Handed off; receipt pending/);
  await refresh(ownerPage);
  await row(group('Needs you'),'Kelewele').getByText('Acknowledge receipt',{exact:true}).waitFor();
  const earlierHandoffReview = (await post(ownerPage,'view')).body.reviewedHandoff;
  assert.ok(earlierHandoffReview);
  await click(ownerPage,'Confirm I received the dish'); await sees(ownerPage,"Received: 6 portions of kelewele.");
  await refresh(guest); await sees(guest,'Received at the table.');
  await sharedShows(/6 portions · Received at the table/);
  if (composer) {
    const publicView = await identity.publicMenu(new URL(readLink).hash.slice(1));
    assert.deepEqual(publicView.menu.slots.find(slot => slot.id === slotId),
      {id:slotId,dish:'Kelewele',portions:6,bringBy:'18:10',coverage:'cook-not-confirmed',preparedProgress:'received'});
  }
  await refresh(kitchen); await sees(kitchen,'The host acknowledged receipt.');
  await row(group('Covered'),'Kelewele').getByText('Received',{exact:true}).waitFor();
  for (const page of [guest,kitchen,ownerPage,publicPage,other]) {
    const content = await post(page,'view');
    assert.equal(Object.hasOwn(content.body,'hostMenu'),page === ownerPage);
    if (page !== ownerPage) assert.equal(await page.getByRole('region',{name:'Your menu at a glance'}).count(),0);
    assert.doesNotMatch(JSON.stringify(content),/fixture-|quoteRevision|preparedRequestId|evidence/i);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
  }
  await refresh(other); await sees(other,'No prepared dish assigned to you.');
  await refresh(publicPage); await sees(publicPage,'Open the separate guest pass to contribute.');

  // Simulate a revised menu in the fixture without a customer edit endpoint.
  const [latest] = await sql`SELECT menu FROM shared_table_fixture.tables WHERE id=${id}`;
  const updated = editDish(latest.menu,slotId,{ ...latest.menu.slots.find(row => row.id === slotId),portions:8,bringBy:'18:25' });
  await sql`UPDATE shared_table_fixture.tables SET menu=${sql.json(updated)} WHERE id=${id}`;
  await refresh(ownerPage);
  const changedDish = row(group('Waiting on someone'),'Kelewele');
  await changedDish.getByText('Guest confirmation needed',{exact:true}).waitFor({timeout:5000});
  await changedDish.getByText('Kelewele · 8 portions',{exact:true}).waitFor();
  await changedDish.getByText('Only the guest who claimed this dish can confirm the change. It isn’t covered yet.',{exact:true}).waitFor();
  assert.equal(await row(group('Needs you'),'Kelewele').count(),0);
  await sharedShows(/8 portions · Needs reconfirmation/);
  assert.equal(await row(group('Covered'),'Kelewele').count(),0);
  const receiptCopy = 'Earlier receipt: 6 portions of Kelewele. It does not cover the revised dish.';
  await hostMenu.getByText(receiptCopy,{exact:true}).waitFor();
  await refresh(guest);
  await sees(guest,'The host changed this dish: 6 portions by 6:10 PM → 8 portions by 6:25 PM. No cook confirmed for the new plan.');
  assert.equal((await post(other,'reconfirm',originalSlotRevision + 1)).code,403);
  assert.equal((await post(ownerPage,'reconfirm',originalSlotRevision + 1)).code,403);
  assert.equal((await post(guest,'reconfirm',originalSlotRevision)).code,403);
  await click(guest,'Keep my request');
  await sees(guest,'Cook requested. Your dish isn’t covered yet.');
  await sharedShows(/8 portions · Cook not confirmed/);
  await refresh(ownerPage);
  await changedDish.getByText('Cook requested',{exact:true}).waitFor();
  assert.equal(await row(group('Covered'),'Kelewele').count(),0);
  assert.equal((await post(guest,'release',originalSlotRevision + 1)).code,403); // stale release from the old change screen
  await refresh(kitchen);
  await sees(kitchen,'The guest requested 8 portions of kelewele.');
  await click(kitchen,'Offer to cook');
  await refresh(ownerPage);
  await sees(ownerPage,'Quote ready for 8 portions, due at 6:25 PM.');
  const updatedReview = (await post(ownerPage,'view')).body.reviewedQuote;
  assert.notEqual(updatedReview,originalReview);
  assert.equal((await post(ownerPage,'accept',originalReview)).body.feedback,'Review the new quote before accepting.');
  await refresh(kitchen);
  await sees(kitchen,'Wait for the host to accept before cooking.');
  assert.equal(Object.hasOwn((await post(guest,'view')).body,'reviewedQuote'),false);
  await click(ownerPage,'Accept this rehearsal quote');
  await refresh(guest);
  await sees(guest,'Covered. The host confirmed the cook.');
  await row(group('Covered'),'Kelewele').getByText('Cook confirmed',{exact:true}).waitFor();
  await sharedShows(/portions · Cook confirmed/);
  await hostMenu.getByText(receiptCopy,{exact:true}).waitFor();
  await refresh(kitchen); await click(kitchen,'Start preparing');
  await click(kitchen,'Hand to the host'); await sees(kitchen,'Handed to the host. Await acknowledgment.');
  await sharedShows(/8 portions · Handed off; receipt pending/);
  const [afterReconfirm] = await sql`SELECT menu FROM shared_table_fixture.tables WHERE id=${id}`;
  const revisedAgain = editDish(afterReconfirm.menu,slotId,{ ...afterReconfirm.menu.slots.find(row => row.id === slotId),portions:9 });
  await sql`UPDATE shared_table_fixture.tables SET menu=${sql.json(revisedAgain)} WHERE id=${id}`;
  await refresh(ownerPage);
  await changedDish.getByText('Kelewele · 9 portions',{exact:true}).waitFor();
  await changedDish.getByText('Guest confirmation needed',{exact:true}).waitFor();
  await sees(ownerPage,'Earlier handoff: 8 portions of Kelewele still need your acknowledgment.');
  await ownerPage.getByRole('button',{name:'Confirm I received the dish',exact:true}).waitFor();
  await refresh(guest);
  await sees(guest,'The host changed this dish: 8 portions by 6:25 PM → 9 portions by 6:25 PM. No cook confirmed for the new plan.');
  await click(guest,'Release my dish');
  await sees(guest,'Released. The host can find another contribution.');
  await refresh(ownerPage);
  await row(group('Needs you'),'Kelewele').getByText('Open dish',{exact:true}).waitFor();
  await hostMenu.getByText(receiptCopy,{exact:true}).waitFor();
  await sharedShows(/9 portions · Open to bring/);
  await sees(ownerPage,'Earlier handoff: 8 portions of Kelewele still need your acknowledgment.');
  const currentHandoffReview = (await post(ownerPage,'view')).body.reviewedHandoff;
  assert.ok(currentHandoffReview);
  assert.notEqual(currentHandoffReview,earlierHandoffReview);
  for (const page of [guest,other,kitchen,publicPage]) {
    assert.equal(Object.hasOwn((await post(page,'view')).body,'reviewedHandoff'),false);
    assert.equal((await post(page,'receive',currentHandoffReview)).code,403);
  }
  assert.equal((await post(ownerPage,'receive',earlierHandoffReview)).body.feedback,
    'Review this handoff before acknowledging receipt.');
  await click(ownerPage,'Confirm I received the dish');
  await hostMenu.getByText('Earlier receipt: 8 portions of Kelewele. It does not cover the revised dish.',{exact:true}).waitFor();
  await row(group('Needs you'),'Kelewele').getByText('Open dish',{exact:true}).waitFor();
  await sharedShows(/9 portions · Open to bring/);
  assert.equal((await post(ownerPage,'receive',currentHandoffReview)).body.feedback,'Can’t do that at this stage.');
});
