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

test('shared LiveStatusRegion announces clock phases, serving window, saves, and copy status without focus shifts', { timeout: 90000 }, () =>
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
    const saveLogBtn = page.getByRole('button', { name: /Save note|Note saved/ });
    await saveLogBtn.focus();
    await saveLogBtn.click();
    await page.waitForFunction(() => window.__statusLog.polite.includes('Cook log saved.'));
    assert.equal(await saveLogBtn.evaluate((el) => document.activeElement === el), true, 'Focus must stay on Save note button');

    await delay(220);
    await saveLogBtn.click();
    await page.waitForFunction(
      () => window.__statusLog.polite.filter((entry) => entry === 'Cook log saved.').length >= 2
    );
    assert.equal(await saveLogBtn.evaluate((el) => document.activeElement === el), true, 'Focus must stay on Save note button on repeat');

    if (SCREENSHOT_DIR) {
      await saveLogBtn.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${SCREENSHOT_DIR}/recipe-cook-log-saved.png`, fullPage: false });
    }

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

    // 7. KitchenDock: Copy list polite success & assertive fallback, without conditional role="status".
    const bagTrigger = page.getByRole('button', { name: /Open preview bag and fresh list/ });
    await bagTrigger.click();
    const dialog = page.getByRole('dialog', { name: 'Preview bag and fresh grocery list' });
    await dialog.waitFor();
    await dialog.getByRole('tab', { name: /^Fresh list/ }).click();
    const freshPanel = dialog.getByRole('tabpanel', { name: /^Fresh list/ });
    const copyBtn = freshPanel.getByRole('button', { name: 'Copy list', exact: true });

    await copyBtn.click();
    await freshPanel.getByText('Remaining ingredients copied.', { exact: true }).waitFor();
    await page.waitForFunction(() => window.__statusLog.polite.includes('Remaining ingredients copied.'));
    assert.equal(
      await freshPanel.locator('[role="status"]').count(),
      0,
      'KitchenDock Fresh List copy status must not mount conditional role="status"'
    );

    await page.evaluate(() => { window.__clipboardMode = 'fail'; });
    await copyBtn.click();
    await freshPanel.getByText('Automatic copy isn’t available. Copy the selected list manually.', { exact: true }).waitFor();
    await page.waitForFunction(
      () => window.__statusLog.assertive.includes('Automatic copy isn’t available. Copy the selected list manually.')
    );
    assert.equal(
      await freshPanel.locator('[role="status"]').count(),
      0,
      'KitchenDock Fresh List copy fallback must not mount conditional role="status"'
    );

    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/kitchen-dock-copy-fallback.png`, fullPage: false });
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

    const focusAnchor = page.getByRole('button', { name: /Save note|Note saved/ });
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
