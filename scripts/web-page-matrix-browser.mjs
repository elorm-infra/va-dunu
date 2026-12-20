import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
const ssr = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
const origin = new URL(process.env.VA_DUNU_MATRIX_ORIGIN || 'http://127.0.0.1:4181/');
if (origin.hostname !== '127.0.0.1' || origin.protocol !== 'http:') throw Error('Local fixture only');

const { ALL_RECIPES } = await ssr.ssrLoadModule('/src/data/recipes.ts');
const { STORE_PRODUCTS } = await ssr.ssrLoadModule('/src/data/commerce.ts');
const { CERTIFIED_PARTNERS } = await ssr.ssrLoadModule('/src/data/partners.ts');
const { DINNER_PRESETS } = await ssr.ssrLoadModule('/src/utils/orchestrator.ts');
await ssr.close();

const pages = [
  ['Home', '#/home', 'Cook Ghana anywhere'],
  ...ALL_RECIPES.map((r) => ['Recipe', '#/recipe/' + r.id, r.title]),
  ...STORE_PRODUCTS.filter((p) => p.category === 'Meal Kits').map((p) => ['Kit', '#/kit/' + p.id, p.name]),
  ...['kits', 'bundle', 'pantry'].map((tab) => ['Shop', '#/shop/' + tab]),
  ['Shop', '#/shop'],
  ['Clock', '#/dinner'],
  ...DINNER_PRESETS.map((d) => ['Clock', '#/dinner/' + d.id]),
  ['Hosting', '#/partners'],
  ...CERTIFIED_PARTNERS.map((p) => ['Example profile', '#/partners/chef/' + p.id, p.kitchenName]),
  ['Chef Studio', '#/partners/studio'],
  ...['bookings', 'wholesale', 'kits', 'kitchens', 'tiers'].map((tab) => ['Chef Studio', '#/partners/studio/' + tab]),
  ['Atlas', '#/atlas'],
  ['Pantry', '#/pantry'],
  ['Not found', '#/unknown', 'Page not found'],
  ['Help', 'about-preview.html', 'Preview help and privacy'],
  ['Static 404', '404.html', 'Page not found'],
];

const browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
  ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
  : { channel: 'chrome', headless: true });
const results = [];
try {
  for (const [width, scheme, font] of [[320, 'light', '125%'], [390, 'dark', '100%'], [1440, 'light', '100%']]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 }, isMobile: width < 600, hasTouch: width < 600,
      serviceWorkers: 'block', colorScheme: scheme, reducedMotion: 'reduce',
    });
    let writes = [];
    await page.route('**/*', (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (!['GET', 'HEAD'].includes(req.method())) {
        writes.push(req.method() + ' ' + url.pathname);
        return route.abort();
      }
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Fixture only' } });
      return route.continue();
    });
    await page.addInitScript(({ scheme, font }) => {
      localStorage.setItem('va-dunu-v2-theme', JSON.stringify(scheme));
      document.documentElement.style.fontSize = font;
    }, { scheme, font });
    for (const [group, path, expected] of pages) {
      writes = [];
      await page.goto(new URL(path, origin).href, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.waitForFunction(() => {
        if (document.querySelector('main[role="status"]')) return false;
        return [...document.querySelectorAll('h1')]
          .some(el => el.getClientRects().length && !el.closest('[hidden], [aria-hidden=true]'));
      }, null, { timeout: 5000 }).catch(() => {});
      const issue = await page.evaluate(async ({ expected, group }) => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const root = document.documentElement;
        const headings = [...document.querySelectorAll('h1')]
          .filter(el => el.getClientRects().length && !el.closest('[hidden], [aria-hidden=true]'))
          .map(el => el.textContent.trim().replace(/\s+/g, ' '));
        const failures = [];
        if (headings.length !== 1) failures.push('heading count: ' + headings.length);
        if (expected && headings[0]?.toLowerCase() !== expected.toLowerCase()) failures.push('heading: ' + headings[0]);
        if (!/404|Not found/.test(group) && headings.includes('Page not found')) failures.push('unexpected recovery');
        if (root.scrollWidth > root.clientWidth + 1) {
          const overflow = [...document.querySelectorAll('main *, header *')]
            .filter(el => el instanceof HTMLElement && el.getBoundingClientRect().right > root.clientWidth + 2 && !el.closest('[hidden]'))
            .sort((a,b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right)
            .slice(0, 4).map(el => el.className || el.tagName);
          failures.push('horizontal overflow +' + (root.scrollWidth-root.clientWidth) + ': ' + overflow.join(', '));
        }
        return failures;
      }, { expected, group });
      if (writes.length) issue.push('network writes: ' + writes.join(', '));
      results.push({ width, scheme, group, path, issue });
    }
    await page.close();
  }
} finally {
  await browser.close();
}
const failed = results.filter((row) => row.issue.length);
if (process.env.VA_DUNU_MATRIX_JSON === 'true') console.log(JSON.stringify(results));
console.log(`Route matrix: ${results.length - failed.length}/${results.length} passed on ${pages.length} destinations.`);
assert.deepEqual(failed, []);
