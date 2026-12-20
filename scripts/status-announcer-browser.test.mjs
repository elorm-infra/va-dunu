import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const BASE = 'http://127.0.0.1:4193';
const SCREENSHOT_DIR = process.env.VA_DUNU_STATUS_SCREENSHOT_DIR || '';

async function startPreviewServer() {
  const vite = spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4193', '--strictPort'],
    { stdio: 'ignore' }
  );
  let ready = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    if (vite.exitCode !== null) break;
    try {
      if ((await fetch(BASE)).ok) {
        ready = true;
        break;
      }
    } catch {}
    await delay(250);
  }
  assert(ready && vite.exitCode === null, 'Vite preview server did not start on 4193');
  return vite;
}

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

test('shared LiveStatusRegion announces clock phases, serving window, saves, and copy status without focus shifts', { timeout: 90000 }, async () => {
  const vite = await startPreviewServer();
  let browser;
  try {
    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(
      process.env.VA_DUNU_CHROMIUM
        ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
        : { channel: 'chrome', headless: true }
    );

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
    const cookLogTab = page.getByRole('tab', { name: 'My cook log', exact: true });
    await cookLogTab.click();
    const saveLogBtn = page.getByRole('button', { name: /Save cook log|Cook log saved/ });
    await saveLogBtn.focus();
    await saveLogBtn.click();
    await page.waitForFunction(() => window.__statusLog.polite.includes('Cook log saved.'));
    assert.equal(await saveLogBtn.evaluate((el) => document.activeElement === el), true, 'Focus must stay on Save cook log button');

    await delay(220);
    await saveLogBtn.click();
    await page.waitForFunction(
      () => window.__statusLog.polite.filter((entry) => entry === 'Cook log saved.').length >= 2
    );
    assert.equal(await saveLogBtn.evaluate((el) => document.activeElement === el), true, 'Focus must stay on Save cook log button on repeat');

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
  } finally {
    if (browser) await browser.close();
    vite.kill('SIGTERM');
  }
});
