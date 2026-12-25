import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import postgres from 'postgres';
import { createServer as createViteServer } from 'vite';
import react from '@vitejs/plugin-react';
import { createSharedTable } from '../packages/core/src/gathering/sharedTable.ts';
import { createTableIdentityRehearsal } from '../qualification/shared-table/identityModel.mjs';
import { createDurableIdentityFixture } from '../qualification/shared-table/durableIdentity.mjs';
import { openQualificationClaims } from '../qualification/shared-table/claimStore.mjs';

const require = createRequire(import.meta.url);
const html = await readFile(new URL('../qualification/shared-table/guest-rehearsal.html', import.meta.url));
const hostHtml = await readFile(new URL('../qualification/shared-table/host-rehearsal.html', import.meta.url));
const durable = process.env.VA_DUNU_TABLE_BROWSER_BACKEND === 'postgres';
const composer = durable && process.env.VA_DUNU_TABLE_BROWSER_COMPOSER === '1';
const verifyHost = async credential => credential === 'synthetic-host-session' ? 'host-subject' : null;
const fixture = () => createSharedTable('Sunday table', [
  ...(composer ? [{ id: 'main', dish: 'Party Jollof', recipeRef: 'VD-009', portions: 12, bringBy: '18:00', hostOwned: true }] : []),
  { id: 'stew', dish: 'Red Red', recipeRef: 'VD-012', portions: 6, bringBy: '17:45', hostOwned: false },
  ...(durable && !composer ? [{ id:'side', dish:'Kelewele', recipeRef:'VD-029', portions:12,
    bringBy:'17:50', hostOwned:false }] : []),
]);
async function openIdentity(t) {
  if (durable) {
    if (process.env.PGHOST !== '127.0.0.1' || process.env.PGDATABASE !== 'va_dunu_shared_table_fixture') {
      throw new Error('Use an empty disposable Shared Table Postgres database on loopback.');
    }
    const sql = postgres({
      host: '127.0.0.1', port: Number(process.env.PGPORT || 5432),
      database: 'va_dunu_shared_table_fixture', max: 4, connect_timeout: 3, prepare: false, ssl: false,
    });
    t.after(() => sql.end({ timeout: 2 }));
    await sql.unsafe(await readFile(new URL('../qualification/shared-table/durable-schema.sql', import.meta.url), 'utf8'));
    await sql`INSERT INTO shared_table_fixture.tables (id,owner_subject,menu)
      VALUES ('table','host-subject',${sql.json(fixture())})`;
    return createDurableIdentityFixture(sql, verifyHost, { publicationKey: randomBytes(32) });
  }
  const dir = await mkdtemp(join(tmpdir(), 'va-dunu-browser-identity-'));
  const store = openQualificationClaims(join(dir, 'synthetic.sqlite'), fixture());
  t.after(async () => { store.close(); await rm(dir, { recursive: true, force: true }); });
  return createTableIdentityRehearsal({ verifyHost, tables: [{ tableId: 'table', owner: 'host-subject', claims: store }] });
}

