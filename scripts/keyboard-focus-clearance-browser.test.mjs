import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const base = 'http://127.0.0.1:4188';

const ROUTES = [
  ['home', '#/home'],
  ['dinner', '#/dinner'],
  ['recipe', '#/recipe/VD-009'],
  ['shop', '#/shop'],
  ['kit', '#/kit/KIT-JOLLOF'],
  ['partners', '#/partners'],
  ['atlas', '#/atlas'],
  ['pantry', '#/pantry'],
];

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800, isMobile: false, hasTouch: false },
  { name: 'mobile', width: 320, height: 640, isMobile: true, hasTouch: true },
];

async function waitForRouteReady(page) {
  await page.locator('header.site-header').waitFor();
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.waitForFunction(() => {
    if (document.querySelector('main[role="status"]')) return false;
    return [...document.querySelectorAll('h1')]
      .some((el) => el.getClientRects().length > 0 && !el.closest('[hidden], [aria-hidden="true"]'));
  }, null, { timeout: 5000 });
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function inspectActiveFocus(page) {
  return page.evaluate(() => {
    const active = document.activeElement;
    if (!active || active === document.body || active === document.documentElement) {
      return { skip: true, isBody: true };
    }
    const header = document.querySelector('header.site-header');
    const dock = document.querySelector('.mobile-bottom-dock');
    const rect = active.getBoundingClientRect();
    const headerRect = header ? header.getBoundingClientRect() : null;
    const dockStyle = dock ? getComputedStyle(dock) : null;
    const dockRect = dock && dockStyle && dockStyle.display !== 'none' ? dock.getBoundingClientRect() : null;
    const inHeader = Boolean(header && header.contains(active));
    const inDock = Boolean(dock && dock.contains(active));
    const visible = rect.width > 0 && rect.height > 0;
    const label = (
      active.getAttribute('aria-label') ||
      active.textContent ||
      active.id ||
      active.className ||
      active.tagName
    ).toString().trim().replace(/\s+/g, ' ').slice(0, 60);
    return {
      skip: false,
      isBody: false,
      tag: active.tagName.toLowerCase(),
      label,
      visible,
      inHeader,
      inDock,
      rect: { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right },
      headerBottom: headerRect ? headerRect.bottom : 0,
      dockTop: dockRect ? dockRect.top : null,
      scrollY: window.scrollY,
    };
  });
}

async function sweepRouteKeyboardFocus(page, { checkDock }) {
  const maxSteps = 260;
  const headerObscured = [];
  const dockObscured = [];

  await page.evaluate(() => {
    window.scrollTo(0, 0);
    const start = document.querySelector('header.site-header button, header.site-header a');
    if (start instanceof HTMLElement) start.focus({ preventScroll: true });
  });

  // Forward Tab sweep down the route until focus wraps back to the header or body
  let forwardSteps = 0;
  let reachedPageContent = false;
  for (let step = 0; step < maxSteps; step++) {
    await page.keyboard.press('Tab');
    const info = await inspectActiveFocus(page);
    if (info.isBody) {
      if (reachedPageContent) break;
      continue;
    }
    if (reachedPageContent && info.inHeader) break;
    forwardSteps++;
    if (!info.inHeader && !info.inDock) reachedPageContent = true;
    if (checkDock && info.visible && !info.inDock && !info.inHeader && info.dockTop !== null) {
      if (info.rect.top >= info.dockTop - 0.5) {
        dockObscured.push({ direction: 'Tab', step, label: info.label, tag: info.tag, top: info.rect.top, dockTop: info.dockTop });
      }
    }
  }

  // Backward Shift+Tab sweep back up the route
  const backwardSteps = Math.max(forwardSteps + 5, 40);
  for (let step = 0; step < backwardSteps; step++) {
    await page.keyboard.press('Shift+Tab');
    const info = await inspectActiveFocus(page);
    if (info.isBody) break;
    if (info.visible && !info.inHeader && !info.inDock) {
      if (info.rect.bottom <= info.headerBottom + 0.5) {
        headerObscured.push({
          direction: 'Shift+Tab',
          step,
          label: info.label,
          tag: info.tag,
          bottom: info.rect.bottom,
          headerBottom: info.headerBottom,
          scrollY: info.scrollY,
        });
      }
    }
  }

  return { forwardSteps, headerObscured, dockObscured };
}

test('root scroll-padding-top prevents fixed header focus obscuration across all 8 routes', { timeout: 120_000 }, async () => {
  const vite = spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4188', '--strictPort'],
    { stdio: 'ignore' },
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
      } catch {}
      await delay(250);
    }
    assert(ready && vite.exitCode === null, 'fresh Vite preview not available');

    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(
      process.env.VA_DUNU_CHROMIUM
        ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
        : { channel: 'chrome', headless: true },
    );

    for (const vp of VIEWPORTS) {
      const page = await browser.newPage({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.isMobile,
        hasTouch: vp.hasTouch,
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      });
      page.setDefaultTimeout(10_000);
      await page.route('**/*', (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== base) return route.abort();
        if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Preview only' } });
        return route.continue();
      });

      for (const [routeName, hash] of ROUTES) {
        await page.goto(`${base}/${hash}`, { waitUntil: 'domcontentloaded' });
        await waitForRouteReady(page);

        const metrics = await page.evaluate(() => {
          const rootStyle = getComputedStyle(document.documentElement);
          const header = document.querySelector('header.site-header');
          const headerHeight = header ? header.getBoundingClientRect().height : 0;
          return {
            scrollPaddingTop: rootStyle.scrollPaddingTop,
            scrollPaddingTopPx: parseFloat(rootStyle.scrollPaddingTop) || 0,
            headerHeight,
          };
        });

        assert.ok(
          parseFloat(metrics.scrollPaddingTop) >= 88,
          `${vp.name} ${routeName}: expected documentElement scroll-padding-top >= 88px, got ${metrics.scrollPaddingTop}`,
        );
        assert(
          metrics.scrollPaddingTopPx > metrics.headerHeight,
          `${vp.name} ${routeName}: scroll-padding-top (${metrics.scrollPaddingTopPx}px) must exceed .site-header height (${metrics.headerHeight}px)`,
        );

        const { forwardSteps, headerObscured, dockObscured } = await sweepRouteKeyboardFocus(page, {
          checkDock: vp.isMobile,
        });
        assert(forwardSteps > 5, `${vp.name} ${routeName}: expected focusable controls during Tab sweep`);
        assert.deepEqual(
          headerObscured,
          [],
          `${vp.name} ${routeName}: focused element(s) completely obscured behind .site-header during Shift+Tab`,
        );
        if (vp.isMobile) {
          assert.deepEqual(
            dockObscured,
            [],
            `${vp.name} ${routeName}: focused element(s) completely obscured behind .mobile-bottom-dock during Tab`,
          );
        }
      }

      // Regression guard: verify the check catches missing scroll-padding-top on a long route (pantry)
      await page.goto(`${base}/#/pantry`, { waitUntil: 'domcontentloaded' });
      await waitForRouteReady(page);
      await page.evaluate(() => {
        document.documentElement.style.scrollPaddingTop = '0px';
      });
      const unpadded = await sweepRouteKeyboardFocus(page, { checkDock: false });
      assert(
        unpadded.headerObscured.length > 0,
        `${vp.name} pantry: expected regression guard to detect header obscuration when scroll-padding-top is 0px`,
      );

      await page.close();
    }
  } finally {
    await browser?.close();
    vite.kill();
    await once(vite, 'exit').catch(() => {});
  }
});
