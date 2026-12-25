import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { loadConfigFromFile } from 'vite';

const require = createRequire(import.meta.url);
const dist = resolve('dist');
const oldWorker = await readFile(new URL('./fixtures/legacy-sw-v17.js', import.meta.url), 'utf8');
const mime = {
  '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon',
};

function appServer(base) {
  let release = 'A';
  let legacy = false;
  let failEntry = false;
  let failedAssets = 0;
  let immutableAssets = false;
  let dropNetwork = false;
  let droppedRequests = 0;
  const requests = [];
  const overrides = new Map();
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
      let body = overrides.has(asset) ? overrides.get(asset) : await readFile(file);
      const markedHead = `<head><meta name="fixture-release" content="${release}">`;
      if (asset === 'sw.js') {
        const buildId = createHash('sha256').update(release).digest('hex').slice(0, 20);
        body = legacy ? oldWorker : body.toString()
          .replace(/"id":"[a-f0-9]{20}"/, `"id":"${buildId}"`)
          .replace('<head>', JSON.stringify(markedHead).slice(1, -1));
      }
      if (asset === 'index.html') body = body.toString().replace('<head>', markedHead);
      if (asset === 'audio/manifest.json') {
        const etag = '"' + createHash('sha256').update(body).digest('hex').slice(0, 16) + '"';
        if (req.headers['if-none-match'] === etag) {
          requests.push({ asset, status: 304, bytes: 0 });
          res.writeHead(304, { 'Cache-Control': 'no-cache', ETag: etag });
          return res.end();
        }
        requests.push({ asset, status: 200, bytes: body.length });
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache', ETag: etag });
        return res.end(body);
      }
      const isLongCacheMedia = /^(images|audio)\//.test(asset);
      const isImmutableAsset = immutableAssets && asset.startsWith('assets/');
      const cacheControl = isImmutableAsset
        ? 'public, max-age=31536000, immutable'
        : isLongCacheMedia
          ? 'public, max-age=86400, stale-while-revalidate=604800'
          : 'no-cache';
      const bytes = Buffer.isBuffer(body) ? body.length : Buffer.byteLength(body);
      requests.push({ asset, status: 200, bytes });
      res.writeHead(200, {
        'Content-Type': mime[ext] || 'application/octet-stream',
        'Cache-Control': cacheControl,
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
    immutableAssets(next) { immutableAssets = next; },
    dropNetwork(next) { dropNetwork = next; },
    droppedRequests() { return droppedRequests; },
    requests() { return [...requests]; },
    clearRequests() { requests.length = 0; },
    overrideAsset(asset, buf) { if (buf === undefined) overrides.delete(asset); else overrides.set(asset, buf); },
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
      assert.equal(await page.getByRole('button', { name: 'Preview the kit lid scanner', exact: true }).count(), 0);
      assert.equal(await page.evaluate(() => window.cameraRequests), 0);
      await page.goto(url + '#/recipe/VD-009');
      await page.getByRole('heading', { name: /Party Jollof/ }).first().waitFor();
      await page.goto(url + '#/recipe/DOES-NOT-EXIST');
      await heading(page).waitFor();
      assert(await page.locator('main#main-content').evaluate(element => element === document.activeElement));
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
      await heading(page).waitFor();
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

test('warm static media serves cache-first online, manifest revalidates 304 and falls back offline, and new build ID invalidates media', { timeout: 90000 }, async () => {
  const swText = await readFile(resolve(dist, 'sw.js'), 'utf8');
  const buildMatch = swText.match(/const BUILD = (\{.*\});/);
  assert(buildMatch, 'dist/sw.js must embed BUILD metadata');
  const buildMeta = JSON.parse(buildMatch[1]);
  const sampleImage = buildMeta.warm.find((p) => p.startsWith('images/'));
  const sampleIcon = buildMeta.warm.find((p) => p.startsWith('icons/'));
  const sampleAudio = buildMeta.warm.find((p) => p.startsWith('audio/') && p.endsWith('.mp3'));
  assert(sampleImage && sampleIcon && sampleAudio, 'BUILD.warm must include image, icon, and audio entries');

  for (const base of ['/', '/va-dunu/']) {
    await withApp(base, async ({ app, page, url }) => {
      await page.goto(url);
      await home(page).waitFor();
      await controlled(page);
      // Reload once so the new worker controls all subresource fetches from start to finish.
      await page.reload();
      await home(page).waitFor();

      // 1. First fetch of image, icon, and non-Range audio warms Cache Storage.
      app.clearRequests();
      const firstLengths = await page.evaluate(async (paths) => {
        const out = {};
        for (const p of paths) {
          const res = await fetch(p);
          out[p] = (await res.arrayBuffer()).byteLength;
        }
        return out;
      }, [sampleImage, sampleIcon, sampleAudio]);
      for (const p of [sampleImage, sampleIcon, sampleAudio]) {
        assert(firstLengths[p] > 0, `expected non-empty response for ${p}`);
        await cached(page, '/' + p);
      }

      // 2. Repeat online loads of warmed image, icon, and non-Range audio transfer 0 bytes from origin.
      app.clearRequests();
      const repeatLengths = await page.evaluate(async (paths) => {
        const out = {};
        for (const p of paths) {
          const res = await fetch(p);
          out[p] = (await res.arrayBuffer()).byteLength;
        }
        return out;
      }, [sampleImage, sampleIcon, sampleAudio]);
      assert.deepEqual(repeatLengths, firstLengths);
      const mediaOriginHits = app.requests().filter((r) => [sampleImage, sampleIcon, sampleAudio].includes(r.asset));
      assert.deepEqual(mediaOriginHits, [], `repeat online loads must not hit origin for ${base}`);

      // 3. audio/manifest.json hits the origin online, honors 304 Not Modified, picks up updates, and falls back offline.
      app.clearRequests();
      const manifestFirst = await page.evaluate(() => fetch('audio/manifest.json').then((r) => r.text()));
      assert(manifestFirst.length > 0);
      const manifestHit1 = app.requests().filter((r) => r.asset === 'audio/manifest.json');
      assert.equal(manifestHit1.length, 1, 'online manifest fetch must contact origin');
      assert([200, 304].includes(manifestHit1[0].status));

      app.clearRequests();
      const manifestSecond = await page.evaluate(() => fetch('audio/manifest.json').then((r) => r.text()));
      assert.equal(manifestSecond, manifestFirst);
      const manifestHit2 = app.requests().filter((r) => r.asset === 'audio/manifest.json');
      assert.equal(manifestHit2.length, 1, 'repeat online manifest fetch must contact origin');
      assert.equal(manifestHit2[0].status, 304, 'unchanged manifest must honor conditional 304 Not Modified revalidation');

      const updatedManifest = JSON.stringify({ ...JSON.parse(manifestFirst), _testRevision: 'v2' });
      app.overrideAsset('audio/manifest.json', Buffer.from(updatedManifest));
      app.clearRequests();
      const manifestUpdated = await page.evaluate(() => fetch('audio/manifest.json').then((r) => r.text()));
      assert.equal(manifestUpdated, updatedManifest, 'updated manifest must be fetched fresh online');
      const manifestHit3 = app.requests().filter((r) => r.asset === 'audio/manifest.json');
      assert.equal(manifestHit3.length, 1);
      assert.equal(manifestHit3[0].status, 200);

      app.dropNetwork(true);
      const manifestOffline = await page.evaluate(() => fetch('audio/manifest.json').then((r) => r.text()));
      assert.equal(manifestOffline, updatedManifest, 'offline manifest fetch must fall back to Cache Storage');
      app.dropNetwork(false);
      app.overrideAsset('audio/manifest.json', undefined);

      // 4. A new BUILD.id invalidates cached static media and serves the updated asset after activation.
      const originalBytes = await readFile(resolve(dist, sampleIcon));
      const updatedBytes = Buffer.concat([originalBytes, Buffer.from('updated-media-marker')]);
      app.overrideAsset(sampleIcon, updatedBytes);
      app.release('MEDIA-UPDATE');
      await page.evaluate(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        const changed = new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
        await registration.update();
        await changed;
      });
      app.clearRequests();
      const updatedLength = await page.evaluate((p) => fetch(p).then((r) => r.arrayBuffer()).then((b) => b.byteLength), sampleIcon);
      assert.equal(updatedLength, updatedBytes.length, 'updated service worker must serve new media bytes');
      assert.equal(app.requests().filter((r) => r.asset === sampleIcon).length, 1, 'first fetch under new BUILD.id must fetch from origin');

      app.clearRequests();
      const updatedRepeatLength = await page.evaluate((p) => fetch(p).then((r) => r.arrayBuffer()).then((b) => b.byteLength), sampleIcon);
      assert.equal(updatedRepeatLength, updatedBytes.length);
      assert.equal(app.requests().filter((r) => r.asset === sampleIcon).length, 0, 'subsequent fetch under new BUILD.id must hit Cache Storage');
    });
  }
});

test('modifying a file inside images/, icons/, or audio/ produces a new BUILD.id in dist/sw.js', { timeout: 30000 }, async () => {
  const loaded = await loadConfigFromFile({ command: 'build', mode: 'production' }, resolve('vite.config.ts'));
  assert(loaded?.config?.plugins, 'failed to load vite.config.ts');
  const plugin = loaded.config.plugins.flat().find((p) => p && typeof p === 'object' && p.name === 'va-dunu-public-offline-snapshot');
  assert(plugin && typeof plugin.writeBundle === 'function', 'va-dunu-public-offline-snapshot plugin not found');

  const swSource = await readFile(resolve('public/sw.js'), 'utf8');
  const distSw = await readFile(resolve(dist, 'sw.js'), 'utf8');
  const buildMatch = distSw.match(/const BUILD = (\{.*\});/);
  assert(buildMatch);
  const buildMeta = JSON.parse(buildMatch[1]);
  const fakeBundle = Object.fromEntries(
    [...buildMeta.entryAssets, ...buildMeta.lazyAssets].map((asset) => [asset, {}]),
  );

  const tmpDir = await mkdtemp(join(tmpdir(), 'va-dunu-build-id-'));
  try {
    await cp(dist, tmpDir, { recursive: true });
    const runBuildId = async () => {
      await writeFile(join(tmpDir, 'sw.js'), swSource, 'utf8');
      plugin.writeBundle({ dir: tmpDir }, fakeBundle);
      const out = await readFile(join(tmpDir, 'sw.js'), 'utf8');
      const m = out.match(/"id":"([a-f0-9]{20})"/);
      assert(m, 'BUILD.id missing from generated sw.js');
      return m[1];
    };

    const baselineId = await runBuildId();
    for (const folder of ['images/', 'icons/', 'audio/']) {
      const target = buildMeta.warm.find((p) => p.startsWith(folder) && p !== 'audio/manifest.json');
      assert(target, `missing warm asset in ${folder}`);
      const fullPath = join(tmpDir, target);
      const original = await readFile(fullPath);
      await writeFile(fullPath, Buffer.concat([original, Buffer.from('x')]));
      const nextId = await runBuildId();
      assert.notEqual(nextId, baselineId, `modifying ${target} must change BUILD.id`);
      await writeFile(fullPath, original);
      assert.equal(await runBuildId(), baselineId, `restoring ${target} must restore deterministic BUILD.id`);
    }
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test('first visit precaches entry shell from HTTP cache with 0 lazy chunk fetches and caches visited lazy chunks on demand', { timeout: 90000 }, async () => {
  const swText = await readFile(resolve(dist, 'sw.js'), 'utf8');
  const buildMatch = swText.match(/const BUILD = (\{.*\});/);
  assert(buildMatch, 'dist/sw.js must embed BUILD metadata');
  const buildMeta = JSON.parse(buildMatch[1]);
  assert(buildMeta.entryAssets.length > 0, 'BUILD.entryAssets must be non-empty');
  assert(buildMeta.lazyAssets.length > 0, 'BUILD.lazyAssets must be non-empty');

  const lazySet = new Set(buildMeta.lazyAssets);

  for (const base of ['/', '/va-dunu/']) {
    await withApp(base, async ({ app, page, url }) => {
      app.immutableAssets(true);

      await page.goto(url);
      await home(page).waitFor();
      await controlled(page);
      await cached(page, '/__va_dunu_offline_snapshot__');

      // 1. Entry assets are downloaded once by the page and copied from the HTTP cache on SW install (0 origin re-downloads).
      const initialRequests = app.requests();
      for (const entryAsset of buildMeta.entryAssets) {
        const hits = initialRequests.filter((r) => r.asset === entryAsset);
        assert.equal(
          hits.length,
          1,
          `entry asset ${entryAsset} must hit origin only once (no SW install re-download) for ${base}`,
        );
      }

      // 2. Zero lazy chunks are fetched during first visit and service worker install.
      const lazyInstallHits = initialRequests.filter((r) => lazySet.has(r.asset));
      assert.deepEqual(
        lazyInstallHits,
        [],
        `service worker install must fetch 0 lazy chunks for ${base}`,
      );

      // 3. Cache Storage contains all entry assets and 0 lazy chunks right after install.
      const cachedAssetPaths = await page.evaluate(async (basePath) => {
        const paths = [];
        for (const name of await caches.keys()) {
          const cache = await caches.open(name);
          for (const req of await cache.keys()) {
            const p = new URL(req.url).pathname;
            if (p.startsWith(basePath + 'assets/')) paths.push(p.slice(basePath.length));
          }
        }
        return paths.sort();
      }, base);
      assert.deepEqual(cachedAssetPaths, [...buildMeta.entryAssets].sort());

      // 4. Visiting a lazy route online fetches its lazy chunk(s) once and caches them in Cache Storage.
      app.clearRequests();
      await page.goto(url + '#/recipe/VD-009');
      await page.getByRole('heading', { name: /Party Jollof/ }).first().waitFor();

      const visitedLazyChunks = [...new Set(
        app.requests().map((r) => r.asset).filter((asset) => lazySet.has(asset)),
      )].sort();
      assert(
        visitedLazyChunks.length > 0,
        `visiting #/recipe/VD-009 must fetch at least one lazy chunk for ${base}`,
      );
      for (const chunk of visitedLazyChunks) {
        assert.equal(
          app.requests().filter((r) => r.asset === chunk).length,
          1,
          `lazy chunk ${chunk} should be fetched once on first visit for ${base}`,
        );
        await cached(page, '/' + chunk);
      }

      // 5. Reloading the visited lazy route serves the cached chunk(s) from Cache Storage with 0 origin hits.
      app.clearRequests();
      await page.reload();
      await page.getByRole('heading', { name: /Party Jollof/ }).first().waitFor();
      const repeatLazyHits = app.requests().filter((r) => visitedLazyChunks.includes(r.asset));
      assert.deepEqual(
        repeatLazyHits,
        [],
        `reloading a visited lazy route must serve chunks from Cache Storage with 0 origin hits for ${base}`,
      );

      // 6. Revisiting the cached lazy route offline also succeeds from Cache Storage.
      app.dropNetwork(true);
      await page.reload();
      await page.getByRole('heading', { name: /Party Jollof/ }).first().waitFor();
      app.dropNetwork(false);
    });
  }
});
