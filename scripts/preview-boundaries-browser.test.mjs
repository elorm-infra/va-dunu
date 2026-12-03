import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const forbidden = /verified home.cook reviews|allergen.free|free shipping|verified ghanaian chefs|store.ready cart prepared|open checkout|reserve your (?:pot|serial)/i;

test('public pages explain preview limits and a recipe can produce a local grocery list without a write', { timeout: 90000 }, async () => {
  const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
  const origin = 'http://127.0.0.1:4186';
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4186', '--strictPort'], { stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 40 && vite.exitCode === null; attempt++) {
      try {
        if ((await fetch(origin)).ok) { ready = true; break; }
      } catch {}
      await delay(250);
    }
    assert(ready && vite.exitCode === null, 'Vite preview did not start');
    browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true });
    for (const width of [390, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const writes = [];
      await page.route('**/*', async (route) => {
        const req = route.request();
        const url = new URL(req.url());
        if (!['GET', 'HEAD'].includes(req.method())) writes.push(req.method() + ' ' + url.pathname);
        if (url.origin !== origin) return route.abort();
        if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Public preview' } });
        return route.continue();
      });
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw new Error('Denied for test'); } } });
      });
      await page.goto(origin);
      await page.getByRole('button', { name: 'Start cooking', exact: true }).waitFor();
      assert.doesNotMatch(await page.locator('body').innerText(), forbidden);
      await page.keyboard.press('Control+k');
      await page.getByText('Live lid verification is not open', { exact: true }).waitFor();
      assert.doesNotMatch(await page.locator('body').innerText(), forbidden);
      await page.keyboard.press('Escape');
      await page.goto(origin + '/#/shop/pantry');
      await page.getByText('Black Shito', { exact: false }).first().waitFor();
      assert.doesNotMatch(await page.locator('body').innerText(), /lab.validated|sustainably harvested/i);
      await page.goto(origin);
      await page.getByRole('link', { name: /Preview help.*privacy/i }).click();
      await page.getByRole('heading', { name: 'Preview help and privacy' }).waitFor();
      await page.goto(origin + '/#/kit/KIT-JOLLOF');
      await page.getByRole('heading', { name: /Party Jollof/i }).first().waitFor();
      assert.doesNotMatch(await page.locator('body').innerText(), forbidden);
      await page.getByText(/concept ingredient list/i).waitFor();
      await page.goto(origin + '/#/recipe/VD-009');
      await page.getByRole('button', { name: /build grocery list/i }).first().click();
      const modal = page.getByRole('dialog', { name: 'Grocery shopping list' });
      await modal.waitFor();
      assert.doesNotMatch(await modal.innerText(), forbidden);
      const selected = modal.locator('.retail-pack-row').filter({ has: page.locator('input:checked') }).first();
      await selected.getByRole('button', { name: /^Increase/ }).click();
      const name = await selected.locator('.retail-pack-name').innerText();
      const badge = await selected.locator('.retail-pack-badge').innerText();
      await modal.getByRole('button', { name: 'Copy supermarket list' }).click();
      const list = modal.getByRole('textbox', { name: 'Grocery list text' });
      await list.waitFor();
      assert((await list.inputValue()).includes(name + ': ' + badge));
      await selected.getByRole('checkbox').uncheck();
      assert(!(await list.inputValue()).includes(name + ': ' + badge));
      assert.match(await modal.getByRole('link', { name: /^Search on/ }).getAttribute('href'), /^https:\/\//);
      assert.deepEqual(writes, [], 'Preview must never send a write');
      await page.close();
    }
  } finally {
    if (browser) await browser.close();
    if (vite.exitCode === null) { vite.kill('SIGTERM'); await once(vite, 'exit'); }
  }
});
