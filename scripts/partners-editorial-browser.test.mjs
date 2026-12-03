import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

const require = createRequire(import.meta.url);
const origin = 'http://127.0.0.1:4210';

test('Partners makes a clear, local-only host plan and a separate Chef Studio front door', { timeout: 90000 }, async () => {
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4210', '--strictPort'], { stdio: 'ignore' });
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
      await page.goto(origin + '/#/partners');
      const front = page.getByRole('region', { name: 'Good food. Great company.' });
      await front.waitFor();
      assert.match(await front.innerText(), /Bookings aren’t open/);
      assert.equal(await page.getByRole('button', { name: /invited.*sign in/i }).count(), 0);
      const jump = front.getByRole('button', { name: 'Plan a gathering' });
      const box = await jump.boundingBox();
      assert(box && box.height >= 44 && box.y + box.height <= 844);
      const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
      assert(await noOverflow(), `Hosting overflow at ${width}px`);
      if (process.env.PARTNERS_CAPTURE_DIR && width !== 320) await front.screenshot({ path: `${process.env.PARTNERS_CAPTURE_DIR}/partners-front-${width}.png` });
      await jump.press('Enter');
      const planHeading = page.getByRole('heading', { name: 'Start with the gathering' });
      assert(await planHeading.evaluate(node => node === document.activeElement));
      await page.getByRole('spinbutton', { name: 'Guests' }).fill('18');
      await page.getByRole('button', { name: /I’ll cook/ }).press('Enter');
      assert.equal(await page.getByRole('heading', { name: /what a cook could offer/ }).count(), 0);
      const show = page.getByRole('button', { name: 'View my plan' });
      await show.press('Enter');
      const brief = page.getByRole('textbox', { name: 'Gathering plan' });
      assert.match(await brief.inputValue(), /18 guests/);
      assert.match(await brief.inputValue(), /not a booking/);
      assert.equal(await brief.getAttribute('readonly'), '');
      await page.getByRole('button', { name: 'Hide plan' }).press('Enter');
      await brief.waitFor({ state: 'hidden' });
      await front.getByRole('link', { name: 'Explore Chef Studio' }).press('Enter');
      await page.waitForURL('**/#/partners/studio');
      await page.getByRole('heading', { name: 'Chef Studio', exact: true }).waitFor();
      assert.match(await page.locator('main').innerText(), /Professional access isn’t open to the public/);
      assert.equal(await page.getByRole('button', { name: /sign in/i }).count(), 0);
      assert(await noOverflow(), `Studio overflow at ${width}px`);
      await page.goto(origin + '/#/partners/studio/wholesale');
      await page.getByRole('heading', { name: 'Wholesale & equipment preview' }).waitFor();
      await page.goto(origin + '/#/partners/chef/PTN-US-01');
      await page.getByRole('heading', { name: 'Potomac Gold Kitchen' }).waitFor();
      assert.match(await page.locator('main').innerText(), /Example kitchen/);
      assert.deepEqual(networkEffects, [], 'public previews must neither call Hosting nor write');
      await page.close();
    }
  } finally {
    await browser?.close();
    if (vite.exitCode === null) { vite.kill(); await once(vite, 'exit'); }
  }
});
