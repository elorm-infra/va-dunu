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

      // Verify initial mount does not steal focus into the private notes card.
      const initialFocusInNotes = await page.evaluate(() =>
        Boolean(document.activeElement?.closest('.recipe-private-notes-card'))
      );
      assert.equal(initialFocusInNotes, false, `[${theme}] Initial mount must not steal focus to private notes card`);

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

      // 4. WCAG 2.4.3 Focus Order + WCAG 4.1.3 Status Messages: Kitchen journal transitions
      const journalCard = reading.getByRole('region', { name: 'Kitchen journal' });
      assert.equal(
        await journalCard.locator('[role="status"]').count(),
        0,
        `[${theme}] Kitchen journal card must not mount duplicate role="status"`
      );

      const textarea = journalCard.getByRole('textbox', { name: 'Private kitchen note' });
      await textarea.waitFor();
      await textarea.fill('Unsaved draft note');
      const cancelBtn = journalCard.getByRole('button', { name: 'Cancel', exact: true });
      await cancelBtn.click();
      assert.equal(await textarea.inputValue(), '');
      assert.equal(
        await cancelBtn.evaluate((el) => document.activeElement === el),
        true,
        `[${theme}] Canceling kitchen journal draft must keep focus on Cancel button`
      );

      // Fill note and save -> announces 'Cook log saved.' and keeps focus on Save button
      await textarea.fill('Slightly less salt next batch');
      const saveBtn = journalCard.getByRole('button', { name: /Save note|Note saved/ });
      await saveBtn.click();
      await page.waitForFunction(() => window.__statusLog.includes('Cook log saved.'));
      assert.equal(
        await saveBtn.evaluate((el) => document.activeElement === el),
        true,
        `[${theme}] Saving kitchen note must keep focus on Save button`
      );

      if (SCREENSHOT_DIR) {
        await journalCard.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${SCREENSHOT_DIR}/recipe-detail-private-notes-${theme}.png`, fullPage: false });
      }

      // Repeat save emits 'Cook log saved.' a second time
      await delay(220);
      await saveBtn.click();
      await page.waitForFunction(
        () => window.__statusLog.filter((msg) => msg === 'Cook log saved.').length >= 2
      );
      assert.equal(
        await saveBtn.evaluate((el) => document.activeElement === el),
        true,
        `[${theme}] Repeat saving kitchen note must keep focus on Save button`
      );

      // Marking and unmarking Cooked when a note already exists preserves the note and announces clearly
      await openingCookedBtn.click();
      await page.waitForFunction(
        () => window.__statusLog.filter((msg) => msg === 'Marked as cooked.').length >= 2
      );
      assert.equal(await openingCookedBtn.getAttribute('aria-pressed'), 'true');
      await openingCookedBtn.click();
      await page.waitForFunction(() => window.__statusLog.includes('Unmarked as cooked. Private note kept.'));
      assert.equal(await openingCookedBtn.getAttribute('aria-pressed'), 'false');
      assert.equal(await textarea.inputValue(), 'Slightly less salt next batch');

      await page.close();
    }
  }));
