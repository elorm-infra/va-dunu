import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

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
    const cx = Math.min(window.innerWidth - 1, Math.max(0, rect.left + rect.width / 2));
    const cy = Math.min(window.innerHeight - 1, Math.max(0, rect.top + rect.height / 2));
    const topEl = visible ? document.elementFromPoint(cx, cy) : null;
    const obscuredByHeader = Boolean(
      header && topEl && header.contains(topEl) && !active.contains(topEl) && topEl !== active,
    );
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
      obscuredByHeader,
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
      if (info.rect.bottom <= info.headerBottom + 0.5 && info.obscuredByHeader) {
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

test('root scroll-padding-top prevents fixed header focus obscuration across all 8 routes', { timeout: 120_000 }, () =>
  withViteBrowser(async ({ browser, origin: base, isolate }) => {
    for (const vp of VIEWPORTS) {
      const page = await browser.newPage({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.isMobile,
        hasTouch: vp.hasTouch,
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      });
      page.setDefaultTimeout(10_000);
      await isolate(page, { apiError: 'Preview only' });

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
  }));

async function inspectActiveFocusWithTimerDock(page) {
  return page.evaluate(() => {
    const active = document.activeElement;
    if (!active || active === document.body || active === document.documentElement) {
      return { skip: true, isBody: true };
    }
    const header = document.querySelector('header.site-header');
    const mobileDock = document.querySelector('.mobile-bottom-dock');
    const timerDock = document.querySelector('aside.timer-dock');
    const rect = active.getBoundingClientRect();
    const visible = rect.width > 0 && rect.height > 0;
    const inHeader = Boolean(header && header.contains(active));
    const inMobileDock = Boolean(mobileDock && mobileDock.contains(active));
    const inTimerDock = Boolean(timerDock && timerDock.contains(active));

    let coveredByTimerDock = 0;
    let coveredByBottomOverlay = 0;
    if (visible && timerDock) {
      const insetX = Math.min(4, rect.width / 4);
      const insetY = Math.min(4, rect.height / 4);
      const points = [
        [rect.left + rect.width / 2, rect.top + rect.height / 2],
        [rect.left + insetX, rect.top + insetY],
        [rect.right - insetX, rect.top + insetY],
        [rect.left + insetX, rect.bottom - insetY],
        [rect.right - insetX, rect.bottom - insetY],
      ];
      for (const [rawX, rawY] of points) {
        const px = Math.min(window.innerWidth - 1, Math.max(0, rawX));
        const py = Math.min(window.innerHeight - 1, Math.max(0, rawY));
        const topEl = document.elementFromPoint(px, py);
        if (!topEl || topEl === active || active.contains(topEl)) continue;
        const hitTimer = timerDock.contains(topEl);
        const hitMobileDock = Boolean(mobileDock && mobileDock.contains(topEl));
        if (hitTimer) coveredByTimerDock += 1;
        if (hitTimer || hitMobileDock) coveredByBottomOverlay += 1;
      }
    }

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
      inMobileDock,
      inTimerDock,
      fullyObscuredByTimerDock: coveredByTimerDock === 5,
      fullyObscuredByBottomOverlay: coveredByBottomOverlay === 5,
      rect: { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right },
      scrollY: window.scrollY,
    };
  });
}

async function sweepRouteWithActiveTimer(page) {
  const maxSteps = 260;
  const obscured = [];

  await page.evaluate(() => {
    window.scrollTo(0, 0);
    const start = document.querySelector('header.site-header button, header.site-header a');
    if (start instanceof HTMLElement) start.focus({ preventScroll: true });
  });

  let forwardSteps = 0;
  let reachedPageContent = false;
  for (let step = 0; step < maxSteps; step++) {
    await page.keyboard.press('Tab');
    const info = await inspectActiveFocusWithTimerDock(page);
    if (info.isBody) {
      if (reachedPageContent) break;
      continue;
    }
    if (reachedPageContent && info.inHeader) break;
    forwardSteps++;
    if (!info.inHeader && !info.inMobileDock && !info.inTimerDock) {
      reachedPageContent = true;
      if (info.visible && (info.fullyObscuredByTimerDock || info.fullyObscuredByBottomOverlay)) {
        obscured.push({ direction: 'Tab', step, label: info.label, tag: info.tag, rect: info.rect, scrollY: info.scrollY });
      }
    }
  }

  const backwardSteps = Math.max(forwardSteps + 5, 40);
  for (let step = 0; step < backwardSteps; step++) {
    await page.keyboard.press('Shift+Tab');
    const info = await inspectActiveFocusWithTimerDock(page);
    if (info.isBody) break;
    if (!info.inHeader && !info.inMobileDock && !info.inTimerDock) {
      if (info.visible && (info.fullyObscuredByTimerDock || info.fullyObscuredByBottomOverlay)) {
        obscured.push({ direction: 'Shift+Tab', step, label: info.label, tag: info.tag, rect: info.rect, scrollY: info.scrollY });
      }
    }
  }

  return { forwardSteps, obscured };
}

async function readTimerDockClearanceMetrics(page) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  return page.evaluate(() => {
    const rootStyle = getComputedStyle(document.documentElement);
    const inlineClearance = document.documentElement.style.getPropertyValue('--timer-dock-clearance').trim();
    const timerDock = document.querySelector('aside.timer-dock');
    const timerRect = timerDock ? timerDock.getBoundingClientRect() : null;
    const expectedClearancePx = timerRect ? Math.ceil(window.innerHeight - timerRect.top) : null;
    const topEdgeOffsetPx = timerRect ? window.innerHeight - timerRect.top : null;
    return {
      inlineClearance,
      scrollPaddingBottom: rootStyle.scrollPaddingBottom,
      scrollPaddingBottomPx: parseFloat(rootStyle.scrollPaddingBottom) || 0,
      expectedClearancePx,
      topEdgeOffsetPx,
      hasTimerDock: Boolean(timerDock),
    };
  });
}

