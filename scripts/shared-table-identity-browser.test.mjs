import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createSharedTable } from '../packages/core/src/gathering/sharedTable.ts';
import { createTableIdentityRehearsal } from '../qualification/shared-table/identityModel.mjs';
import { openQualificationClaims } from '../qualification/shared-table/claimStore.mjs';

const require = createRequire(import.meta.url);
const html = await readFile(new URL('../qualification/shared-table/guest-rehearsal.html', import.meta.url));
test('forwarded menu stays read-only; two browser guests claim independently; recovery revokes the old session', { timeout: 30000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'va-dunu-browser-identity-'));
  const store = openQualificationClaims(join(dir, 'synthetic.sqlite'), createSharedTable('Sunday table', [
    { id: 'stew', dish: 'Red Red', recipeRef: 'VD-012', portions: 6, bringBy: '17:45', hostOwned: false },
  ]));
  const identity = createTableIdentityRehearsal({
    verifyHost: async credential => credential === 'synthetic-host-session' ? 'host-subject' : null,
    tables: [{ tableId: 'table', owner: 'host-subject', claims: store }],
  });
  const host = 'synthetic-host-session';
  const { readLink } = await identity.publish('table', host);
  const passes = await Promise.all(['guest-a','guest-b'].map(id => identity.issuePass('table', host, id)));
  let origin;
  const server = createServer(async (req, res) => {
    const send = (status, value, extra) => res.writeHead(status, {
      'content-type': 'application/json', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', ...extra,
    }).end(JSON.stringify(value));
    try {
      if (req.method === 'GET' && req.url === '/') return res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer',
      }).end(html);
      if (req.method !== 'POST' || req.headers.origin !== origin) return send(403, { ok: false });
      const chunks = []; let size = 0;
      for await (const chunk of req) { size += chunk.length; if (size > 2048) return send(413, { ok: false }); chunks.push(chunk); }
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      const session = /^vd_fixture_guest=([\w-]+)$/.exec(req.headers.cookie ?? '')?.[1];
      if (req.url === '/view') {
        const view = identity.guestMenu('table', session);
        return send(200, view.ok ? { ...view, writable: true } : identity.publicMenu(body.readCode));
      }
      if (req.url === '/redeem') {
        const reply = identity.redeem('table', body.pass);
        return reply.ok ? send(200, { ok: true }, { 'set-cookie': `vd_fixture_guest=${reply.session}; Path=/; HttpOnly; SameSite=Strict` })
          : send(403, reply);
      }
      if (req.url === '/action') {
        const kind = body.command?.kind;
        const command = kind === 'claim' ? { kind, slotId: 'stew', revision: 1, method: 'cook' }
          : kind === 'release' ? { kind, slotId: 'stew' } : null;
        if (!command || typeof body.intent !== 'string' || body.intent.length > 40) return send(400, { ok: false });
        const result = identity.guestAction('table', session, body.intent, command);
        return send(result.ok ? 200 : 409, result);
      }
      return send(404, { ok: false });
    } catch { return send(400, { ok: false }); }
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
    const newGuest = async (width) => {
      const context = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block' });
      await context.route('**/*', r => r.request().url().startsWith(origin + '/') ? r.continue() : r.abort());
      const page = await context.newPage();
      await page.goto(origin + '/#' + readLink);
      await page.getByText('Read-only menu', { exact: true }).waitFor();
      assert.equal(await page.getByRole('button', {name:'Bring Red Red'}).count(), 0);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      return page;
    };
    const pages = await Promise.all([newGuest(320), newGuest(390)]);
    const forwarded = await newGuest(390);
    const redeem = async (page, pass) => {
      await page.getByLabel('Your guest pass').fill(pass);
      await page.getByRole('button', { name: 'Use guest pass' }).click();
      await page.getByText('Guest access active', { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => document.cookie.includes('vd_fixture_guest')), false);
    };
    await Promise.all(pages.map((page, index) => redeem(page, passes[index].guestPass)));
    await Promise.all(pages.map(page => page.getByRole('button', { name: 'Bring Red Red' }).click()));
    await Promise.all(pages.map(page => page.getByRole('status').filter({hasText:/already bringing|Contribution updated/}).waitFor()));
    const notices = await Promise.all(pages.map(page => page.getByRole('status').innerText()));
    assert.equal(notices.filter(n => n.includes('Contribution updated')).length, 1);
    const winner = notices.findIndex(n => n.includes('Contribution updated'));
    await forwarded.getByRole('button', { name: 'Refresh menu' }).click();
    await forwarded.getByText(/Red Red.*Covered/).waitFor();
    assert.equal(await forwarded.getByRole('button', {name:'Release Red Red'}).count(), 0);
    const recovery = await identity.issuePass('table', host, winner === 0 ? 'guest-a' : 'guest-b');
    await pages[winner].getByRole('button', { name: 'Refresh menu' }).click();
    await pages[winner].getByText('Read-only menu', { exact: true }).waitFor();
    await redeem(forwarded, recovery.guestPass);
    await forwarded.getByRole('button', { name: 'Release Red Red' }).click();
    await forwarded.getByText(/Red Red.*Open to bring/).waitFor();
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
    store.close();
    await rm(dir, { recursive: true, force: true });
  }
});
