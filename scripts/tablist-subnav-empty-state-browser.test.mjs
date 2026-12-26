import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

const SCREENSHOT_DIR = process.env.VA_DUNU_PRIMITIVES_SCREENSHOT_DIR || '';

async function assertTablistKeyboard(page, tablist, expectedNames) {
  const tabs = tablist.getByRole('tab');
  assert.equal(await tabs.count(), expectedNames.length);

  for (let i = 0; i < expectedNames.length; i += 1) {
    assert.match(await tabs.nth(i).innerText(), expectedNames[i]);
  }

  // Initial state: first tab is active with tabIndex=0, others -1
  assert.equal(await tabs.nth(0).getAttribute('aria-selected'), 'true');
  assert.equal(await tabs.nth(0).getAttribute('tabindex'), '0');
  for (let i = 1; i < expectedNames.length; i += 1) {
    assert.equal(await tabs.nth(i).getAttribute('aria-selected'), 'false');
    assert.equal(await tabs.nth(i).getAttribute('tabindex'), '-1');
  }

  // Focus first tab and press ArrowRight -> moves selection & focus to second tab
  await tabs.nth(0).focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await tabs.nth(1).getAttribute('aria-selected'), 'true');
  assert.equal(await tabs.nth(1).getAttribute('tabindex'), '0');
  assert.equal(await tabs.nth(0).getAttribute('tabindex'), '-1');
  assert.equal(await tabs.nth(1).evaluate((el) => document.activeElement === el), true);

  // Press End -> moves to last tab
  const lastIdx = expectedNames.length - 1;
  await page.keyboard.press('End');
  assert.equal(await tabs.nth(lastIdx).getAttribute('aria-selected'), 'true');
  assert.equal(await tabs.nth(lastIdx).getAttribute('tabindex'), '0');
  assert.equal(await tabs.nth(lastIdx).evaluate((el) => document.activeElement === el), true);

  // Press ArrowRight from last -> wraps to first tab
  await page.keyboard.press('ArrowRight');
  assert.equal(await tabs.nth(0).getAttribute('aria-selected'), 'true');
  assert.equal(await tabs.nth(0).evaluate((el) => document.activeElement === el), true);

  // Press ArrowLeft from first -> wraps to last tab
  await page.keyboard.press('ArrowLeft');
  assert.equal(await tabs.nth(lastIdx).getAttribute('aria-selected'), 'true');
  assert.equal(await tabs.nth(lastIdx).evaluate((el) => document.activeElement === el), true);

  // Press Home -> returns to first tab
  await page.keyboard.press('Home');
  assert.equal(await tabs.nth(0).getAttribute('aria-selected'), 'true');
  assert.equal(await tabs.nth(0).getAttribute('tabindex'), '0');
  assert.equal(await tabs.nth(0).evaluate((el) => document.activeElement === el), true);
}

