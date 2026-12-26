import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

const require = createRequire(import.meta.url);
const axePath = require.resolve('axe-core');

const ROUTES = [
  { name: 'Home', hash: '#/home' },
  { name: 'Atlas', hash: '#/atlas' },
  { name: 'Pantry', hash: '#/pantry' },
  { name: 'Recipe detail (Jollof with kit strip)', hash: '#/recipe/VD-009' },
  { name: 'Recipe detail (Sobolo Margarita batch bar)', hash: '#/recipe/VD-036' },
  { name: 'Shop', hash: '#/shop' },
  { name: 'Dinner Clock', hash: '#/dinner' },
  { name: 'Partners', hash: '#/partners' },
  { name: 'Chef Studio', hash: '#/partners/studio' },
  { name: 'Kit detail (KIT-JOLLOF)', hash: '#/kit/KIT-JOLLOF' },
];

async function runAxeContrast(page) {
  await page.addScriptTag({ path: axePath });
  return page.evaluate(async () => {
    const results = await window.axe.run(document, {
      runOnly: { type: 'rule', values: ['color-contrast'] },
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
  });
}

test('all core routes, KIT-JOLLOF, and Cook Mode pass axe-core color-contrast in light and dark themes', { timeout: 120000 }, () =>
  withViteBrowser(async ({ browser, origin: base, isolate }) => {
    const failures = [];

    for (const theme of ['light', 'dark']) {
      const page = await browser.newPage({
        viewport: { width: 1280, height: 900 },
        colorScheme: theme,
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      });
      page.setDefaultTimeout(12000);

      await page.addInitScript(({ selectedTheme }) => {
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(selectedTheme));
        class MockSpeechRecognition {
          start() {}
          stop() {}
        }
        window.SpeechRecognition = MockSpeechRecognition;
        class MockAudio {
          constructor(src) {
            this.src = src;
            this.paused = true;
            this.currentTime = 0;
          }
          addEventListener() {}
          removeEventListener() {}
          play() {
            this.paused = false;
            return Promise.resolve();
          }
          pause() {
            this.paused = true;
          }
          load() {}
        }
        window.Audio = MockAudio;
        Object.defineProperty(window, 'speechSynthesis', {
          configurable: true,
          value: {
            cancel() {},
            speak() {},
            getVoices() { return []; },
          },
        });
      }, { selectedTheme: theme });

      await isolate(page, { apiError: 'Preview only' });

      for (const route of ROUTES) {
        await page.goto(`${base}/${route.hash}`, { waitUntil: 'domcontentloaded' });
        await page.locator('h1:visible').first().waitFor();
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const violations = await runAxeContrast(page);
        if (violations.length > 0) {
          failures.push({ theme, route: route.name, hash: route.hash, violations });
        }
      }

      // Check Atlas greeting button contrast in hover and .is-speaking states
      await page.goto(`${base}/#/atlas`, { waitUntil: 'domcontentloaded' });
      const atlasGreetingBtn = page.locator('.atlas-greeting-btn').first();
      await atlasGreetingBtn.waitFor();
      const greetingLangOpacity = await atlasGreetingBtn.locator('span > span').evaluate((el) => Number(getComputedStyle(el).opacity));
      assert.equal(greetingLangOpacity, 1, `expected .atlas-greeting-btn language label opacity to be 1 (${theme})`);

      await atlasGreetingBtn.hover();
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const atlasHoverViolations = await runAxeContrast(page);
      if (atlasHoverViolations.length > 0) {
        failures.push({ theme, route: 'Atlas (.atlas-greeting-btn:hover)', hash: '#/atlas', violations: atlasHoverViolations });
      }

      await atlasGreetingBtn.click();
      await page.locator('.atlas-greeting-btn.is-speaking').first().waitFor();
      await page.mouse.move(0, 0);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const atlasSpeakingViolations = await runAxeContrast(page);
      if (atlasSpeakingViolations.length > 0) {
        failures.push({ theme, route: 'Atlas (.atlas-greeting-btn.is-speaking)', hash: '#/atlas', violations: atlasSpeakingViolations });
      }
      await atlasGreetingBtn.click();

      // Open Cook Mode from Jollof recipe and activate the hands-free mic toggle
      await page.goto(`${base}/#/recipe/VD-001`, { waitUntil: 'domcontentloaded' });
      const cookTrigger = page.getByRole('button', { name: 'Cook step-by-step', exact: true });
      await cookTrigger.waitFor();
      await cookTrigger.click();
      const cookDialog = page.getByRole('dialog');
      await cookDialog.waitFor();
      const voiceSummary = cookDialog.getByText('Voice & hands-free controls', { exact: true });
      await voiceSummary.click();
      const micButton = cookDialog.getByRole('button', { name: /Hands-free mic/i });
      await micButton.waitFor();
      await micButton.click();
      await cookDialog.getByRole('button', { name: /Listening hands-free/i }).waitFor();
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

      const cookViolations = await runAxeContrast(page);
      if (cookViolations.length > 0) {
        failures.push({ theme, route: 'Cook Mode (active mic)', hash: '#/recipe/VD-001', violations: cookViolations });
      }

      // Open GroceryOrderModal on VD-009 (contains default-excluded pantry staple rows)
      await page.goto(`${base}/#/recipe/VD-009`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: /plan store packs/i }).first().click();
      const groceryDialog = page.getByRole('dialog', { name: 'Grocery shopping list' });
      await groceryDialog.waitFor();
      const excludedRows = groceryDialog.locator('.retail-pack-row.is-shopping-row-muted');
      assert((await excludedRows.count()) > 0, `expected excluded muted rows in GroceryOrderModal (${theme})`);
      for (const opacity of await excludedRows.evaluateAll((els) => els.map((el) => Number(getComputedStyle(el).opacity)))) {
        assert.equal(opacity, 1, `expected muted GroceryOrderModal row opacity to be 1 (${theme})`);
      }
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const groceryViolations = await runAxeContrast(page);
      if (groceryViolations.length > 0) {
        failures.push({ theme, route: 'GroceryOrderModal (excluded rows)', hash: '#/recipe/VD-009', violations: groceryViolations });
      }
      await groceryDialog.getByRole('button', { name: 'Close grocery shopping list' }).click();
      await groceryDialog.waitFor({ state: 'hidden' });

      // Add ingredients to KitchenDock Fresh list and check off rows
      await page.getByRole('button', { name: /add to fresh list/i }).first().click();
      const dockDialog = page.getByRole('dialog', { name: 'Preview bag and fresh grocery list' });
      await dockDialog.waitFor();
      const freshTab = dockDialog.getByRole('tab', { name: /^Fresh list/ });
      if ((await freshTab.getAttribute('aria-selected')) !== 'true') await freshTab.click();
      const freshCheckboxes = dockDialog.locator('.fresh-list-item-check input[type="checkbox"]');
      await freshCheckboxes.first().waitFor();
      await freshCheckboxes.nth(0).check();
      if ((await freshCheckboxes.count()) > 1) await freshCheckboxes.nth(1).check();
      const checkedRows = dockDialog.locator('li.ingredient-row.is-shopping-row-muted');
      assert((await checkedRows.count()) > 0, `expected checked muted rows in KitchenDock (${theme})`);
      for (const opacity of await checkedRows.evaluateAll((els) => els.map((el) => Number(getComputedStyle(el).opacity)))) {
        assert.equal(opacity, 1, `expected muted KitchenDock row opacity to be 1 (${theme})`);
      }
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const dockViolations = await runAxeContrast(page);
      if (dockViolations.length > 0) {
        failures.push({ theme, route: 'KitchenDock Fresh list (checked rows)', hash: '#/recipe/VD-009', violations: dockViolations });
      }

      await page.close();
    }

    assert.deepEqual(
      failures,
      [],
      `axe-core color-contrast violations found:\n${JSON.stringify(failures, null, 2)}`
    );
  }));

