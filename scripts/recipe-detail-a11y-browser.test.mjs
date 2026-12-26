import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

const SCREENSHOT_DIR = process.env.VA_DUNU_RECIPE_A11Y_SCREENSHOT_DIR || '';

async function getAxNameViaCdp(page, selector, index = 0) {
  const cdp = await page.context().newCDPSession(page);
  try {
    const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector });
    assert(nodeIds.length > index, `Expected selector ${selector} at index ${index}, found ${nodeIds.length}`);
    const { nodes } = await cdp.send('Accessibility.getPartialAXTree', {
      nodeId: nodeIds[index],
      fetchRelatives: false,
    });
    const axNode = nodes.find((n) => n.role?.value === 'button');
    assert(axNode, `No button AX node for ${selector}[${index}]`);
    return axNode.name?.value ?? '';
  } finally {
    await cdp.detach();
  }
}

function parseRgb(color) {
  const match = color.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)/i);
  assert(match, `Unable to parse CSS color: ${color}`);
  return {
    r: Number(match[1]),
    g: Number(match[2]),
    b: Number(match[3]),
    a: match[4] === undefined ? 1 : Number(match[4]),
  };
}

function compositeOver(fg, bg) {
  const a = fg.a;
  return {
    r: fg.r * a + bg.r * (1 - a),
    g: fg.g * a + bg.g * (1 - a),
    b: fg.b * a + bg.b * (1 - a),
    a: 1,
  };
}

