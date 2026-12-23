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

test('Expo recipe opens the saved Fresh List and preserves checked quantities', { timeout: 60000 }, async () => {
  for (const [width, mode, label, item] of [
    [390, 'scratch', 'Add ingredients & view list', /Golden Sella basmati or parboiled long-grain rice/i],
    [320, 'kit', 'Add fresh items & view list', /sliced red onion garnish/i],
  ]) {
    const { browser, context, writes } = await openExpoBrowser({ width, height: 844 }, width === 320 ? 'dark' : 'light');
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(6000);
      await page.goto(origin + mount + '/recipe/VD-009?guests=8&mode=' + mode);
      const action = page.getByRole('button', { name: label, exact: true });
      await action.press('Enter');
      await page.waitForURL(url => url.pathname === mount + '/bag' && url.searchParams.get('tab') === 'market');
      const checks = page.getByRole('checkbox');
      const ingredient = checks.filter({ hasText: item }).first();
      await ingredient.waitFor();
      const count = await checks.count();
      const expectedSource = mode === 'scratch' ? 'Party Jollof (8 guests, scratch)' : 'Party Jollof (8 guests, box kit)';
      assert((await ingredient.innerText()).includes(expectedSource));
      if (mode === 'kit') assert.equal(await page.getByRole('checkbox', { name: /Golden Sella basmati or parboiled long-grain rice/i }).count(), 0);
      await ingredient.press('Space');
      await page.waitForFunction(() => JSON.parse(localStorage.getItem('va-dunu-mobile-market') || '[]').some(item => item.checked));
      const readList = () => page.evaluate(() => JSON.parse(localStorage.getItem('va-dunu-mobile-market') || '[]'));
      const saved = await readList();
      assert(saved.some(row => row.checked && item.test(row.name)));
      if (mode === 'scratch') assert(saved.some(row => item.test(row.name) && row.amountLabel.trim()));
      await page.getByRole('button', { name: /^(Close|Done)$/ }).press('Enter');
      await page.waitForURL(url => url.pathname === mount + '/recipe/VD-009');
      await action.press('Enter');
      await ingredient.waitFor();
      assert.equal(await ingredient.getAttribute('aria-checked'), 'true');
      assert.equal(await checks.count(), count);
      assert.deepEqual(await readList(), saved);
      await page.reload();
      await ingredient.waitFor();
      assert.equal(await ingredient.getAttribute('aria-checked'), 'true');
      assert.deepEqual(await readList(), saved);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Fresh List fits narrow layout');
      assert.deepEqual(writes, []);
    } finally {
      await browser.close();
    }
  }
});

