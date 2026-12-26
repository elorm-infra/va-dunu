import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

const SCREENSHOT_DIR = process.env.VA_DUNU_STATUS_SCREENSHOT_DIR || '';

async function attachAnnouncementRecorder(page) {
  await page.evaluate(() => {
    const polite = document.querySelector('[data-live-status="polite"]');
    const assertive = document.querySelector('[data-live-status="assertive"]');
    if (!polite || !assertive) {
      throw new Error('Shared LiveStatusRegion nodes not mounted');
    }
    window.__statusLog = { polite: [], assertive: [] };
    const observe = (node, channel) => {
      const observer = new MutationObserver(() => {
        window.__statusLog[channel].push(node.textContent || '');
      });
      observer.observe(node, { childList: true, characterData: true, subtree: true });
    };
    observe(polite, 'polite');
    observe(assertive, 'assertive');
  });
}

test('shared LiveStatusRegion announces clock phases, serving window, saves, and modal status without focus shifts', { timeout: 120000 }, () =>
  withViteBrowser(async ({ browser, origin: BASE }) => {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 900 },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(10000);

    await page.addInitScript(() => {
      const realNow = Date.now.bind(Date);
      Date.now = () => realNow() + Number(sessionStorage.getItem('status-test-shift') || 0);
      window.__clipboardMode = 'ok';
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text) => {
            if (window.__clipboardMode === 'fail') {
              throw new Error('Clipboard blocked in test');
            }
            window.__copiedText = text;
          },
        },
      });
    });

    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== BASE) return route.abort();
      if (url.pathname.startsWith('/api/')) {
        return route.fulfill({ status: 503, json: { error: 'Preview only' } });
      }
      return route.continue();
    });

    // 1. Verify always-mounted LiveStatusRegion on Dinner Clock page outside any <dialog>.
    await page.goto(`${BASE}/#/dinner/friday-jollof-fire`);
    const main = page.getByRole('main');
    await main.getByRole('heading', { name: 'Table lineup (4 of 4 dishes)', exact: true }).waitFor();

    const regionInfo = await page.evaluate(() => {
      const polite = document.querySelector('[data-live-status="polite"]');
      const assertive = document.querySelector('[data-live-status="assertive"]');
      return {
        politeRole: polite?.getAttribute('role'),
        politeLive: polite?.getAttribute('aria-live'),
        politeAtomic: polite?.getAttribute('aria-atomic'),
        politeSrOnly: polite?.classList.contains('sr-only'),
        politeInDialog: Boolean(polite?.closest('dialog')),
        politeText: polite?.textContent,
        assertiveRole: assertive?.getAttribute('role'),
        assertiveLive: assertive?.getAttribute('aria-live'),
        assertiveAtomic: assertive?.getAttribute('aria-atomic'),
        assertiveInDialog: Boolean(assertive?.closest('dialog')),
      };
    });
    assert.deepEqual(regionInfo, {
      politeRole: 'status',
      politeLive: 'polite',
      politeAtomic: 'true',
      politeSrOnly: true,
      politeInDialog: false,
      politeText: '',
      assertiveRole: 'alert',
      assertiveLive: 'assertive',
      assertiveAtomic: 'true',
      assertiveInDialog: false,
    });

    await attachAnnouncementRecorder(page);

    // 2. DinnerClockView save buttons (kits + fresh list) — trigger twice in a row.
    const saveFreshBtn = main.getByRole('button', { name: /Save to fresh list|Saved to list/ });
    await saveFreshBtn.focus();
    await saveFreshBtn.click();
    await page.waitForFunction(() => window.__statusLog.polite.includes('Saved to fresh list.'));
    assert.equal(await saveFreshBtn.evaluate((el) => document.activeElement === el), true, 'Focus must stay on fresh list save button');

    await delay(220);
    await saveFreshBtn.click();
    await page.waitForFunction(
      () => window.__statusLog.polite.filter((entry) => entry === 'Saved to fresh list.').length >= 2
    );
    assert.equal(await saveFreshBtn.evaluate((el) => document.activeElement === el), true, 'Focus must stay on fresh list save button on repeat');

    // Switch Party Jollof to Box kit so the kits save button is available.
    const jollofMode = main.getByRole('group', { name: 'Preparation mode for Party Jollof' });
    await jollofMode.getByRole('button', { name: 'Box kit' }).click();
    const saveKitsBtn = main.getByRole('button', { name: /Save \d+ kits to preview bag|Kits saved to preview bag/ });
    await saveKitsBtn.focus();
    await saveKitsBtn.click();
    await page.waitForFunction(() => window.__statusLog.polite.includes('Kits saved to preview bag.'));
    // handleAddToCart opens the preview bag drawer; closing it returns focus to the trigger button.
    const bagDialog = page.getByRole('dialog', { name: 'Preview bag and fresh grocery list' });
    await bagDialog.waitFor();
    await page.keyboard.press('Escape');
    await bagDialog.waitFor({ state: 'hidden' });
    assert.equal(await saveKitsBtn.evaluate((el) => document.activeElement === el), true, 'Focus must return to kits save button');

    // 3. DinnerClockView 1x live mode: phase activation + serving window completion (no duplicate with DinnerNowNextServe).
    await page.evaluate(() => { window.__statusLog.polite = []; });
    await main.getByRole('button', { name: 'Start live dinner clock', exact: true }).click();
    await page.waitForFunction(
      () => window.__statusLog.polite.some((entry) => entry.startsWith('Now starting '))
    );
    const livePhaseCountBeforeTick = await page.evaluate(() => window.__statusLog.polite.length);
    await delay(1200);
    const livePhaseCountAfterTick = await page.evaluate(() => window.__statusLog.polite.length);
    assert.equal(livePhaseCountAfterTick, livePhaseCountBeforeTick, '1-second timer ticks must not trigger status announcements');

    // Fast-forward wall clock to serving window.
    await page.evaluate(() => sessionStorage.setItem('status-test-shift', String(24 * 60 * 60 * 1000)));
    await main.getByText('SERVING WINDOW', { exact: true }).waitFor();
    await delay(300);

    const liveFinishNotices = await page.evaluate(() =>
      window.__statusLog.polite.filter((entry) => entry.includes('Check each dish before serving'))
    );
    assert.equal(liveFinishNotices.length, 1, `Expected 1 serving window announcement in 1x live mode, got ${JSON.stringify(liveFinishNotices)}`);
    assert.equal(
      await main.locator('.dinner-live-plan [role="status"]').count(),
      0,
      'DinnerNowNextServe must not mount role="status" conditionally'
    );

    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/dinner-clock-serving-window.png`, fullPage: false });
    }

    // 4. DinnerClockView 120x rehearsal mode: reset, switch to 120x, verify phase activation + serving window.
    await page.evaluate(() => sessionStorage.setItem('status-test-shift', '0'));
    await main.getByRole('button', { name: 'Reset', exact: true }).click();
    await main.getByRole('button', { name: 'Reset dinner plan', exact: true }).click();
    await main.getByRole('button', { name: '120×', exact: true }).click();
    await page.evaluate(() => { window.__statusLog.polite = []; });
    await main.getByRole('button', { name: 'Start rehearsal', exact: true }).click();
    await page.waitForFunction(
      () => window.__statusLog.polite.some((entry) => entry.startsWith('Now starting '))
    );
    await page.evaluate(() => sessionStorage.setItem('status-test-shift', String(24 * 60 * 60 * 1000)));
    await main.getByText('SERVING WINDOW', { exact: true }).waitFor();
    await delay(300);
    const rehearsalFinishNotices = await page.evaluate(() =>
      window.__statusLog.polite.filter((entry) => entry.includes('Check each dish before serving'))
    );
    assert.equal(rehearsalFinishNotices.length, 1, `Expected 1 serving window announcement in 120x rehearsal mode, got ${JSON.stringify(rehearsalFinishNotices)}`);

    // 5. RecipeDetailView: Save cook log twice in a row while keeping focus.
    await page.evaluate(() => sessionStorage.setItem('status-test-shift', '0'));
    await page.goto(`${BASE}/#/recipe/VD-023`);
    await attachAnnouncementRecorder(page);
    const journalTrigger = page.getByRole('button', { name: 'Kitchen journal', exact: true });
    await journalTrigger.click();
    const journalDrawer = page.getByRole('dialog', { name: 'Kitchen journal' });
    await journalDrawer.waitFor();
    const saveLogBtn = journalDrawer.locator('.recipe-private-notes-actions').getByRole('button', { name: /Save entry|Saved/ });
    await saveLogBtn.focus();
    await saveLogBtn.click();
    await page.waitForFunction(() => window.__statusLog.polite.includes('Cook log saved.'));
    assert.equal(await saveLogBtn.evaluate((el) => document.activeElement === el), true, 'Focus must stay on Save entry button');

    await delay(220);
    await saveLogBtn.click();
    await page.waitForFunction(
      () => window.__statusLog.polite.filter((entry) => entry === 'Cook log saved.').length >= 2
    );
    assert.equal(await saveLogBtn.evaluate((el) => document.activeElement === el), true, 'Focus must stay on Save entry button on repeat');

    if (SCREENSHOT_DIR) {
      await saveLogBtn.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${SCREENSHOT_DIR}/recipe-cook-log-saved.png`, fullPage: false });
    }
    await page.keyboard.press('Escape');
    await journalDrawer.waitFor({ state: 'hidden' });

    // 6. KitDetailView: Save to preview bag + Add to Fresh List twice in a row.
    await page.goto(`${BASE}/#/kit/KIT-JOLLOF`);
    await attachAnnouncementRecorder(page);
    const saveKitBtn = page.getByRole('button', { name: /Save .* to preview bag|Added .* to preview bag/ });
    await saveKitBtn.focus();
    await saveKitBtn.click();
    await page.waitForFunction(
      () => window.__statusLog.polite.some((entry) => entry.startsWith('Added ') && entry.endsWith('to preview bag.'))
    );
    await bagDialog.waitFor();
    await page.keyboard.press('Escape');
    await bagDialog.waitFor({ state: 'hidden' });
    assert.equal(await saveKitBtn.evaluate((el) => document.activeElement === el), true, 'Focus must return to kit save button');

    await delay(220);
    await saveKitBtn.click();
    await page.waitForFunction(
      () => window.__statusLog.polite.filter((entry) => entry.startsWith('Added ') && entry.endsWith('to preview bag.')).length >= 2
    );
    await bagDialog.waitFor();
    await page.keyboard.press('Escape');
    await bagDialog.waitFor({ state: 'hidden' });

    const addFreshKitBtn = page.getByRole('button', { name: /Add to Fresh List|Saved to Fresh List/ });
    await addFreshKitBtn.focus();
    await addFreshKitBtn.click();
    await page.waitForFunction(() => window.__statusLog.polite.includes('Saved to Fresh List.'));
    assert.equal(await addFreshKitBtn.evaluate((el) => document.activeElement === el), true, 'Focus must stay on Add to Fresh List button');

    await delay(220);
    await addFreshKitBtn.click();
    await page.waitForFunction(
      () => window.__statusLog.polite.filter((entry) => entry === 'Saved to Fresh List.').length >= 2
    );
    assert.equal(await addFreshKitBtn.evaluate((el) => document.activeElement === el), true, 'Focus must stay on Add to Fresh List button on repeat');

    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/kit-detail-saved.png`, fullPage: false });
    }

    // 7. KitchenDock: Copy list, QuantityStepper, Clear all, Undo, and persistent undo bar announce inside the modal live region while outer stays unchanged.
    const bagTrigger = page.getByRole('button', { name: /Open preview bag and fresh list/ });
    await bagTrigger.click();
    const dialog = page.getByRole('dialog', { name: 'Preview bag and fresh grocery list' });
    await dialog.waitFor();
    assert.equal(await dialog.locator('[data-live-status="polite"]').count(), 1, 'KitchenDock mounts one inner polite live region');
    assert.equal(await dialog.locator('[data-live-status="assertive"]').count(), 1, 'KitchenDock mounts one inner assertive live region');

    const outerCountsBeforeDock = await page.evaluate(() => ({
      polite: window.__statusLog.polite.length,
      assertive: window.__statusLog.assertive.length,
    }));
    await page.evaluate(() => {
      const modal = document.querySelector('dialog[open]');
      const polite = modal?.querySelector('[data-live-status="polite"]');
      const assertive = modal?.querySelector('[data-live-status="assertive"]');
      if (!polite || !assertive) throw new Error('Modal LiveStatusRegion nodes not mounted');
      window.__modalStatusLog = { polite: [], assertive: [] };
      const observe = (node, channel) => {
        const observer = new MutationObserver(() => {
          window.__modalStatusLog[channel].push(node.textContent || '');
        });
        observer.observe(node, { childList: true, characterData: true, subtree: true });
      };
      observe(polite, 'polite');
      observe(assertive, 'assertive');
    });

    // QuantityStepper inside KitchenDock Preview bag tab writes to inner modal live region without moving focus.
    await dialog.getByRole('tab', { name: /^Preview bag/ }).click();
    const bagPanel = dialog.getByRole('tabpanel', { name: /^Preview bag/ });
    const incBagQty = bagPanel.getByRole('button', { name: /^Increase quantity of / }).first();
    await incBagQty.focus();
    await incBagQty.click();
    await page.waitForFunction(() => window.__modalStatusLog.polite.some((entry) => /^\d+ of /.test(entry)));
    assert.equal(await incBagQty.evaluate((el) => document.activeElement === el), true, 'Focus must stay on KitchenDock stepper button');

    await dialog.getByRole('tab', { name: /^Fresh list/ }).click();
    const freshPanel = dialog.getByRole('tabpanel', { name: /^Fresh list/ });
    const copyBtn = freshPanel.getByRole('button', { name: 'Copy list', exact: true });

    await copyBtn.click();
    await freshPanel.getByText('Remaining ingredients copied.', { exact: true }).waitFor();
    await page.waitForFunction(() => window.__modalStatusLog.polite.includes('Remaining ingredients copied.'));
    assert.equal(
      await freshPanel.locator('[role="status"]').count(),
      0,
      'KitchenDock Fresh List copy status must not mount conditional role="status"'
    );

    await page.evaluate(() => { window.__clipboardMode = 'fail'; });
    await copyBtn.click();
    await freshPanel.getByText('Automatic copy isn’t available. Copy the selected list manually.', { exact: true }).waitFor();
    await page.waitForFunction(
      () => window.__modalStatusLog.assertive.includes('Automatic copy isn’t available. Copy the selected list manually.')
    );
    assert.equal(
      await freshPanel.locator('[role="status"]').count(),
      0,
      'KitchenDock Fresh List copy fallback must not mount conditional role="status"'
    );

    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/kitchen-dock-copy-fallback.png`, fullPage: false });
    }

    // Clear all: persistent undo bar without role="status", announces in modal live region, does not expire after >10s.
    const initialFreshCount = await freshPanel.locator('input[type="checkbox"]').count();
    assert(initialFreshCount > 0, 'Expected fresh list items before Clear all');
    await freshPanel.getByRole('button', { name: 'Clear all', exact: true }).click();
    const undoBar = freshPanel.locator('.fresh-list-undo-bar');
    await undoBar.waitFor();
    assert.equal(await undoBar.getAttribute('role'), null, 'Undo bar must not mount role="status"');
    assert.equal(await undoBar.getAttribute('aria-live'), null, 'Undo bar must not mount aria-live');
    const undoBtn = undoBar.getByRole('button', { name: 'Undo', exact: true });
    assert.equal(await undoBtn.evaluate((el) => document.activeElement === el), true, 'Focus must move to Undo button');
    await page.waitForFunction(
      () => window.__modalStatusLog.polite.some((entry) => /^Cleared \d+ ingredients? from Fresh list\. Undo available\.$/.test(entry))
    );
    assert.equal(
      await page.evaluate(() => window.__modalStatusLog.polite.some((entry) => entry.includes('8 seconds'))),
      false,
      'Clear all announcement must not mention an 8-second limit'
    );

    await delay(10200);
    assert.equal(await undoBar.isVisible(), true, 'Undo bar must stay mounted after 10 seconds');
    const persistedDuringUndo = await page.evaluate(() => JSON.parse(localStorage.getItem('va-dunu-v2-market') || '[]'));
    assert.equal(persistedDuringUndo.length, initialFreshCount, 'va-dunu-v2-market must not be permanently cleared after 10 seconds');

    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/kitchen-dock-persistent-undo.png`, fullPage: false });
    }

    // Undo restores all items and announces restoration in the modal live region.
    await undoBtn.click();
    await undoBar.waitFor({ state: 'hidden' });
    assert.equal(await freshPanel.locator('input[type="checkbox"]').count(), initialFreshCount, 'Undo must restore all cleared items');
    assert.equal(await dialog.evaluate((el) => el.contains(document.activeElement)), true, 'Focus must stay inside drawer after Undo');
    await page.waitForFunction(
      () => window.__modalStatusLog.polite.some((entry) => /^Restored \d+ ingredients? to Fresh list\.$/.test(entry))
    );

    // Clear all + Dismiss notification finalizes clear and returns focus inside drawer.
    await freshPanel.getByRole('button', { name: 'Clear all', exact: true }).click();
    await undoBar.waitFor();
    await undoBar.getByRole('button', { name: 'Dismiss notification', exact: true }).click();
    await undoBar.waitFor({ state: 'hidden' });
    assert.equal(await dialog.evaluate((el) => el.contains(document.activeElement)), true, 'Focus must stay inside drawer after Dismiss notification');
    const persistedAfterDismiss = await page.evaluate(() => JSON.parse(localStorage.getItem('va-dunu-v2-market') || '[]'));
    assert.deepEqual(persistedAfterDismiss, [], 'Dismiss notification must finalize and persist empty Fresh list');

    const outerCountsAfterDock = await page.evaluate(() => ({
      polite: window.__statusLog.polite.length,
      assertive: window.__statusLog.assertive.length,
    }));
    assert.deepEqual(outerCountsAfterDock, outerCountsBeforeDock, 'Outer App.tsx live region must stay unchanged during KitchenDock actions');

    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });

    // 8. GroceryOrderModal: QuantityStepper writes pack announcements to inner modal live region without moving focus.
    await page.goto(`${BASE}/#/recipe/VD-009`);
    await attachAnnouncementRecorder(page);
    await page.getByRole('button', { name: 'Plan store packs', exact: true }).first().click();
    const groceryDialog = page.getByRole('dialog', { name: 'Grocery shopping list' });
    await groceryDialog.waitFor();
    assert.equal(await groceryDialog.locator('[data-live-status="polite"]').count(), 1, 'GroceryOrderModal mounts one inner polite live region');
    assert.equal(await groceryDialog.locator('[data-live-status="assertive"]').count(), 1, 'GroceryOrderModal mounts one inner assertive live region');

    const outerCountsBeforeGrocery = await page.evaluate(() => ({
      polite: window.__statusLog.polite.length,
      assertive: window.__statusLog.assertive.length,
    }));
    await page.evaluate(() => {
      const modal = document.querySelector('dialog[open]');
      const polite = modal?.querySelector('[data-live-status="polite"]');
      if (!polite) throw new Error('GroceryOrderModal polite live region not mounted');
      window.__groceryStatusLog = [];
      const observer = new MutationObserver(() => {
        window.__groceryStatusLog.push(polite.textContent || '');
      });
      observer.observe(polite, { childList: true, characterData: true, subtree: true });
    });

    const incPackBtn = groceryDialog.getByRole('button', { name: /^Increase .* packs$/ }).first();
    await incPackBtn.focus();
    await incPackBtn.click();
    await page.waitForFunction(() => window.__groceryStatusLog.some((entry) => entry.includes(' of ')));
    assert.equal(await incPackBtn.evaluate((el) => document.activeElement === el), true, 'Focus must stay on GroceryOrderModal stepper button');

    const outerCountsAfterGrocery = await page.evaluate(() => ({
      polite: window.__statusLog.polite.length,
      assertive: window.__statusLog.assertive.length,
    }));
    assert.deepEqual(outerCountsAfterGrocery, outerCountsBeforeGrocery, 'Outer App.tsx live region must stay unchanged during GroceryOrderModal actions');

    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/grocery-order-modal-stepper.png`, fullPage: false });
    }

    await page.close();
  }));

test('collapsed mobile KitchenTimerDock announces timer completion via LiveStatusRegion without focus shifts', { timeout: 90000 }, () =>
  withViteBrowser(async ({ browser, origin: BASE }) => {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(10000);

    await page.addInitScript(() => {
      const realNow = Date.now.bind(Date);
      Date.now = () => realNow() + Number(sessionStorage.getItem('status-test-shift') || 0);
    });

    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== BASE) return route.abort();
      if (url.pathname.startsWith('/api/')) {
        return route.fulfill({ status: 503, json: { error: 'Preview only' } });
      }
      return route.continue();
    });

    await page.goto(`${BASE}/#/recipe/VD-023`);
    const startTimerBtn = page.getByRole('button', { name: /^Start \d+ min timer for / }).first();
    await startTimerBtn.waitFor();
    await attachAnnouncementRecorder(page);

    await startTimerBtn.click();

    const timerDock = page.locator('aside.timer-dock[data-expanded="false"]');
    await timerDock.waitFor();
    const timerPill = timerDock.locator('.timer-dock-pill');
    await timerPill.waitFor();

    const stackDisplay = await timerDock.locator('.timer-dock-stack').evaluate((el) => getComputedStyle(el).display);
    assert.equal(stackDisplay, 'none', 'Collapsed mobile .timer-dock-stack must remain display: none');
    assert.equal(
      await timerDock.locator('[role="status"]').count(),
      0,
      'KitchenTimerDock must not mount a local role="status" inside .timer-dock-stack'
    );

    const timerLabel = ((await timerPill.locator('.timer-dock-pill-label').textContent()) || '').trim().replace(/\s+/g, ' ');
    assert.ok(timerLabel.length > 0, 'Expected non-empty timer label in collapsed mobile pill');

    const focusAnchor = page.getByRole('button', { name: 'Kitchen journal', exact: true });
    await focusAnchor.scrollIntoViewIfNeeded();
    await focusAnchor.focus();
    assert.equal(await focusAnchor.evaluate((el) => document.activeElement === el), true, 'Expected focus anchor to hold focus before timer completion');

    // Fast-forward wall clock past the timer deadline and wake the timer sync without touching focus.
    await page.evaluate(() => {
      sessionStorage.setItem('status-test-shift', String(24 * 60 * 60 * 1000));
      document.dispatchEvent(new Event('visibilitychange'));
    });

    const expectedAnnouncement = `${timerLabel} is done. Check the food before moving on.`;
    await timerDock.locator('.timer-dock-pill[data-timer-state="done"]').waitFor();
    await page.waitForFunction(
      (expected) => window.__statusLog.polite.includes(expected),
      expectedAnnouncement
    );
    await delay(300);

    const completionAnnouncements = await page.evaluate(
      (expected) => window.__statusLog.polite.filter((entry) => entry === expected),
      expectedAnnouncement
    );
    assert.equal(
      completionAnnouncements.length,
      1,
      `Expected exactly 1 timer completion announcement, got ${JSON.stringify(completionAnnouncements)}`
    );
    assert.equal(
      await focusAnchor.evaluate((el) => document.activeElement === el),
      true,
      'Timer completion announcement must not shift focus'
    );
    assert.equal(
      await timerDock.locator('[role="status"]').count(),
      0,
      'Completed KitchenTimerDock must not mount a duplicate local role="status"'
    );

    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/mobile-timer-dock-completed.png`, fullPage: false });
    }

    // Hydrated already-completed timers on reload must not re-announce.
    await page.reload();
    await page.locator('aside.timer-dock[data-expanded="false"] .timer-dock-pill[data-timer-state="done"]').waitFor();
    await delay(250);
    const hydratedPoliteText = await page.locator('[data-live-status="polite"]').textContent();
    assert.equal(hydratedPoliteText, '', 'Hydrated already-completed timer must not trigger an announcement on mount');

    await page.close();
  }));
