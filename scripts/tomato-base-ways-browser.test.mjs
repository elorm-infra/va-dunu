import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

const require = createRequire(import.meta.url);
const origin = 'http://127.0.0.1:4315';
const examples = [
  ['Party Jollof', 'VD-009', 'Build and taste the simmering stew base'],
  ['Waakye', 'VD-010', 'Rest, fluff, and set the Waakye table'],
  ['Corned Beef & Egg Stew', 'VD-043', 'Warm tomato stew base with crisp vegetables'],
];

test('Pantry tomato feature opens and focuses three exact scratch steps without writes', { timeout: 90000 }, async () => {
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4315', '--strictPort'], { stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 40 && vite.exitCode === null; i++) {
      try { if ((await fetch(origin)).ok) { ready = true; break; } } catch {}
      await delay(250);
    }
    assert(ready && vite.exitCode === null);
    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true });
    for (const [width, colorScheme] of [[320, 'light'], [390, 'dark'], [1440, 'light']]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, colorScheme, reducedMotion: 'reduce', serviceWorkers: 'block' });
      await page.addInitScript(theme => localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme)), colorScheme);
      const writes = [];
      await page.route('**/*', route => {
        const req = route.request();
        const url = new URL(req.url());
        if (req.method() !== 'GET') writes.push(req.method());
        if (url.origin !== origin || req.method() !== 'GET') return route.abort();
        return url.pathname.startsWith('/api/') ? route.fulfill({ status: 503, json: {} }) : route.continue();
      });
      await page.goto(origin + '/#/pantry');
      const feature = page.getByRole('region', { name: 'One base, three ways.' });
      await feature.waitFor();
      assert.equal(await feature.getByRole('listitem').count(), 3);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      for (const [label, id, title] of examples) {
        const link = feature.getByRole('link', { name: 'See the step in ' + label });
        await link.press('Enter');
        await page.waitForURL('**/#/recipe/' + id + '/tomato-base');
        await page.waitForFunction(t => {
          const heading = document.activeElement;
          if (heading?.id !== 'tomato-base-method-step' || !heading.textContent?.includes(t)) return false;
          const box = heading.getBoundingClientRect();
          return box.top >= 0 && box.bottom <= innerHeight;
        }, title);
        await page.getByRole('complementary', { name: 'Pantry note: tomato stew base' }).waitFor();
        assert.equal(await page.getByRole('heading', { name: 'Step-by-step method', exact: true }).count(), 1);
        await page.goBack();
        await feature.waitFor();
      }
      await page.goto(origin + '/#/kit/KIT-JOLLOF');
      await page.locator('.kit-edit-hero-allergens').getByText(/proposed Black Shito contains fish and crustacean shellfish/i).waitFor();
      await page.getByRole('region', { name: 'What’s inside' }).waitFor();
      await page.getByRole('region', { name: 'Add fresh' }).waitFor();
      await page.getByRole('link', { name: 'See where the base goes in scratch Jollof' }).press('Enter');
      await page.waitForFunction(() => document.activeElement?.id === 'tomato-base-method-step');
      assert.deepEqual(writes, []);
      await page.close();
    }
  } finally {
    await browser?.close();
    if (vite.exitCode === null) {
      const exit = once(vite, 'exit');
      vite.kill('SIGTERM');
      await exit;
    }
  }
});
