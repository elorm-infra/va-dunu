import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

const viewportHeight = 844;

test('320px and 390px cooking paths expose swaps, maintain focus, and keep lists intact', { timeout: 90000 }, () =>
  withViteBrowser(async ({ browser, origin: base, isolate }) => {
    for (const width of [320, 390]) {
      const page = await browser.newPage({ viewport: { width, height: viewportHeight }, isMobile: true, hasTouch: true,
        reducedMotion: 'reduce', colorScheme: width === 320 ? 'light' : 'dark', serviceWorkers: 'block' });
      page.setDefaultTimeout(9000);
      await page.addInitScript(({ dark }) => {
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
          writeText: async text => {
            if (dark) throw new Error('Clipboard permission denied in test');
            window.freshCopyForTest = text;
          },
        } });
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(dark ? 'dark' : 'light'));
        if (!dark) document.documentElement.style.fontSize = '20px';
      }, { dark: width === 390 });
      const writes = await isolate(page, { apiError: 'Preview only' });
      const focused = (locator) => locator.evaluate(element => document.activeElement === element);
      const containsFocus = (locator) => locator.evaluate(element => element.contains(document.activeElement));
      const noPageOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
      await page.goto(base + '/#/recipe/VD-023');
      const swap = page.getByRole('button', { name: 'Can’t find prekese?', exact: true });
      await swap.scrollIntoViewIfNeeded();
      assert((await swap.boundingBox()).height >= 44);
      const before = await page.evaluate(() => ({
        hash: location.hash, list: localStorage.getItem('va-dunu-v2-market'), steps: localStorage.getItem('va-dunu-web-cook-progress-v1'),
      }));
      await swap.focus();
      await page.keyboard.press('Enter');
      const guide = page.getByRole('dialog', { name: 'Prekese substitutions', exact: true });
      await guide.waitFor();
      const closeSwap = guide.getByRole('button', { name: 'Close substitutions', exact: true });
      assert(await containsFocus(guide));
      assert.match(await guide.innerText(), /Prekese powder/);
      assert.match(await guide.innerText(), /black cardamom/);
      assert((await closeSwap.boundingBox()).height >= 44);
      assert(await noPageOverflow());
      const bounds = await guide.boundingBox();
      assert(bounds.x >= 0 && bounds.x + bounds.width <= width && bounds.height <= viewportHeight);
      await page.keyboard.press('Shift+Tab');
      assert(await containsFocus(guide));
      await page.keyboard.press('Escape');
      await guide.waitFor({ state: 'hidden' });
      assert.equal(await focused(swap), true);
      assert.deepEqual(await page.evaluate(() => ({
        hash: location.hash, list: localStorage.getItem('va-dunu-v2-market'), steps: localStorage.getItem('va-dunu-web-cook-progress-v1'),
      })), before);
      await swap.click();
      await closeSwap.click();
      assert.equal(await focused(swap), true);

      const grocery = page.getByRole('button', { name: 'Plan store packs', exact: true }).first();
      await swap.click();
      // Native dialog.close() restores focus synchronously, then queues the
      // close event. Move focus before that event can reach the React handler.
      const nextControlKeptFocus = await grocery.evaluate(async (button, id) => {
        const dialog = document.getElementById(id);
        const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
        dialog.querySelector('button').click();
        button.focus();
        await closed;
        return document.activeElement === button;
      }, await swap.getAttribute('aria-controls'));
      assert.equal(nextControlKeptFocus, true, 'late substitution close must not steal the next control’s focus');
      await swap.click();
      const fallbackRestored = await swap.evaluate(async (button, id) => {
        const dialog = document.getElementById(id);
        const closed = new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
        dialog.querySelector('button').click();
        button.blur();
        await closed;
        return document.activeElement === button;
      }, await swap.getAttribute('aria-controls'));
      assert.equal(fallbackRestored, true, 'closing with no active control returns focus to substitutions');


      await grocery.focus();
      await page.keyboard.press('Enter');
      const shopping = page.getByRole('dialog', { name: 'Grocery shopping list' });
      await shopping.waitFor();
      assert(await containsFocus(shopping));
      for (let index = 0; index < 20; index++) await page.keyboard.press(index < 10 ? 'Tab' : 'Shift+Tab');
      assert(await containsFocus(shopping));
      await page.keyboard.press('Escape');
      await shopping.waitFor({ state: 'hidden' });
      assert.equal(await focused(grocery), true);

      const bagTrigger = page.getByRole('button', { name: /Open preview bag and fresh list/ });
      await bagTrigger.click();
      const bag = page.getByRole('dialog', { name: 'Preview bag and fresh grocery list' });
      await bag.waitFor();
      assert(await containsFocus(bag));
      await bag.getByRole('heading', { name: 'Saved Va Dunu previews' }).waitFor();
      await page.keyboard.press('Escape');
      await bag.waitFor({ state: 'hidden' });
      assert.equal(await focused(bagTrigger), true);
      const addAndView = page.getByRole('button', { name: 'Add to Fresh list', exact: true });
      await addAndView.press('Enter');
      assert.equal(await focused(addAndView), true, 'Add to Fresh list keeps focus on the page');
      const viewFreshToast = page.getByRole('button', { name: 'View Fresh list', exact: true });
      await viewFreshToast.waitFor();
      await viewFreshToast.click();
      await bag.waitFor();
      assert(await containsFocus(bag));
      const fresh = bag.getByRole('tab', { name: /^Fresh list/ });
      assert.equal(await fresh.getAttribute('aria-selected'), 'true');
      await bag.getByRole('heading', { name: 'Groceries to buy elsewhere' }).waitFor();
      const freshPanel = bag.getByRole('tabpanel', { name: /^Fresh list/ });
      const itemChecks = freshPanel.getByRole('checkbox');
      const copy = freshPanel.getByRole('button', { name: 'Copy list', exact: true });
      const clearChecked = freshPanel.getByRole('button', { name: 'Clear checked', exact: true });
      assert.equal(await clearChecked.isEnabled(), false);
      const initial = await itemChecks.count();
      assert(initial > 2);
      const first = itemChecks.first();
      const checkedName = await first.evaluate(input => input.closest('li').querySelector('button').getAttribute('aria-label').slice(7));
      await first.check();
      assert.equal(await clearChecked.isEnabled(), true);
      await page.keyboard.press('Escape');
      await bag.waitFor({ state: 'hidden' });
      await addAndView.press('Enter');
      await viewFreshToast.waitFor();
      await viewFreshToast.click();
      await bag.waitFor();
      assert.equal(await itemChecks.count(), initial, 'adding the same recipe cannot duplicate its groceries');
      assert.equal(await first.isChecked(), true, 'adding the same recipe preserves checked items');
      await copy.press('Enter');
      let copied;
      if (width === 390) {
        await freshPanel.getByText('Automatic copy isn’t available. Copy the selected list manually.', { exact: true }).waitFor();
        const fallback = freshPanel.getByRole('textbox', { name: 'Fresh list text' });
        assert(await fallback.evaluate(node => node === document.activeElement && node.selectionStart === 0 && node.selectionEnd === node.value.length));
        copied = await fallback.inputValue();
      } else {
        await freshPanel.getByText('Remaining ingredients copied.', { exact: true }).waitFor();
        copied = await page.evaluate(() => window.freshCopyForTest);
      }
      assert(!copied.split('\n').some(line => line.includes(' ' + checkedName + ' (')));
      assert.equal(copied.match(/^\[ \]/gm)?.length, initial - 1);
      await clearChecked.click();
      assert.equal(await itemChecks.count(), initial - 1);
      await freshPanel.getByRole('button', { name: /^Remove / }).first().click();
      assert.equal(await itemChecks.count(), initial - 2);
      assert(await containsFocus(bag));
      for (const input of await itemChecks.all()) await input.check();
      assert.equal(await copy.isEnabled(), false);
      await freshPanel.getByText('Everything is checked off.', { exact: true }).waitFor();
      assert.equal(await freshPanel.getByRole('textbox', { name: 'Fresh list text' }).count(), 0);
      await page.keyboard.press('Escape');
      await bag.waitFor({ state: 'hidden' });
      await bagTrigger.press('Enter');
      await bag.waitFor();
      assert.equal(await fresh.getAttribute('aria-selected'), 'true', 'checked-only list reopens on the Fresh list');
      await freshPanel.getByRole('button', { name: 'Clear all', exact: true }).click();
      await freshPanel.getByText(/No ingredients yet/).waitFor();
      assert(await containsFocus(bag));
      await page.keyboard.press('Escape');
      await bag.waitFor({ state: 'hidden' });
      await addAndView.press('Enter');
      await viewFreshToast.waitFor();
      await viewFreshToast.click();
      await bag.waitFor();
      assert.equal(await fresh.getAttribute('aria-selected'), 'true');
      await bag.getByRole('button', { name: 'Build grocery list', exact: true }).click();
      await shopping.waitFor();
      assert(await containsFocus(shopping));
      await page.keyboard.press('Escape');
      await shopping.waitFor({ state: 'hidden' });
      assert.equal(await focused(bagTrigger), true);

      const searchTrigger = page.getByRole('button', { name: 'Search Va Dunu', exact: true });
      const triggerSize = await searchTrigger.boundingBox();
      assert(triggerSize && triggerSize.height >= 44 && triggerSize.width >= 44);
      assert(triggerSize.x >= 0 && triggerSize.x + triggerSize.width <= width);
      await searchTrigger.click();
      const palette = page.getByRole('dialog', { name: 'Va Dunu command palette' });
      const find = palette.getByRole('combobox', { name: 'Search Va Dunu' });
      const paletteStatus = palette.getByRole('status');
      await palette.waitFor();
      assert.equal(await focused(find), true);
      assert.equal(await paletteStatus.count(), 1);
      assert.equal(await paletteStatus.getAttribute('aria-atomic'), 'true');
      assert.equal((await paletteStatus.textContent())?.trim(), '');
      const sheet = await palette.locator('.command-palette-shell').boundingBox();
      assert(sheet && sheet.width === width && sheet.height >= viewportHeight - 1);
      const cmdRows = palette.getByRole('option');
      assert((await cmdRows.count()) >= 2, 'expected multiple command palette rows on open');
      const firstId = await cmdRows.first().getAttribute('id');
      const secondId = await cmdRows.nth(1).getAttribute('id');
      const lastId = await cmdRows.last().getAttribute('id');
      assert.equal(await find.getAttribute('aria-activedescendant'), firstId);
      assert.equal(await cmdRows.first().getAttribute('aria-selected'), 'true');
      await page.keyboard.press('ArrowDown');
      assert.equal(await focused(find), true);
      assert.equal(await find.getAttribute('aria-activedescendant'), secondId);
      assert.equal(await cmdRows.nth(1).getAttribute('aria-selected'), 'true');
      await page.keyboard.press('End');
      assert.equal(await find.getAttribute('aria-activedescendant'), lastId);
      assert.equal(await cmdRows.last().getAttribute('aria-selected'), 'true');
      await page.keyboard.press('Home');
      assert.equal(await find.getAttribute('aria-activedescendant'), firstId);
      assert.equal(await cmdRows.first().getAttribute('aria-selected'), 'true');
      await page.keyboard.press('ArrowUp');
      assert.equal(await focused(find), true);
      assert.equal(await find.getAttribute('aria-activedescendant'), lastId);
      await find.fill('no-match-12345');
      await paletteStatus.filter({ hasText: 'No matches' }).waitFor();
      await palette.getByRole('button', { name: 'Clear', exact: true }).click();
      assert.equal(await focused(find), true);
      assert.equal(await find.inputValue(), '');
      assert.equal((await paletteStatus.textContent())?.trim(), '');
      await find.fill('Light Soup');
      assert.match(await palette.innerText(), /Light Soup/i);
      await paletteStatus.filter({ hasText: /\d+ results? found\./ }).waitFor();
      await page.keyboard.press('Enter');
      await palette.waitFor({ state: 'hidden' });
      assert.equal(new URL(page.url()).hash, '#/recipe/VD-023');

      await searchTrigger.click();
      await palette.waitFor();
      assert.equal(await focused(find), true);
      await page.keyboard.press('Escape');
      await palette.waitFor({ state: 'hidden' });
      assert.equal(await focused(searchTrigger), true);

      await searchTrigger.click();
      await find.fill('Wide-Floor Jollof Dutch Oven');
      await paletteStatus.filter({ hasText: 'No matches' }).waitFor();
      await page.keyboard.press('Escape');
      await page.goto(base + '/#/pantry');
      const pantry = page.getByRole('searchbox', { name: 'Search pantry ingredients' });
      const fieldGuide = page.locator('.pantry-page');
      const searchBox = await pantry.boundingBox();
      assert(searchBox && searchBox.height >= 44 && searchBox.y + searchBox.height <= viewportHeight,
        `search must fit in the first viewport at ${width}px`);
      assert.equal(await fieldGuide.locator('img, picture').count(), 0);
      await page.getByRole('button', { name: 'Prekese', exact: true }).click();
      assert.equal(await pantry.inputValue(), 'Prekese');
      const prekeseEntry = fieldGuide.locator('article').first();
      assert.match(await prekeseEntry.getByRole('heading', { level: 2 }).innerText(), /Prekese/);
      const fallback = prekeseEntry.getByRole('region', { name: 'Substitutions for Prekese (Aidan fruit)' });
      assert.match(await fallback.innerText(), /Prekese powder/);
      if (width === 390) {
        const box = await fallback.boundingBox();
        assert(box && box.y + box.height <= viewportHeight, 'the closest swap fits on the first phone screen');
      }
      const more = prekeseEntry.locator('summary');
      assert.match(await more.innerText(), /^Buying, using & storing/);
      await more.press('Enter');
      assert.equal(await prekeseEntry.locator('details').getAttribute('open'), '');
      await more.press('Enter');
      assert.equal(await prekeseEntry.locator('details').getAttribute('open'), null);
      await pantry.fill('no-such-ingredient-here');
      await fieldGuide.getByRole('heading', { name: 'No ingredients match' }).waitFor();
      await fieldGuide.getByRole('button', { name: 'Clear search and filters' }).click();
      assert.equal(await focused(pantry), true);
      assert.equal(await pantry.inputValue(), '');
      assert(await noPageOverflow());
      await pantry.fill('black cardamom');
      await page.getByRole('heading', { name: 'Prekese (Aidan fruit)', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Equipment', exact: true }).click();
      await page.getByRole('button', { name: 'Ingredients', exact: true }).click();
      await page.getByRole('heading', { name: 'Prekese (Aidan fruit)', exact: true }).waitFor();
      await page.getByRole('link', { name: /Light Soup/ }).first().click();
      await swap.waitFor();
      assert(await noPageOverflow());
      await page.goto(base + '/#/recipe/VD-025');
      await page.getByRole('heading', { name: /Palm.Nut Soup/i }).first().waitFor();
      assert.equal(await swap.count(), 0);
      assert.deepEqual(writes, []);
      await page.close();
    }
  }));