function relativeLuminance({ r, g, b }) {
  const toLinear = (channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(fg, bg) {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

async function attachAnnouncementRecorder(page) {
  await page.evaluate(() => {
    const polite = document.querySelector('[data-live-status="polite"]');
    if (!polite) throw new Error('Shared polite LiveStatusRegion node not mounted');
    window.__statusLog = [];
    const observer = new MutationObserver(() => {
      window.__statusLog.push(polite.textContent || '');
    });
    observer.observe(polite, { childList: true, characterData: true, subtree: true });
  });
}

test('RecipeDetailView meets WCAG 2.5.3, 2.4.3, 4.1.3, and 1.4.11 in light and dark themes', { timeout: 90000 }, () =>
  withViteBrowser(async ({ browser, origin, isolate }) => {
    for (const theme of ['light', 'dark']) {
      const page = await browser.newPage({
        viewport: { width: 1280, height: 900 },
        colorScheme: theme,
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      });
      page.setDefaultTimeout(9000);

      await page.addInitScript((selectedTheme) => {
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(selectedTheme));
        localStorage.removeItem('va-dunu-v2-cooklogs');
        localStorage.removeItem('va-dunu-v2-prep-checks');
      }, theme);
      await isolate(page);

      await page.goto(`${origin}/#/recipe/VD-009`);
      const reading = page.locator('.recipe-reading');
      await reading.getByRole('heading', { name: 'Party Jollof', exact: true }).first().waitFor();

      // Wait for theme attribute and two rAF ticks to settle computed colors.
      await page.waitForFunction(
        (expectedTheme) =>
          expectedTheme === 'dark'
            ? document.documentElement.getAttribute('data-theme') === 'dark'
            : document.documentElement.getAttribute('data-theme') !== 'dark',
        theme
      );
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      );

      // Verify initial mount does not steal focus into the kitchen journal card.
      const initialFocusInJournal = await page.evaluate(() =>
        Boolean(document.activeElement?.closest('.recipe-kitchen-journal-card'))
      );
      assert.equal(initialFocusInJournal, false, `[${theme}] Initial mount must not steal focus to kitchen journal card`);

      await attachAnnouncementRecorder(page);

      // 1. WCAG 1.4.11 Non-text Contrast: unchecked .ingredient-check-box border >= 3:1 against --bg-surface
      const checkboxColors = await reading.locator('.ingredient-check-box').first().evaluate((el) => {
        const style = getComputedStyle(el);
        return {
          borderColor: style.borderTopColor,
          backgroundColor: style.backgroundColor,
        };
      });
      const bg = parseRgb(checkboxColors.backgroundColor);
      const border = compositeOver(parseRgb(checkboxColors.borderColor), bg);
      const ratio = contrastRatio(border, bg);
      assert(
        ratio >= 3.0,
        `[${theme}] Expected .ingredient-check-box border contrast >= 3:1, got ${ratio.toFixed(2)}:1 (${checkboxColors.borderColor} on ${checkboxColors.backgroundColor})`
      );

      // 2. WCAG 2.5.3 Label in Name: active .recipe-step-pin accessible name starts with visible "Current step"
      const firstPin = reading.locator('.recipe-step-pin').first();
      assert.equal(await firstPin.getAttribute('aria-pressed'), 'false');
      assert.equal((await firstPin.innerText()).trim(), 'Focus step');
      const inactiveName = await getAxNameViaCdp(page, '.recipe-step-pin', 0);
      assert(
        inactiveName.startsWith('Focus step 1:'),
        `[${theme}] Expected inactive step pin AX name to start with "Focus step 1:", got "${inactiveName}"`
      );

      await firstPin.click();
      assert.equal(await firstPin.getAttribute('aria-pressed'), 'true');
      assert.equal((await firstPin.innerText()).trim(), 'Current step');
      const activeName = await getAxNameViaCdp(page, '.recipe-step-pin', 0);
      assert(
        activeName.startsWith('Current step'),
        `[${theme}] Expected active step pin AX name to start with "Current step", got "${activeName}"`
      );
      assert.match(activeName, /^Current step, step 1:/);

      if (SCREENSHOT_DIR) {
        await reading.locator('.ingredient-check-box').first().scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${SCREENSHOT_DIR}/recipe-detail-ingredients-${theme}.png`, fullPage: false });
        await firstPin.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${SCREENSHOT_DIR}/recipe-detail-step-pin-${theme}.png`, fullPage: false });
      }

      // Toggle pin back off
      await firstPin.click();
      assert.equal(await firstPin.getAttribute('aria-pressed'), 'false');
      assert.equal((await firstPin.innerText()).trim(), 'Focus step');

      // 3. WCAG 4.1.3 Status Messages: cooked toggle announces mark & remove
      const openingCookedBtn = reading.locator('.recipe-opening-toolbar .recipe-cooked-toggle');
      await openingCookedBtn.click();
      await page.waitForFunction(() => window.__statusLog.includes('Marked as cooked.'));
      assert.equal(await openingCookedBtn.getAttribute('aria-pressed'), 'true');

      // Clicking Cooked with empty notes clears cook log and announces removal
      await openingCookedBtn.click();
      await page.waitForFunction(() => window.__statusLog.includes('Cook log cleared.'));
      assert.equal(await openingCookedBtn.getAttribute('aria-pressed'), 'false');

      // 4. WCAG 4.1.3 Status Messages: unified Kitchen journal saves, repeat-saves, and preserves notes on unmark
      const journalCard = reading.getByRole('region', { name: 'Kitchen journal' });
      assert.equal(
        await journalCard.locator('[role="status"]').count(),
        0,
        `[${theme}] Kitchen journal card must not mount duplicate role="status" when storage is healthy`
      );

      const textarea = journalCard.getByRole('textbox', { name: 'Private kitchen note' });
      const cancelBtn = journalCard.getByRole('button', { name: 'Cancel', exact: true });
      await textarea.waitFor();

      // Cancel must be disabled when clean
      assert.equal(await cancelBtn.isDisabled(), true, `[${theme}] Cancel must be disabled when journal form is clean`);

      // Unmarking cooked with unsaved draft keeps active draft intact
      await openingCookedBtn.click();
      await page.waitForFunction(
        () => window.__statusLog.filter((msg) => msg === 'Marked as cooked.').length >= 2
      );
      await textarea.fill('Unsaved draft kept on unmark');
      assert.equal(await cancelBtn.isDisabled(), false, `[${theme}] Cancel must enable when draft is dirty`);
      await openingCookedBtn.click();
      await page.waitForFunction(
        () => window.__statusLog.filter((msg) => msg === 'Cook log cleared.').length >= 2
      );
      assert.equal(
        await textarea.inputValue(),
        'Unsaved draft kept on unmark',
        `[${theme}] Unmarking cooked must preserve unsaved draft text`
      );
      await cancelBtn.click();
      await page.waitForFunction(() => window.__statusLog.includes('Draft changes discarded.'));
      assert.equal(await textarea.inputValue(), '', `[${theme}] Cancel must discard unsaved draft`);
      assert.equal(await cancelBtn.isDisabled(), true, `[${theme}] Cancel must disable again after discarding draft`);

      // Unmarking cooked with a saved non-default verdict (empty notes) preserves entry and updates subtitle
      await journalCard.getByRole('button', { name: 'House Favorite', exact: true }).click();
      await journalCard.getByRole('button', { name: 'Save entry', exact: true }).click();
      await page.waitForFunction(() => window.__statusLog.includes('Cook log saved.'));
      await openingCookedBtn.click();
      await page.waitForFunction(
        () => window.__statusLog.filter((msg) => msg === 'Marked as cooked.').length >= 3
      );
      await openingCookedBtn.click();
      await page.waitForFunction(() => window.__statusLog.includes('Unmarked as cooked. Journal entry kept.'));
      assert.equal(
        await journalCard.getByRole('button', { name: 'House Favorite', exact: true }).getAttribute('aria-pressed'),
        'true',
        `[${theme}] Unmarking cooked must preserve saved non-default verdict`
      );
      assert.match(
        await journalCard.locator('.recipe-kitchen-journal-head .meta-line').innerText(),
        /Not cooked yet · Entry saved/,
        `[${theme}] Subtitle must indicate Entry saved for uncooked entries with saved rating or verdict`
      );

      // Clear cook log shows inline Undo bar and Undo restores the entry
      await journalCard.getByRole('button', { name: 'Clear cook log', exact: true }).click();
      await page.waitForFunction(() => window.__statusLog.includes('Cook log cleared. Undo available for 8 seconds.'));
      const undoBtn = journalCard.getByRole('button', { name: 'Undo', exact: true });
      await undoBtn.waitFor();
      if (SCREENSHOT_DIR) {
        await journalCard.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${SCREENSHOT_DIR}/recipe-detail-journal-undo-${theme}.png`, fullPage: false });
      }
      await undoBtn.click();
      await page.waitForFunction(() => window.__statusLog.includes('Cook log restored.'));
      assert.equal(await undoBtn.count(), 0, `[${theme}] Undo bar must close after restoring`);
      assert.equal(
        await journalCard.getByRole('button', { name: 'House Favorite', exact: true }).getAttribute('aria-pressed'),
        'true',
        `[${theme}] Undo must restore saved verdict`
      );

      // Clear again, then edit while Undo bar is visible -> Undo bar dismisses and new edit is kept
      await journalCard.getByRole('button', { name: 'Clear cook log', exact: true }).click();
      await undoBtn.waitFor();
      await textarea.fill('Slightly less salt next batch');
      assert.equal(await undoBtn.count(), 0, `[${theme}] Editing while Undo bar is visible must dismiss Undo bar`);
      await journalCard.getByRole('button', { name: 'Save entry', exact: true }).click();
      await page.waitForFunction(
        () => window.__statusLog.filter((msg) => msg === 'Cook log saved.').length >= 2
      );

      if (SCREENSHOT_DIR) {
        await journalCard.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${SCREENSHOT_DIR}/recipe-detail-private-notes-${theme}.png`, fullPage: false });
      }

      // Repeat save emits 'Cook log saved.' a second time
      await delay(220);
      await journalCard.locator('.recipe-private-notes-actions').getByRole('button', { name: /Save entry|Saved/ }).click();
      await page.waitForFunction(
        () => window.__statusLog.filter((msg) => msg === 'Cook log saved.').length >= 3
      );

      // Mark cooked, then clicking Cooked when a note already exists unmarks cooked while keeping the private note
      await openingCookedBtn.click();
      await page.waitForFunction(
        () => window.__statusLog.filter((msg) => msg === 'Marked as cooked.').length >= 4
      );
      assert.equal(await openingCookedBtn.getAttribute('aria-pressed'), 'true');

      await openingCookedBtn.click();
      await page.waitForFunction(() => window.__statusLog.includes('Unmarked as cooked. Private note kept.'));
      assert.equal(await openingCookedBtn.getAttribute('aria-pressed'), 'false');
      assert.equal(
        await textarea.inputValue(),
        'Slightly less salt next batch',
        `[${theme}] Unmarking cooked must preserve existing private kitchen note`
      );

      await page.close();
    }
  }));