async function measureControlContrast(locator) {
  return locator.evaluate(async (el) => {
    await new Promise((resolve) => requestAnimationFrame(resolve));
    if (typeof el.getAnimations === 'function') {
      await Promise.all(el.getAnimations().map((anim) => anim.finished.catch(() => {})));
    }
    await new Promise((resolve) => requestAnimationFrame(resolve));

    const parseColor = (raw) => {
      const m = raw && raw.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
      if (!m) return { r: 0, g: 0, b: 0, a: 0 };
      return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
    };
    const composite = (fg, bg) => ({
      r: Math.round(fg.r * fg.a + bg.r * (1 - fg.a)),
      g: Math.round(fg.g * fg.a + bg.g * (1 - fg.a)),
      b: Math.round(fg.b * fg.a + bg.b * (1 - fg.a)),
      a: 1,
    });
    const luminance = ({ r, g, b }) => {
      const [rl, gl, bl] = [r, g, b]
        .map((x) => x / 255)
        .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
      return 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
    };
    const ratio = (c1, c2) => {
      const l1 = luminance(c1);
      const l2 = luminance(c2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };
    const resolveEffectiveBg = (node) => {
      const layers = [];
      let cur = node;
      while (cur && cur.nodeType === 1) {
        const bg = parseColor(getComputedStyle(cur).backgroundColor);
        if (bg.a > 0) {
          layers.push(bg);
          if (bg.a >= 0.999) break;
        }
        cur = cur.parentElement;
      }
      let base = { r: 9, g: 23, b: 18, a: 1 };
      for (let i = layers.length - 1; i >= 0; i -= 1) {
        base = composite(layers[i], base);
      }
      return base;
    };

    const style = getComputedStyle(el);
    const controlBg = resolveEffectiveBg(el);
    const parentBg = resolveEffectiveBg(el.parentElement);
    const textColor = composite(parseColor(style.color), controlBg);

    return {
      controlBg: style.backgroundColor,
      controlColor: style.color,
      boundaryContrast: Number(ratio(controlBg, parentBg).toFixed(2)),
      textContrast: Number(ratio(textColor, controlBg).toFixed(2)),
    };
  });
}

test('dark-mode active and selected controls meet >= 3:1 boundary contrast and >= 4.5:1 text contrast', { timeout: 120000 }, () =>
  withViteBrowser(async ({ browser, origin: base, isolate }) => {
    const installDarkMocks = async (page) => {
      await page.addInitScript(() => {
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify('dark'));
        class MockAudio {
          constructor(src) {
            this.src = src;
            this.paused = true;
            this.currentTime = 0;
          }
          addEventListener() {}
          removeEventListener() {}
          play() {
            this.paused = false;
            return Promise.resolve();
          }
          pause() {
            this.paused = true;
          }
          load() {}
        }
        window.Audio = MockAudio;
        Object.defineProperty(window, 'speechSynthesis', {
          configurable: true,
          value: {
            cancel() {},
            speak() {},
            getVoices() { return []; },
          },
        });
      });
    };

    // Desktop dark-mode controls: Home, Pantry, Recipe detail
    const desktop = await browser.newPage({
      viewport: { width: 1280, height: 900 },
      colorScheme: 'dark',
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    desktop.setDefaultTimeout(12000);
    await installDarkMocks(desktop);
    await isolate(desktop, { apiError: 'Preview only' });

    const results = [];

    // 1. Home: expanded fridge matcher toggle + active pantry token chip
    await desktop.goto(`${base}/#/home`, { waitUntil: 'domcontentloaded' });
    await desktop.locator('h1:visible').first().waitFor();
    const matcherBtn = desktop.getByRole('button', { name: 'Cook with what you have' });
    await matcherBtn.click();
    const expandedMatcherBtn = desktop.locator('button[aria-expanded="true"][aria-controls="home-pantry-matcher"]');
    await expandedMatcherBtn.waitFor();
    results.push({ name: 'Home fridge matcher toggle (expanded)', ...(await measureControlContrast(expandedMatcherBtn)) });

    const firstToken = desktop.locator('.pantry-token-btn').first();
    await firstToken.click();
    const activeToken = desktop.locator('.pantry-token-btn.active').first();
    await activeToken.waitFor();
    results.push({ name: '.pantry-token-btn.active', ...(await measureControlContrast(activeToken)) });

    // 2. Pantry: pressed pronunciation button
    await desktop.goto(`${base}/#/pantry`, { waitUntil: 'domcontentloaded' });
    await desktop.locator('h1:visible').first().waitFor();
    const listenBtn = desktop.locator('.pantry-listen-btn').first();
    await listenBtn.click();
    const activeListenBtn = desktop.locator(".pantry-listen-btn[aria-pressed='true']").first();
    await activeListenBtn.waitFor();
    results.push({ name: ".pantry-listen-btn[aria-pressed='true']", ...(await measureControlContrast(activeListenBtn)) });

    // 3. Recipe detail: active batch preset (VD-036) and pinned step (VD-009)
    await desktop.goto(`${base}/#/recipe/VD-036`, { waitUntil: 'domcontentloaded' });
    await desktop.locator('h1:visible').first().waitFor();
    const activeBatchBtn = desktop.locator('.recipe-batch-preset-btn.active').first();
    await activeBatchBtn.waitFor();
    results.push({ name: '.recipe-batch-preset-btn.active', ...(await measureControlContrast(activeBatchBtn)) });

    await desktop.goto(`${base}/#/recipe/VD-009`, { waitUntil: 'domcontentloaded' });
    await desktop.locator('h1:visible').first().waitFor();
    const stepPinBtn = desktop.locator('.recipe-step-pin').first();
    await stepPinBtn.click();
    const activeStepPinBtn = desktop.locator(".recipe-step-pin[aria-pressed='true']").first();
    await activeStepPinBtn.waitFor();
    results.push({ name: ".recipe-step-pin[aria-pressed='true']", ...(await measureControlContrast(activeStepPinBtn)) });

    await desktop.close();

    // 4. Mobile bottom dock active link (390x844)
    const mobile = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      colorScheme: 'dark',
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    mobile.setDefaultTimeout(12000);
    await installDarkMocks(mobile);
    await isolate(mobile, { apiError: 'Preview only' });
    await mobile.goto(`${base}/#/home`, { waitUntil: 'domcontentloaded' });
    await mobile.locator('h1:visible').first().waitFor();
    const activeDockLink = mobile.locator('.mobile-dock-link[aria-current]').first();
    await activeDockLink.waitFor();
    results.push({ name: '.mobile-dock-link[aria-current]', ...(await measureControlContrast(activeDockLink)) });

    await mobile.close();

    for (const r of results) {
      assert.ok(
        r.boundaryContrast >= 3.0,
        `${r.name}: dark-mode boundary contrast ${r.boundaryContrast}:1 is below WCAG 2.2 SC 1.4.11 floor (3:1)`
      );
      assert.ok(
        r.textContrast >= 4.5,
        `${r.name}: dark-mode text contrast ${r.textContrast}:1 is below WCAG 2.2 SC 1.4.3 floor (4.5:1)`
      );
    }
  }));

test('hovered active .segmented-option controls preserve >= 4.5:1 contrast in light and dark themes', { timeout: 120000 }, () =>
  withViteBrowser(async ({ browser, origin: base, isolate }) => {
    const expectedThemeColors = {
      light: {
        selectedInk: 'rgb(246, 246, 242)',
        selectedSurface: 'rgb(13, 36, 28)',
        textPrimary: 'rgb(17, 22, 20)',
      },
      dark: {
        selectedInk: 'rgb(9, 23, 18)',
        selectedSurface: 'rgb(241, 120, 87)',
        textPrimary: 'rgb(244, 244, 238)',
      },
    };

    for (const theme of ['light', 'dark']) {
      const expected = expectedThemeColors[theme];
      const page = await browser.newPage({
        viewport: { width: 1280, height: 900 },
        colorScheme: theme,
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      });
      page.setDefaultTimeout(12000);

      await page.addInitScript(({ selectedTheme }) => {
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(selectedTheme));
      }, { selectedTheme: theme });

      await isolate(page, { apiError: 'Preview only' });
      await page.goto(`${base}/#/recipe/VD-026`, { waitUntil: 'domcontentloaded' });
      await page.locator('h1:visible').first().waitFor();

      // 1. RecipeDetailView ToggleGroup (.segmented-option with aria-pressed)
      const unitGroup = page.locator('[role="group"][aria-label="Unit system"]');
      await unitGroup.waitFor();
      const activeUnitBtn = unitGroup.locator('button.segmented-option.active[aria-pressed="true"]');
      const inactiveUnitBtn = unitGroup.locator('button.segmented-option:not(.active)[aria-pressed="false"]');
      await activeUnitBtn.waitFor();
      await inactiveUnitBtn.waitFor();

      await activeUnitBtn.hover();
      const activeUnitMetrics = await measureControlContrast(activeUnitBtn);
      assert.equal(
        activeUnitMetrics.controlColor,
        expected.selectedInk,
        `RecipeDetailView active ToggleGroup hover color mismatch (${theme})`
      );
      assert.equal(
        activeUnitMetrics.controlBg,
        expected.selectedSurface,
        `RecipeDetailView active ToggleGroup hover background mismatch (${theme})`
      );
      assert.ok(
        activeUnitMetrics.textContrast >= 4.5,
        `RecipeDetailView active ToggleGroup hover contrast ${activeUnitMetrics.textContrast}:1 is below 4.5:1 (${theme})`
      );
      const unitAxeViolations = await runAxeContrast(page);
      assert.deepEqual(
        unitAxeViolations,
        [],
        `axe-core color-contrast violations while hovering active RecipeDetailView ToggleGroup (${theme}):\n${JSON.stringify(unitAxeViolations, null, 2)}`
      );

      await inactiveUnitBtn.hover();
      const inactiveUnitMetrics = await measureControlContrast(inactiveUnitBtn);
      assert.equal(
        inactiveUnitMetrics.controlColor,
        expected.textPrimary,
        `RecipeDetailView inactive ToggleGroup hover should apply --text-primary (${theme})`
      );

      // 2. KitchenDock tabs (.segmented-option with role="tab" and aria-selected)
      await page.getByRole('button', { name: /add to fresh list/i }).first().click();
      const dockDialog = page.getByRole('dialog', { name: 'Preview bag and fresh grocery list' });
      await dockDialog.waitFor();

      const activeDockTab = dockDialog.locator('button[role="tab"].segmented-option.active[aria-selected="true"]');
      const inactiveDockTab = dockDialog.locator('button[role="tab"].segmented-option:not(.active)[aria-selected="false"]');
      await activeDockTab.waitFor();
      await inactiveDockTab.waitFor();

      await activeDockTab.hover();
      const activeTabMetrics = await measureControlContrast(activeDockTab);
      assert.equal(
        activeTabMetrics.controlColor,
        expected.selectedInk,
        `KitchenDock active tab hover color mismatch (${theme})`
      );
      assert.equal(
        activeTabMetrics.controlBg,
        expected.selectedSurface,
        `KitchenDock active tab hover background mismatch (${theme})`
      );
      assert.ok(
        activeTabMetrics.textContrast >= 4.5,
        `KitchenDock active tab hover contrast ${activeTabMetrics.textContrast}:1 is below 4.5:1 (${theme})`
      );
      const dockAxeViolations = await runAxeContrast(page);
      assert.deepEqual(
        dockAxeViolations,
        [],
        `axe-core color-contrast violations while hovering active KitchenDock tab (${theme}):\n${JSON.stringify(dockAxeViolations, null, 2)}`
      );

      await inactiveDockTab.hover();
      const inactiveTabMetrics = await measureControlContrast(inactiveDockTab);
      assert.equal(
        inactiveTabMetrics.controlColor,
        expected.textPrimary,
        `KitchenDock inactive tab hover should apply --text-primary (${theme})`
      );

      await page.close();
    }
  }));