test('320x640 mobile touch targets keep footer nav links and checkboxes at least 44x44px without overflow', { timeout: 60000 }, () =>
  withViteBrowser(async ({ browser, origin: base }) => {
    const page = await browser.newPage({
      viewport: { width: 320, height: 640 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
      colorScheme: 'light',
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(9000);
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== base) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Preview only' } });
      return route.continue();
    });

    for (const hash of ['#/dinner', '#/partners']) {
      await page.goto(`${base}/${hash}`, { waitUntil: 'domcontentloaded' });
      await page.locator('h1:visible').first().waitFor();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      assert(
        overflow.scrollWidth <= overflow.clientWidth,
        `${hash}: horizontal overflow at 320x640 (${overflow.scrollWidth} > ${overflow.clientWidth})`,
      );

      const footerLinks = await page.locator('footer .nav-link:visible').evaluateAll(nodes =>
        nodes.map(node => {
          const rect = node.getBoundingClientRect();
          return { text: node.textContent?.trim(), width: rect.width, height: rect.height };
        }),
      );
      assert(footerLinks.length >= 6, `${hash}: expected footer .nav-link buttons`);
      for (const link of footerLinks) {
        assert(
          link.width >= 44 && link.height >= 44,
          `${hash}: footer .nav-link "${link.text}" measured ${link.width}x${link.height}px (< 44x44px)`,
        );
      }

      const checkboxes = await page.locator('input[type="checkbox"]:visible').evaluateAll(nodes =>
        nodes.map(node => {
          const rect = node.getBoundingClientRect();
          return {
            label: node.closest('label')?.textContent?.trim().slice(0, 60) || node.id || 'checkbox',
            width: rect.width,
            height: rect.height,
          };
        }),
      );
      assert(checkboxes.length >= 1, `${hash}: expected visible checkboxes`);
      for (const box of checkboxes) {
        assert(
          box.width >= 44 && box.height >= 44,
          `${hash}: checkbox "${box.label}" measured ${box.width}x${box.height}px (< 44x44px)`,
        );
      }

      const firstCheckbox = page.locator('input[type="checkbox"]:visible').first();
      const beforeChecked = await firstCheckbox.isChecked();
      await firstCheckbox.click();
      assert.equal(await firstCheckbox.isChecked(), !beforeChecked, `${hash}: checkbox must toggle on click`);
    }

    await page.close();
  }));

