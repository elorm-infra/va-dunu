import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const representativeScreens = [
  ['home', '.cook-launcher-bar > button[type=submit]'],
  ['recipe/VD-009', '.recipe-reading-actions .btn-primary'],
  ['recipe/VD-023', '.recipe-reading-actions .btn-primary'],
  ['recipe/VD-026', '.recipe-reading-actions .btn-primary'],
  ['dinner', '.clock-blueprint-pill[aria-pressed=true]'],
  ['dinner/coastal-banku-night', '.clock-blueprint-pill[aria-pressed=true]'],
  ['atlas', '.atlas-opening-map', 'Explore Ghana’s culinary regions'],
  ['pantry', '#pantry-search'],
  ['shop', '.shop-edit-feature-link'],
  ['shop/kits', '.shop-edit-feature-link'],
  ['shop/bundle', '.first-screen-jump', 'Choose your boxes'],
  ['shop/pantry', '.first-screen-jump', 'Pantry bases'],
  ['shop/forge', '.first-screen-jump', 'The proposed design'],
  ['shop/FORGE-02', '.forge-pot-return'],
  ['kit/KIT-JOLLOF', '.first-screen-jump', 'Configure a preview'],
  ['kit/KIT-WAAKYE', '.first-screen-jump', 'Configure a preview'],
  ['partners', '.partners-feature-actions .btn-primary', 'Start with the gathering'],
  ['partners/chef/PTN-US-01', '.partners-feature-actions .btn-primary'],
  ['partners/studio', '#studio-intent-title'],
  ...['bookings','wholesale','kits','kitchens','tiers'].map(tab => ['partners/studio/' + tab, '#linked-studio-area']),
  ['not-a-route', 'nav[aria-label="Page recovery"] .btn-primary'],
];

async function openingScreens() {
  const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
  try {
    const { ALL_RECIPES } = await vite.ssrLoadModule('/src/data/recipes.ts');
    const { STORE_PRODUCTS } = await vite.ssrLoadModule('/src/data/commerce.ts');
    const { DINNER_PRESETS } = await vite.ssrLoadModule('/src/utils/orchestrator.ts');
    const { FORGE_HARDWARE } = await vite.ssrLoadModule('/src/data/forge.ts');
    const { CERTIFIED_PARTNERS } = await vite.ssrLoadModule('/src/data/partners.ts');
    return [...new Map([
      ...representativeScreens,
      ...ALL_RECIPES.map(r => ['recipe/' + r.id, '.recipe-reading-actions .btn-primary']),
      ...STORE_PRODUCTS.filter(p => p.category === 'Meal Kits').map(p => ['kit/' + p.id, '.first-screen-jump', 'Configure a preview']),
      ...DINNER_PRESETS.map(p => ['dinner/' + p.id, '.clock-blueprint-pill[aria-pressed=true]']),
      ...FORGE_HARDWARE.map(p => ['shop/' + p.sku, p.sku === 'FORGE-01' ? '.first-screen-jump' : '.forge-pot-return']),
      ...CERTIFIED_PARTNERS.map(p => ['partners/chef/' + p.id, '.partners-feature-actions .btn-primary']),
    ].reverse().map(row => [row[0], row])).values()];
  } finally {
    await vite.close();
  }
}

test('mobile opening screens keep the first meaningful action above the dock', { timeout: 120000 }, async () => {
  const origin = new URL(process.env.VA_DUNU_FIRST_SCREENS_ORIGIN || 'http://127.0.0.1:4181/');
  assert.equal(origin.hostname, '127.0.0.1');
  assert.equal(origin.protocol, 'http:');
  const screens = await openingScreens();
  const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
  const browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
    ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
    : { channel: 'chrome', headless: true });
  const issues = [];
  try {
    for (const [width, height, theme] of [[320, 640, 'light'], [390, 844, 'dark']]) {
      const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce' });
      page.setDefaultTimeout(8500);
      const writes = [];
      await page.route('**/*', route => {
        const req = route.request();
        const url = new URL(req.url());
        if (req.method() !== 'GET') writes.push(req.method() + ' ' + url.pathname);
        if (url.origin !== origin.origin) return route.abort();
        if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Preview only' } });
        return route.continue();
      });
      await page.addInitScript((mode) => localStorage.setItem('va-dunu-v2-theme', JSON.stringify(mode)), theme);
      const dock = page.getByRole('navigation', { name: 'Mobile navigation', exact: true });
      const assertFits = async (label, locator) => {
        await locator.waitFor();
        const action = await locator.boundingBox();
        const bar = await dock.boundingBox();
        if (!action || !bar || action.y < 64 || action.y + action.height > bar.y + 1) {
          issues.push(`${label} at ${width}px: action bottom ${Math.round(action?.y + action?.height)}, dock top ${Math.round(bar?.y)}`);
        }
        assert(await page.evaluate(() => scrollY < 2 && document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), label);
      };
      for (const [path, selector, target] of screens) {
        await page.goto(origin.href + '#/' + path);
        const action = page.locator('main:visible ' + selector).first();
        await assertFits(path, action);
        if (path === 'atlas') await assertFits('Atlas recipe', page.locator('.atlas-volta-cook'));
        if (target) {
          await action.press('Enter');
          const heading = page.getByRole('heading', { name: target, exact: true });
          assert(await heading.evaluate(el => document.activeElement === el), `keyboard jump: ${path}`);
        }
      }
      for (const [tab, selector] of [['Techniques', '.pantry-techniques input[type=search]'], ['Equipment', '.gear-filters button']]) {
        await page.goto(origin.href + '#/pantry');
        await page.getByRole('button', { name: tab, exact: true }).click();
        await page.evaluate(() => window.scrollTo(0, 0));
        await assertFits(tab, page.locator(selector).first());
      }
      await page.goto(origin.href + 'about-preview.html');
      const help = page.getByRole('heading', { name: 'Preview help and privacy' });
      assert((await help.boundingBox()).y < 160);
      await page.goto(origin.href + '404.html');
      const staticRecovery = page.getByRole('link', { name: 'Go to Va Dunu home', exact: true });
      const recoveryAction = await staticRecovery.boundingBox();
      assert(recoveryAction && recoveryAction.y + recoveryAction.height < height);
      assert.deepEqual(writes, []);
      console.log(`First screens at ${width}px: ${screens.length + 4} checked`);
      await page.close();
    }
    assert.deepEqual(issues, []);
  } finally {
    await browser.close();
  }
});
