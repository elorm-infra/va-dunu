import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const root = resolve('apps/mobile/dist');
const mount = '/va-dunu/mobile';
const origin = 'https://native-qualification.example';
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.svg': 'image/svg+xml',
};

test('Expo export recovers from invalid detail links and opens only the requested items', { timeout: 90000 }, async () => {
  const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
  const browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
    ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
    : { channel: 'chrome', headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await context.route('**/*', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.method() !== 'GET' || url.origin !== origin ||
          (url.pathname !== mount && !url.pathname.startsWith(mount + '/'))) return route.abort();
      try {
        const path = decodeURIComponent(url.pathname.slice(mount.length)) || '/';
        let file = resolve(root, '.' + path);
        if (file !== root && !file.startsWith(root + sep)) return route.fulfill({ status: 404 });
        try {
          if ((await stat(file)).isDirectory()) file = resolve(file, 'index.html');
          await stat(file);
        } catch {
          if (extname(path)) return route.fulfill({ status: 404 });
          file = resolve(root, 'index.html');
        }
        return route.fulfill({ status: 200, contentType: mime[extname(file)] || 'application/octet-stream', body: await readFile(file) });
      } catch {
        return route.fulfill({ status: 404 });
      }
    });

    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const open = (path) => page.goto(origin + mount + path);
    const unavailable = page.getByRole('heading', { name: 'Screen not found', exact: true });
    for (const [path, reason] of [
      ['/recipe/NO-SUCH-DISH', 'recipe'],
      ['/recipe/constructor', 'recipe'],
      ['/cook/KIT-JOLLOF', 'recipe'],
      ['/kit/FORGE-01', 'kit'],
      ['/kit/NO-SUCH-KIT', 'kit'],
      ['/forge/NO-SUCH-SKU', 'Forge'],
      ['/no-such-screen', null],
    ]) {
      await open(path);
      await unavailable.waitFor();
      if (reason) await page.getByText(new RegExp('This ' + reason + ' link is no longer available')).waitFor();
      assert.equal(await page.getByRole('button', { name: /Cook step-by-step|Start timer/i }).count(), 0);
    }
    await page.getByRole('button', { name: 'Return to Cook', exact: true }).click();
    await page.waitForURL(url => url.pathname.replace(/\/$/, '') === mount);

    await open('/recipe/VD-023?guests=12');
    await page.getByText(/Light Soup/i).first().waitFor();
    await page.getByText('12 guests', { exact: true }).first().waitFor();
    await page.getByRole('button', { name: /Cook step-by-step/ }).first().click();
    await page.waitForURL(url => url.pathname === mount + '/cook/VD-023');
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForURL(url => url.pathname === mount + '/recipe/VD-023');

    await open('/recipe/VD-023?guests=1e99');
    await page.getByRole('button', { name: /Cook step-by-step/ }).first().waitFor();
    await page.getByText('6 guests', { exact: true }).first().waitFor();
    await open('/recipe/VD-023?guests=99');
    await page.getByText('6 guests', { exact: true }).first().waitFor();

    const directCook = await context.newPage();
    directCook.setDefaultTimeout(10000);
    await directCook.goto(origin + mount + '/cook/VD-023?guests=12');
    await directCook.getByRole('button', { name: 'Done', exact: true }).click();
    await directCook.waitForURL(url => url.pathname === mount + '/recipe/VD-023');
    await directCook.getByText('12 guests', { exact: true }).first().waitFor();
    await directCook.close();

    await open('/cook/VD-023?guests=12');
    await page.getByText('Steam-braise the seasoned goat first', { exact: true }).first().waitFor();
    await page.getByRole('button', { name: 'Start timer', exact: true }).click();
    await page.getByRole('button', { name: 'Next step', exact: true }).click();
    await page.getByText('Timer running on step 1', { exact: true }).waitFor();
    await page.reload();
    await page.getByText('Poach whole vegetables directly in the pot', { exact: true }).first().waitFor();
    await page.getByRole('button', { name: 'Previous', exact: true }).click();
    await page.getByRole('button', { name: 'Pause timer', exact: true }).click();
    await page.reload();
    await page.getByRole('button', { name: 'Resume timer', exact: true }).click();
    const now = Date.now();
    await page.clock.setSystemTime(now + 16 * 60000);
    await page.getByText('Timer finished. Check the food before moving on.', { exact: true }).waitFor();
    for (let step = 0; step < 3; step++) await page.getByRole('button', { name: 'Next step', exact: true }).click();
    await page.getByRole('button', { name: 'Finish dish', exact: true }).click();
    assert.equal(await page.evaluate(() => localStorage.getItem('va-dunu-native-cook-v1:VD-023:12:scratch')), null);


    await open('/kit/KIT-JOLLOF');
    await page.getByText(/Party Jollof Box Kit/i).first().waitFor();
    await open('/forge/FORGE-01');
    await page.getByText(/Wide-Floor Jollof Dutch Oven/i).first().waitFor();
    assert.equal(await unavailable.count(), 0);
  } finally {
    await browser.close();
  }
});