test('Dinner Clock dish removals and Kitchen Dock timer dismissals restore keyboard focus without dropping to body', { timeout: 90000 }, () =>
  withViteBrowser(async ({ browser, origin: base }) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    page.setDefaultTimeout(9000);
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== base) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Preview only' } });
      return route.continue();
    });

    const activeSnapshot = () => page.evaluate(() => {
      const el = document.activeElement;
      return {
        tagName: el?.tagName ?? null,
        id: el?.id ?? '',
        className: typeof el?.className === 'string' ? el.className : '',
        ariaLabel: el?.getAttribute('aria-label') ?? '',
        inDishGrid: Boolean(el?.closest('.clock-dish-grid')),
        timerGroupLabel: el?.closest('.timer-card')?.getAttribute('aria-label') ?? '',
      };
    });

    // 1. Dinner Clock dish removals (first/middle -> next, last -> previous, 2->1 -> remaining dish title button)
    await page.goto(base + '/#/dinner/friday-jollof-fire');
    const dishGrid = page.locator('.clock-dish-grid');
    const removeButtons = dishGrid.locator('button.clock-dish-remove');
    await removeButtons.nth(3).waitFor();
    const initialLabels = await removeButtons.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')));
    assert.equal(initialLabels.length, 4);

    // Remove first dish via Enter -> focus moves to next remaining remove button (index 0 -> former index 1)
    await removeButtons.nth(0).focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelectorAll('.clock-dish-grid button.clock-dish-remove').length === 3);
    let active = await activeSnapshot();
    assert.notEqual(active.tagName, 'BODY', 'removing first dish must not drop focus to BODY');
    assert.equal(active.inDishGrid, true);
    assert.equal(active.ariaLabel, initialLabels[1]);

    // Remove last dish via Space -> focus moves to previous remove button (index 2 -> index 1)
    await removeButtons.nth(2).focus();
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.querySelectorAll('.clock-dish-grid button.clock-dish-remove').length === 2);
    active = await activeSnapshot();
    assert.notEqual(active.tagName, 'BODY', 'removing last dish must not drop focus to BODY');
    assert.equal(active.inDishGrid, true);
    assert.equal(active.ariaLabel, initialLabels[2]);

    // Remove second-to-last dish via Enter -> only 1 dish remains, remove buttons unmount, focus moves to remaining dish title button
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelectorAll('.clock-dish-grid button.clock-dish-remove').length === 0);
    active = await activeSnapshot();
    assert.notEqual(active.tagName, 'BODY', 'dropping to 1 dish must not drop focus to BODY');
    assert.equal(active.inDishGrid, true);
    assert.match(active.className, /\bclock-dish-title-btn\b/);

    // 2. Kitchen Dock timer dismissals (multiple -> adjacent dismiss button, last -> #main-content without scroll jump)
    await page.goto(base + '/#/recipe/VD-023');
    const startTimerButtons = page.getByRole('button', { name: /^Start \d+ min timer for / });
    await startTimerButtons.first().waitFor();
    const timerTriggerCount = await startTimerButtons.count();
    assert(timerTriggerCount >= 3, `expected at least 3 timer triggers on VD-023, found ${timerTriggerCount}`);
    for (let i = 0; i < 3; i++) {
      await startTimerButtons.nth(i).click();
    }

    const timerDock = page.locator('aside.timer-dock');
    const timerCards = timerDock.locator('.timer-card');
    const dismissButtons = timerDock.locator('button[data-timer-dismiss="true"]');
    await dismissButtons.nth(2).waitFor();
    const timerLabels = await timerCards.evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')));
    assert.equal(timerLabels.length, 3);

    // Dismiss first timer via Enter -> focus moves to next timer's Dismiss button
    await dismissButtons.nth(0).focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelectorAll('aside.timer-dock .timer-card').length === 2);
    active = await activeSnapshot();
    assert.notEqual(active.tagName, 'BODY', 'dismissing first timer must not drop focus to BODY');
    assert.equal(active.ariaLabel, `Dismiss ${timerLabels[1]} timer`);
    assert.equal(active.timerGroupLabel, timerLabels[1]);

    // Dismiss last timer via Space -> focus moves to previous timer's Dismiss button
    await dismissButtons.nth(1).focus();
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.querySelectorAll('aside.timer-dock .timer-card').length === 1);
    active = await activeSnapshot();
    assert.notEqual(active.tagName, 'BODY', 'dismissing last timer must not drop focus to BODY');
    assert.equal(active.ariaLabel, `Dismiss ${timerLabels[1]} timer`);
    assert.equal(active.timerGroupLabel, timerLabels[1]);

    // Dismiss final timer via Enter -> .timer-dock unmounts, focus moves to #main-content without scrolling
    await page.evaluate(() => window.scrollTo(0, 320));
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await dismissButtons.nth(0).focus();
    await page.keyboard.press('Enter');
    await timerDock.waitFor({ state: 'hidden' });
    active = await activeSnapshot();
    assert.notEqual(active.tagName, 'BODY', 'dismissing final timer must not drop focus to BODY');
    assert.equal(active.id, 'main-content');
    const scrollAfter = await page.evaluate(() => window.scrollY);
    assert.equal(scrollAfter, scrollBefore, 'focusing #main-content must not scroll the viewport');

    // Open modal dialog guard: if a <dialog open> holds focus, focus is not stolen to #main-content
    await startTimerButtons.first().click();
    await dismissButtons.first().waitFor();
    const modalKeptFocus = await page.evaluate(() => {
      const dialog = document.createElement('dialog');
      const modalButton = document.createElement('button');
      modalButton.type = 'button';
      modalButton.textContent = 'Modal control';
      dialog.appendChild(modalButton);
      document.body.appendChild(dialog);
      const dismiss = document.querySelector('aside.timer-dock button[data-timer-dismiss="true"]');
      dismiss.focus();
      dialog.showModal();
      modalButton.focus();
      dismiss.click();
      const stayedInDialog = dialog.contains(document.activeElement);
      dialog.close();
      dialog.remove();
      return stayedInDialog;
    });
    assert.equal(modalKeptFocus, true, 'open modal dialog must keep focus');

    await page.close();
  }));

