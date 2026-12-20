import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

const require = createRequire(import.meta.url);
const origin = 'http://127.0.0.1:4202';

test('Pantry Bases explains the concepts and keeps cooking and preview saving separate', { timeout: 60000 }, async () => {
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4202', '--strictPort'], { stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 40 && vite.exitCode === null; attempt++) {
      try { if ((await fetch(origin)).ok) { ready = true; break; } } catch { /* Preview is starting. */ }
      await delay(250);
    }
    assert(ready && vite.exitCode === null, 'fresh Vite preview unavailable');
    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true });
    for (const [width, theme] of [[320, 'light'], [390, 'dark'], [1440, 'light']]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      page.setDefaultTimeout(8000);
      await page.addInitScript(({ width, theme }) => {
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme));
        if (width === 320) document.documentElement.style.fontSize = '20px';
      }, { width, theme });
      const writes = [];
      await page.route('**/*', route => {
        const request = route.request();
        const url = new URL(request.url());
        if (request.method() !== 'GET') writes.push(request.method());
        if (url.origin !== origin || request.method() !== 'GET') return route.abort();
        if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Local preview' } });
        return route.continue();
      });
      await page.goto(origin + '/#/shop/pantry');
      const shelf = page.getByRole('region', { name: 'The Ghanaian pantry shelf.' });
      await shelf.waitFor();
      assert.match(await shelf.innerText(), /ordering isn’t open/i);
      assert.match(await shelf.innerText(), /serving ideas, not product packaging/i);
      assert.doesNotMatch(await shelf.innerText(), /lab.validated|single.origin|sustainab|months sealed|buy now|check out/i);
      const cards = shelf.getByRole('article');
      assert.equal(await cards.count(), 5);
      for (const card of await cards.all()) {
        assert.match(await card.innerText(), /example/i);
        const save = card.getByRole('button');
        assert.equal(await save.count(), 1);
        assert((await save.boundingBox()).height >= 44);
      }
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      const base = shelf.getByRole('article', { name: 'Tomato Stew Base' });
      const recipe = base.getByRole('link', { name: 'Party Jollof' });
      await recipe.press('Enter');
      await page.waitForURL('**/#/recipe/VD-009');
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('va-dunu-v2-cart') || '[]').length), 0);
      await page.goBack();
      await shelf.waitFor();
      await base.getByRole('button', { name: /^Save to preview bag\s*:\s*Tomato Stew Base$/ }).press('Enter');
      const drawer = page.getByRole('dialog', { name: 'Preview bag and fresh grocery list' });
      await drawer.waitFor();
      assert.match(await drawer.innerText(), /tomato stew base/i);
      const items = await page.evaluate(() => JSON.parse(localStorage.getItem('va-dunu-v2-cart')));
      assert.equal(items.length, 1);
      assert.equal(items[0].productId, 'PANTRY-STEW');
      assert.equal(items[0].category, 'Pantry Bases');
      assert.equal(items[0].quantity, 1);
      assert.equal(items[0].unitPriceUsd, 16);
      assert.equal(items[0].variantLabel, '32 oz (4 cups) · Powers 2 full meals (8–10 servings)');
      assert.deepEqual(writes, []);
      await page.close();
    }
  } finally {
    if (browser) await browser.close();
    if (vite.exitCode === null) { vite.kill('SIGTERM'); await once(vite, 'exit'); }
  }
});
