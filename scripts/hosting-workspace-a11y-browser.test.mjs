import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { launchChromium } from './lib/browser-test-harness.mjs';

const require = createRequire(import.meta.url);
const axePath = require.resolve('axe-core');

const ORIGIN = 'http://127.0.0.1:4178';
const SCREENSHOT_DIR = process.env.VA_DUNU_HOSTING_A11Y_SCREENSHOT_DIR || '';

async function startHostingServer() {
  const child = spawn(process.execPath, ['scripts/hosting-ui.mjs'], {
    stdio: 'ignore',
    env: { ...process.env, VA_DUNU_NATIVE_QUALIFICATION: 'false' },
  });
  let exited = false;
  child.once('exit', () => {
    exited = true;
  });

  let ready = false;
  for (let i = 0; i < 60 && !exited; i++) {
    try {
      const res = await fetch(`${ORIGIN}/qualification/hosting/index.html`, {
        signal: AbortSignal.timeout(2000),
      });
      if (res.ok) {
        ready = true;
        break;
      }
    } catch {
      // Server still booting.
    }
    await delay(250);
  }
  if (!ready || exited) {
    if (!exited) child.kill('SIGKILL');
    throw new Error('Hosting qualification server did not start on 127.0.0.1:4178');
  }

  return async function stop() {
    if (exited) return;
    const stopped = once(child, 'exit').catch(() => {});
    child.kill('SIGTERM');
    await Promise.race([stopped, delay(3000)]);
    if (!exited) child.kill('SIGKILL');
  };
}

async function runAxeListCheck(page) {
  await page.addScriptTag({ path: axePath });
  return page.evaluate(async () => {
    const root = document.querySelector('.hosting-ws-workspace');
    if (!root) throw new Error('Hosting workspace not mounted');
    const results = await window.axe.run(root, {
      runOnly: { type: 'rule', values: ['aria-required-children'] },
    });
    return results.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.map((n) => ({ target: n.target, html: n.html.slice(0, 160) })),
    }));
  });
}