test('CookModeOverlay restores focus to recipe opener under StrictMode and falls back on unmounted triggers', { timeout: 90000 }, () =>
  withViteBrowser({ mode: 'dev' }, async ({ browser, origin, isolate }) => {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(12000);
    await isolate(page);

    await page.goto(`${origin}/#/recipe/VD-026`);
    const reading = page.locator('.recipe-reading');
    const cookTrigger = reading.locator('[data-cook-mode-trigger="true"]');
    await cookTrigger.waitFor();
    const dialog = page.getByRole('dialog');
    const stepTitle = dialog.locator('.cook-step-title');

    const getFocusedInfo = () =>
      page.evaluate(() => {
        const el = document.activeElement;
        return {
          tagName: el?.tagName ?? null,
          isCookTrigger: el?.getAttribute('data-cook-mode-trigger') === 'true',
          isBagTarget: el?.getAttribute('data-bag-target') === 'true',
          text: el?.textContent?.trim() ?? '',
          insideOpenDialog: Boolean(el?.closest('dialog[open]')),
          dialogLabel: el?.closest('dialog[open]')?.getAttribute('aria-label') ?? null,
        };
      });

    // 1. Two consecutive Escape open-close cycles under React StrictMode
    for (let cycle = 1; cycle <= 2; cycle += 1) {
      await cookTrigger.focus();
      await page.keyboard.press('Enter');
      await dialog.waitFor();
      assert.equal(
        await stepTitle.evaluate((el) => document.activeElement === el),
        true,
        `Cycle ${cycle}: opening CookModeOverlay must focus step heading`
      );
      if (SCREENSHOT_DIR && cycle === 1) {
        await page.screenshot({ path: `${SCREENSHOT_DIR}/cook-mode-open-vd026.png`, fullPage: false });
      }
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'hidden' });
      const afterEscape = await getFocusedInfo();
      assert.equal(afterEscape.isCookTrigger, true, `Cycle ${cycle}: Escape must return focus to Cook step-by-step, got ${JSON.stringify(afterEscape)}`);
      assert.equal(afterEscape.isBagTarget, false, `Cycle ${cycle}: Escape must not jump focus to header Preview bag button`);
    }

    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/cook-mode-closed-focus-restored-vd026.png`, fullPage: false });
    }

    // 2. Clicking "Exit cook mode" returns focus to Cook step-by-step
    await cookTrigger.click();
    await dialog.waitFor();
    await dialog.getByRole('button', { name: 'Exit cook mode', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    const afterExit = await getFocusedInfo();
    assert.equal(afterExit.isCookTrigger, true, `Exit cook mode must return focus to Cook step-by-step, got ${JSON.stringify(afterExit)}`);
    assert.equal(afterExit.isBagTarget, false, 'Exit cook mode must not jump focus to header Preview bag button');

    // 3. Unmounted opener ("Resume saved cook" -> "Complete dish") falls back to recipe trigger, not header bag
    await cookTrigger.click();
    await dialog.waitFor();
    await dialog.getByRole('button', { name: 'Next step', exact: true }).click();
    await dialog.getByRole('button', { name: 'Exit cook mode', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });

    const resumeBtn = reading.getByRole('button', { name: 'Resume saved cook', exact: true });
    await resumeBtn.waitFor();
    await resumeBtn.click();
    await dialog.waitFor();
    const nextBtn = dialog.getByRole('button', { name: 'Next step', exact: true });
    while (await nextBtn.count()) {
      await nextBtn.click();
    }
    await dialog.getByRole('button', { name: 'Complete dish', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await resumeBtn.count(), 0, 'Resume saved cook unmounts after completing dish');
    const afterUnmountedOpener = await getFocusedInfo();
    assert.equal(
      afterUnmountedOpener.isCookTrigger,
      true,
      `Completing dish from unmounted Resume saved cook must focus Cook step-by-step fallback, got ${JSON.stringify(afterUnmountedOpener)}`
    );
    assert.equal(afterUnmountedOpener.isBagTarget, false, 'Unmounted opener fallback must not jump focus to header Preview bag button');

    // 4. Dialog-to-dialog handoff (KitchenDock -> GroceryOrderModal) keeps focus inside newly opened dialog
    const drawerDialog = page.locator('dialog[open][aria-label="Preview bag and fresh grocery list"]');
    const addFreshBtn = reading.getByRole('button', { name: /Add .*fresh/i }).first();
    await addFreshBtn.click();
    if (!(await drawerDialog.isVisible())) {
      await page.locator('[data-bag-target="true"]').first().click();
    }
    await drawerDialog.waitFor();
    const freshTab = drawerDialog.getByRole('tab', { name: /Fresh list/i });
    if (await freshTab.count()) {
      await freshTab.click();
    }
    const buildGroceryBtn = drawerDialog.getByRole('button', { name: 'Build grocery list', exact: true });
    await buildGroceryBtn.waitFor();
    await buildGroceryBtn.click();
    const groceryDialog = page.locator('dialog[open][aria-label="Grocery shopping list"]');
    await groceryDialog.waitFor();
    await page.evaluate(() => new Promise((resolve) => queueMicrotask(resolve)));
    const handoffFocus = await getFocusedInfo();
    assert.equal(
      handoffFocus.insideOpenDialog && handoffFocus.dialogLabel === 'Grocery shopping list',
      true,
      `KitchenDock -> GroceryOrderModal handoff must keep focus inside GroceryOrderModal, got ${JSON.stringify(handoffFocus)}`
    );
    await page.keyboard.press('Escape');
    await groceryDialog.waitFor({ state: 'hidden' });

    await page.close();
  }));
