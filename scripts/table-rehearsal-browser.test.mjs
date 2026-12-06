import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

const require = createRequire(import.meta.url);
const origin = 'http://127.0.0.1:4262';

test('local Va Dunu menu connects claims to a scaled recipe, fresh list and clock estimate', { timeout: 90000 }, async () => {
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '4262', '--strictPort'], { stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 40 && vite.exitCode === null; i++) {
      try { if ((await fetch(origin)).ok) { ready = true; break; } } catch { /* wait for dev server */ }
      await delay(250);
    }
    assert(ready);
    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true });

    for (const [width, theme] of [[320, 'light'], [390, 'dark'], [1440, 'light']]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
      page.setDefaultTimeout(8000);
      const effects = []; const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(theme => localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme)), theme);
      await page.route('**/*', route => {
        const req = route.request();
        if (req.method() !== 'GET') effects.push(req.method());
        if (!req.url().startsWith(origin + '/') || req.method() !== 'GET') return route.abort();
        if (new URL(req.url()).pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Isolated fixture' } });
        return route.continue();
      });
      await page.goto(origin + '/#/partners');
      await page.getByRole('button', { name: 'Plan a gathering' }).waitFor();
      assert.equal(await page.getByRole('heading', { name: 'Set the table.' }).count(), 0);
      await page.goto(origin + '/?table-rehearsal=1#/partners');
      const surface = page.getByRole('region', { name: 'Set the table.' });
      const kitchen = surface.getByRole('complementary');
      const dish = name => surface.getByRole('listitem', { name, exact: true });
      const action = (scope, name) => scope.getByRole('button', { name, exact: true });
      await surface.waitFor();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Overflow at ${width}`);
      await action(surface, 'Share card').press('Enter');
      assert(await surface.getByText('Serve at 6:00 PM · No link created').isVisible());
      assert.equal(await surface.getByText('Guest view · Ama').count(), 0);
      await action(surface, 'Guest Ama').click();
      await action(dish('Red Red'), 'Yes, please').click();
      assert(await dish('Red Red').getByText('Open to bring · 1 yes / 0 no').isVisible());
      await action(dish('Red Red'), 'I’ll bring this').click();
      await action(dish('Red Red'), 'I’ll cook it').click();
      assert(await kitchen.getByText('6 portions', { exact: true }).isVisible());
      await kitchen.getByText('Fresh List · preview').click();
      assert(await kitchen.getByText(/black.eyed peas.*2 cups/i).isVisible());
      await kitchen.getByText('Dinner Clock · estimated plan').click();
      assert(await kitchen.getByText(/5:.*PM · /).first().isVisible());
      await action(kitchen, 'Open recipe').click();
      await page.waitForURL(url => url.hash === '#/recipe/VD-012');
      await page.getByRole('heading', { name: /Red Red/ }).first().waitFor();
      await page.getByRole('button', { name: 'Add ingredients & view list' }).click();
      assert(await page.getByRole('dialog').getByText(/black.eyed peas/i).first().isVisible());
      await page.goBack();
      await action(surface, 'Guest Kojo').click();
      assert.equal(await action(dish('Red Red'), 'I’ll bring this').count(), 0);
      await action(dish('Kelewele'), 'I’ll bring this').click();
      await action(dish('Kelewele'), 'I’d like a cook to make it').click();
      assert(await dish('Kelewele').getByText(/Cook not confirmed/).isVisible());
      assert(await kitchen.getByText('No confirmed cooking assignments.').isVisible());
      await action(surface, 'Host').click();
      await dish('Party Jollof').getByText('Edit Party Jollof', { exact: true }).click();
      await dish('Party Jollof').getByLabel('Portions').fill('16');
      await action(dish('Party Jollof'), 'Save dish').click();
      assert(await dish('Red Red').getByText('6 portions · 5:45 PM').isVisible());
      assert(await kitchen.getByText(/Bring by 5:50 PM/).isVisible());
      assert.equal(await kitchen.getByRole('heading', { name: 'Red Red' }).count(), 0);
      await dish('Red Red').getByText('Edit Red Red', { exact: true }).click();
      await dish('Red Red').getByLabel('Portions').fill('8');
      await action(dish('Red Red'), 'Save dish').click();
      await action(surface, 'Guest Ama').click();
      assert(await dish('Red Red').getByText(/Needs reconfirmation/).isVisible());
      assert(await kitchen.getByText('No confirmed cooking assignments.').isVisible());
      await action(dish('Red Red'), 'Reconfirm').click();
      assert(await kitchen.getByText('8 portions', { exact: true }).isVisible());
      assert(await kitchen.getByText(/black.eyed peas.*2 (?:2\/3|⅔) cups/i).isVisible());
      await action(dish('Red Red'), 'Release dish').click();
      assert(await dish('Red Red').getByText(/Open to bring/).isVisible());
      await action(surface, 'Host').click();
      await surface.getByText('Edit the occasion', { exact: true }).click();
      await surface.getByLabel('Gathering name').fill('Saturday family table');
      await surface.getByLabel('Serve at', { exact: true }).fill('18:15');
      await action(surface, 'Save occasion').click();
      await surface.getByText('Add a family dish', { exact: true }).click();
      await surface.getByLabel('Family dish name').fill('Auntie’s cake');
      await surface.getByLabel('Family bring by').fill('17:55');
      await action(surface, 'Add dish').click();
      assert(await kitchen.getByText(/Bring by 5:55 PM/).isVisible());
      await action(surface, 'Choose A pot of Light Soup').click();
      assert(await dish('Goat Light Soup').isVisible());
      assert(await dish('Kelewele').getByText(/Cook not confirmed/).isVisible());
      assert(await dish('Party Jollof').getByText('16 portions · 6:00 PM').isVisible());
      assert(await dish('Auntie’s cake').isVisible());
      assert(await surface.getByText(/Kept commitments for Kelewele/).isVisible());
      await action(surface, 'Share card').click();
      assert(await surface.getByRole('heading', { name: 'Saturday family table' }).isVisible());
      assert(await surface.getByText('Serve at 6:15 PM · No link created').isVisible());
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(effects, []);
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally {
    await browser?.close();
    vite.kill();
  }
});
