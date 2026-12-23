import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

const require = createRequire(import.meta.url);
const axePath = require.resolve('axe-core');

const LANDMARK_RULES = [
  'listitem',
  'landmark-no-duplicate-main',
  'landmark-unique',
  'aria-prohibited-attr',
];

async function runAxeLandmarkAudit(page) {
  const alreadyLoaded = await page.evaluate(() => Boolean(window.axe));
  if (!alreadyLoaded) {
    await page.addScriptTag({ path: axePath });
  }
  return page.evaluate(async (rules) => {
    const results = await window.axe.run(document, {
      runOnly: { type: 'rule', values: rules },
    });
    return results.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.map((n) => ({
        target: n.target,
        html: n.html.slice(0, 160),
        summary: n.failureSummary,
      })),
    }));
  }, LANDMARK_RULES);
}

async function settleFrames(page) {
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
}

async function activateSkipToMain(page) {
  const skipLink = page.getByRole('link', { name: 'Skip to main content', exact: true });
  await skipLink.focus();
  await skipLink.press('Enter');
  return page.evaluate(() => ({
    activeTag: document.activeElement?.tagName ?? null,
    activeId: document.activeElement?.id ?? null,
    activeTabIndex: document.activeElement instanceof HTMLElement ? document.activeElement.tabIndex : null,
  }));
}

test('Dinner Clock exposes intact manifest list, semantic run of show, skip-link focus, and zero landmark/list axe violations across desktop/mobile light/dark', { timeout: 120000 }, () =>
  withViteBrowser(async ({ browser, origin: base, isolate }) => {
    const matrix = [
      { label: 'desktop-light', viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false, theme: 'light' },
      { label: 'desktop-dark', viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false, theme: 'dark' },
      { label: 'mobile-light', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, theme: 'light' },
      { label: 'mobile-dark', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, theme: 'dark' },
    ];

    for (const entry of matrix) {
      const page = await browser.newPage({
        viewport: entry.viewport,
        isMobile: entry.isMobile,
        hasTouch: entry.hasTouch,
        colorScheme: entry.theme,
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      });
      page.setDefaultTimeout(12000);
      await page.addInitScript(({ selectedTheme }) => {
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(selectedTheme));
      }, { selectedTheme: entry.theme });
      await isolate(page, { apiError: 'Preview only' });

      await page.goto(`${base}/#/dinner`, { waitUntil: 'domcontentloaded' });
      await page.locator('h1:visible').first().waitFor();
      await settleFrames(page);

      const violations = await runAxeLandmarkAudit(page);
      assert.deepEqual(
        violations,
        [],
        `expected zero axe landmark/list violations on #/dinner (${entry.label}): ${JSON.stringify(violations, null, 2)}`,
      );

      // Single main landmark with #main-content and working skip link
      assert.equal(await page.locator('main').count(), 1, `expected 1 <main> on #/dinner (${entry.label})`);
      const skipResult = await activateSkipToMain(page);
      assert.deepEqual(skipResult, { activeTag: 'MAIN', activeId: 'main-content', activeTabIndex: -1 });

      // Focusable ScrollableRegion wrapping native <ul> with 23 <li> items
      const main = page.getByRole('main');
      const manifestRegion = main.getByRole('region', { name: 'Combined grocery manifest', exact: true });
      await manifestRegion.scrollIntoViewIfNeeded();
      assert.equal(await manifestRegion.evaluate((el) => el.tagName), 'DIV');
      assert.equal(await manifestRegion.evaluate((el) => el.tabIndex), 0);
      await manifestRegion.focus();
      assert.equal(
        await manifestRegion.evaluate((el) => document.activeElement === el),
        true,
        `expected Combined grocery manifest region to receive keyboard focus (${entry.label})`,
      );

      const manifestList = manifestRegion.getByRole('list');
      assert.equal(await manifestList.evaluate((el) => el.tagName), 'UL');
      assert.equal(
        await manifestList.getByRole('listitem').count(),
        23,
        `expected 23 native listitem rows in Combined grocery manifest (${entry.label})`,
      );

      // Semantic <section> for Chronological dinner run of show
      const runOfShow = main.getByRole('region', { name: 'Chronological dinner run of show', exact: true });
      assert.equal(await runOfShow.evaluate((el) => el.tagName), 'SECTION');

      await page.close();
    }
  }));

