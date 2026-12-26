import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';
import { EXPO_MOUNT as mount, EXPO_ORIGIN as origin, openExpoBrowser } from './lib/browser-test-harness.mjs';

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
      ['/equipment', 'Appliances & tools that earn their place'],
      ['/partners', 'Va Dunu Hosting'],
      ['/bag', 'Your Va Dunu preview bag is empty'],
      ['/grocery', 'No grocery list open'],
      ['/scan', 'Lid verification isn’t open yet'],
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

const SWEEP_VIEWPORTS = [
  [320, 640, 'light'],
  [390, 844, 'dark'],
];

function selectedViewports(rawValue = process.env.EXPO_SWEEP_VIEWPORT) {
  if (rawValue === undefined || rawValue === '') return SWEEP_VIEWPORTS;
  const matched = SWEEP_VIEWPORTS.filter(([, , theme]) => theme === rawValue);
  if (matched.length === 0) {
    throw new Error(
      `Unsupported EXPO_SWEEP_VIEWPORT=${JSON.stringify(rawValue)}; expected "light", "dark", or unset.`,
    );
  }
  return matched;
}

test('Expo production web export resolves public screens and each authored detail link', { timeout: 360000 }, async (t) => {
  const viewports = selectedViewports();
  const routes = await publicDestinations();
  assert.equal(new Set(routes.map(([path]) => path)).size, routes.length);
  for (const [width, height, theme] of viewports) {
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
