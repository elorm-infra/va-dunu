import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

test('Bundle starts empty and saves exactly three preview boxes without any commerce write', { timeout: 90000 }, () =>
  withViteBrowser(async ({ browser, origin, isolate }) => {
    for (const [width, theme] of [[320, 'light'], [390, 'dark'], [1440, 'light']]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      page.setDefaultTimeout(7000);
      await page.addInitScript(({ width, theme }) => {
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme));
        if (width === 320) document.documentElement.style.fontSize = '20px';
      }, { width, theme });
      const writes = await isolate(page, { stubApi: false });
      await page.goto(origin + '/#/shop/bundle');
      const bundle = page.getByRole('region', { name: 'Build a three-box feast.' });
      const review = bundle.getByRole('region', { name: 'Your bundle' });
      const chooser = bundle.getByRole('region', { name: 'Choose your boxes' });
      const count = review.getByRole('status');
      assert.match(await count.innerText(), /^0 of 3/);
      assert.equal(await review.getByText('Example total').count(), 0);
      const save = review.getByRole('button', { name: 'Save bundle to preview bag' });
      assert.equal(await save.getAttribute('aria-disabled'), 'true');
      await save.press('Enter');
      assert.equal(await page.getByRole('dialog', { name: 'Preview bag and fresh grocery list' }).count(), 0);
      const addJollof = chooser.getByRole('button', { name: /^Add box of Party Jollof/ });
      const addWaakye = chooser.getByRole('button', { name: /^Add box of Complete Waakye/ });
      await addJollof.press('Enter');
      await addJollof.press('Space');
      assert.match(await count.innerText(), /^2 of 3/);
      assert.equal(await save.getAttribute('aria-disabled'), 'true');
      assert(await review.getByText('Example subtotal').isVisible());
      const removeJollof = chooser.getByRole('button', { name: /Remove 1 Party Jollof/ });
      await removeJollof.focus();
      await removeJollof.press('Enter');
      assert.match(await count.innerText(), /^1 of 3/);
      assert.equal(
        await page.evaluate(() => document.activeElement?.getAttribute('aria-label')),
        'Remove 1 Party Jollof Box Kit from bundle'
      );
      await removeJollof.press('Enter');
      assert.match(await count.innerText(), /^0 of 3/);
      assert.equal(await removeJollof.count(), 0);
      assert.equal(
        await page.evaluate(() => document.activeElement?.textContent?.trim()),
        'Add box of Party Jollof Box Kit'
      );
      await addJollof.press('Enter');
      await addJollof.press('Space');
      await addWaakye.press('Enter');
      assert.match(await count.innerText(), /^3 of 3 boxes selected · Ready to save$/);
      const swapNotice = chooser.getByRole('status');
      assert.match(await swapNotice.innerText(), /3 of 3 boxes selected\. Remove a box to swap in another kit\./);
      assert.equal(await addJollof.getAttribute('aria-disabled'), 'true');
      await addJollof.press('Enter');
      assert.match(await count.innerText(), /^3 of 3/);
      assert.match(await swapNotice.textContent(), /Remove a box to swap in another kit/);
      await review.getByRole('button', { name: /Remove Party Jollof.*box 2/ }).press('Enter');
      assert.match(await count.innerText(), /^2 of 3/);
      await addJollof.press('Enter');
      await review.getByRole('combobox', { name: 'Box size' }).selectOption('gathering');
      await review.getByRole('combobox', { name: 'Spice level' }).selectOption({ label: 'Mild' });
      assert.match(await review.innerText(), /Feeds 24–30/);
      assert(await review.getByText('Example total').isVisible());
      assert.match(await review.innerText(), /Save 15%/);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      assert.equal(await save.getAttribute('aria-disabled'), 'false');
      await save.focus();
      await save.press('Enter');
      const bag = page.getByRole('dialog', { name: 'Preview bag and fresh grocery list' });
      await bag.waitFor();
      assert.match(await bag.innerText(), /3-Box Ghana Feast Bundle Preview/i);
      await page.waitForFunction(() =>
        Array.from(document.querySelectorAll('[data-live-status="polite"]'))
          .filter((node) => !node.closest('dialog'))
          .some((node) => /Bundle saved to preview bag\./i.test(node.textContent ?? ''))
      );
      const outerPoliteText = await page.evaluate(
        () =>
          Array.from(document.querySelectorAll('[data-live-status="polite"]'))
            .find((node) => !node.closest('dialog'))
            ?.textContent ?? ''
      );
      assert.match(outerPoliteText, /Bundle saved to preview bag\./i);
      assert.match(await count.innerText(), /3 of 3 boxes selected · Saved to preview bag/);
      const savedButton = review.getByRole('button', { name: 'Saved to preview bag' });
      assert.equal(await savedButton.getAttribute('aria-disabled'), 'true');
      await page.waitForFunction(() => JSON.parse(localStorage.getItem('va-dunu-v2-cart') ?? '[]').length === 1);
      const [stored] = await page.evaluate(() => JSON.parse(localStorage.getItem('va-dunu-v2-cart')));
      assert.match(stored.variantLabel, /Gathering Boxes.*Mild/i);
      assert.equal(stored.productId, 'BUNDLE-3BOX-gathering-KIT-JOLLOF-KIT-WAAKYE-KIT-JOLLOF');
      assert.equal(stored.unitPriceUsd, 131);
      assert.equal(stored.quantity, 1);
      await page.keyboard.press('Escape');
      await bag.waitFor({ state: 'hidden' });
      await page.waitForFunction(() => document.activeElement?.classList.contains('bundle-edit-save'));
      assert.equal(
        await page.evaluate(() => document.activeElement?.textContent?.trim()),
        'Saved to preview bag'
      );
      await savedButton.press('Enter');
      assert.equal(await bag.count(), 0);
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('va-dunu-v2-cart') ?? '[]').length), 1);
      assert.doesNotMatch(await bundle.innerText(), /free shipping|pay now|open checkout/i);
      assert.deepEqual(writes, []);
      await page.close();
    }
  }));