test('Cook Mode keeps a single main landmark and mobile drawer + bottom dock expose unique navigation landmarks', { timeout: 90000 }, () =>
  withViteBrowser(async ({ browser, origin: base, isolate }) => {
    // 1. Cook Mode overlay
    const desktopPage = await browser.newPage({
      viewport: { width: 1280, height: 900 },
      colorScheme: 'light',
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    desktopPage.setDefaultTimeout(12000);
    await isolate(desktopPage, { apiError: 'Preview only' });

    await desktopPage.goto(`${base}/#/recipe/VD-001`, { waitUntil: 'domcontentloaded' });
    const cookTrigger = desktopPage.getByRole('button', { name: 'Cook step-by-step', exact: true });
    await cookTrigger.waitFor();
    await cookTrigger.click();
    const cookDialog = desktopPage.getByRole('dialog');
    await cookDialog.waitFor();
    await settleFrames(desktopPage);

    assert.equal(
      await desktopPage.locator('main').count(),
      1,
      'opening Cook Mode must keep exactly one <main> landmark in the document',
    );
    assert.equal(
      await cookDialog.locator('.cook-step-main').evaluate((el) => el.tagName),
      'DIV',
      'Cook Mode .cook-step-main must render as <div> inside <dialog>',
    );
    const cookViolations = await runAxeLandmarkAudit(desktopPage);
    assert.deepEqual(
      cookViolations,
      [],
      `expected zero axe landmark/list violations with Cook Mode open: ${JSON.stringify(cookViolations, null, 2)}`,
    );
    await desktopPage.close();

    // 2. Tablet/narrow header drawer (#primary-mobile-nav) + bottom dock landmark uniqueness
    const tabletPage = await browser.newPage({
      viewport: { width: 820, height: 844 },
      colorScheme: 'light',
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    tabletPage.setDefaultTimeout(12000);
    await isolate(tabletPage, { apiError: 'Preview only' });

    await tabletPage.goto(`${base}/#/home`, { waitUntil: 'domcontentloaded' });
    await tabletPage.locator('h1:visible').first().waitFor();
    await tabletPage.getByRole('button', { name: 'Toggle navigation menu', exact: true }).click();

    const drawerNav = tabletPage.getByRole('navigation', { name: 'Mobile menu', exact: true });
    await drawerNav.waitFor({ state: 'visible' });
    assert.equal(await drawerNav.getAttribute('id'), 'primary-mobile-nav');
    assert.equal(
      await tabletPage.locator('nav.mobile-bottom-dock').getAttribute('aria-label'),
      'Mobile navigation',
      'bottom dock must retain its distinct "Mobile navigation" landmark name',
    );
    await settleFrames(tabletPage);

    const tabletNavViolations = await runAxeLandmarkAudit(tabletPage);
    assert.deepEqual(
      tabletNavViolations,
      [],
      `expected zero axe landmark/list violations with header drawer open: ${JSON.stringify(tabletNavViolations, null, 2)}`,
    );
    await tabletPage.close();

    // 3. Phone viewport (390x844) bottom dock landmark
    const mobilePage = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      colorScheme: 'light',
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    mobilePage.setDefaultTimeout(12000);
    await isolate(mobilePage, { apiError: 'Preview only' });

    await mobilePage.goto(`${base}/#/home`, { waitUntil: 'domcontentloaded' });
    await mobilePage.locator('h1:visible').first().waitFor();
    const dockNav = mobilePage.getByRole('navigation', { name: 'Mobile navigation', exact: true });
    await dockNav.waitFor({ state: 'visible' });
    await settleFrames(mobilePage);

    const mobileNavViolations = await runAxeLandmarkAudit(mobilePage);
    assert.deepEqual(
      mobileNavViolations,
      [],
      `expected zero axe landmark/list violations on phone viewport: ${JSON.stringify(mobileNavViolations, null, 2)}`,
    );
    await mobilePage.close();
  }));

test('RouteLoadingFallback exposes main landmark with child status announcement and supports skip-to-main focus', { timeout: 60000 }, () =>
  withViteBrowser(async ({ browser, origin: base, isolate }) => {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 900 },
      colorScheme: 'light',
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(12000);

    let releaseChunk;
    const chunkHeld = new Promise((resolve) => {
      releaseChunk = resolve;
    });

    await isolate(page, {
      apiError: 'Preview only',
      onAllowedRequest: async (route, _request, url) => {
        if (/\/assets\/AtlasView-.*\.js$/.test(url.pathname)) {
          await chunkHeld;
          await route.continue();
          return true;
        }
        return false;
      },
    });

    await page.goto(`${base}/#/atlas`, { waitUntil: 'domcontentloaded' });
    const fallbackMain = page.locator('main#main-content[data-route-fallback="true"]');
    await fallbackMain.waitFor({ state: 'visible' });

    assert.equal(
      await fallbackMain.getAttribute('role'),
      null,
      'RouteLoadingFallback <main> must not override its native landmark role',
    );
    assert.equal(await fallbackMain.evaluate((el) => el.tabIndex), -1);

    const statusLine = fallbackMain.getByRole('status');
    await statusLine.waitFor({ state: 'visible' });
    assert.equal(await statusLine.getAttribute('aria-live'), 'polite');
    assert.match(await statusLine.innerText(), /Loading/);

    const skipResult = await activateSkipToMain(page);
    assert.deepEqual(skipResult, { activeTag: 'MAIN', activeId: 'main-content', activeTabIndex: -1 });

    const fallbackViolations = await runAxeLandmarkAudit(page);
    assert.deepEqual(
      fallbackViolations,
      [],
      `expected zero axe landmark violations during RouteLoadingFallback: ${JSON.stringify(fallbackViolations, null, 2)}`,
    );

    releaseChunk();
    await page.locator('main#main-content:not([data-route-fallback]) h1:visible').first().waitFor();
    await page.close();
  }));

test('ErrorBoundary section and root fallbacks expose #main-content, accept skip-to-main focus, and pass landmark checks', { timeout: 60000 }, () =>
  withViteBrowser(async ({ browser, origin: base, isolate }) => {
    // 1. Section ErrorBoundary fallback
    const sectionPage = await browser.newPage({
      viewport: { width: 1280, height: 900 },
      colorScheme: 'light',
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    sectionPage.setDefaultTimeout(12000);
    await isolate(sectionPage, {
      apiError: 'Preview only',
      onAllowedRequest: async (route, _request, url) => {
        if (/\/assets\/AtlasView-.*\.js$/.test(url.pathname)) {
          await route.fulfill({ status: 500, contentType: 'text/plain', body: 'chunk failure' });
          return true;
        }
        return false;
      },
    });

    await sectionPage.goto(`${base}/#/atlas`, { waitUntil: 'domcontentloaded' });
    await sectionPage.getByRole('heading', { name: 'This section could not load', exact: true }).waitFor();
    await settleFrames(sectionPage);

    assert.equal(await sectionPage.locator('main#main-content').count(), 1);
    const sectionSkip = await activateSkipToMain(sectionPage);
    assert.deepEqual(sectionSkip, { activeTag: 'MAIN', activeId: 'main-content', activeTabIndex: -1 });

    const sectionViolations = await runAxeLandmarkAudit(sectionPage);
    assert.deepEqual(
      sectionViolations,
      [],
      `expected zero axe landmark violations on section ErrorBoundary fallback: ${JSON.stringify(sectionViolations, null, 2)}`,
    );
    await sectionPage.close();

    // 2. Root ErrorBoundary fallback
    const rootPage = await browser.newPage({
      viewport: { width: 1280, height: 900 },
      colorScheme: 'light',
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    rootPage.setDefaultTimeout(12000);
    await rootPage.addInitScript(() => {
      Object.defineProperty(History.prototype, 'state', {
        configurable: true,
        get() {
          throw new Error('Simulated root render failure');
        },
      });
    });
    await isolate(rootPage, { apiError: 'Preview only' });

    await rootPage.goto(`${base}/#/home`, { waitUntil: 'domcontentloaded' });
    await rootPage.getByRole('heading', { name: 'Something went wrong', exact: true }).waitFor();
    await settleFrames(rootPage);

    const rootMain = rootPage.locator('main#main-content');
    assert.equal(await rootMain.count(), 1);
    assert.equal(await rootMain.evaluate((el) => el.tabIndex), -1);
    await rootMain.focus();
    assert.equal(
      await rootPage.evaluate(() => document.activeElement?.id),
      'main-content',
      'root ErrorBoundary fallback <main id="main-content"> must be programmatically focusable',
    );

    const rootViolations = await runAxeLandmarkAudit(rootPage);
    assert.deepEqual(
      rootViolations,
      [],
      `expected zero axe landmark violations on root ErrorBoundary fallback: ${JSON.stringify(rootViolations, null, 2)}`,
    );
    await rootPage.close();
  }));
