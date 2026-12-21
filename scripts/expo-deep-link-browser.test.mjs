import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

test('Expo shared navigation works on a narrow screen', { timeout: 60000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser({ width: 320, height: 640 }, 'dark');
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(origin + mount + '/');
    for (const [name, path, heading] of [
      ['Dinner Clock', '/clock', 'Friday Party Jollof & Fire Table'],
      ['Shop', '/forge', 'Inspect Box & Sizes'],
      ['Hosting', '/partners', 'Va Dunu Hosting'],
      ['Cook', '/', 'Cook Ghana anywhere'],
    ]) {
      const tab = page.getByRole('tab', { name }).or(page.getByRole('link', { name })).first();
      const tabTarget = await tab.boundingBox();
      assert.ok(tabTarget && tabTarget.width >= 44 && tabTarget.height >= 44, JSON.stringify(tabTarget));
      await tab.click();
      await page.waitForURL(url => url.pathname.replace(/\/$/, '') === (mount + path).replace(/\/$/, ''));
      await page.getByText(heading, { exact: true }).first().waitFor();
    }

    const bag = page.getByRole('button', { name: 'Open bag (0 items)', exact: true });
    const scanner = page.getByRole('button', { name: 'Scan Box Kit QR code', exact: true });
    for (const control of [bag, scanner]) {
      const rect = await control.boundingBox();
      assert.ok(rect && rect.width >= 44 && rect.height >= 44 && rect.x + rect.width <= 320, JSON.stringify(rect));
    }
    await bag.getByText('0', { exact: true }).waitFor();
    await bag.press('Enter');
    await page.getByText('Your Va Dunu preview bag is empty', { exact: true }).waitFor();
    await page.getByText('Close', { exact: true }).click();
    await page.waitForURL(url => url.pathname.replace(/\/$/, '') === mount);
    await scanner.press('Enter');
    await page.getByText('Enter Lid Batch Code Manually', { exact: true }).waitFor();
    await page.getByText('Close', { exact: true }).click();
    await page.waitForURL(url => url.pathname.replace(/\/$/, '') === mount);
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});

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

