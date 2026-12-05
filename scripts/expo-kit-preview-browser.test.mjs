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

test('All six Expo kit previews disclose ingredients and save sized estimates locally', { timeout: 90000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser({ width: 320, height: 704 }, 'dark');
  const cases = [
    ['KIT-JOLLOF', /proposed Black Shito contains fish and crustacean shellfish/i],
    ['KIT-WAAKYE', /proposed Black Shito contains fish and crustacean shellfish/i],
    ['KIT-CHICHINGA', /proposed crust contains peanuts/i],
    ['KIT-REDRED', /check actual ingredient labels and cross-contact/i],
    ['KIT-BANKU', /proposed Black Shito also contains crustacean shellfish/i],
    ['KIT-SOUPS', /proposed groundnut paste contains peanuts/i],
  ];
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(4500);
    for (const [id, allergen] of cases) {
      await page.goto(origin + mount + '/kit/' + id);
      await page.getByText('Preview pricing. No checkout or subscription is available.', { exact: true }).waitFor();
      const caution = page.getByText(allergen).last();
      assert.equal(await caution.count(), 1);
      if (id === 'KIT-JOLLOF') assert.equal(await page.getByText(/Est\. 60 min box-to-table/i).count(), 0);
      await page.getByText('These items are not in the proposed box.', { exact: true }).waitFor();
      assert.doesNotMatch(await page.locator('body').innerText(), /everything dry & shelf-stable is in your box/i);
      await page.getByRole('button', { name: /^Gather / }).press('Enter');
      await page.getByRole('button', { name: 'Accra Fire', exact: true }).press('Enter');
      const save = page.getByRole('button', { name: /^Save Gathering.* to preview bag$/ });
      await save.press('Enter');
      const expected = id + '-gathering-once-accrafire';
      await page.waitForFunction(id => {
        const items = JSON.parse(localStorage.getItem('va-dunu-mobile-cart') || '[]');
        return items.some(item => item.productId === id && item.variantLabel.includes('Accra Fire') && item.quantity === 1);
      }, expected);
      await page.getByRole('button', { name: 'Add Fresh List', exact: true }).press('Enter');
      await page.getByText('Fresh items saved to your Fresh List', { exact: true }).waitFor();
      await page.waitForFunction(() => JSON.parse(localStorage.getItem('va-dunu-mobile-market') || '[]').length > 0);
      assert.equal(await page.getByRole('button', { name: /^(buy now|reserve|check out|checkout|subscribe)$/i }).count(), 0);
    }
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});

test('Expo kit shelf labels prices as examples and does not repeat the unconfirmed Jollof estimate', { timeout: 45000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser({ width: 320, height: 704 }, 'dark');
  try {
    const page = await context.newPage();
    await page.goto(origin + mount + '/forge');
    await page.getByText('Ghanaian Meal Kits in a Box', { exact: true }).waitFor();
    await page.getByText(/Prices are examples and ordering isn’t open/).waitFor();
    assert.equal(await page.getByText(/60 min box-to-table/).count(), 0);
    assert((await page.getByText(/35 min box-to-table/).count()) > 0);
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});