test('RecipeDetailView restores focus on Clear checked and exposes semantic base-recipe dependency links', { timeout: 90000 }, () =>
  withViteBrowser(async ({ browser, origin: base, isolate }) => {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 900 },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(9000);
    await isolate(page, { apiError: 'Preview only' });

    const getDependencyLinksAx = async () => {
      const cdp = await page.context().newCDPSession(page);
      try {
        const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
        const { nodeIds } = await cdp.send('DOM.querySelectorAll', {
          nodeId: root.nodeId,
          selector: '.ingredient-dependency-link',
        });
        const results = [];
        for (const nodeId of nodeIds) {
          const { nodes } = await cdp.send('Accessibility.getPartialAXTree', {
            nodeId,
            fetchRelatives: false,
          });
          const axNode = nodes.find((n) => n.role?.value === 'link' || n.role?.value === 'button');
          results.push({
            role: axNode?.role?.value ?? null,
            name: axNode?.name?.value ?? '',
          });
        }
        return results;
      } finally {
        await cdp.detach();
      }
    };

    // 1. VD-009: Focus restores to first .ingredient-check-btn when pressing Enter on Clear checked
    await page.goto(base + '/#/recipe/VD-009');
    await page.getByRole('heading', { name: 'Party Jollof', exact: true }).first().waitFor();
    const firstCheck = page.locator('.ingredient-check-btn').first();
    await firstCheck.click();
    assert.equal(await firstCheck.getAttribute('aria-pressed'), 'true');
    const clearBtn = page.locator('button.recipe-prep-clear-btn');
    await clearBtn.waitFor();
    await clearBtn.focus();
    await page.keyboard.press('Enter');
    await clearBtn.waitFor({ state: 'hidden' });
    const focusedFirst = await firstCheck.evaluate((el) => document.activeElement === el);
    assert.equal(focusedFirst, true, 'pressing Enter on Clear checked must restore focus to first .ingredient-check-btn');
    assert.equal(await firstCheck.getAttribute('aria-pressed'), 'false');

    // 2. VD-009: .ingredient-dependency-link exposes role="link", valid href, no title, and "open base recipe" in accessible name
    const vd009DomLinks = await page.locator('.ingredient-dependency-link').evaluateAll((nodes) =>
      nodes.map((node) => ({
        tagName: node.tagName,
        href: node.getAttribute('href'),
        title: node.getAttribute('title'),
        visibleText: Array.from(node.childNodes)
          .filter((n) => !(n instanceof HTMLElement && n.classList.contains('sr-only')))
          .map((n) => n.textContent)
          .join('')
          .trim(),
      })),
    );
    assert.equal(vd009DomLinks.length, 1);
    assert.equal(vd009DomLinks[0].tagName, 'A');
    assert.equal(vd009DomLinks[0].href, '#/recipe/VD-003');
    assert.equal(vd009DomLinks[0].title, null);

    const vd009AxLinks = await getDependencyLinksAx();
    assert.equal(vd009AxLinks.length, 1);
    assert.equal(vd009AxLinks[0].role, 'link');
    assert(vd009AxLinks[0].name.startsWith(vd009DomLinks[0].visibleText), `Expected "${vd009AxLinks[0].name}" to start with "${vd009DomLinks[0].visibleText}"`);
    assert.match(vd009AxLinks[0].name, /open base recipe/i);

    // 3. VD-044: Both base-recipe links expose role="link", valid #/recipe/... href, no title, and "open base recipe"
    await page.goto(base + '/#/recipe/VD-044');
    await page.locator('.ingredient-dependency-link').nth(1).waitFor();
    const vd044DomLinks = await page.locator('.ingredient-dependency-link').evaluateAll((nodes) =>
      nodes.map((node) => ({
        tagName: node.tagName,
        href: node.getAttribute('href'),
        title: node.getAttribute('title'),
        visibleText: Array.from(node.childNodes)
          .filter((n) => !(n instanceof HTMLElement && n.classList.contains('sr-only')))
          .map((n) => n.textContent)
          .join('')
          .trim(),
      })),
    );
    assert.equal(vd044DomLinks.length, 2);
    const vd044AxLinks = await getDependencyLinksAx();
    assert.equal(vd044AxLinks.length, 2);
    for (let i = 0; i < vd044DomLinks.length; i++) {
      assert.equal(vd044DomLinks[i].tagName, 'A');
      assert.match(vd044DomLinks[i].href ?? '', /^#\/recipe\/VD-\d+$/);
      assert.equal(vd044DomLinks[i].title, null);
      assert.equal(vd044AxLinks[i].role, 'link');
      assert(vd044AxLinks[i].name.startsWith(vd044DomLinks[i].visibleText), `Expected "${vd044AxLinks[i].name}" to start with "${vd044DomLinks[i].visibleText}"`);
      assert.match(vd044AxLinks[i].name, /open base recipe/i);
    }

    // 4. VD-036 in spirit-on-side split mode: Clear checked restores focus to first rendered .ingredient-check-btn in DOM order
    await page.goto(base + '/#/recipe/VD-036');
    await page.getByRole('button', { name: 'Zero-proof base + spirit on the side', exact: true }).click();
    await page.getByRole('heading', { name: 'Zero-proof pitcher base', exact: true }).waitFor();
    const firstSplitCheck = page.locator('.ingredient-check-btn').first();
    await firstSplitCheck.click();
    const splitClearBtn = page.locator('button.recipe-prep-clear-btn');
    await splitClearBtn.waitFor();
    await splitClearBtn.focus();
    await page.keyboard.press('Enter');
    await splitClearBtn.waitFor({ state: 'hidden' });
    const focusedFirstSplit = await firstSplitCheck.evaluate((el) => document.activeElement === el);
    assert.equal(focusedFirstSplit, true, 'Clear checked in spirit-on-side split mode must restore focus to first DOM .ingredient-check-btn');

    await page.close();
  }));

