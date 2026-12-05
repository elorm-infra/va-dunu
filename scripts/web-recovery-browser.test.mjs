import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const dist = resolve('dist');
const oldWorker = await readFile(new URL('./fixtures/legacy-sw-v17.js', import.meta.url), 'utf8');
const mime = {
  '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
};

function appServer(base) {
  let release = 'A';
  let legacy = false;
  let failEntry = false;
  let failedAssets = 0;
  let dropNetwork = false;
  let droppedRequests = 0;
  const server = createServer(async (req, res) => {
    if (dropNetwork) {
      droppedRequests++;
      return req.socket.destroy();
    }
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
    let asset = pathname.startsWith(base) ? pathname.slice(base.length) : '';
    if (/\/api(?:\/|$)|\/mobile(?:\/|$)/.test(pathname)) {
      res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
      return res.end('never-cache-this-request');
    }
    if (/^private-test\//.test(asset)) {
      res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'private, no-store' });
      return res.end('never-cache-this-response');
    }
    if (asset === '' || !extname(asset)) asset = 'index.html';
    const file = resolve(dist, asset);
    if (!file.startsWith(dist + sep)) { res.writeHead(403); return res.end(); }
    try {
      const ext = extname(file);
      if (failEntry && /^(assets\/.*\.(?:js|css))$/.test(asset)) {
        failedAssets++;
        res.writeHead(503); return res.end('temporarily unavailable');
      }
      let body = await readFile(file);
      const markedHead = `<head><meta name="fixture-release" content="${release}">`;
      if (asset === 'sw.js') {
        const buildId = createHash('sha256').update(release).digest('hex').slice(0, 20);
        body = legacy ? oldWorker : body.toString()
          .replace(/"id":"[a-f0-9]{20}"/, `"id":"${buildId}"`)
          .replace('<head>', JSON.stringify(markedHead).slice(1, -1));
      }
      if (asset === 'index.html') body = body.toString().replace('<head>', markedHead);
      res.writeHead(200, {
        'Content-Type': mime[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      res.end(body);
    } catch {
      res.writeHead(404); res.end();
    }
  });
  return {
    server,
    release(next) { release = next; },
    legacy(next) { legacy = next; },
    failEntry(next) { failEntry = next; },
    failedAssets() { return failedAssets; },
    dropNetwork(next) { dropNetwork = next; },
    droppedRequests() { return droppedRequests; },
  };
}

async function withApp(base, run) {
  const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
  const flags = process.env.VA_DUNU_CHROMIUM
    ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
    : { channel: 'chrome', headless: true };
  const app = appServer(base);
  app.server.listen(0, '127.0.0.1');
  await once(app.server, 'listening');
  const origin = `http://127.0.0.1:${app.server.address().port}`;
  const browser = await chromium.launch(flags);
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await context.route(url => url.origin !== origin, route => route.abort());
    await run({ app, browser, context, page, origin, url: origin + base });
  } finally {
    await browser.close();
    await new Promise((resolve) => app.server.close(resolve));
  }
}

test('recipe message previews preserve the exact dish with or without a Pages mount', { timeout: 90000 }, async () => {
  for (const base of ['/', '/va-dunu/']) {
    await withApp(base, async ({ page, url }) => {
      for (const [slug, id, label] of [
        ['party-jollof', 'VD-009', /Party Jollof/],
        ['light-soup', 'VD-023', /Light Soup/],
      ]) {
        await page.goto(url + 'r/' + slug + '.html');
        await page.locator('.recipe-reading').getByRole('heading', { level: 1, name: label }).waitFor();
        assert.equal(page.url(), url + '#/recipe/' + id);
      }
    });
  }
});

const heading = (page) => page.getByRole('heading', { name: 'Page not found', exact: true });
const home = (page) => page.getByRole('button', { name: 'Start cooking', exact: true });

