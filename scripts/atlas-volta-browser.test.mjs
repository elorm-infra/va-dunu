import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

const require = createRequire(import.meta.url);
const origin = 'http://127.0.0.1:4192';
const atlas = origin + '/#/atlas';
const clip = '/audio/pronunciations/phrase-woezor-va-du-nu.mp3';

test('Atlas offers a first-screen Volta recipe, welcome and keyboard map', { timeout: 60000 }, async () => {
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4192', '--strictPort'], { stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 45 && vite.exitCode === null; attempt++) {
      try { if ((await fetch(origin)).ok) { ready = true; break; } } catch { /* Starting. */ }
      await delay(200);
    }
    assert(ready && vite.exitCode === null, 'fresh Atlas preview not available');
    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true });

    for (const [width, height, mode] of [[320, 640, 'light'], [390, 844, 'dark'], [1440, 844, 'light']]) {
      const context = await browser.newContext({ viewport: { width, height }, colorScheme: mode, reducedMotion: 'reduce', serviceWorkers: 'block' });
      let audioRequests = 0;
      let blockAudio = false;
      const writes = [];
      await context.route('**/*', route => {
        const request = route.request();
        const url = new URL(request.url());
        if (request.method() !== 'GET') writes.push(request.method());
        if (url.origin !== origin || request.method() !== 'GET') return route.abort();
        if (url.pathname === clip) {
          audioRequests++;
          if (blockAudio) return route.abort();
        }
        return route.continue();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(9000);
      await page.addInitScript(theme => localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme)), mode);
      await page.goto(atlas);
      const start = page.getByRole('region', { name: 'Where the lagoon meets the table' });
      await start.waitFor();
      const cook = start.getByRole('button', { name: 'Cook fetri detsi' });
      const hear = start.getByRole('button', { name: 'Hear the welcome' });
      const box = await cook.boundingBox();
      assert(box && box.height >= 44 && box.y + box.height <= height, `recipe available in the first viewport at ${width}px`);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      assert.equal(audioRequests, 0, 'welcome does not autoplay');

      if (width === 390) {
        await hear.press('Enter');
        await start.getByRole('button', { name: 'Pause welcome' }).waitFor();
        assert(audioRequests > 0, 'plays the existing Volta clip');
        await page.reload();
        blockAudio = true;
        await hear.click();
        await start.getByRole('status').filter({ hasText: 'Audio is unavailable' }).waitFor();
        await start.getByText('Welcome · Come and eat!', { exact: false }).waitFor();
      }

      const mapTitle = page.getByRole('heading', { name: 'Explore Ghana’s culinary regions' });
      await start.getByRole('button', { name: 'Explore the map' }).press('Enter');
      assert(await mapTitle.evaluate(heading => heading === document.activeElement));
      const boundaryMap = page.getByRole('region', { name: 'Ghana administrative geography' });
      const findRegion = boundaryMap.getByRole('combobox', { name: 'Find a region' });
      assert.equal(await boundaryMap.locator('path[data-region-code]').count(), 16);
      assert.equal(await findRegion.inputValue(), 'GH14', 'story opens with Volta highlighted');
      assert.equal(await findRegion.locator('option').filter({ hasText: /^North East$/ }).count(), 1);
      assert.equal(await boundaryMap.locator('.ghana-region.is-highlighted').getAttribute('data-region-code'), 'GH14');
      assert(await boundaryMap.getByRole('link', { name: /Ghana Statistical Service/ }).isVisible());
      await context.setOffline(true);
      await findRegion.selectOption({ label: 'Oti' });
      assert.equal(await boundaryMap.locator('.ghana-region.is-highlighted').getAttribute('data-region-code'), 'GH10');
      const accraPin = boundaryMap.getByRole('button', { name: 'Open Accra food story' });
      await accraPin.press('Enter');
      assert.equal(await accraPin.getAttribute('aria-pressed'), 'true');
      assert(await accraPin.evaluate(pin => pin === document.activeElement), 'pin keeps focus after changing stories');
      assert.equal(await findRegion.inputValue(), 'GH07');
      await context.setOffline(false);
      await page.getByRole('button', { name: 'Spice Trails', exact: true }).press('Enter');
      assert(await page.getByText(/Illustrated food stories · not an administrative map/).isVisible());
      await page.getByRole('button', { name: 'Regions', exact: true }).press('Enter');
      await boundaryMap.waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      if (process.env.ATLAS_SCREENSHOT_DIR && width !== 320) {
        await boundaryMap.screenshot({ path: `${process.env.ATLAS_SCREENSHOT_DIR}/atlas-boundaries-${width}.png` });
      }
      const switches = page.getByRole('group', { name: 'Regions quick switch' });
      await switches.getByRole('button', { name: 'Accra', exact: true }).press('Enter');
      assert.equal(await switches.getByRole('button', { name: 'Accra', exact: true }).getAttribute('aria-pressed'), 'true');
      await page.getByRole('heading', { name: 'Greater Accra & Ga Coast' }).waitFor();
      await cook.press('Enter');
      await page.waitForURL(url => url.hash === '#/recipe/VD-026');
      await page.getByRole('heading', { name: /Fetri Detsi/ }).first().waitFor();
      await page.goBack();
      await start.waitFor();
      assert.deepEqual(writes, []);
      await context.close();
    }
  } finally {
    await browser?.close();
    if (vite.exitCode === null && vite.signalCode === null) {
      const exited = once(vite, 'exit');
      vite.kill();
      await exited;
    }
  }
});
