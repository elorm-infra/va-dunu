import assert from 'node:assert/strict';
import test from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

const CAPTURE_DIR = process.env.TOAST_CAPTURE_DIR || '';

test('Unified action toast stays non-blocking, replaces rapidly, and clears catalog filters across views', { timeout: 90000 }, () =>
  withViteBrowser(async ({ browser, origin, isolate }) => {
    for (const [width, height, label] of [
      [1280, 800, 'desktop'],
      [390, 844, 'mobile'],
    ]) {
      const page = await browser.newPage({
        viewport: { width, height },
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      });
      page.setDefaultTimeout(9000);
      const writes = await isolate(page);

      // 1. RecipeDetailView: Add to Fresh list stays on page, announces via LiveStatusRegion, and shows toast
      await page.goto(origin + '/#/recipe/VD-009');
      await page.getByRole('heading', { name: 'Party Jollof', exact: true }).first().waitFor();
      const addFresh = page.getByRole('button', { name: 'Add to Fresh list', exact: true });
      await addFresh.click();

      const bagDialog = page.getByRole('dialog', { name: 'Preview bag and fresh grocery list' });
      assert.equal(await bagDialog.count(), 0, `Add to Fresh list must not open KitchenDock (${label})`);

      const toast = page.locator('[data-action-toast="true"]');
      await toast.waitFor();
      assert.equal(await toast.count(), 1, 'Only one toast is rendered');
      const viewFreshBtn = toast.getByRole('button', { name: 'View Fresh list', exact: true });
      const dismissBtn = toast.getByRole('button', { name: 'Dismiss notification', exact: true });
      await viewFreshBtn.waitFor();
      await dismissBtn.waitFor();

      const viewFreshBox = await viewFreshBtn.boundingBox();
      const dismissBox = await dismissBtn.boundingBox();
      assert(viewFreshBox && viewFreshBox.height >= 44, `View Fresh list button >= 44px (${label})`);
      assert(dismissBox && dismissBox.height >= 44 && dismissBox.width >= 44, `Dismiss button >= 44px (${label})`);

      // Verify LiveStatusRegion received the announcement
      await page.waitForFunction(() =>
        /Added \d+ items? to Fresh list\./.test(
          document.querySelector('[data-live-status="polite"]')?.textContent ?? ''
        )
      );

      // Capture screenshot of Party Jollof with floating toast
      if (CAPTURE_DIR) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: `${CAPTURE_DIR}/party-jollof-toast-${label}.png` });
      }

      // On mobile, verify toast floats above MobileBottomDock
      if (width === 390) {
        const toastBox = await toast.boundingBox();
        const dockBox = await page.locator('.mobile-bottom-dock').boundingBox();
        assert(toastBox && dockBox, 'Toast and mobile dock have bounding boxes');
        assert(
          toastBox.y + toastBox.height <= dockBox.y + 1,
          `Mobile toast (${toastBox.y + toastBox.height}) must float above mobile dock (${dockBox.y})`
        );
      }

      // Clicking View Fresh list opens KitchenDock on market tab and dismisses toast
      await viewFreshBtn.click();
      await bagDialog.waitFor();
      assert.equal(await toast.count(), 0, 'Clicking toast action dismisses toast');
      const freshTab = bagDialog.getByRole('tab', { name: /^Fresh list/ });
      assert.equal(await freshTab.getAttribute('aria-selected'), 'true');
      await page.keyboard.press('Escape');
      await bagDialog.waitFor({ state: 'hidden' });

      // 2. KitDetailView: rapid consecutive saves replace toast instead of stacking
      await page.goto(origin + '/#/kit/KIT-JOLLOF');
      const saveBoxBtn = page.getByRole('button', { name: /Save .* to preview bag/ });
      const addKitFreshBtn = page.getByRole('button', { name: 'Add to Fresh List', exact: true });
      await saveBoxBtn.click();
      await toast.getByRole('button', { name: 'View preview bag', exact: true }).waitFor();
      assert.equal(await toast.count(), 1);
      await addKitFreshBtn.click();
      await toast.getByRole('button', { name: 'View Fresh list', exact: true }).waitFor();
      assert.equal(await toast.count(), 1, 'Rapid consecutive save replaces toast without stacking');
      await toast.getByRole('button', { name: 'Dismiss notification', exact: true }).click();
      assert.equal(await toast.count(), 0, 'Dismiss button closes toast');

      // 3. ShopView: Plant-based filter persists across KitDetailView Back navigation & Clear filters resets it
      await page.goto(origin + '/#/shop');
      const shop = page.getByRole('region', { name: 'Ghanaian meal kit previews' });
      const plantBtn = shop.getByRole('button', { name: 'Plant-based', exact: true });
      await plantBtn.click();
      assert.equal(await plantBtn.getAttribute('aria-pressed'), 'true');
      await shop.getByRole('button', { name: 'Clear filters', exact: true }).waitFor();
      const firstKitLink = shop.getByRole('article').first().getByRole('link');
      await firstKitLink.click();
      await page.waitForURL(/#\/kit\//);
      await page.getByRole('button', { name: 'Back to Meal Kits' }).click();
      await page.waitForURL(/#\/shop(?:\/kits)?$/);
      assert.equal(
        await shop.getByRole('button', { name: 'Plant-based', exact: true }).getAttribute('aria-pressed'),
        'true',
        'Back from KitDetailView preserves Plant-based filter'
      );
      await shop.getByRole('button', { name: 'Clear filters', exact: true }).click();
      assert.equal(
        await shop.getByRole('button', { name: 'All kits', exact: true }).getAttribute('aria-pressed'),
        'true'
      );
      assert.equal(await shop.getByRole('button', { name: 'Clear filters', exact: true }).count(), 0);

      // 4. PantryView: Clear filters appears on populated filtered results AND empty state
      await page.goto(origin + '/#/pantry');
      const pantrySearch = page.locator('#pantry-search');
      await pantrySearch.waitFor();
      assert.equal(await page.getByRole('button', { name: 'Clear filters', exact: true }).count(), 0);
      await pantrySearch.fill('Prekese');
      const pantryClear = page.getByRole('button', { name: 'Clear filters', exact: true });
      await pantryClear.waitFor();
      await pantryClear.click();
      assert.equal(await pantrySearch.inputValue(), '');
      assert.equal(await pantrySearch.evaluate((el) => document.activeElement === el), true);
      assert.equal(await pantryClear.count(), 0);

      // 5. AtlasView glossary: Clear filters on populated results AND Clear search and filters on zero results
      await page.goto(origin + '/#/atlas');
      const glossarySearch = page.locator('#glossary-search');
      await glossarySearch.waitFor();
      await glossarySearch.fill('shito');
      const glossaryClear = page.getByRole('button', { name: 'Clear filters', exact: true });
      await glossaryClear.waitFor();
      await glossaryClear.click();
      assert.equal(await glossarySearch.inputValue(), '');
      assert.equal(await glossarySearch.evaluate((el) => document.activeElement === el), true);

      await glossarySearch.fill('zzzz-no-such-term');
      const glossaryEmptyClear = page.getByRole('button', { name: 'Clear search and filters', exact: true });
      await glossaryEmptyClear.waitFor();
      if (CAPTURE_DIR && label === 'desktop') {
        await glossarySearch.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${CAPTURE_DIR}/atlas-glossary-empty-${label}.png` });
      }
      await glossaryEmptyClear.click();
      assert.equal(await glossarySearch.inputValue(), '');
      assert.equal(
        await glossarySearch.evaluate((el) => document.activeElement === el),
        true,
        'Atlas glossary empty reset focuses #glossary-search'
      );

      assert.deepEqual(writes, []);
      await page.close();
    }
  })
);
