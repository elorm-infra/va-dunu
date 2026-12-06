import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const base = 'http://127.0.0.1:4196';

test('Techniques surfaces sensory cues and opens the recipe through keyboard-friendly cards', { timeout: 60000 }, async () => {
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4196', '--strictPort'], { stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 40 && vite.exitCode === null; attempt++) {
      try { if ((await fetch(base)).ok) { ready = true; break; } } catch { /* Starting. */ }
      await delay(250);
    }
    assert(ready && vite.exitCode === null, 'fresh Vite preview not available');
    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true });
    for (const [width, theme] of [[320, 'light'], [390, 'dark'], [1440, 'light']]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, colorScheme: theme, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const writes = [];
      await page.route('**/*', (route) => {
        const request = route.request();
        const url = new URL(request.url());
        if (request.method() !== 'GET') writes.push(request.method());
        if (url.origin !== base || request.method() !== 'GET') return route.abort();
        return route.continue();
      });
      await page.addInitScript(({ theme, width }) => {
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme));
        if (width === 320) document.documentElement.style.fontSize = '20px';
      }, { theme, width });
      await page.goto(base + '/#/pantry');
      await page.getByRole('button', { name: /^Techniques(?:\s|$)/ }).click();
      const section = page.getByRole('region', { name: 'Kitchen techniques' });
      const search = section.getByRole('searchbox', { name: 'Find a technique' });
      await search.waitFor();
      assert.equal(await section.locator('img, picture').count(), 0);
      const cards = section.getByRole('article');
      const newCard = section.getByRole('article',{name:'Drive smooth swallows (Banku, Akple & TZ)'});
      await newCard.waitFor();
      const fullCount = await cards.count();
      assert(fullCount > 4, 'the full catalog includes techniques outside Heat & Fire');
      assert.equal(await section.getByRole('status').innerText(), `${fullCount} techniques`);
      const searchTarget = await search.boundingBox();
      assert(searchTarget && searchTarget.height >= 44);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));

      const heat = section.getByRole('button', { name: 'Heat & Fire', exact: true });
      await heat.press('Enter');
      assert.equal(await heat.getAttribute('aria-pressed'), 'true');
      const filteredCount = await cards.count();
      assert(filteredCount > 0 && filteredCount < fullCount);
      assert.equal(await section.getByRole('status').innerText(), `${filteredCount} techniques`);
      assert.equal(await newCard.count(), 0, 'the Heat & Fire filter excludes a starch technique');
      await search.fill('no-such-technique');
      await section.getByRole('heading', { name: 'No techniques match' }).waitFor();
      await section.getByRole('button', { name: 'Clear search and filters' }).press('Enter');
      assert(await search.evaluate((element) => document.activeElement === element));
      assert.equal(await cards.count(), fullCount);
      assert.equal(await section.getByRole('status').innerText(), `${fullCount} techniques`);
      await search.fill('light soup');
      const card = section.getByRole('article', { name: 'Braise goat until tender' });
      await card.getByText('What to look for').waitFor();
      assert.match(await card.innerText(), /fork glides smoothly/);
      const details = card.locator('details');
      assert.equal(await details.getAttribute('open'), null);
      await card.locator('summary').press('Enter');
      assert.equal(await details.getAttribute('open'), '');
      assert.match(await card.innerText(), /Common mistake/);
      await card.getByRole('link', { name: /Light Soup/ }).press('Enter');
      await page.waitForURL(/#\/recipe\/VD-023$/);
      assert.deepEqual(writes, []);
      await page.close();
    }
  } finally {
    if (browser) await browser.close();
    if (vite.exitCode === null) { vite.kill('SIGTERM'); await once(vite, 'exit'); }
  }
});