test('TabList keyboard navigation, SubNav semantics, and EmptyState recovery work across web views', { timeout: 90000 }, () =>
  withViteBrowser(async ({ browser, origin, isolate }) => {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 900 },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(9000);
    await isolate(page, { apiError: 'Preview only' });

    // 1. PantryView: TabList keyboard nav + EmptyState with suggestions and focus restore
    await page.goto(`${origin}/#/pantry`);
    const pantryTabs = page.getByRole('tablist', { name: 'Kitchen handbook sections' });
    await pantryTabs.waitFor();
    await assertTablistKeyboard(page, pantryTabs, [/^Ingredients$/, /^Techniques$/, /^Equipment$/]);

    const pantrySearch = page.locator('#pantry-search');
    await pantrySearch.fill('quinoa');
    const pantryEmptyHeading = page.getByRole('heading', { level: 2, name: 'No ingredients match' });
    await pantryEmptyHeading.waitFor();
    if (SCREENSHOT_DIR) {
      await pantryTabs.getByRole('tab', { name: 'Ingredients' }).focus();
      await page.screenshot({ path: `${SCREENSHOT_DIR}/pantry-empty-state.png` });
    }

    // Quick-try suggestion pill works
    await page.locator('.empty-state-suggestion', { hasText: 'Prekese' }).click();
    assert.equal(await pantrySearch.inputValue(), 'Prekese');

    // Clear search and filters restores focus to #pantry-search
    await pantrySearch.fill('quinoa');
    await pantryEmptyHeading.waitFor();
    await page.getByRole('button', { name: 'Clear search and filters' }).click();
    assert.equal(await pantrySearch.inputValue(), '');
    assert.equal(await pantrySearch.evaluate((el) => document.activeElement === el), true);

    // PantryTechniques EmptyState
    await pantryTabs.getByRole('tab', { name: 'Techniques' }).click();
    const techSearch = page.getByRole('searchbox', { name: 'Find a technique' });
    await techSearch.fill('no-such-technique');
    await page.getByRole('heading', { level: 2, name: 'No techniques match' }).waitFor();
    await page.getByRole('button', { name: 'Clear search and filters' }).click();
    assert.equal(await techSearch.evaluate((el) => document.activeElement === el), true);

    // 2. RecipeDetailView: TabList keyboard navigation
    await page.goto(`${origin}/#/recipe/VD-009`);
    const recipeTabs = page.getByRole('tablist', { name: 'Kitchen reference' });
    await recipeTabs.waitFor();
    await assertTablistKeyboard(page, recipeTabs, [/rescue/i, /storage/i, /\w+/]);

    // 3. KitchenDock: segmented TabList keyboard nav + compact EmptyState in both tabs
    await page.getByRole('button', { name: /preview bag/i }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Preview bag and Fresh list' });
    await dialog.waitFor();
    const dockTabs = dialog.getByRole('tablist', { name: 'Preview bag and Fresh list' });
    await assertTablistKeyboard(page, dockTabs, [/^Preview bag/, /^Fresh list/]);
    await dialog.getByRole('heading', { level: 3, name: 'Your preview bag is empty' }).waitFor();
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/kitchen-dock-empty-state.png` });
    }
    await dockTabs.getByRole('tab', { name: /^Fresh list/ }).click();
    await dialog.getByRole('heading', { level: 3, name: 'Your fresh list is empty' }).waitFor();
    await dialog.getByRole('button', { name: 'Close drawer' }).click();

    // 4. ShopView: SubNav <nav> with aria-current="page" and no .tab-strip class
    await page.goto(`${origin}/#/shop`);
    const shopNav = page.getByRole('navigation', { name: 'Shop collections' });
    await shopNav.waitFor();
    assert.equal(await shopNav.evaluate((el) => el.classList.contains('tab-strip')), false);
    assert.equal(await shopNav.evaluate((el) => el.classList.contains('sub-nav')), true);
    const mealKitsLink = shopNav.getByRole('link', { name: 'Meal kits', exact: true });
    const bundlesLink = shopNav.getByRole('link', { name: 'Bundles', exact: true });
    assert.equal(await mealKitsLink.getAttribute('aria-current'), 'page');
    assert.equal(await bundlesLink.getAttribute('aria-current'), null);
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/shop-subnav.png` });
    }
    await bundlesLink.click();
    assert.equal(await bundlesLink.getAttribute('aria-current'), 'page');
    assert.equal(await mealKitsLink.getAttribute('aria-current'), null);

    // 5. HomeView: EmptyState with h3 heading and #meal-search focus restore
    await page.goto(`${origin}/#/`);
    const mealSearch = page.locator('#meal-search');
    await mealSearch.waitFor();
    await mealSearch.fill('no-such-ghanaian-dish');
    await page.getByRole('heading', { level: 3, name: 'No recipes match' }).waitFor();
    await page.getByRole('button', { name: 'Clear search and filters' }).click();
    assert.equal(await mealSearch.inputValue(), '');
    assert.equal(await mealSearch.evaluate((el) => document.activeElement === el), true);

    await page.close();
  }));
