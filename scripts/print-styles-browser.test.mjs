import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const base = 'http://127.0.0.1:4191';

const ROUTES = [
  { name: 'Recipe detail (Party Jollof)', hash: '#/recipe/VD-009' },
  { name: 'Dinner Clock', hash: '#/dinner' },
  { name: 'Partners', hash: '#/partners' },
  { name: 'Shop', hash: '#/shop' },
  { name: 'Atlas', hash: '#/atlas' },
  { name: 'Pantry', hash: '#/pantry' },
  { name: 'Home', hash: '#/home' },
];

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'mobile', width: 390, height: 844 },
];

const HIDDEN_CHROME_SELECTORS = [
  '.skip-link',
  '.site-header',
  '.site-footer',
  '.mobile-bottom-dock',
  '.mobile-nav-panel',
  '.timer-dock',
  '.drawer-backdrop',
  '.modal-backdrop',
  '.cook-mode-overlay',
];

test('all web routes print with hidden chrome, dark ink on white paper, and intact recipe print layout', { timeout: 120000 }, async () => {
  const vite = spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4191', '--strictPort'],
    { stdio: 'ignore' }
  );
  let browser;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 40; attempt++) {
      if (vite.exitCode !== null) break;
      try {
        if ((await fetch(base)).ok) {
          ready = true;
          break;
        }
      } catch { /* Preview is starting. */ }
      await delay(250);
    }
    assert(ready && vite.exitCode === null, 'fresh Vite preview not available');

    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(
      process.env.VA_DUNU_CHROMIUM
        ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
        : { channel: 'chrome', headless: true }
    );

    const failures = [];

    for (const viewport of VIEWPORTS) {
      for (const theme of ['light', 'dark']) {
        const page = await browser.newPage({
          viewport: { width: viewport.width, height: viewport.height },
          colorScheme: theme,
          reducedMotion: 'reduce',
          serviceWorkers: 'block',
        });
        page.setDefaultTimeout(12000);

        await page.addInitScript(({ selectedTheme }) => {
          localStorage.setItem('va-dunu-v2-theme', JSON.stringify(selectedTheme));
        }, { selectedTheme: theme });

        await page.route('**/*', (route) => {
          const url = new URL(route.request().url());
          if (url.origin !== base) return route.abort();
          if (url.pathname.startsWith('/api/')) {
            return route.fulfill({ status: 503, json: { error: 'Preview only' } });
          }
          return route.continue();
        });

        for (const route of ROUTES) {
          await page.emulateMedia({ media: 'screen' });
          await page.goto(`${base}/${route.hash}`, { waitUntil: 'domcontentloaded' });
          await page.locator('h1:visible').first().waitFor();
          await page.emulateMedia({ media: 'print' });
          await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

          const report = await page.evaluate(({ chromeSelectors, hash }) => {
            const visibleChrome = [];
            for (const selector of chromeSelectors) {
              for (const el of document.querySelectorAll(selector)) {
                const style = getComputedStyle(el);
                if (style.display !== 'none' && style.visibility !== 'hidden') {
                  visibleChrome.push(selector);
                  break;
                }
              }
            }

            const bodyStyle = getComputedStyle(document.body);
            const htmlStyle = getComputedStyle(document.documentElement);

            const visibleH1s = Array.from(document.querySelectorAll('h1')).filter((el) => {
              const rect = el.getBoundingClientRect();
              return getComputedStyle(el).display !== 'none' && rect.width > 0 && rect.height > 0;
            });
            const h1Colors = visibleH1s.map((el) => getComputedStyle(el).color);

            const hiddenWrappersVisible = Array.from(document.querySelectorAll('#root > [hidden]')).filter(
              (el) => getComputedStyle(el).display !== 'none'
            ).length;

            const selectedTokenValues = {
              selectedSurface: htmlStyle.getPropertyValue('--selected-surface').trim().toUpperCase(),
              selectedSurfaceOnForest: htmlStyle.getPropertyValue('--selected-surface-on-forest').trim().toUpperCase(),
              selectedInk: htmlStyle.getPropertyValue('--selected-ink').trim().toUpperCase(),
              disabledOpacity: htmlStyle.getPropertyValue('--disabled-opacity').trim(),
              borderControl: htmlStyle.getPropertyValue('--border-control').trim().toUpperCase(),
            };

            const forbiddenSelectedBgs = new Set(['rgb(13, 36, 28)', 'rgb(241, 120, 87)']);
            const badSelectedControls = [];
            for (const el of document.querySelectorAll('[aria-pressed="true"], [aria-selected="true"], .active, .is-active, .is-selected')) {
              const style = getComputedStyle(el);
              if (style.display === 'none' || style.visibility === 'hidden') continue;
              if (forbiddenSelectedBgs.has(style.backgroundColor)) {
                badSelectedControls.push(`${el.className || el.tagName}:${style.backgroundColor}`);
              }
            }

            let recipeChecks = null;
            if (hash === '#/recipe/VD-009') {
              const reading = document.querySelector('main.recipe-reading');
              const isHidden = (sel) => {
                const el = reading?.querySelector(sel);
                return !el || getComputedStyle(el).display === 'none';
              };
              const printStorage = reading?.querySelector('.recipe-print-storage');
              recipeChecks = {
                hasReading: Boolean(reading),
                mediaHidden: isHidden('.recipe-detail-media'),
                toolsHidden: isHidden('.recipe-reading-tools'),
                upsellHidden: isHidden('.kit-upsell-strip'),
                screenRefHidden: isHidden('.recipe-screen-reference'),
                printStorageVisible: Boolean(printStorage && getComputedStyle(printStorage).display !== 'none'),
              };
            }

            return {
              visibleChrome,
              bodyBg: bodyStyle.backgroundColor,
              bodyColor: bodyStyle.color,
              bodyPaddingBottom: bodyStyle.paddingBottom,
              bodyOverflow: bodyStyle.overflow,
              htmlBg: htmlStyle.backgroundColor,
              h1Count: visibleH1s.length,
              h1Colors,
              hiddenWrappersVisible,
              selectedTokenValues,
              badSelectedControls,
              recipeChecks,
            };
          }, { chromeSelectors: HIDDEN_CHROME_SELECTORS, hash: route.hash });

          const routeIssues = [];
          if (report.visibleChrome.length > 0) {
            routeIssues.push(`visible chrome: ${report.visibleChrome.join(', ')}`);
          }
          if (report.bodyBg !== 'rgb(255, 255, 255)') {
            routeIssues.push(`body backgroundColor=${report.bodyBg}`);
          }
          if (report.htmlBg !== 'rgb(255, 255, 255)') {
            routeIssues.push(`html backgroundColor=${report.htmlBg}`);
          }
          if (report.bodyColor !== 'rgb(23, 23, 23)') {
            routeIssues.push(`body color=${report.bodyColor}`);
          }
          if (report.bodyPaddingBottom !== '0px') {
            routeIssues.push(`body paddingBottom=${report.bodyPaddingBottom}`);
          }
          if (report.bodyOverflow !== 'visible') {
            routeIssues.push(`body overflow=${report.bodyOverflow}`);
          }
          if (report.h1Count === 0) {
            routeIssues.push('no visible h1 found in print media');
          }
          for (const color of report.h1Colors) {
            if (color !== 'rgb(23, 23, 23)') {
              routeIssues.push(`h1 color=${color}`);
            }
          }
          if (report.hiddenWrappersVisible > 0) {
            routeIssues.push(`${report.hiddenWrappersVisible} [hidden] wrapper(s) became visible in print`);
          }
          const isWhiteHex = (value) => value === '#FFFFFF' || value === '#FFF';
          if (!isWhiteHex(report.selectedTokenValues.selectedSurface)) {
            routeIssues.push(`--selected-surface=${report.selectedTokenValues.selectedSurface}`);
          }
          if (!isWhiteHex(report.selectedTokenValues.selectedSurfaceOnForest)) {
            routeIssues.push(`--selected-surface-on-forest=${report.selectedTokenValues.selectedSurfaceOnForest}`);
          }
          if (report.selectedTokenValues.selectedInk !== '#171717') {
            routeIssues.push(`--selected-ink=${report.selectedTokenValues.selectedInk}`);
          }
          if (report.selectedTokenValues.disabledOpacity !== '1') {
            routeIssues.push(`--disabled-opacity=${report.selectedTokenValues.disabledOpacity}`);
          }
          if (report.badSelectedControls.length > 0) {
            routeIssues.push(`dark/vermilion selected background in print: ${report.badSelectedControls.join(', ')}`);
          }
          if (report.recipeChecks) {
            for (const [key, ok] of Object.entries(report.recipeChecks)) {
              if (!ok) routeIssues.push(`recipe print check failed: ${key}`);
            }
          }

          if (routeIssues.length > 0) {
            failures.push({ viewport: viewport.name, theme, route: route.name, hash: route.hash, issues: routeIssues });
          }
        }

        await page.close();
      }
    }

    assert.deepEqual(
      failures,
      [],
      `Print media regressions found:\n${JSON.stringify(failures, null, 2)}`
    );
  } finally {
    if (browser) await browser.close();
    if (vite.exitCode === null) {
      vite.kill('SIGTERM');
      await once(vite, 'exit');
    }
  }
});