test('820x844 tablet SiteHeader drawer dismisses on Escape, Tab leave, and outside click without obscuring focus', { timeout: 60000 }, () =>
  withViteBrowser(async ({ browser, origin: base, isolate }) => {
    const page = await browser.newPage({
      viewport: { width: 820, height: viewportHeight },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(9000);
    await isolate(page, { apiError: 'Preview only' });

    const focused = (locator) => locator.evaluate((el) => document.activeElement === el);
    const containsFocus = (locator) => locator.evaluate((el) => el.contains(document.activeElement));

    await page.goto(`${base}/#/dinner`, { waitUntil: 'domcontentloaded' });
    await page.locator('h1:visible').first().waitFor();

    const toggle = page.getByRole('button', { name: 'Toggle navigation menu', exact: true });
    const drawer = page.locator('#primary-mobile-nav');
    const drawerButtons = drawer.locator('button:visible');

    // 1. Escape closes #primary-mobile-nav from the toggle button and keeps focus on the toggle
    await toggle.click();
    await drawer.waitFor({ state: 'visible' });
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    assert.equal(await focused(toggle), true);
    await page.keyboard.press('Escape');
    await drawer.waitFor({ state: 'hidden' });
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await focused(toggle), true, 'Escape from toggle button must keep focus on toggle button');

    // 2. Escape closes #primary-mobile-nav from inside the drawer and restores focus to the toggle
    await toggle.click();
    await drawer.waitFor({ state: 'visible' });
    await page.keyboard.press('Tab');
    assert.equal(await containsFocus(drawer), true, 'Tab from toggle must enter #primary-mobile-nav');
    await page.keyboard.press('Escape');
    await drawer.waitFor({ state: 'hidden' });
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await focused(toggle), true, 'Escape inside drawer must restore focus to toggle button');

    // 3. Tabbing through the drawer keeps it open, then Tab leave closes it cleanly without obscuring main focus
    await toggle.click();
    await drawer.waitFor({ state: 'visible' });
    const navCount = await drawerButtons.count();
    assert(navCount >= 6, `expected at least 6 visible drawer links at 820x844, found ${navCount}`);
    for (let i = 0; i < navCount; i++) {
      await page.keyboard.press('Tab');
      assert.equal(await containsFocus(drawer), true, `Tab step ${i + 1} must remain inside #primary-mobile-nav`);
      assert.equal(await drawer.isVisible(), true, `drawer must remain open on Tab step ${i + 1}`);
    }
    await page.keyboard.press('Tab');
    await drawer.waitFor({ state: 'hidden' });
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    const afterTabLeave = await page.evaluate(() => {
      const active = document.activeElement;
      if (!active || active === document.body || active === document.documentElement) {
        return { isBody: true, inHeader: false, obscured: true };
      }
      const rect = active.getBoundingClientRect();
      const cx = Math.min(window.innerWidth - 1, Math.max(0, rect.left + rect.width / 2));
      const cy = Math.min(window.innerHeight - 1, Math.max(0, rect.top + rect.height / 2));
      const topEl = document.elementFromPoint(cx, cy);
      return {
        isBody: false,
        inHeader: Boolean(active.closest('header.site-header')),
        inMain: Boolean(active.closest('main')),
        obscured: Boolean(topEl && topEl !== active && !active.contains(topEl)),
      };
    });
    assert.equal(afterTabLeave.isBody, false, 'Tab leave must land on the next focusable control');
    assert.equal(afterTabLeave.inHeader, false, 'Tab leave must not pull focus back to header toggle');
    assert.equal(afterTabLeave.inMain, true, 'Tab leave from drawer must advance focus into main content');
    assert.equal(afterTabLeave.obscured, false, 'focused control in main must not be obscured after Tab leave');

    // 4. Shift+Tab backward from the toggle button closes the drawer without stealing focus
    await toggle.click();
    await drawer.waitFor({ state: 'visible' });
    await page.keyboard.press('Shift+Tab');
    await drawer.waitFor({ state: 'hidden' });
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await focused(toggle), false, 'Shift+Tab leave must not pull focus back to toggle button');
    const prevFocusedInHeader = await page.evaluate(() => Boolean(document.activeElement?.closest('header.site-header')));
    assert.equal(prevFocusedInHeader, true, 'Shift+Tab from toggle must move to preceding header control');

    // 5. Clicking toggle closes without reopening, and clicking outside closes the drawer
    await toggle.click();
    await drawer.waitFor({ state: 'visible' });
    await toggle.click();
    await drawer.waitFor({ state: 'hidden' });
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');

    await toggle.click();
    await drawer.waitFor({ state: 'visible' });
    await page.locator('main h1').first().click({ force: true });
    await drawer.waitFor({ state: 'hidden' });
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');

    await page.close();
  }));