test('Expo grocery pack controls are operable without an external store request', { timeout: 60000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser({ width: 320, height: 640 });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.goto(origin + mount + '/grocery?requestId=expired');
    await page.getByText('No grocery list open', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Open Fresh List', exact: true }).click();
    await page.waitForURL(url => url.pathname === mount + '/bag' && url.searchParams.get('tab') === 'market');
    await page.goto(origin + mount + '/recipe/VD-023');
    await page.getByRole('button', { name: 'Build grocery list', exact: true }).click();
    await page.waitForURL(url => url.pathname === mount + '/grocery');
    await page.getByText('Copy grocery list', { exact: true }).waitFor();

    const use = async (control, key = 'Enter') => {
      await control.scrollIntoViewIfNeeded();
      const box = await control.boundingBox();
      assert.ok(box && box.width >= 44 && box.height >= 44 && box.x >= 0 && box.x + box.width <= 320, JSON.stringify(box));
      await control.press(key);
    };
    const included = page.getByRole('checkbox', { checked: true }).first();
    await included.waitFor();
    const name = (await included.getAttribute('aria-label')).slice('Include '.length);
    const checkbox = page.getByRole('checkbox', { name: 'Include ' + name, exact: true });
    await use(checkbox, 'Space');
    assert.equal(await checkbox.getAttribute('aria-checked'), 'false');
    await use(checkbox, 'Space');
    assert.equal(await checkbox.getAttribute('aria-checked'), 'true');
    const up = page.getByRole('button', { name: 'Increase ' + name + ' pack count, currently ' });
    const count = Number((await up.getAttribute('aria-label')).split(' ').at(-1));
    await use(up);
    const down = page.getByRole('button', { name: 'Decrease ' + name + ' pack count, currently ' + (count + 1), exact: true });
    await use(down);
    assert.equal(await up.getAttribute('aria-label'), 'Increase ' + name + ' pack count, currently ' + count);

    const provider = page.getByRole('button', { name: 'Walmart Grocery', exact: true });
    await use(provider);
    assert.equal(await provider.getAttribute('aria-pressed'), 'true');
    await page.getByRole('button', { name: 'Search Walmart Grocery', exact: true }).waitFor();
    const boxes = page.getByRole('checkbox', { checked: true });
    const checkedCount = await boxes.count();
    for (let i = 0; i < checkedCount; i++) await use(boxes.first(), 'Space');
    assert.equal(await boxes.count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Search Walmart Grocery', exact: true }).isDisabled(), true);
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});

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
      ['/forge/NO-SUCH-SKU', null],
      ['/no-such-screen', null],
    ]) {
      await open(path);
      await unavailable.waitFor();
      if (reason) await page.getByText(new RegExp('This ' + reason + ' link is no longer available')).waitFor();
      assert.equal(await page.getByRole('button', { name: /Cook step-by-step|Start timer/i }).count(), 0);
    }
    await page.getByRole('button', { name: 'Return to Cook', exact: true }).click();
    await page.waitForURL(url => url.pathname.replace(/\/$/, '') === mount);

    // The home launcher carries the exact chosen recipe, track and servings.
    await open('/');
    await page.getByRole('button', { name: 'Waakye', exact: true }).click();
    assert.equal(await page.getByRole('button', { name: 'Waakye', exact: true }).getAttribute('aria-pressed'), 'true');
    await page.getByRole('button', { name: 'Increase People eating', exact: true }).click();
    await page.getByRole('button', { name: 'Box kit', exact: true }).click();
    await page.getByRole('button', { name: 'Cook Waakye', exact: true }).click();
    await page.waitForURL(url => url.pathname === mount + '/recipe/VD-010'
      && url.searchParams.get('guests') === '7' && url.searchParams.get('mode') === 'kit');

    await open('/');
    const search = page.getByRole('textbox', { name: 'Search Ghanaian meals or ingredients' });
    await search.fill('qzz-not-a-dish');
    await page.getByText('No matching recipes', { exact: true }).waitFor();
    const clear = page.getByRole('button', { name: 'Clear recipe search', exact: true });
    await clear.scrollIntoViewIfNeeded();
    const clearTarget = await clear.boundingBox();
    assert.ok(clearTarget && clearTarget.width >= 44 && clearTarget.height >= 44);
    await clear.press('Enter');
    assert.equal(await search.inputValue(), '');
    await search.fill('prekese');
    await page.getByRole('button', { name: /Light Soup/ }).first().waitFor();
    await clear.click();
    await page.getByRole('button', { name: 'Cook with what you have', exact: true }).click();
    const rice = page.getByRole('button', { name: 'Rice', exact: true });
    await rice.press('Enter');
    assert.equal(await rice.getAttribute('aria-pressed'), 'true');
    await page.getByText('Uses Rice', { exact: true }).first().waitFor();
    await rice.press('Enter');
    assert.equal(await rice.getAttribute('aria-pressed'), 'false');
    assert.equal(await page.getByText('Uses Rice', { exact: true }).count(), 0);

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
    await page.getByRole('button', { name: 'Next step', exact: true }).click();
    await page.reload();
    await page.getByText('Timer finished on step 1. Check the food.', { exact: true }).waitFor();
    for (let step = 0; step < 2; step++) await page.getByRole('button', { name: 'Next step', exact: true }).click();
    await page.getByRole('button', { name: 'Finish dish', exact: true }).click();
    assert.equal(await page.evaluate(() => localStorage.getItem('va-dunu-native-cook-v1:VD-023:12:scratch')), null);


    for (const recipeId of ['VD-009', 'VD-010', 'VD-011', 'VD-019']) {
      await open('/recipe/' + recipeId);
      await page.getByRole('heading', { name: 'Kitchen reference', exact: true }).waitFor();
      await page.getByRole('heading', { name: 'Holding and food safety', exact: true }).waitFor();
      await page.getByText(/shallow containers.*1 hour.*24 hours.*165 F/).waitFor();
      await page.getByText(/^Make-ahead window:/).waitFor();
    }
    await open('/recipe/VD-023');
    await page.getByRole('button', { name: /Cook step-by-step/ }).first().waitFor();
    await page.getByRole('heading', { name: 'Kitchen reference', exact: true }).waitFor();
    await page.getByRole('heading', { name: 'Holding and food safety', exact: true }).waitFor();
    await page.getByText(/^Make-ahead window:/).waitFor();
    assert.equal(await page.getByRole('heading', { name: 'Storing cooked rice', exact: true }).count(), 0);

    await open('/kit/KIT-JOLLOF');
    await page.getByText(/Party Jollof Box Kit/i).first().waitFor();
    await open('/forge');
    await page.getByText('Ghanaian Meal Kits in a Box').waitFor();
    assert.equal(await page.getByText('Va Dunu Forge', { exact: true }).count(), 0);
    await open('/forge/FORGE-01');
    await page.getByText(/This cookware preview has been retired/).waitFor();
    await open("/kit/KIT-JOLLOF");
    await page.getByText(/Party Jollof Box Kit/i).first().waitFor();
    const clockPage = await context.newPage();
    clockPage.setDefaultTimeout(10000);
    await clockPage.setViewportSize({ width: 320, height: 640 });
    await clockPage.clock.install({ time: new Date('2026-12-04T19:00:00Z') });
    await clockPage.goto(origin + mount + '/clock');
    const time = clockPage.getByRole('textbox', { name: 'Serve time in 24-hour format', exact: true });
    await time.fill('25:00');
    assert.equal(await time.getAttribute('aria-invalid'), 'true');
    await clockPage.getByText(/The plan still uses 19:00/).waitFor();
    assert.equal(await clockPage.getByRole('button', { name: 'Start dinner clock', exact: true }).isDisabled(), true);
    await time.fill('20:15');
    assert.equal(await time.getAttribute('aria-invalid'), 'false');
    await clockPage.getByText(/Start .*Serve hot 8:15 PM/i).first().waitFor();

    const prep = clockPage.getByRole('button', { name: /Before you start/ }).first();
    await prep.press('Enter');
    assert.equal(await prep.getAttribute('aria-expanded'), 'true');
    const preset = clockPage.getByRole('button', { name: 'Coastal Banku & Grilled Tilapia', exact: true });
    await preset.press('Enter');
    assert.equal(await preset.getAttribute('aria-pressed'), 'true');
    assert.ok((await preset.boundingBox()).height >= 44);
    await clockPage.evaluate(() => {
      window.phaseCues = [];
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
        getVoices: () => [], cancel() {}, speak(utterance) { window.phaseCues.push(utterance.text); },
      } });
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    });
    await clockPage.getByRole('button', { name: 'Enable dinner voice cues' }).click();
    await clockPage.getByRole('button', { name: /Rehearse.*120/ }).press('Enter');
    await clockPage.getByRole('button', { name: 'Start rehearsal', exact: true }).click();
    await clockPage.waitForFunction(() => window.phaseCues.length > 0);
    const openingCue = await clockPage.evaluate(() => window.phaseCues[0]);
    await clockPage.clock.fastForward(240000);
    await clockPage.getByText('Planned serve time reached. Check each dish before serving.', { exact: true }).waitFor();
    await clockPage.getByRole('button', { name: /scheduled time passed/ }).first().press('Enter');
    await clockPage.getByText(/Inspecting ·/).first().waitFor();
    await clockPage.getByRole('button', { name: 'Back to live', exact: true }).click();
    await clockPage.evaluate(() => { window.phaseCues = []; });
    await clockPage.getByRole('button', { name: 'Start rehearsal', exact: true }).click();
    await clockPage.waitForFunction(cue => window.phaseCues.includes(cue), openingCue);
    await clockPage.getByRole('button', { name: 'Build grocery list', exact: true }).click();
    await clockPage.waitForURL(url => url.pathname === mount + '/grocery');
    await clockPage.getByText('Va Dunu Dinner Table (3 dishes · 6 guests)', { exact: true }).first().waitFor();
    await clockPage.close();
    assert.equal(await unavailable.count(), 0);
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});

