import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import test from 'node:test';

const origin = 'http://127.0.0.1:4191';
test('retired cookware goes to recovery; kits, recipes, and saved records remain', { timeout: 90000 }, async () => {
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4191', '--strictPort'], { stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 40 && vite.exitCode === null; i++) {
      try { if ((await fetch(origin)).ok) { ready = true; break; } } catch { /* server starting */ }
      await delay(250);
    }
    assert(ready);
    const { chromium } = createRequire(import.meta.url)(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true });
    for (const [width, theme] of [[320, 'light'], [390, 'dark'], [1440, 'light']]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, serviceWorkers: 'block' });
      const effects = [];
      await page.addInitScript(theme => {
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme));
        localStorage.setItem('va-dunu-v2-cart', JSON.stringify([
          { id: 'legacy', productId: 'GEAR-DUTCHOVEN', name: 'Archived pot', category: 'Cookware', variantLabel: '', unitPriceUsd: 185, quantity: 1 },
        ]));
      }, theme);
      await page.route('**/*', route => {
        const req = route.request();
        if (req.method() !== 'GET' || req.url().includes('/api/preorders')) effects.push(req.url());
        if (!req.url().startsWith(origin + '/') || req.method() !== 'GET') return route.abort();
        if (new URL(req.url()).pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: {} });
        return route.continue();
      });
      for (const route of ['forge', 'FORGE-01', 'FORGE-06', 'FORGE-SUITE']) {
        await page.goto(origin + '/#/shop/' + route);
        await page.getByRole('navigation', { name: 'Page recovery' }).waitFor();
        assert.equal(await page.getByRole('button', { name: 'Bookmark this concept' }).count(), 0);
      }
      await page.goto(origin + '/#/shop');
      const tabs = page.getByRole('navigation', { name: 'Shop collections' });
      await tabs.waitFor();
      assert.deepEqual(await tabs.getByRole('link').allTextContents(), ['Meal kits', 'Bundles', 'Pantry Bases']);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.getByRole('button', { name: 'Open preview bag and fresh list (0 items)', exact: true }).click();
      const bag = page.getByRole('dialog', { name: 'Preview bag and fresh grocery list' });
      await bag.getByText(/Nothing saved yet/).waitFor();
      assert.equal(await bag.getByText('Archived pot').count(), 0);
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('va-dunu-v2-cart')).at(0).id), 'legacy');
      await page.goto(origin + '/#/recipe/VD-009');
      await page.getByRole('heading', { name: 'Party Jollof', exact: true }).waitFor();
      assert.equal(await page.getByText('Wide-Floor Jollof Dutch Oven').count(), 0);
      assert.deepEqual(effects, []);
      await page.close();
    }
  } finally {
    await browser?.close();
    vite.kill();
  }
});
