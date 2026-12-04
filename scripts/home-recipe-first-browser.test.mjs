import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

const require = createRequire(import.meta.url);
const origin = 'http://127.0.0.1:4211';

test('Home leads with cooking and keeps the complete catalog reachable', { timeout: 90000 }, async () => {
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4211', '--strictPort'], { stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 40 && vite.exitCode === null; i++) {
      try { if ((await fetch(origin)).ok) { ready = true; break; } } catch { /* Preview is starting. */ }
      await delay(250);
    }
    assert(ready && vite.exitCode === null);
    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true });
    for (const [width, theme] of [[320, 'light'], [390, 'dark'], [1440, 'light']]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      page.setDefaultTimeout(9000);
      await page.addInitScript(({ theme, width }) => {
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme));
        if (width === 320) document.documentElement.style.fontSize = '20px';
      }, { width, theme });
      const networkEffects = [];
      await page.route('**/*', route => {
        const req = route.request();
        const url = new URL(req.url());
        if (req.method() !== 'GET' || url.pathname.startsWith('/api/hosting/')) networkEffects.push(req.method() + ' ' + url.pathname);
        if (url.origin !== origin || req.method() !== 'GET') return route.abort();
        if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Local preview' } });
        return route.continue();
      });
      await page.goto(origin);
      await page.getByRole('button', { name: 'Start cooking', exact: true }).waitFor();
      await page.getByRole('region', { name: 'Where the lagoon meets the table.' }).waitFor();
      const picks = page.getByRole('region', { name: 'Tonight’s picks' });
      const catalog = page.getByRole('region', { name: 'Browse the recipes' });
      const outro = page.getByRole('region', { name: 'Shop and hosting previews' });
      const before = await picks.evaluate((node) => Boolean(node.compareDocumentPosition(document.getElementById('cook-catalog')) & Node.DOCUMENT_POSITION_FOLLOWING));
      assert(before);
      assert(await catalog.evaluate((node) => Boolean(node.compareDocumentPosition(document.querySelector('.home-outro')) & Node.DOCUMENT_POSITION_FOLLOWING)));
      assert.equal(await picks.getByRole('article').count(), 4);
      const photos = await picks.locator('img').evaluateAll((elements) => elements.map((element) => element.getAttribute('src')));
      assert.equal(new Set(photos).size, 4);
      assert.equal(await catalog.getByRole('article').count(), 8);
      await catalog.getByRole('button', { name: 'Show 8 more recipes' }).press('Enter');
      assert.equal(await catalog.getByRole('article').count(), 16);
      assert(await catalog.getByRole('article').nth(7).getByRole('link').evaluate((node) => node === document.activeElement));
      const category = catalog.getByRole('combobox', { name: 'Category' });
      await category.selectOption('Rice & Beans');
      assert.match(await catalog.getByRole('article').first().innerText(), /Rice & Beans/);
      await category.selectOption('All');
      await catalog.getByText('More recipe filters', { exact: true }).press('Enter');
      await catalog.getByRole('combobox', { name: 'Filter by region' }).selectOption('central-fante');
      assert.equal(await catalog.getByRole('combobox', { name: 'Filter by region' }).inputValue(), 'central-fante');
      const search = catalog.getByRole('searchbox', { name: /Search Ghanaian meals/ });
      await search.fill('no-matching-dish-here');
      await catalog.getByRole('heading', { name: 'No recipes match' }).waitFor();
      await catalog.getByRole('button', { name: 'Clear search and filters' }).press('Enter');
      assert(await search.evaluate((node) => node === document.activeElement));
      assert.equal(await catalog.getByRole('article').count(), 8);
      await catalog.getByRole('button', { name: 'Cook with what you have' }).press('Enter');
      const matcher = catalog.getByRole('region', { name: 'What is in your kitchen right now?' });
      const rice = matcher.getByRole('button', { name: 'Rice', exact: true });
      const plants = matcher.getByRole('button', { name: 'Ripe Plantains', exact: true });
      const empty = matcher.getByText('Choose an ingredient to see recipe ideas.', { exact: true });
      await empty.waitFor();
      assert.equal(await matcher.locator('[aria-pressed="true"]').count(), 0);
      assert.equal(await matcher.getByRole('article').count(), 0);
      await plants.press('Enter');
      assert.equal(await plants.getAttribute('aria-pressed'), 'true');
      assert((await plants.boundingBox()).height >= 44);
      await matcher.getByRole('status').getByText(/recipe ideas/i).waitFor();
      assert((await matcher.getByRole('article').count()) > 0);
      assert.match(await matcher.getByRole('article').first().innerText(), /Approximate pantry match: Ripe Plantains/i);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      await matcher.getByRole('button', { name: 'Clear selection' }).press('Enter');
      await empty.waitFor();
      assert(await rice.evaluate(node => node === document.activeElement));
      await rice.press('Enter');
      const result = matcher.getByRole('article').first().getByRole('link');
      const recipe = await result.getAttribute('href');
      const recipeTitle = await result.innerText();
      await result.press('Enter');
      await page.waitForURL(url => url.hash === recipe);
      await page.getByRole('heading', { name: recipeTitle, exact: true }).first().waitFor();
      await page.goBack();
      await search.waitFor();
      if (process.env.HOME_CAPTURE_DIR && width !== 320) await picks.screenshot({ path: `${process.env.HOME_CAPTURE_DIR}/home-picks-${width}.png` });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      await search.fill('Fetri Detsi');
      await catalog.getByRole('link', { name: /Fetri Detsi/ }).first().press('Enter');
      await page.waitForURL((url) => url.hash === '#/recipe/VD-026');
      await page.goBack();
      await outro.getByRole('link', { name: 'Explore Shop' }).waitFor();
      assert.deepEqual(networkEffects, []);
      await page.close();
    }
  } finally {
    await browser?.close();
    if (vite.exitCode === null) { vite.kill(); await once(vite, 'exit'); }
  }
});
