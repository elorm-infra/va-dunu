import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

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

test('Expo scanner and closed Hosting preview explain next steps at 320px', { timeout: 60000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser({ width: 320, height: 640 });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const open = (path) => page.goto(origin + mount + path);
    await open('/scan');
    const code = page.getByRole('textbox', { name: 'Lid batch code', exact: true });
    await code.waitFor();
    assert.ok((await code.boundingBox()).height >= 44);
    assert.equal(await page.getByRole('button', { name: 'Verify', exact: true }).isDisabled(), true);
    const scans = [];
    await context.route('**/batches/**', async route => {
      scans.push(new URL(route.request().url()).pathname);
      await route.abort();
    });
    await code.fill('BAD');
    await code.press('Enter');
    await page.getByText('Enter the complete printed lid code, including both dashes.', { exact: true }).waitFor();
    assert.equal(await code.getAttribute('aria-invalid'), 'true');
    assert.deepEqual(scans, []);
    await code.fill('VD-TST-0123');
    await page.getByRole('button', { name: 'Verify', exact: true }).click();
    await page.getByText('Unable to verify this lid right now. Check your connection or try again later.', { exact: true }).waitFor();
    assert.equal(scans.length, 1);
    await page.getByRole('button', { name: 'Clear Lid Code', exact: true }).click();
    assert.equal(await code.inputValue(), '');
    await page.getByText('Not yet verified. Scan your lid or enter its printed code.', { exact: true }).waitFor();

    const directScan = await context.newPage();
    await directScan.goto(origin + mount + '/scan');
    await directScan.getByRole('button', { name: 'Close', exact: true }).click();
    await directScan.waitForURL(url => url.pathname.replace(/\/$/, '') === mount);
    await directScan.close();

    await open('/partners');
    await page.getByText('Choose a city', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Washington DC', exact: true }).click();
    await page.getByText('Potomac Gold Kitchen', { exact: true }).click();
    await page.waitForURL(url => url.pathname.startsWith(mount + '/partner/'));
    await page.getByText('Illustrative profile only', { exact: true }).waitFor();
    await page.goBack();
    await page.waitForURL(url => url.pathname === mount + '/partners');
    await page.getByRole('button', { name: 'Washington DC', exact: true }).click();
    await page.getByRole('button', { name: 'Increase Guests', exact: true }).click();
    await page.getByRole('textbox', { name: 'Date (optional)', exact: true }).fill('2027-01-23');
    await page.getByRole('button', { name: 'View my plan', exact: true }).click();
    await page.getByText(/My Va Dunu gathering plan.*not a booking/s).filter({ hasText: '13 guests' }).filter({ hasText: '2027-01-23' }).waitFor();
    await page.getByRole('button', { name: 'Explore Chef Studio', exact: true }).click();
    await page.waitForURL(url => url.pathname === mount + '/chef-studio');
    await page.getByText('Professional access is not open yet', { exact: true }).waitFor();
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});

async function openExpoBrowser(viewport = { width: 390, height: 844 }, colorScheme = 'light') {
  const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
  const browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
    ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
    : { channel: 'chrome', headless: true });
  try {
    const context = await browser.newContext({ viewport, colorScheme, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const writes = [];
    await context.route('**/*', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.method() !== 'GET') writes.push(request.method() + ' ' + url.pathname);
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
    return { browser, context, writes };
  } catch (error) {
    await browser.close();
    throw error;
  }
}

test('Expo export recovers from invalid detail links and opens only the requested items', { timeout: 90000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser();
  try {

    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const open = (path) => page.goto(origin + mount + path);
    const unavailable = page.getByRole('heading', { name: 'Screen not found', exact: true });
    for (const [path, reason] of [
      ['/recipe/VD-039', 'recipe'],
      ['/cook/VD-039', 'recipe'],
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
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});

async function publicDestinations() {
  const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
  try {
    const { ALL_RECIPES } = await vite.ssrLoadModule('/packages/core/src/data/recipes.ts');
    const { STORE_PRODUCTS } = await vite.ssrLoadModule('/packages/core/src/data/commerce.ts');
    const { FORGE_HARDWARE } = await vite.ssrLoadModule('/packages/core/src/data/forge.ts');
    const { CERTIFIED_PARTNERS } = await vite.ssrLoadModule('/packages/core/src/data/partners.ts');
    return [
      ['/', 'Cook Ghana anywhere'],
      ['/clock', 'Friday Party Jollof & Fire Table'],
      ['/forge', 'Inspect Box & Sizes'],
      ['/partners', 'Va Dunu Hosting'],
      ['/bag', 'Your Va Dunu preview bag is empty'],
      ['/grocery', 'No grocery list open'],
      ['/scan', 'Enter Lid Batch Code Manually'],
      ['/chef-studio', 'Professional access is not open yet'],
      ['/design-reference', 'Screen not found'],
      ['/hosting-qualification', 'Screen not found'],
      ...ALL_RECIPES.map(r => ['/recipe/' + r.id, r.title, /^Cook step-by-step/]),
      ...ALL_RECIPES.map(r => ['/cook/' + r.id, r.method[0].title]),
      ...ALL_RECIPES.filter(r => r.kitMode).map(r => ['/cook/' + r.id + '?mode=kit', r.kitMode.expressSteps[0].title]),
      ...STORE_PRODUCTS.filter(p => p.category === 'Meal Kits').map(p => ['/kit/' + p.id, p.name]),
      ...FORGE_HARDWARE.map(p => ['/forge/' + p.sku, p.name]),
      ...CERTIFIED_PARTNERS.map(p => ['/partner/' + p.id, p.kitchenName, 'Illustrative profile only']),
    ];
  } finally {
    await vite.close();
  }
}

test('Expo production web export resolves public screens and each authored detail link', { timeout: 360000 }, async (t) => {
  const routes = await publicDestinations();
  assert.equal(new Set(routes.map(([path]) => path)).size, routes.length);
  for (const [width, height, theme] of [[320, 640, 'light'], [390, 844, 'dark']]) {
    const { browser, context, writes } = await openExpoBrowser({ width, height }, theme);
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(7000);
      page.setDefaultNavigationTimeout(15000);
      const issues = [];
      for (const [path, title, additional] of routes) {
        try {
          await page.goto(origin + mount + path, { waitUntil: 'domcontentloaded' });
          await page.getByText(title, { exact: true }).first().waitFor();
          if (additional instanceof RegExp) await page.getByRole('button', { name: additional }).first().waitFor();
          else if (additional) await page.getByText(additional, { exact: true }).first().waitFor();
          const actual = new URL(page.url());
          const expected = new URL(origin + mount + path);
          assert.equal(actual.pathname.replace(/\/$/, ''), expected.pathname.replace(/\/$/, ''));
          assert.equal(actual.search, expected.search);
          assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'horizontal document overflow');
        } catch (error) {
          issues.push(path + ': ' + error.message.split('\n')[0]);
        }
      }
      assert.deepEqual(writes, []);
      assert.deepEqual(issues, [], width + 'px ' + theme);
      t.diagnostic(routes.length + ' production Expo web screens at ' + width + 'px ' + theme);
    } finally {
      await browser.close();
    }
  }
});