async function measureBorderContrast(page, selector) {
  return page.evaluate((sel) => {
    function parseRgba(str) {
      const m = str.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
      if (!m) return null;
      return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
    }
    function composite(fg, bg) {
      const a = fg.a;
      return {
        r: Math.round(fg.r * a + bg.r * (1 - a)),
        g: Math.round(fg.g * a + bg.g * (1 - a)),
        b: Math.round(fg.b * a + bg.b * (1 - a)),
        a: 1,
      };
    }
    function effectiveBg(el) {
      const layers = [];
      let cur = el;
      while (cur) {
        const bg = parseRgba(getComputedStyle(cur).backgroundColor);
        if (bg && bg.a > 0) {
          layers.unshift(bg);
          if (bg.a >= 1) break;
        }
        cur = cur.parentElement;
      }
      let out = { r: 255, g: 255, b: 255, a: 1 };
      for (const layer of layers) out = composite(layer, out);
      return out;
    }
    function luminance({ r, g, b }) {
      const toLinear = (c) => {
        const s = c / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
    }
    function contrast(c1, c2) {
      const l1 = luminance(c1);
      const l2 = luminance(c2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }

    const el = document.querySelector(sel);
    if (!el) return null;
    const style = getComputedStyle(el);
    const borderRaw = parseRgba(style.borderTopColor);
    const parentBg = effectiveBg(el.parentElement);
    const selfBg = effectiveBg(el);
    const borderOnParent = composite(borderRaw, parentBg);
    const borderOnSelf = composite(borderRaw, selfBg);
    return {
      borderColor: style.borderTopColor,
      borderWidth: style.borderTopWidth,
      vsParent: Number(contrast(borderOnParent, parentBg).toFixed(2)),
      vsSelf: Number(contrast(borderOnSelf, selfBg).toFixed(2)),
    };
  }, selector);
}

test('hosting workspace meets WCAG 2.2 list semantics, modal focus, live status, and >=3:1 border contrast', { timeout: 120000 }, async () => {
  const stopServer = await startHostingServer();
  let browser;
  try {
    browser = await launchChromium();
    const page = await browser.newPage({
      viewport: { width: 1280, height: 900 },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(15000);

    // Delay initial inbox load briefly so we can verify Loading requests… announcement & zero role="status" inside main.
    let delayedInitialInbox = false;
    let delayedOnboarding = false;
    let delayActionOnce = false;
    await page.route('**/api/hosting/v1/**', async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.pathname === '/api/hosting/v1/requests' && req.method() === 'GET' && !delayedInitialInbox) {
        delayedInitialInbox = true;
        await delay(350);
      } else if (url.pathname === '/api/hosting/v1/professional/application' && req.method() === 'GET' && !delayedOnboarding) {
        delayedOnboarding = true;
        await delay(350);
      } else if (url.pathname.endsWith('/actions') && req.method() === 'POST' && delayActionOnce) {
        delayActionOnce = false;
        await delay(350);
      }
      await route.continue();
    });

    await page.addInitScript(() => {
      window.__statusLog = [];
      const attach = () => {
        const polite = document.querySelector('[data-live-status="polite"]');
        if (!polite) {
          requestAnimationFrame(attach);
          return;
        }
        if (polite.textContent) window.__statusLog.push(polite.textContent);
        const obs = new MutationObserver(() => {
          window.__statusLog.push(polite.textContent || '');
        });
        obs.observe(polite, { childList: true, characterData: true, subtree: true });
      };
      requestAnimationFrame(attach);
    });

    await page.goto(`${ORIGIN}/qualification/hosting/`, { waitUntil: 'domcontentloaded' });

    // 1. Verify persistent LiveStatusRegion mounted outside <main> and <dialog>.
    await page.locator('[data-live-status="polite"]').waitFor({ state: 'attached' });
    const liveInfo = await page.evaluate(() => {
      const polite = document.querySelector('[data-live-status="polite"]');
      const assertive = document.querySelector('[data-live-status="assertive"]');
      return {
        politeRole: polite?.getAttribute('role'),
        politeLive: polite?.getAttribute('aria-live'),
        politeAtomic: polite?.getAttribute('aria-atomic'),
        politeInDialog: Boolean(polite?.closest('dialog')),
        assertiveRole: assertive?.getAttribute('role'),
        assertiveLive: assertive?.getAttribute('aria-live'),
      };
    });
    assert.deepEqual(liveInfo, {
      politeRole: 'status',
      politeLive: 'polite',
      politeAtomic: 'true',
      politeInDialog: false,
      assertiveRole: 'alert',
      assertiveLive: 'assertive',
    });

    // Verify initial loading status notice uses role="none" (no role="status" inside main) and updates LiveStatusRegion.
    const main = page.getByRole('main');
    await main.getByText('Loading requests…', { exact: true }).waitFor();
    assert.equal(await main.locator('[role="status"]').count(), 0, 'HostingRequestWorkspace must not mount conditional role="status" for loading');
    await page.waitForFunction(() => window.__statusLog.includes('Loading requests…'));
    await main.getByText('No requests to show.', { exact: true }).waitFor();

    // 2. Verify ProfessionalOnboarding loading state announces via LiveStatusRegion with zero role="status" inside main.
    await main.getByRole('button', { name: 'New professional', exact: true }).click();
    await main.getByText('Loading application…', { exact: true }).waitFor();
    assert.equal(await main.locator('[role="status"]').count(), 0, 'ProfessionalOnboarding must not mount conditional role="status"');
    await page.waitForFunction(() => window.__statusLog.includes('Loading application…'));
    await main.getByLabel('Business / kitchen name', { exact: true }).waitFor();

    // 3. Switch back to Host account, create and submit two requests so inbox has both selected and unselected rows.
    await main.getByRole('button', { name: 'Host account', exact: true }).click();
    await main.getByRole('heading', { name: 'Your gathering', exact: true }).waitFor();

    const createAndSubmit = async (eventDate, verifyWorking = false) => {
      await main.getByLabel('Event date', { exact: true }).fill(eventDate);
      await main.getByRole('button', { name: 'Find eligible cooks', exact: true }).click();
      await main.getByRole('button', { name: /Sample — Accra Table Kitchen/ }).click();
      await main.getByRole('button', { name: /Create draft with Sample — Accra Table Kitchen/ }).click();
      await main.getByRole('button', { name: 'Send request to cook', exact: true }).waitFor();
      if (verifyWorking) delayActionOnce = true;
      await main.getByRole('button', { name: 'Send request to cook', exact: true }).click();
      if (verifyWorking) {
        await main.getByText('Working…', { exact: true }).waitFor();
        assert.equal(await main.locator('[role="status"]').count(), 0, 'Working status must not mount conditional role="status"');
        await page.waitForFunction(() => window.__statusLog.includes('Working…'));
      }
      await main.getByText('Status: Awaiting a quote', { exact: true }).waitFor();
    };

    await createAndSubmit('2027-03-15', true);
    await page.getByRole('button', { name: 'Plan another gathering', exact: true }).click();
    await createAndSubmit('2027-04-20', false);

    // 4. Verify semantic <ul><li><button> inbox list and zero axe-core aria-required-children in host view.
    const hostListStructure = await page.evaluate(() => {
      const list = document.querySelector('.hosting-ws-inbox-list');
      if (!list) return null;
      const children = Array.from(list.children);
      const style = getComputedStyle(list);
      return {
        tagName: list.tagName,
        listStyleType: style.listStyleType,
        paddingLeft: style.paddingLeft,
        itemCount: children.length,
        allItemsAreLiWithButton: children.every(
          (li) => li.tagName === 'LI' && li.children.length === 1 && li.firstElementChild?.tagName === 'BUTTON'
        ),
        selectedCount: list.querySelectorAll('button[aria-current="true"]').length,
      };
    });
    assert.deepEqual(hostListStructure, {
      tagName: 'UL',
      listStyleType: 'none',
      paddingLeft: '0px',
      itemCount: 2,
      allItemsAreLiWithButton: true,
      selectedCount: 1,
    });
    assert.deepEqual(await runAxeListCheck(page), [], 'Host inbox list must have zero aria-required-children violations');

    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/hosting-workspace-light.png`, fullPage: true });
    }

    // 5. Verify >= 3:1 border contrast in both light and dark themes on .hosting-ws-btn, .hosting-ws-inbox-row,
    //    .hosting-ws-inbox-row--selected, and .hosting-ws-directory-row.
    for (const theme of ['light', 'dark']) {
      await page.evaluate((t) => {
        if (t === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
        else document.documentElement.removeAttribute('data-theme');
      }, theme);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

      const btnContrast = await measureBorderContrast(
        page,
        '.hosting-ws-btn:not(.hosting-ws-btn--primary):not(.hosting-ws-btn--danger):not(.hosting-ws-btn--danger-outline)'
      );
      const rowContrast = await measureBorderContrast(
        page,
        '.hosting-ws-inbox-row:not(.hosting-ws-inbox-row--selected)'
      );
      const selectedRowContrast = await measureBorderContrast(page, '.hosting-ws-inbox-row--selected');

      assert.ok(btnContrast && btnContrast.vsParent >= 3, `${theme} .hosting-ws-btn border contrast must be >= 3:1, got ${JSON.stringify(btnContrast)}`);
      assert.ok(rowContrast && rowContrast.vsParent >= 3 && rowContrast.vsSelf >= 3, `${theme} .hosting-ws-inbox-row border contrast must be >= 3:1, got ${JSON.stringify(rowContrast)}`);
      assert.ok(
        selectedRowContrast && selectedRowContrast.vsParent >= 3 && selectedRowContrast.vsSelf >= 3,
        `${theme} .hosting-ws-inbox-row--selected border contrast must be >= 3:1, got ${JSON.stringify(selectedRowContrast)}`
      );

      if (theme === 'dark' && SCREENSHOT_DIR) {
        await page.screenshot({ path: `${SCREENSHOT_DIR}/hosting-workspace-dark.png`, fullPage: true });
      }
    }

    // Check .hosting-ws-directory-row border contrast in light & dark themes.
    await page.getByRole('button', { name: 'Plan another gathering', exact: true }).click();
    await page.getByRole('button', { name: 'Find eligible cooks', exact: true }).click();
    await page.locator('.hosting-ws-directory-row').first().waitFor();
    for (const theme of ['light', 'dark']) {
      await page.evaluate((t) => {
        if (t === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
        else document.documentElement.removeAttribute('data-theme');
      }, theme);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const dirContrast = await measureBorderContrast(page, '.hosting-ws-directory-row');
      assert.ok(
        dirContrast && dirContrast.vsParent >= 3 && dirContrast.vsSelf >= 3,
        `${theme} .hosting-ws-directory-row border contrast must be >= 3:1, got ${JSON.stringify(dirContrast)}`
      );
    }
    await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));

    // 6. Switch to Cook account, verify semantic list + axe-core + refreshNeeded announcement + Decline ModalDialog focus.
    await page.getByRole('button', { name: 'Cook account', exact: true }).click();
    await page.getByRole('heading', { name: 'Your enquiries', exact: true }).waitFor();
    await page.locator('.hosting-ws-inbox-row').first().waitFor();
    await page.locator('.hosting-ws-inbox-row').first().click();
    await page.getByRole('button', { name: 'Decline request', exact: true }).waitFor();

    const cookListStructure = await page.evaluate(() => {
      const list = document.querySelector('.hosting-ws-inbox-list');
      if (!list) return null;
      const children = Array.from(list.children);
      return {
        tagName: list.tagName,
        itemCount: children.length,
        allItemsAreLiWithButton: children.every(
          (li) => li.tagName === 'LI' && li.children.length === 1 && li.firstElementChild?.tagName === 'BUTTON'
        ),
      };
    });
    assert.deepEqual(cookListStructure, {
      tagName: 'UL',
      itemCount: 2,
      allItemsAreLiWithButton: true,
    });
    assert.deepEqual(await runAxeListCheck(page), [], 'Cook inbox list must have zero aria-required-children violations');

    // Trigger a 409 stale-version conflict to verify refreshNeeded live-region announcement and zero role="status" inside main.
    const cookList = await fetch(`${ORIGIN}/api/hosting/v1/requests?scope=cook`, {
      headers: { Authorization: 'Bearer fixture-cook' },
    }).then((r) => r.json());
    const firstReqId = cookList.items[0].id;
    const staleResp = await fetch(`${ORIGIN}/api/hosting/v1/requests/${firstReqId}/actions`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer fixture-cook',
        'Content-Type': 'application/json',
        'Idempotency-Key': 'a11y-test-stale-quote',
      },
      body: JSON.stringify({
        expectedVersion: 1,
        action: {
          type: 'quote',
          quote: {
            subtotalCents: 45000,
            inclusions: 'Jollof dinner',
            cancellationTerms: '24h notice',
            expiresAt: Date.now() + 3600000,
          },
        },
      }),
    });
    assert.equal(staleResp.status, 200);

    // Now trigger Decline request in UI (still at version 1) -> Confirm decline -> 409 -> refreshNeeded!
    const declineTrigger = page.getByRole('button', { name: 'Decline request', exact: true });
    await declineTrigger.focus();
    await page.keyboard.press('Enter');
    const dangerDialog = page.locator('dialog[open]');
    await dangerDialog.waitFor();
    const keepOpenBtn = dangerDialog.getByRole('button', { name: 'Keep open', exact: true });
    assert.equal(
      await keepOpenBtn.evaluate((el) => document.activeElement === el),
      true,
      'Opening Decline request via keyboard must focus Keep open inside ModalDialog'
    );

    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/hosting-danger-modal.png`, fullPage: false });
    }

    // Tab trapping inside ModalDialog
    await page.keyboard.press('Tab');
    assert.equal(
      await dangerDialog.evaluate((d) => d.contains(document.activeElement)),
      true,
      'Tab must keep focus inside ModalDialog'
    );

    // Escape closes dialog and restores focus to trigger
    await page.keyboard.press('Escape');
    await dangerDialog.waitFor({ state: 'hidden' });
    assert.equal(
      await declineTrigger.evaluate((el) => document.activeElement === el),
      true,
      'Pressing Escape must restore focus to Decline request trigger'
    );

    // Reopen via keyboard and cancel with Keep open
    await page.keyboard.press('Enter');
    await dangerDialog.waitFor();
    assert.equal(await keepOpenBtn.evaluate((el) => document.activeElement === el), true);
    await page.keyboard.press('Enter');
    await dangerDialog.waitFor({ state: 'hidden' });
    assert.equal(
      await declineTrigger.evaluate((el) => document.activeElement === el),
      true,
      'Activating Keep open must restore focus to Decline request trigger'
    );

    // Confirm decline on stale version -> triggers refreshNeeded live-region announcement.
    await page.keyboard.press('Enter');
    await dangerDialog.waitFor();
    await dangerDialog.getByRole('button', { name: 'Confirm decline', exact: true }).click();
    await dangerDialog.waitFor({ state: 'hidden' });
    await main.getByText('Refresh the request before making another change.', { exact: true }).waitFor();
    assert.equal(await main.locator('[role="status"]').count(), 0, 'refreshNeeded notice must not mount conditional role="status"');
    await page.waitForFunction(() => window.__statusLog.includes('Refresh the request before making another change.'));

    // Refresh open request, then confirm decline for real and verify focus moves to valid fallback (not document.body).
    await page.getByRole('button', { name: 'Refresh open request', exact: true }).click();
    await page.getByText('Status: Quote received', { exact: true }).waitFor();
    await declineTrigger.focus();
    await page.keyboard.press('Enter');
    await dangerDialog.waitFor();
    const confirmDeclineBtn = dangerDialog.getByRole('button', { name: 'Confirm decline', exact: true });
    await confirmDeclineBtn.focus();
    await page.keyboard.press('Enter');
    await dangerDialog.waitFor({ state: 'hidden' });
    await page.getByText('Status: Declined', { exact: true }).waitFor();

    const focusAfterDecline = await page.evaluate(() => ({
      tag: document.activeElement?.tagName,
      inWorkspace: Boolean(document.activeElement?.closest('.hosting-ws-workspace')),
    }));
    assert.notEqual(focusAfterDecline.tag, 'BODY', 'Confirming decline must not drop focus to document.body');
    assert.equal(focusAfterDecline.inWorkspace, true, 'Confirming decline must move focus to a valid fallback inside workspace');

    // 7. Switch to Host account, select the second submitted request, test Cancel request ModalDialog keyboard flow & confirm fallback.
    await page.getByRole('button', { name: 'Host account', exact: true }).click();
    await page.getByRole('heading', { name: 'Your gathering', exact: true }).waitFor();
    await page.locator('.hosting-ws-inbox-row', { hasText: 'Awaiting a quote' }).first().click();
    const cancelTrigger = page.getByRole('button', { name: 'Cancel request', exact: true });
    await cancelTrigger.waitFor();

    await cancelTrigger.focus();
    await page.keyboard.press('Enter');
    await dangerDialog.waitFor();
    assert.equal(
      await keepOpenBtn.evaluate((el) => document.activeElement === el),
      true,
      'Opening Cancel request via keyboard must focus Keep open inside ModalDialog'
    );

    await page.keyboard.press('Escape');
    await dangerDialog.waitFor({ state: 'hidden' });
    assert.equal(
      await cancelTrigger.evaluate((el) => document.activeElement === el),
      true,
      'Pressing Escape must restore focus to Cancel request trigger'
    );

    await page.keyboard.press('Enter');
    await dangerDialog.waitFor();
    const confirmCancelBtn = dangerDialog.getByRole('button', { name: 'Confirm cancel', exact: true });
    await confirmCancelBtn.focus();
    await page.keyboard.press('Enter');
    await dangerDialog.waitFor({ state: 'hidden' });
    await page.getByText('Status: Cancelled', { exact: true }).waitFor();

    const focusAfterCancel = await page.evaluate(() => ({
      tag: document.activeElement?.tagName,
      inWorkspace: Boolean(document.activeElement?.closest('.hosting-ws-workspace')),
    }));
    assert.notEqual(focusAfterCancel.tag, 'BODY', 'Confirming cancel must not drop focus to document.body');
    assert.equal(focusAfterCancel.inWorkspace, true, 'Confirming cancel must move focus to a valid fallback inside workspace');

    await page.close();
  } finally {
    await browser?.close();
    await stopServer();
  }
});