test('active timer dock updates --timer-dock-clearance and prevents focus obscuration across viewports', { timeout: 120_000 }, () =>
  withViteBrowser(async ({ browser, origin: base, isolate }) => {
    const TIMER_VIEWPORTS = [
      { name: 'mobile-se', width: 320, height: 568, isMobile: true, hasTouch: true },
      { name: 'mobile-pro', width: 390, height: 844, isMobile: true, hasTouch: true },
      { name: 'tablet', width: 768, height: 1024, isMobile: false, hasTouch: false },
    ];

    for (const vp of TIMER_VIEWPORTS) {
      const page = await browser.newPage({
        viewport: { width: vp.width, height: vp.height },
        isMobile: vp.isMobile,
        hasTouch: vp.hasTouch,
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      });
      page.setDefaultTimeout(10_000);
      await isolate(page, { apiError: 'Preview only' });

      await page.goto(`${base}/#/recipe/VD-026`, { waitUntil: 'domcontentloaded' });
      await waitForRouteReady(page);

      const baseline = await readTimerDockClearanceMetrics(page);
      assert.equal(baseline.inlineClearance, '', `${vp.name}: --timer-dock-clearance must be unset when no timer is active`);
      if (vp.isMobile) {
        assert.ok(baseline.scrollPaddingBottomPx >= 88, `${vp.name}: baseline mobile scroll-padding-bottom should be >= 88px`);
      } else {
        assert.equal(baseline.scrollPaddingBottomPx, 0, `${vp.name}: baseline tablet scroll-padding-bottom should be 0px`);
      }

      const timerButtons = page.locator('button', { hasText: /Start \d+ min timer/ });
      assert.ok((await timerButtons.count()) >= 2, `${vp.name}: expected at least 2 step timer buttons on VD-026`);

      await timerButtons.nth(0).click();
      await page.locator('aside.timer-dock').waitFor({ state: 'visible' });

      const activeOne = await readTimerDockClearanceMetrics(page);
      assert.equal(
        activeOne.inlineClearance,
        `${activeOne.expectedClearancePx}px`,
        `${vp.name} (1 timer): --timer-dock-clearance must equal Math.ceil(innerHeight - rect.top)`,
      );
      assert.ok(
        activeOne.scrollPaddingBottomPx > activeOne.topEdgeOffsetPx,
        `${vp.name} (1 timer): scroll-padding-bottom (${activeOne.scrollPaddingBottomPx}px) must exceed timer dock top offset (${activeOne.topEdgeOffsetPx}px)`,
      );

      const recipeSweepOne = await sweepRouteWithActiveTimer(page);
      assert.ok(recipeSweepOne.forwardSteps > 5, `${vp.name} recipe (1 timer): expected focusable controls`);
      assert.deepEqual(
        recipeSweepOne.obscured,
        [],
        `${vp.name} recipe (1 timer): focused control(s) fully obscured by aside.timer-dock`,
      );

      // Navigate to Home while keeping timer active
      await page.evaluate(() => {
        window.location.hash = '#/home';
      });
      await waitForRouteReady(page);
      await page.locator('aside.timer-dock').waitFor({ state: 'visible' });

      const homeSweep = await sweepRouteWithActiveTimer(page);
      assert.ok(homeSweep.forwardSteps > 5, `${vp.name} home (1 timer): expected focusable controls`);
      assert.deepEqual(
        homeSweep.obscured,
        [],
        `${vp.name} home (1 timer): focused control(s) fully obscured by aside.timer-dock`,
      );

      // Return to recipe for expanded mobile / multi-timer tablet checks
      await page.evaluate(() => {
        window.location.hash = '#/recipe/VD-026';
      });
      await waitForRouteReady(page);

      if (vp.isMobile) {
        await page.locator('button[aria-label="Expand kitchen timers"]').click();
        await page.locator('aside.timer-dock[data-expanded="true"]').waitFor({ state: 'visible' });

        const expanded = await readTimerDockClearanceMetrics(page);
        assert.equal(
          expanded.inlineClearance,
          `${expanded.expectedClearancePx}px`,
          `${vp.name} (expanded): --timer-dock-clearance must equal Math.ceil(innerHeight - rect.top)`,
        );
        assert.ok(
          expanded.scrollPaddingBottomPx > expanded.topEdgeOffsetPx,
          `${vp.name} (expanded): scroll-padding-bottom (${expanded.scrollPaddingBottomPx}px) must exceed expanded timer dock top offset (${expanded.topEdgeOffsetPx}px)`,
        );

        const expandedSweep = await sweepRouteWithActiveTimer(page);
        assert.deepEqual(
          expandedSweep.obscured,
          [],
          `${vp.name} recipe (expanded): focused control(s) fully obscured by expanded aside.timer-dock`,
        );
      } else {
        await timerButtons.nth(1).click();
        await page.waitForFunction(
          () => document.querySelectorAll('aside.timer-dock .timer-card').length >= 2,
          null,
          { timeout: 5000 },
        );

        const activeTwo = await readTimerDockClearanceMetrics(page);
        assert.equal(
          activeTwo.inlineClearance,
          `${activeTwo.expectedClearancePx}px`,
          `${vp.name} (2 timers): --timer-dock-clearance must equal Math.ceil(innerHeight - rect.top)`,
        );
        assert.ok(
          activeTwo.scrollPaddingBottomPx > activeTwo.topEdgeOffsetPx,
          `${vp.name} (2 timers): scroll-padding-bottom (${activeTwo.scrollPaddingBottomPx}px) must exceed 2-timer dock top offset (${activeTwo.topEdgeOffsetPx}px)`,
        );

        const twoTimerSweep = await sweepRouteWithActiveTimer(page);
        assert.deepEqual(
          twoTimerSweep.obscured,
          [],
          `${vp.name} recipe (2 timers): focused control(s) fully obscured by 2-timer aside.timer-dock`,
        );
      }

      // Dismiss all timers and verify cleanup + baseline restoration
      const dismissButtons = page.locator('aside.timer-dock button[data-timer-dismiss="true"]');
      while ((await dismissButtons.count()) > 0) {
        await dismissButtons.first().click();
      }
      await page.locator('aside.timer-dock').waitFor({ state: 'detached' });

      const afterDismiss = await readTimerDockClearanceMetrics(page);
      assert.equal(
        afterDismiss.inlineClearance,
        '',
        `${vp.name}: --timer-dock-clearance must be removed after dismissing all timers`,
      );
      assert.equal(
        afterDismiss.scrollPaddingBottomPx,
        baseline.scrollPaddingBottomPx,
        `${vp.name}: scroll-padding-bottom must revert to baseline (${baseline.scrollPaddingBottomPx}px) after dismissing all timers`,
      );

      await page.close();
    }
  }));
