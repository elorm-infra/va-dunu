import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

const require = createRequire(import.meta.url);
const origin = 'http://127.0.0.1:4208';
const clip = '/audio/pronunciations/phrase-woezor-va-du-nu.mp3';

test('Volta editorial cover links to food, place and pantry without changing Cook Mode', { timeout: 90000 }, async () => {
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4208', '--strictPort'], { stdio: 'ignore' });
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
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      page.setDefaultTimeout(9000);
      await page.addInitScript(({ theme, width }) => {
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme));
        if (width === 320) document.documentElement.style.fontSize = '20px';
      }, { width, theme });
      const writes = [];
      let clipRequests = 0;
      await page.route('**/*', route => {
        const req = route.request();
        const url = new URL(req.url());
        if (req.method() !== 'GET') writes.push(req.method());
        if (url.origin !== origin || req.method() !== 'GET') return route.abort();
        if (url.pathname === clip) {
          clipRequests++;
          if (width === 390) return route.abort();
        }
        if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Local preview' } });
        return route.continue();
      });
      await page.goto(origin);
      await page.getByRole('button', { name: 'Start cooking', exact: true }).waitFor();
      const cover = page.getByRole('region', { name: 'Where the lagoon meets the table.' });
      await cover.waitFor();
      assert.equal(clipRequests, 0);
      const coverBody = cover.getByRole('link', { name: 'Cook fetri detsi' });
      assert.equal(await coverBody.getAttribute('href'), '#/recipe/VD-026');
      assert.deepEqual(await cover.getByRole('navigation').getByRole('link').evaluateAll((links) => links.map((link) => link.getAttribute('href'))), ['#/recipe/VD-026', '#/atlas', '#/pantry']);
      const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
      assert(await noOverflow());
      await cover.getByRole('button', { name: 'Hear the Ewe welcome' }).press('Enter');
      if (width === 390) {
        await cover.getByRole('status').getByText(/Audio is unavailable/).waitFor();
        assert.equal(await cover.locator('[lang="ee"]').count(), 1);
      } else {
        await cover.getByRole('button', { name: 'Pause welcome' }).waitFor();
        await cover.getByRole('button', { name: 'Pause welcome' }).click();
      }
      assert(clipRequests > 0);
      if (process.env.VOLTA_CAPTURE_DIR && width !== 320) await cover.screenshot({ path: `${process.env.VOLTA_CAPTURE_DIR}/volta-cover-${width}.png` });
      await coverBody.press('Enter');
      await page.waitForURL((url) => url.hash === '#/recipe/VD-026');
      const note = page.getByRole('complementary', { name: 'Cook’s margin note' });
      await note.waitFor();
      assert.match(await note.innerText(), /Vivid emerald okra rings/);
      const step = page.locator('.volta-note-step');
      assert.match(await step.innerText(), /Add okra/);
      assert.equal(await step.getByRole('button', { name: 'Start 6 min timer' }).count(), 1);
      assert(await noOverflow());
      if (process.env.VOLTA_CAPTURE_DIR && width !== 320) await step.screenshot({ path: `${process.env.VOLTA_CAPTURE_DIR}/volta-note-${width}.png` });
      await page.goto(origin + '/#/recipe/VD-009');
      assert.equal(await page.getByRole('complementary', { name: 'Cook’s margin note' }).count(), 0);
      assert.deepEqual(writes, []);
      await page.close();
    }
  } finally {
    await browser?.close();
    if (vite.exitCode === null) { vite.kill(); await once(vite, 'exit'); }
  }
});