test('phone web: malformed or removed destinations recover without rendering a different item', { timeout: 90000 }, async () => {
  for (const base of ['/', '/va-dunu/']) {
    await withApp(base, async ({ page, url }) => {
      await page.goto(url);
      await home(page).waitFor();
      await page.evaluate(() => {
        window.cameraRequests = 0;
        Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
          value: () => { window.cameraRequests++; return Promise.reject(new Error('Camera must stay off')); },
        });
      });
      const scannerTrigger = page.getByRole('button', { name: 'Preview the kit lid scanner', exact: true });
      await scannerTrigger.click();
      const scanner = page.getByRole('dialog', { name: 'Lid verification isn’t open yet' });
      const closeScanner = scanner.getByRole('button', { name: 'Close scanner' });
      await scanner.waitFor();
      assert(await closeScanner.evaluate(button => document.activeElement === button));
      assert.equal(await scanner.locator('input, video').count(), 0);
      await page.keyboard.press('Shift+Tab');
      assert(await scanner.evaluate(dialog => dialog.contains(document.activeElement)));
      await page.keyboard.press('Escape');
      await scanner.waitFor({ state: 'hidden' });
      assert(await scannerTrigger.evaluate(button => document.activeElement === button));
      await scannerTrigger.click();
      assert.equal(await page.evaluate(() => window.cameraRequests), 0);
      await scanner.getByRole('button', { name: 'Browse kit previews' }).click();
      await page.waitForURL('**/#/shop');
      await scanner.waitFor({ state: 'hidden' });
      await page.goto(url + '#/recipe/VD-009');
      await page.getByRole('heading', { name: /Party Jollof/ }).first().waitFor();
      await page.goto(url + '#/recipe/DOES-NOT-EXIST');
      await heading(page).waitFor();
      assert(await heading(page).evaluate(element => element === document.activeElement));
      const recoveryHelp = page.getByRole('navigation', { name: 'Page recovery' }).getByRole('link', { name: 'Preview help' });
      assert.equal(await recoveryHelp.getAttribute('href'), base + 'about-preview.html');
      assert.equal(await page.getByRole('button', { name: 'Cook step-by-step' }).count(), 0);
      await page.goBack();
      await page.getByRole('heading', { name: /Party Jollof/ }).first().waitFor();
      const bad = [
        '#/recipe/VD-039', '#/recipe/%ZZ', '#/recipe/VD-009/extra', '#/recipe/KIT-JOLLOF', '#/kit/VD-009',
        '#/shop/FORGE-999', '#/dinner/no-preset', '#/partners/chef/wrong',
        '#/partners/studio/not-a-tab', '#/unknown', 'product-not-found',
      ];
      for (const route of bad) {
        await page.goto(url + route);
        await heading(page).waitFor();
      }
      await page.getByRole('link', { name: 'Go to Va Dunu home', exact: true }).click();
      await home(page).waitFor();
      await page.goto(url + 'about-preview.html#offline');
      await page.getByRole('heading', { name: 'Cooking offline and updating' }).waitFor();
      await page.goto(url + '#/kit/KIT-JOLLOF');
      await page.getByText(/concept ingredient list/i).waitFor();
      await page.goto(url + '#/shop/FORGE-02');
      await page.getByText(/Archived Forge concept/i).waitFor();
      for (const route of ['#/dinner/friday-jollof-fire', '#/partners/studio/wholesale', '#/partners/chef/PTN-US-01', '#/atlas', '#/pantry']) {
        await page.goto(url + route);
        await page.locator('main').first().waitFor();
        assert.equal(await heading(page).count(), 0, 'known route ' + route);
      }
    });
  }
});

const controlled = (page) => page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { polling: 100 });
const cached = (page, suffix) => page.waitForFunction(async (tail) => {
  for (const name of await caches.keys()) {
    const cache = await caches.open(name);
    if ((await cache.keys()).some((request) => new URL(request.url).pathname.endsWith(tail))) return true;
  }
  return false;
}, suffix, { polling: 100, timeout: 10000 });
const readRelease = (page) => page.locator('meta[name="fixture-release"]').getAttribute('content');