test('forwarded menu stays read-only; two browser guests claim independently; recovery revokes the old session',
  { timeout: 60000 }, async t => {
  const identity = await openIdentity(t);
  const vite = composer ? await createViteServer({
    configFile: false, base: '/', appType: 'custom', plugins: [react()],
    resolve: { alias: { '@va-dunu/core': fileURLToPath(new URL('../packages/core/src/index.ts', import.meta.url)) } },
    define: { __VA_DUNU_PILOT_HOST__: JSON.stringify('') },
    server: { middlewareMode: true, hmr: false },
  }) : null;
  const appIndex = composer ? await readFile(new URL('../index.html', import.meta.url), 'utf8') : null;
  const knownRecipes = composer ? (await vite.ssrLoadModule('/packages/core/src/data/recipes.ts')).RECIPE_BY_ID : null;
  const host = 'synthetic-host-session';
  let readLink, passes;
  let origin;
  const server = createServer(async (req, res) => {
    const send = (status, value, extra) => res.writeHead(status, {
      'content-type': 'application/json', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', ...extra,
    }).end(JSON.stringify(value));
    try {
      if (req.method === 'GET' && (req.url === '/' || (durable && req.url === '/host'))) return res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer',
      }).end(req.url === '/host' ? hostHtml : html);
      if (composer && req.method === 'GET') {
        if (new URL(req.url, origin).pathname === '/index.html') {
          // This is a fixture-only bridge to the existing recipe launch state.
          // Remove the transient inputs before the app module initializes.
          const bridge = `<script>(() => {
            const key = 'vd-rehearsal-cook-handoff-v1';
            try {
              const input = sessionStorage.getItem(key);
              sessionStorage.removeItem(key);
              if (new URLSearchParams(location.search).get('manual-recipe') === '1') return;
              const launch = JSON.parse(input);
              if (launch && /^VD-[0-9]{3}$/.test(launch.recipeId) && location.hash === '#/recipe/' + launch.recipeId
                  && Number.isSafeInteger(launch.guests) && launch.guests >= 1 && launch.guests <= 40) {
                history.replaceState({vaDunuLaunch:{recipe:{recipeId:launch.recipeId,guests:launch.guests,mode:'scratch'}}}, '');
              }
            } catch {}
          })();</script>`;
          const index = await vite.transformIndexHtml('/index.html', appIndex.replace('</head>', bridge + '</head>'), req.url);
          return res.writeHead(200, {'content-type': 'text/html; charset=utf-8', 'cache-control':'no-store'}).end(index);
        }
        return vite.middlewares(req, res, () => send(404, { ok:false }));
      }
      if (req.method !== 'POST' || req.headers.origin !== origin) return send(403, { ok: false });
      const chunks = []; let size = 0;
      for await (const chunk of req) { size += chunk.length; if (size > 8192) return send(413, { ok: false }); chunks.push(chunk); }
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const cookies = (req.headers.cookie ?? '').split(';').map(row => row.trim());
      const cookie = name => cookies.find(entry => entry.startsWith(name + '='))?.slice(name.length + 1);
      const session = cookie('vd_fixture_guest');
      const hostProof = cookie('vd_fixture_host');
      if (durable && req.url === '/publish-reviewed') {
        const result = await identity.publishReviewedDraft('table', hostProof, body.intent, body.reviewed);
        return send(result.ok ? 200 : 403, result);
      }
      if (durable && req.url === '/issue-fixture-pass') {
        const result = await identity.issuePass('table', hostProof, 'guest-a');
        return send(result.ok ? 200 : 403, result);
      }
      if (durable && req.url === '/cook-amendments') {
        const result = await identity.readCookAmendments('table', hostProof);
        return send(result.ok ? 200 : 403, result);
      }
      if (durable && req.url === '/amend-cook-commitment') {
        const result = await identity.amendCookCommitment('table', hostProof, body);
        return send(result.ok ? 200 : 409, result);
      }
      if (req.url === '/view') {
        const view = await identity.guestMenu('table', session);
        if (!view.ok) return send(200, await identity.publicMenu(body.readCode));
        const slots = view.menu.slots.map(slot => knownRecipes && slot.mine && slot.coverage === 'covered'
          && typeof slot.recipeRef === 'string' && Object.hasOwn(knownRecipes, slot.recipeRef)
          && Number.isSafeInteger(slot.portions) && slot.portions >= 1 && slot.portions <= 40
          ? { ...slot, cookLaunch:{recipeId:slot.recipeRef, guests:slot.portions} } : slot);
        return send(200, { ...view, menu:{...view.menu,slots}, writable:true });
      }
      if (req.url === '/redeem') {
        const reply = await identity.redeem('table', body.pass);
        return reply.ok ? send(200, { ok: true }, { 'set-cookie': `vd_fixture_guest=${reply.session}; Path=/; HttpOnly; SameSite=Strict` })
          : send(403, reply);
      }
      if (req.url === '/action') {
        const {kind, method, slotId, revision} = body.command ?? {};
        if (typeof slotId !== 'string' || !/^[\w-]{1,64}$/.test(slotId)) return send(400, { ok:false });
        const versioned = Number.isSafeInteger(revision) && revision > 0;
        const command = kind === 'claim' && versioned && (method === 'cook' || method === 'request-prepared')
          ? { kind, slotId, revision, method }
          : kind === 'reconfirm' && durable && versioned ? { kind, slotId, revision }
              : kind === 'release' ? { kind, slotId, ...(Number.isSafeInteger(body.command?.reviewedRevision)
                ? {reviewedRevision:body.command.reviewedRevision} : {}) } : null;
        if (!command || typeof body.intent !== 'string' || body.intent.length > 40) return send(400, { ok: false });
        const result = await identity.guestAction('table', session, body.intent, command, {cookAmendment:kind === 'reconfirm'});
        return send(result.ok ? 200 : 409, result);
      }
      return send(404, { ok: false });
    } catch (error) {
      if (error instanceof SyntaxError) return send(400, { ok: false });
      return send(500, { ok: false });
    }
  });
  let browser;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    origin = 'http://127.0.0.1:' + server.address().port;
    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true });
    let title = 'Sunday table', portions = 6;
    if (composer) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin || url.pathname.startsWith('/api/')) return route.abort();
        return route.continue();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(9000);
      await page.goto(origin + '/index.html?table-rehearsal=1&table-publisher=1#/partners');
      title = 'Family Sunday supper'; portions = 8;
      const surface = page.getByRole('region', {name:'Set the table.'});
      const dish = name => surface.getByRole('listitem', {name, exact:true});
      await surface.getByText('Edit the occasion', {exact:true}).click();
      await surface.getByLabel('Gathering name').fill(title);
      await surface.getByLabel('Serve at').fill('18:30');
      await surface.getByRole('button', {name:'Save occasion'}).click();
      await surface.getByText('Add a family dish', {exact:true}).click();
      await surface.getByLabel('Family dish name').fill('Auntie’s coconut cake');
      await surface.getByLabel('Family portions').fill('9');
      await surface.getByLabel('Family bring by').fill('18:10');
      await surface.getByRole('button', {name:'Add dish', exact:true}).click();
      await dish('Red Red').getByText('Edit Red Red', {exact:true}).click();
      await dish('Red Red').getByLabel('Portions').fill(String(portions));
      await dish('Red Red').getByRole('button', {name:'Save dish'}).click();
      await surface.getByRole('button', {name:'Guest Ama'}).click();
      assert.equal(await dish('Red Red').getByRole('button', {name:'Yes, please'}).count(),0);
      await surface.getByRole('button', {name:'Share card'}).click();
      await surface.getByText('Auntie’s coconut cake · 9 portions · 6:10 PM', {exact:true}).waitFor();
      await surface.getByRole('button', {name:'Publish reviewed card'}).click();
      await surface.getByText('Simulated sign-in needed. Your draft is unchanged.', {exact:true}).waitFor();
      await context.addCookies([{name:'vd_fixture_host', value:host, url:origin, httpOnly:true, sameSite:'Strict'}]);
      await surface.getByRole('button', {name:'Publish reviewed card'}).click();
      await surface.getByText('Reviewed menu published in this rehearsal.', {exact:true}).waitFor();
      readLink = new URL(await surface.getByLabel('Last published read-only link').inputValue()).hash.slice(1);
      passes = await Promise.all(['guest-a','guest-b'].map(id => identity.issuePass('table', host, id)));
      const pub = await identity.publicMenu(readLink);
      assert.deepEqual(pub.menu.slots.map(({id,dish,portions,bringBy}) => ({id,dish,portions,bringBy})), [
        {id:'main',dish:'Party Jollof',portions:12,bringBy:'18:00'},
        {id:'stew',dish:'Red Red',portions:8,bringBy:'17:45'},
        {id:'side',dish:'Kelewele',portions:12,bringBy:'17:50'},
        {id:'sweet',dish:'Family dessert',portions:12,bringBy:'17:50'},
        {id:'family-5',dish:'Auntie’s coconut cake',portions:9,bringBy:'18:10'},
      ]);
      assert.equal(pub.menu.serveAt, '18:30');
    } else if (durable) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      await context.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
      const page = await context.newPage();
      await page.goto(origin + '/host');
      title = 'Saturday supper'; portions = 8;
      await page.getByLabel('Menu title').fill(title);
      await page.getByLabel('Red Red portions').fill(String(portions));
      await page.getByRole('button', { name: 'Review menu' }).click();
      await page.getByText('Saturday supper · Red Red · 8 portions', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Publish reviewed menu' }).click();
      await page.getByText('Sign in to share. Your draft is still here.', { exact: true }).waitFor();
      await page.reload();
      assert.equal(await page.getByLabel('Menu title').inputValue(), title);
      assert.equal(await page.getByLabel('Red Red portions').inputValue(), String(portions));
      await page.getByRole('button', { name: 'Review menu' }).click();
      await context.addCookies([{name:'vd_fixture_host', value:host, url:origin, httpOnly:true, sameSite:'Strict'}]);
      let original;
      await page.route(origin + '/publish-reviewed', async route => {
        const r = await route.fetch();
        original = await r.json();
        await route.abort();
      }, { times: 1 });
      await page.getByRole('button', { name: 'Publish reviewed menu' }).click();
      await page.getByText('Could not confirm sharing. Retry the reviewed menu.', { exact: true }).waitFor();
      assert.equal(original.ok, true);
      await page.reload();
      await page.getByText('Saturday supper · Red Red · 8 portions', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Publish reviewed menu' }).click();
      await page.getByText('Reviewed menu published.', { exact: true }).waitFor();
      readLink = new URL(await page.getByLabel('Read-only menu link').inputValue()).hash.slice(1);
      assert.equal(readLink, original.readLink);
      await page.getByRole('button', { name: 'Issue a separate guest pass' }).click();
      await page.waitForFunction(() => document.querySelector('#guest-pass').value.length > 0);
      const guestPass = await page.getByLabel('Guest pass', { exact: true }).inputValue();
      assert.notEqual(guestPass, readLink);
      passes = [{ guestPass }, await identity.issuePass('table', host, 'guest-b')];
    } else {
      ({ readLink } = await identity.publish('table', host));
      passes = await Promise.all(['guest-a', 'guest-b'].map(id => identity.issuePass('table', host, id)));
    }
    const newGuest = async (width) => {
      const context = await browser.newContext({ viewport: { width, height: width === 320 ? 700 : 844 },
        colorScheme:width === 320 ? 'light' : 'dark', serviceWorkers: 'block' });
      await context.route('**/*', r => r.request().url().startsWith(origin + '/') ? r.continue() : r.abort());
      const page = await context.newPage();
      await page.goto(origin + '/#' + readLink);
      await page.getByText('Read-only menu', { exact: true }).waitFor();
      await page.getByRole('heading', { name: title, exact: true }).waitFor();
      await page.getByText(new RegExp('Red Red.*' + portions + ' portions')).waitFor();
      if (composer) {
        await page.getByText('Serve at 18:30', {exact:true}).waitFor();
        await page.getByText(/Auntie’s coconut cake.*9 portions.*18:10/).waitFor();
      }
      const access = page.getByText('Bring a dish', {exact:true});
      const stew = page.getByRole('listitem', {name:'Red Red',exact:true});
      const box = await stew.boundingBox();
      assert(box && box.y >= 0 && box.y + box.height < (width === 320 ? 700 : 844));
      assert(await access.isVisible());
      assert(await page.getByText(/^[1-9] (?:dish|dishes) open to bring$/).isVisible());
      assert.equal(await page.getByLabel('Your guest pass').isVisible(), false);
      assert.equal(await page.getByRole('button', {name:/Thumbs|Bring Red Red/}).count(), 0);
      assert(await page.evaluate(() => {
        const dark = matchMedia('(prefers-color-scheme: dark)').matches;
        const pageColor = getComputedStyle(document.body).backgroundColor;
        return dark ? pageColor === 'rgb(18, 41, 33)' : pageColor === 'rgb(250, 249, 245)';
      }));
      assert.equal(await page.getByRole('button', {name:'Bring Red Red'}).count(), 0);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      return page;
    };
    const pages = await Promise.all([newGuest(320), newGuest(390)]);
    const forwarded = await newGuest(390);
    const redeem = async (page, pass) => {
      const access = page.getByText('Bring a dish', {exact:true});
      await access.press('Enter');
      const field = page.getByLabel('Your guest pass');
      await access.press('Tab');
      assert(await field.evaluate(input => document.activeElement === input));
      await field.fill(pass);
      await field.press('Enter');
      await page.getByText('Guest access active', { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => document.cookie.includes('vd_fixture_guest')), false);
      await page.waitForFunction(() => document.activeElement?.id === 'menu-title');
      assert.equal(await page.getByLabel('Your guest pass').isVisible(), false);
      assert(await page.getByText(/Choose an open dish to bring/).isVisible());
    };
    await Promise.all(pages.map((page, index) => redeem(page, passes[index].guestPass)));
    if (composer) {
      const projection = await identity.publicMenu(readLink);
      assert.deepEqual(Object.keys(projection.menu.slots[1]), ['id','dish','portions','bringBy','coverage']);
    }
    for (const page of [...pages, forwarded])
      assert.equal(await page.getByRole('button', {name:/Thumbs/}).count(),0);
    const retiredVote = await pages[0].evaluate(async () =>
      (await fetch('/action',{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({command:{kind:'vote',slotId:'stew',revision:1,vote:'up'},intent:'old-client'})})).status);
    assert.equal(retiredVote,400);
    await Promise.all(pages.map(page => page.getByRole('button', { name: 'Bring Red Red' }).click()));
    await Promise.all(pages.map(page => page.getByRole('status').filter({hasText:/already bringing|Contribution updated/}).waitFor()));
    const notices = await Promise.all(pages.map(page => page.getByRole('status').innerText()));
    assert.equal(notices.filter(n => n.includes('Contribution updated')).length, 1);
    const winner = notices.findIndex(n => n.includes('Contribution updated'));
    await forwarded.getByRole('button', { name: 'Refresh menu' }).click();
    await forwarded.getByText(/Red Red.*Covered/).waitFor();
    assert.equal(await forwarded.getByRole('button', {name:'Release Red Red'}).count(), 0);
    if (durable) {
      const original = origin + '/#' + readLink;
      const nextPortions = portions + 2;
      const affected = pages[winner];
      const other = pages[1 - winner];
      const sameClaim = await other.getByRole('button', {name:'Bring Kelewele'});
      await sameClaim.click();
      await other.getByText(/Kelewele.*Covered/).waitFor();
      const hostContext = await browser.newContext({viewport:{width:390,height:844}});
      await hostContext.route('**/*', r => r.request().url().startsWith(origin + '/') ? r.continue() : r.abort());
      await hostContext.addCookies([{name:'vd_fixture_host',value:host,url:origin,httpOnly:true,sameSite:'Strict'}]);
      const hostPage = await hostContext.newPage();
      const staleHostPage = await hostContext.newPage();
      async function review(page, number, time) {
        await page.goto(origin + '/host');
        await page.getByRole('button', {name:'Load shared dishes'}).click();
        await page.getByLabel('Confirmed dish').selectOption('stew');
        await page.getByLabel('New portions').fill(String(number));
        await page.getByLabel('New bring-by time').fill(time);
        await page.getByRole('button', {name:'Review dish change'}).click();
      }
      await review(hostPage, nextPortions, '18:05');
      await hostPage.getByText(`Red Red: was ${portions} portions by 17:45. Now ${nextPortions} portions by 18:05.`).waitFor();
      await review(staleHostPage, 7, '18:00');
      // Nothing changes merely by reaching Review.
      assert.equal((await identity.publicMenu(readLink)).menu.slots.find(s => s.id === 'stew').portions, portions);
      await hostPage.getByRole('button', {name:'Update the shared menu'}).click();
      await hostPage.getByText('Updated. The original menu link still works.').waitFor();
      await staleHostPage.getByRole('button', {name:'Update the shared menu'}).click();
      await staleHostPage.getByText(/Could not apply this review/).waitFor();
      await forwarded.reload();
      assert.equal(forwarded.url(), original);
      await forwarded.getByText(new RegExp('Red Red.*' + nextPortions + ' portions.*Needs reconfirmation')).waitFor();
      assert.equal(await forwarded.getByText(/^Was /).count(), 0);
      assert.equal(await forwarded.getByRole('button', {name:'Reconfirm Red Red'}).count(), 0);
      await Promise.all(pages.map(page => page.getByRole('button', {name:'Refresh menu'}).click()));
      await affected.getByText(`Was ${portions} portions by 17:45. Now ${nextPortions} portions by 18:05.`).waitFor();
      await other.getByText(/Kelewele.*Covered/).waitFor();
      assert.equal(await other.getByRole('button', {name:'Reconfirm Red Red'}).count(), 0);
      assert.equal(await other.getByText(/^Was /).count(), 0);
      await affected.getByRole('button', {name:'Reconfirm Red Red'}).click();
      await affected.getByText(new RegExp('Red Red.*' + nextPortions + ' portions.*Covered')).waitFor();
      await affected.getByRole('button', {name:'Reconfirm Red Red'}).waitFor({state:'hidden'});
      if (composer) {
        const openRecipe = affected.getByRole('button', {name:`Open Red Red for ${nextPortions} portions`});
        await openRecipe.waitFor();
        assert.equal(await other.getByRole('button', {name:/^Open Red Red/}).count(),0);
        assert.equal(await forwarded.getByRole('button', {name:/^Open Red Red/}).count(),0);
        await affected.evaluate(() => {
          sessionStorage.setItem('vd-rehearsal-cook-handoff-v1', JSON.stringify({recipeId:'VD-012',guests:40}));
          const store = Storage.prototype.setItem;
          Storage.prototype.setItem = function(key, value) {
            if (key === 'vd-rehearsal-cook-handoff-v1') throw new DOMException('Storage blocked', 'SecurityError');
            return store.call(this, key, value);
          };
          window.restoreFixtureStorage = () => { Storage.prototype.setItem = store; };
        });
        await openRecipe.click();
        const fallback = affected.getByRole('link', {name:'Open the unscaled recipe'});
        await fallback.waitFor();
        await affected.getByText(`Set the recipe to ${nextPortions} portions yourself before cooking.`, {exact:true}).waitFor();
        assert.equal(await fallback.getAttribute('href'), '/index.html?manual-recipe=1#/recipe/VD-012');
        assert.equal(affected.url(), original);
        assert.equal(await other.getByRole('link', {name:'Open the unscaled recipe'}).count(), 0);
        assert.equal(await forwarded.getByRole('link', {name:'Open the unscaled recipe'}).count(), 0);
        assert.equal(await affected.evaluate(() => document.activeElement?.classList.contains('recipe-fallback')), true);
        await affected.keyboard.press('Tab');
        assert.equal(await fallback.evaluate(link => document.activeElement === link), true);
        await fallback.press('Enter');
        await affected.waitForURL(origin + '/index.html?manual-recipe=1#/recipe/VD-012');
        assert.equal(await affected.evaluate(() => history.state?.vaDunuLaunch ?? null), null);
        assert.equal(await affected.evaluate(() => sessionStorage.getItem('vd-rehearsal-cook-handoff-v1')), null);
        const servings = affected.getByRole('group', { name:'Adjust guest count' });
        const current = Number((await servings.innerText()).match(/(\d+) (?:people|person)/)[1]);
        const adjust = servings.getByRole('button', {name:current < nextPortions ? 'More people' : 'Fewer people'});
        for (let i = 0; i < Math.abs(nextPortions - current); i++) await adjust.click();
        await servings.getByText(nextPortions + ' people', {exact:true}).waitFor();
        await affected.goBack();
        await affected.waitForURL(original);
        await affected.evaluate(() => window.restoreFixtureStorage?.());
        await openRecipe.click();
        await affected.waitForURL(origin + '/index.html#/recipe/VD-012');
        await affected.getByRole('heading', {name:/Red Red/}).first().waitFor();
        await affected.getByText(nextPortions + ' people', {exact:true}).first().waitFor();
        assert.deepEqual(await affected.evaluate(() => history.state.vaDunuLaunch), {recipe:{
          recipeId:'VD-012',guests:nextPortions,mode:'scratch',
        }});
        assert.equal(await affected.evaluate(() => JSON.parse(localStorage.getItem('va-dunu-v2-market') || '[]').length),0);
        assert.equal(await affected.evaluate(() => sessionStorage.getItem('vd-rehearsal-cook-handoff-v1')),null);
        await affected.goBack();
        await affected.waitForURL(original);
        await openRecipe.waitFor();
      }
      // A new reviewed change can be explicitly released, even after guest recovery.
      await review(hostPage, nextPortions + 1, '18:10');
      await hostPage.getByRole('button', {name:'Update the shared menu'}).click();
      await hostPage.getByText('Updated. The original menu link still works.').waitFor();
      if (composer) {
        await affected.getByRole('button',{name:`Open Red Red for ${nextPortions} portions`}).click();
        await affected.getByText('Your dish changed. Check the menu before opening the recipe.').waitFor();
        assert.equal(affected.url(), original);
        assert.equal(await affected.getByRole('button',{name:/^Open Red Red/}).count(),0);
      } else {
        await affected.getByRole('button', {name:'Release Red Red'}).click();
        await affected.getByText('This action is no longer available.').waitFor();
      }
      await affected.getByText(/^Was /).waitFor();
    }
    const recovery = await identity.issuePass('table', host, winner === 0 ? 'guest-a' : 'guest-b');
    await pages[winner].getByRole('button', { name: 'Refresh menu' }).click();
    await pages[winner].getByText('Read-only menu', { exact: true }).waitFor();
    await redeem(forwarded, recovery.guestPass);
    await forwarded.getByRole('button', { name: 'Release Red Red' }).click();
    await forwarded.getByText(/Red Red.*Open to bring/).waitFor();
    await forwarded.getByRole('button', { name: 'Ask for a cook for Red Red' }).click();
    await forwarded.getByText('Marked as needing a cook. No order was placed.', { exact: true }).waitFor();
    await forwarded.getByText(/Red Red.*Cook not confirmed/).waitFor();
    assert.equal(await forwarded.getByRole('button',{name:/^Open Red Red/}).count(),0);
    assert.equal(await forwarded.getByRole('button', { name: 'Bring Red Red' }).count(), 0);
    if (durable) {
      const menu = await identity.readCookAmendments('table', host);
      assert.deepEqual(menu.slots.map(row => row.id), ['side']);
      const side = menu.slots[0];
      assert.equal((await identity.amendCookCommitment('table', host, {
        slotId:side.id, revision:side.revision, portions:side.portions, bringBy:side.bringBy,
      })).reason, 'nothing-changed');
      assert.equal((await identity.amendCookCommitment('table', host, {
        slotId:'stew', revision:composer ? 4 : 3, portions:9, bringBy:'18:15',
      })).reason, 'cook-amendment-unavailable');
    }
  } finally {
    await browser?.close();
    await vite?.close();
    await new Promise(resolve => server.close(resolve));
  }
});