test('Expo preview bag and Fresh List have keyboard-operable, named controls at 320px', { timeout: 90000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser({ width: 320, height: 640 });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const open = (path) => page.goto(origin + mount + path);
    const use = async (control, key = 'Enter') => {
      await control.scrollIntoViewIfNeeded();
      const box = await control.boundingBox();
      assert.ok(box && box.width >= 44 && box.height >= 44 && box.x >= 0 && box.x + box.width <= 320, JSON.stringify(box));
      await control.focus();
      assert.equal(await control.evaluate(element => document.activeElement === element), true);
      await page.keyboard.press(key);
    };

    await open('/kit/KIT-JOLLOF');
    await page.getByRole('button', { name: /^Save .* to preview bag$/ }).click();
    await page.getByRole('button', { name: 'Add Fresh List', exact: true }).click();
    await open('/bag');
    await use(page.getByRole('button', { name: /^Increase quantity of Party Jollof Box Kit.*currently 1$/ }));
    await use(page.getByRole('button', { name: /^Decrease quantity of Party Jollof Box Kit.*currently 2$/ }));
    await page.reload();
    await page.getByRole('button', { name: /^Increase quantity of Party Jollof Box Kit.*currently 1$/ }).waitFor();
    await use(page.getByRole('button', { name: /^Remove Party Jollof Box Kit.*from bag$/ }));
    await page.getByText('Your Va Dunu preview bag is empty', { exact: true }).waitFor();

    await open('/bag?tab=market');
    const first = page.getByRole('checkbox').first();
    const next = page.getByRole('checkbox').nth(1);
    await next.waitFor();
    assert.ok(await page.getByRole('checkbox').count() > 1);
    assert.equal(await first.getAttribute('aria-checked'), 'false');
    await use(first, 'Space');
    assert.equal(await first.getAttribute('aria-checked'), 'true');
    assert.equal(await next.getAttribute('aria-checked'), 'false');
    await page.reload();
    await first.waitFor();
    assert.equal(await first.getAttribute('aria-checked'), 'true');
    const items = page.getByRole('checkbox');
    for (let i = 1; i < await items.count(); i++) await use(items.nth(i), 'Space');
    assert.ok(await page.getByRole('button', { name: 'All ingredients checked', exact: true }).isDisabled());
    await use(next, 'Space');
    await page.getByRole('button', { name: 'Build grocery list', exact: true }).click();
    await page.waitForURL(url => url.pathname === mount + '/grocery');
    await page.getByText('Va Dunu Fresh Market List', { exact: true }).first().waitFor();
    await page.getByText('Copy grocery list', { exact: true }).waitFor();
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
      ...FORGE_HARDWARE.map(p => ['/forge/' + p.sku, 'Screen not found']),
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
          if (/^\/forge\/FORGE-/.test(path)) {
            const body = await page.locator('body').innerText();
            assert.match(body, /This cookware preview has been retired/);
            assert.doesNotMatch(body, /Q2 2027|lifetime|\d+-year|\$\d|deposit|260°C|500°F/i);
          }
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

test('Expo three-box preview exposes keyboard actions and the full state', { timeout: 60000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser({ width: 320, height: 640 }, 'dark');
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(9000);
    await page.goto(origin + mount + '/forge');
    const button = name => page.getByRole('button', { name });
    const reset = button('Reset bundle');
    await reset.press('Enter');
    await button(/Pick 3 more boxes/).waitFor();
    assert.equal(await reset.evaluate(el => el === document.activeElement), true);
    assert((await reset.boundingBox()).height >= 44);
    for (let i = 0; i < 3; i++) {
      const add = button(new RegExp(`^Add Party Jollof, ${i} selected$`));
      assert((await add.boundingBox()).height >= 44);
      await add.press('Enter');
    }
    const remove = button(/^Remove one Party Jollof, 3 selected$/);
    await remove.waitFor();
    for (const unavailable of await button(/bundle is full/).all()) assert.equal(await unavailable.isDisabled(), true);
    await remove.press('Enter');
    await button(/^Add Party Jollof, 2 selected$/).press('Enter');
    await button(/^Save bundle preview/).press('Enter');
    await page.getByText('Saved bundle preview to this device').waitFor();
    await page.goto(origin + mount + '/bag');
    await page.getByText('3-Box Ghana Feast Bundle (preview)', { exact: true }).first().waitFor();
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});

test('Expo storefront controls distinguish kits and pantry products by name', { timeout: 45000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser({ width: 320, height: 640 }, 'dark');
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(7000);
    await page.goto(origin + mount + '/forge');
    await page.getByText('Inspect Box & Sizes', { exact: true }).first().waitFor();
    const kitLinks = page.getByRole('button', { name: /^Inspect Box & Sizes for / });
    const kitSaves = page.getByRole('button', { name: /^Save preview of / });
    assert.equal(await kitLinks.count(), 6);
    assert.equal(await kitSaves.count(), 6);
    assert.equal(new Set(await kitLinks.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')))).size, 6);
    assert.equal(new Set(await kitSaves.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')))).size, 6);
    await page.getByRole('button', { name: 'Inspect Box & Sizes for Party Jollof Box Kit', exact: true }).press('Enter');
    await page.waitForURL(url => url.pathname === mount + '/kit/KIT-JOLLOF');
    await page.goto(origin + mount + '/forge');
    await page.getByRole('button', { name: 'Pantry & Gear', exact: true }).press('Enter');
    const saves = page.getByRole('button', { name: /^Save to preview bag: / });
    await saves.first().waitFor();
    assert.equal(await saves.count(), 5);
    assert.equal(new Set(await saves.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')))).size, 5);
    const stew = page.getByRole('button', { name: 'Save to preview bag: Va Dunu Tomato Stew Base (32 oz)', exact: true });
    const box = await stew.boundingBox();
    assert.ok(box && box.width >= 44 && box.height >= 44);
    await stew.press('Enter');
    await page.getByText(/Saved Va Dunu Tomato Stew Base/).waitFor();
    const paid = page.getByRole('button', { name: /Paid link for / });
    assert.ok(await paid.count() > 0);
    assert.equal(new Set(await paid.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')))).size, await paid.count());
    await page.goto(origin + mount + '/bag');
    await page.getByRole('button', { name: /Remove Va Dunu Tomato Stew Base.*from bag/ }).waitFor();
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});

test('Expo labels Jollof timing as an estimate and explains variability', { timeout: 45000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser({ width: 390, height: 844 });
  try {
    const page = await context.newPage();
    await page.goto(origin + mount + '/recipe/VD-009?mode=kit');
    await page.getByRole('button', { name: 'Cook step-by-step (est. 1 hr)', exact: true }).waitFor();
    await page.getByText(/^Cook times are estimates/).waitFor();
    await page.getByRole('heading', { name: 'Kitchen reference', exact: true }).waitFor();
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});

test('Expo recipe detail surfaces inline diaspora substitutions, sub-recipe links, prekese guidance, and Kitchen reference', { timeout: 60000 }, async () => {
  const { browser, context, writes } = await openExpoBrowser({ width: 320, height: 640 });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);

    await page.goto(origin + mount + '/recipe/VD-009');
    const subToggle = page.getByRole('button', { name: /^Local substitutions \(/ }).first();
    await subToggle.waitFor();
    assert.ok((await subToggle.boundingBox()).height >= 44);
    const qtyBadge = page.getByText('5 cups', { exact: true }).first();
    const beforeQtyBox = await qtyBadge.boundingBox();
    await subToggle.click();
    await page.getByText(/Preferred:/).first().waitFor();
    await page.getByText(/Acceptable:/).first().waitFor();
    await page.getByText(/Emergency:/).first().waitFor();
    await page.getByText(/Flavor note:/).first().waitFor();
    const afterQtyBox = await qtyBadge.boundingBox();
    assert.ok(beforeQtyBox && afterQtyBox && Math.abs(beforeQtyBox.x - afterQtyBox.x) <= 1, 'quantity badge stays aligned when substitutions expand');
    await page.getByRole('button', { name: 'Hide local substitutions', exact: true }).click();
    assert.equal(await page.getByText(/Flavor note:/).count(), 0);

    const subRecipeLink = page.getByRole('button', { name: 'Ghana Tomato Stew Base', exact: true });
    await subRecipeLink.waitFor();
    assert.ok((await subRecipeLink.boundingBox()).height >= 44);
    await subRecipeLink.click();
    await page.waitForURL(url => url.pathname === mount + '/recipe/VD-003');
    await page.getByRole('heading', { name: 'Ghana Tomato Stew Base', exact: true }).last().waitFor();
    await page.goBack();
    await page.waitForURL(url => url.pathname === mount + '/recipe/VD-009');

    await page.getByRole('heading', { name: 'Kitchen reference', exact: true }).waitFor();
    await page.getByRole('heading', { name: 'Holding and food safety', exact: true }).waitFor();
    await page.getByText(/^Make-ahead window:/).waitFor();
    await page.getByRole('button', { name: 'Rescue & notes', exact: true }).click();
    await page.getByRole('heading', { name: 'Pot rescue', exact: true }).waitFor();
    await page.getByRole('heading', { name: 'Culinary consensus', exact: true }).waitFor();
    await page.getByRole('heading', { name: 'Va Dunu standard', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Storage & pairings', exact: true }).click();
    const pairingChip = page.getByRole('button', { name: 'Black Shito', exact: true });
    await pairingChip.waitFor();
    assert.ok((await pairingChip.boundingBox()).height >= 44);
    await pairingChip.click();
    await page.waitForURL(url => url.pathname === mount + '/recipe/VD-001');

    await page.goto(origin + mount + '/recipe/VD-023');
    const prekeseToggle = page.getByRole('button', { name: "Can't find prekese?", exact: true });
    await prekeseToggle.waitFor();
    assert.ok((await prekeseToggle.boundingBox()).height >= 44);
    await prekeseToggle.click();
    await page.getByText(/Closest substitute:/).waitFor();
    await page.getByText(/Flavor echo only:/).waitFor();
    await page.getByText(/Using the whole pod:/).waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'no horizontal overflow at 320px');
    assert.deepEqual(writes, []);
  } finally {
    await browser.close();
  }
});