test('All six Expo kits scale fresh quantities across Table, Gathering, and Feast tiers and mark optional and multi-count dry weights', { timeout: 90000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser({ width: 390, height: 844 }, 'light');
  const expectedByKit = [
    {
      id: 'KIT-JOLLOF',
      table: ['1.5–2 lbs', '2 cups', '2 plantains'],
      gathering: ['(1.5–2 lbs) × 2', '(2 cups) × 2', '4 plantains'],
      feast: ['(1.5–2 lbs) × 3', '(2 cups) × 3', '6 plantains'],
      hasOptional: true,
      gatheringEachWeight: '4 oz each',
    },
    {
      id: 'KIT-WAAKYE',
      table: ['2 avocados + 4 eggs', '2 plantains'],
      gathering: ['(2 avocados + 4 eggs) × 2', '(2 plantains) × 2'],
      feast: ['(2 avocados + 4 eggs) × 3', '(2 plantains) × 3'],
      hasOptional: true,
      gatheringEachWeight: '16 oz each',
    },
    {
      id: 'KIT-CHICHINGA',
      table: ['2 lbs', '4 plantains', '1 onion + 2 peppers'],
      gathering: ['(2 lbs) × 2', '8 plantains', '(1 onion + 2 peppers) × 2'],
      feast: ['(2 lbs) × 3', '12 plantains', '(1 onion + 2 peppers) × 3'],
      hasOptional: false,
      gatheringEachWeight: '7 oz each',
    },
    {
      id: 'KIT-REDRED',
      table: ['3 plantains', '1–2 avocados'],
      gathering: ['6 plantains', '(1–2 avocados) × 2'],
      feast: ['9 plantains', '(1–2 avocados) × 3'],
      hasOptional: true,
      gatheringEachWeight: '16 oz each',
    },
    {
      id: 'KIT-BANKU',
      table: ['2 whole fish (~3 lbs)', '2 tomatoes + 1 onion + 2 limes'],
      gathering: ['(2 whole fish (~3 lbs)) × 2', '(2 tomatoes + 1 onion + 2 limes) × 2'],
      feast: ['(2 whole fish (~3 lbs)) × 3', '(2 tomatoes + 1 onion + 2 limes) × 3'],
      hasOptional: false,
      gatheringEachWeight: 'each',
    },
    {
      id: 'KIT-SOUPS',
      table: ['2–2.5 lbs', '4 tomatoes + 2 onions + 2 in ginger'],
      gathering: ['(2–2.5 lbs) × 2', '(4 tomatoes + 2 onions + 2 in ginger) × 2'],
      feast: ['(2–2.5 lbs) × 3', '(4 tomatoes + 2 onions + 2 in ginger) × 3'],
      hasOptional: false,
      gatheringEachWeight: 'each',
    },
  ];

  try {
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    for (const kit of expectedByKit) {
      await page.goto(origin + mount + '/kit/' + kit.id);
      await page.getByText('1× Table', { exact: true }).waitFor();
      for (const amount of kit.table) {
        await page.getByText(amount, { exact: true }).first().waitFor();
      }
      if (kit.hasOptional) {
        assert((await page.getByText('(optional)').count()) > 0, `${kit.id} shows (optional)`);
      }

      await page.getByRole('button', { name: /^Gather / }).click();
      await page.getByText('2× Gathering', { exact: true }).waitFor();
      for (const amount of kit.gathering) {
        await page.getByText(amount, { exact: true }).first().waitFor();
      }
      assert((await page.getByText(kit.gatheringEachWeight).count()) > 0, `${kit.id} appends each to multi-count dry weight`);

      await page.getByRole('button', { name: /^Feast / }).click();
      await page.getByText('3× Feast', { exact: true }).waitFor();
      for (const amount of kit.feast) {
        await page.getByText(amount, { exact: true }).first().waitFor();
      }
    }
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});

test('Expo floating toast overlay stays visible above sticky bar and tab bar when scrolled and replaces rapid saves cleanly', { timeout: 60000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser({ width: 390, height: 844 }, 'light');
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(5000);

    // 1. Kit Detail: scrolled down, toast floats above sticky footer inside aria-live="polite"
    await page.goto(origin + mount + '/kit/KIT-JOLLOF');
    await page.getByRole('button', { name: /^Gather / }).click();
    const addFreshBtn = page.getByRole('button', { name: 'Add Fresh List', exact: true });
    await addFreshBtn.scrollIntoViewIfNeeded();
    await addFreshBtn.click();

    const liveRegion = page.locator('[aria-live="polite"]').filter({ hasText: 'Fresh items saved to your Fresh List' });
    await liveRegion.waitFor();
    const toastBox = await page.getByText('Fresh items saved to your Fresh List', { exact: true }).boundingBox();
    const stickySaveBtn = page.getByRole('button', { name: /^Save Gathering Box to preview bag$/ });
    const stickyBox = await stickySaveBtn.boundingBox();
    assert(toastBox && stickyBox, 'Toast and sticky button have bounding boxes');
    assert(toastBox.y >= 0 && toastBox.y + toastBox.height < stickyBox.y, 'Toast floats inside viewport above sticky bar');

    // Rapid consecutive save replaces active toast cleanly
    await stickySaveBtn.click();
    await page.getByText('Saved Gathering Box to this device', { exact: true }).waitFor();
    assert.equal(await page.getByText('Fresh items saved to your Fresh List', { exact: true }).count(), 0);
    await page.getByRole('button', { name: 'View bag', exact: true }).click();
    await page.waitForURL(url => url.pathname === mount + '/bag' && url.searchParams.get('tab') === 'bag');

    // 2. Shop: scrolled down on Meal Kits and Pantry & Gear tabs, toast floats above tab bar
    await page.goto(origin + mount + '/forge');
    await page.getByText('Ghanaian Meal Kits in a Box', { exact: true }).waitFor();
    const lastKitSave = page.getByRole('button', { name: /Save preview of/i }).last();
    await lastKitSave.scrollIntoViewIfNeeded();
    await lastKitSave.click();

    const shopToast = page.getByText(/Saved .* to this device/);
    await shopToast.waitFor();
    const shopToastBox = await shopToast.boundingBox();
    const tabBarLink = page.getByRole('tab', { name: /Shop/ });
    const tabBox = await tabBarLink.boundingBox();
    assert(shopToastBox && tabBox, 'Shop toast and tab bar have bounding boxes');
    assert(shopToastBox.y >= 0 && shopToastBox.y + shopToastBox.height < tabBox.y, 'Shop toast floats above tab bar');

    // 3-Box bundle save replaces message
    const addThirdBox = page.getByRole('button', { name: /^Add .* selected$/ }).first();
    await addThirdBox.scrollIntoViewIfNeeded();
    await addThirdBox.click();
    const saveBundleBtn = page.getByRole('button', { name: /^Save bundle preview/ });
    await saveBundleBtn.click();
    await page.getByText('Saved bundle preview to this device', { exact: true }).waitFor();

    // Pantry & Gear tab save while scrolled down
    await page.getByRole('button', { name: 'Pantry & Gear', exact: true }).click();
    const pantrySaveBtn = page.getByRole('button', { name: /^Save to preview bag:/ }).last();
    await pantrySaveBtn.scrollIntoViewIfNeeded();
    await pantrySaveBtn.click();
    await page.getByText(/Saved .* to this device/).waitFor();
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});