test('installed web app upgrades from v17, refreshes online, and keeps lists on a warm offline reopen', { timeout: 90000 }, async () => {
  for (const base of ['/', '/va-dunu/']) {
    await withApp(base, async ({ app, context, page, origin, url }) => {
      const unrelatedName = 'another-app-cache';
      app.legacy(true);
      await page.goto(url);
      await home(page).waitFor();
      await controlled(page);
      await page.evaluate(async (cacheName) => {
        await caches.open(cacheName);
        localStorage.setItem('va-dunu-v2-market', JSON.stringify([{
          id: 'kept', name: 'Tomatoes', amountLabel: '4 tomatoes', marketSection: 'Produce',
          sourceLabel: 'Old list', checked: false,
        }]));
        localStorage.setItem('va-dunu-v2-cooklogs', JSON.stringify({
          'VD-009': { recipeId: 'VD-009', date: '2026-11-29', cookModeUsed: 'scratch',
            guestsCookedFor: 4, rating: 5, notes: 'Kept through upgrade', verdict: 'House Favorite' },
        }));
      }, unrelatedName);
      assert.equal(await readRelease(page), 'A');

      app.legacy(false);
      app.release('B');
      // A tab controlled by v17 must first receive and activate the new worker.
      await page.evaluate(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        const changed = new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
        await registration.update();
        await changed;
      });
      await page.getByText('An update is ready.', { exact: true }).waitFor();
      assert.equal(await readRelease(page), 'A', 'upgrade must not reload a running tab');
      await page.reload();
      await home(page).waitFor();
      assert.equal(await readRelease(page), 'B', 'first refresh under the new worker');
      await cached(page, '/__va_dunu_offline_snapshot__');
      await context.setOffline(true);
      await page.getByText('You’re offline.', { exact: true }).waitFor();
      await context.setOffline(false);
      await page.getByText('You’re offline.', { exact: true }).waitFor({ state: 'hidden' });

      // Signed-in/API/private endpoints are intentionally simulated with no real data.
      const probe = [origin + '/api/audit-private', url + 'private-test/probe.txt', url + 'mobile/audit-probe'];
      for (const address of probe) assert.match(await page.evaluate((p) => fetch(p).then(r => r.text()), address), /^never-cache-/);
      assert.deepEqual(await page.evaluate(async (paths) => {
        const present = [];
        for (const path of paths) if (await caches.match(path)) present.push(path);
        return present;
      }, probe), []);
      assert((await page.evaluate(() => caches.keys())).includes(unrelatedName));

      // A partially delivered next build cannot displace the last complete one.
      app.failEntry(true);
      app.release('C');
      const candidateResult = await page.evaluate(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        const previous = navigator.serviceWorker.controller;
        const finished = new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('Candidate did not settle')), 10000);
          registration.addEventListener('updatefound', () => {
            const candidate = registration.installing;
            if (!candidate) {
              clearTimeout(timeout);
              reject(new Error('No installing candidate'));
              return;
            }
            const inspect = () => {
              if (!['redundant', 'activated'].includes(candidate.state)) return;
              clearTimeout(timeout);
              resolve({
                state: candidate.state,
                keptController: navigator.serviceWorker.controller === previous,
                keptActive: registration.active === previous,
              });
            };
            candidate.addEventListener('statechange', inspect);
            inspect();
          }, { once: true });
        });
        const [result] = await Promise.all([finished, registration.update()]);
        return result;
      });
      for (let attempt = 0; attempt < 80 && app.failedAssets() === 0; attempt++) await delay(100);
      assert(app.failedAssets() > 0, 'candidate install attempted to fetch the failing bundle');
      assert.deepEqual(candidateResult, { state: 'redundant', keptController: true, keptActive: true });

      // Let the real worker see a network error, even on Chrome versions that
      // only apply Playwright's offline emulation to the page's own requests.
      // Keep C incomplete: reloading can trigger a second worker update.
      app.dropNetwork(true);
      await page.reload();
      await home(page).waitFor();
      assert(app.droppedRequests() > 0, 'offline reopen exercised the network fallback');
      assert.equal(await readRelease(page), 'B');
      const data = await page.evaluate(() => ({
        list: JSON.parse(localStorage.getItem('va-dunu-v2-market')),
        log: JSON.parse(localStorage.getItem('va-dunu-v2-cooklogs')),
      }));
      assert.equal(data.list[0].amountLabel, '4 tomatoes');
      assert.equal(data.log['VD-009'].notes, 'Kept through upgrade');

      app.release('A');
      app.failEntry(false);
      app.dropNetwork(false);
      await page.reload();
      await home(page).waitFor();
      assert.equal(await readRelease(page), 'A', 'rollback must refresh from the network');
    });
  }
});
