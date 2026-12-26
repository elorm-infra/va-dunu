import assert from 'node:assert/strict';
import test from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

test('Home leads with cooking and keeps the complete catalog reachable', { timeout: 90000 }, () =>
  withViteBrowser(async ({ browser, origin, isolate }) => {
    for (const [width, theme] of [[320, 'light'], [390, 'dark'], [1440, 'light']]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      page.setDefaultTimeout(9000);
      await page.addInitScript(({ theme, width }) => {
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme));
        if (width === 320) document.documentElement.style.fontSize = '20px';
      }, { width, theme });
      const networkEffects = await isolate(page, { trackPathPrefixes: ['/api/hosting/'] });
      await page.goto(origin);
      await page.getByRole('button', { name: 'Start cooking', exact: true }).waitFor();
      await page.getByRole('region', { name: 'Where the lagoon meets the table.' }).waitFor();
      const picks = page.getByRole('region', { name: 'Tonight’s picks' });
      const catalog = page.getByRole('region', { name: 'Browse the recipes' });
      const outro = page.getByRole('region', { name: 'Shop and hosting previews' });
      const before = await picks.evaluate((node) => Boolean(node.compareDocumentPosition(document.getElementById('cook-catalog')) & Node.DOCUMENT_POSITION_FOLLOWING));
      assert(before);
      assert(await catalog.evaluate((node) => Boolean(node.compareDocumentPosition(document.querySelector('.home-outro')) & Node.DOCUMENT_POSITION_FOLLOWING)));
      assert.equal(await picks.getByRole('article').count(), 4);
      const photos = await picks.locator('img').evaluateAll((elements) => elements.map((element) => element.getAttribute('src')));
      assert.equal(new Set(photos).size, 4);
      assert.equal(await catalog.getByRole('article').count(), 8);
      await catalog.getByRole('button', { name: 'Show 8 more recipes' }).press('Enter');
      assert.equal(await catalog.getByRole('article').count(), 16);
      assert(await catalog.getByRole('article').nth(7).getByRole('link').evaluate((node) => node === document.activeElement));
      const category = catalog.getByRole('combobox', { name: 'Category' });
      await category.selectOption('Rice & Beans');
      assert.match(await catalog.getByRole('article').first().innerText(), /Rice & Beans/);
      await category.selectOption('All');
      await catalog.getByText('More recipe filters', { exact: true }).press('Enter');
      await catalog.getByRole('combobox', { name: 'Filter by region' }).selectOption('central-fante');
      assert.equal(await catalog.getByRole('combobox', { name: 'Filter by region' }).inputValue(), 'central-fante');
      const search = catalog.getByRole('searchbox', { name: /Search Ghanaian meals/ });
      await search.fill('no-matching-dish-here');
      await catalog.getByRole('heading', { name: 'No recipes match' }).waitFor();
      await catalog.getByRole('button', { name: 'Clear search and filters' }).press('Enter');
      assert(await search.evaluate((node) => node === document.activeElement));
      assert.equal(await catalog.getByRole('article').count(), 8);
      await catalog.getByRole('button', { name: 'Cook with what you have' }).press('Enter');
      const matcher = catalog.getByRole('region', { name: 'What is in your kitchen right now?' });
      const rice = matcher.getByRole('button', { name: 'Rice', exact: true });
      const plants = matcher.getByRole('button', { name: 'Ripe Plantains', exact: true });
      const empty = matcher.getByText('Choose an ingredient to see recipe ideas.', { exact: true });
      await empty.waitFor();
      assert.equal(await matcher.locator('[aria-pressed="true"]').count(), 0);
      assert.equal(await matcher.getByRole('article').count(), 0);
      await plants.press('Enter');
      assert.equal(await plants.getAttribute('aria-pressed'), 'true');
      assert((await plants.boundingBox()).height >= 44);
      await matcher.getByRole('status').getByText(/Showing 4 of \d+ recipe ideas/i).waitFor();
      assert.equal(await matcher.getByRole('article').count(), 4);
      assert.match(await matcher.getByRole('article').first().innerText(), /Uses Ripe Plantains · \d+ other ingredients?/i);
      const showMorePantry = matcher.getByRole('button', { name: /Show \d+ more recipe ideas?/i });
      assert((await showMorePantry.boundingBox()).height >= 44);
      await showMorePantry.press('Enter');
      assert((await matcher.getByRole('article').count()) > 4);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      await matcher.getByRole('button', { name: 'Clear selection' }).press('Enter');
      await empty.waitFor();
      assert(await rice.evaluate(node => node === document.activeElement));
      await rice.press('Enter');
      const result = matcher.getByRole('article').first().getByRole('link');
      const recipe = await result.getAttribute('href');
      const recipeTitle = await result.innerText();
      await result.press('Enter');
      await page.waitForURL(url => url.hash === recipe);
      await page.getByRole('heading', { name: recipeTitle, exact: true }).first().waitFor();
      await page.goBack();
      await search.waitFor();
      if (process.env.HOME_CAPTURE_DIR && width !== 320) await picks.screenshot({ path: `${process.env.HOME_CAPTURE_DIR}/home-picks-${width}.png` });
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      await search.fill('Fetri Detsi');
      await catalog.getByRole('link', { name: /Fetri Detsi/ }).first().press('Enter');
      await page.waitForURL((url) => url.hash === '#/recipe/VD-026');
      await page.goBack();
      await outro.getByRole('link', { name: 'Explore Shop' }).waitFor();
      assert.deepEqual(networkEffects, []);
      await page.close();
    }
  }));

test('Home catalog surfaces active filter chips, secondary count badge, toolbar clear, and preserves state across recipe navigation', { timeout: 90000 }, () =>
  withViteBrowser(async ({ browser, origin, isolate }) => {
    for (const [width, theme] of [[390, 'dark'], [1440, 'light']]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      page.setDefaultTimeout(9000);
      await page.addInitScript(({ theme }) => {
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme));
      }, { theme });
      await isolate(page, { trackPathPrefixes: ['/api/hosting/'] });
      await page.goto(origin);

      const catalog = page.getByRole('region', { name: 'Browse the recipes' });
      const search = catalog.getByRole('searchbox', { name: /Search Ghanaian meals/ });
      const category = catalog.getByRole('combobox', { name: 'Category' });
      await search.waitFor();

      // Default state: no active chips, no Clear filters button, no secondary badge
      assert.equal(await catalog.getByRole('list', { name: 'Active filters' }).count(), 0);
      assert.equal(await catalog.getByRole('button', { name: 'Clear filters', exact: true }).count(), 0);
      assert.equal(await catalog.locator('.home-catalog-filter-badge').count(), 0);

      // Select Category + two secondary filters, then collapse disclosure drawer
      await category.selectOption('Soups & Stews');
      const detailsSummary = catalog.locator('.home-catalog-details > summary');
      await detailsSummary.click();
      await catalog.getByRole('combobox', { name: 'Filter by region' }).selectOption('volta-ewe');
      await catalog.getByRole('combobox', { name: 'Filter by heat level' }).selectOption('Medium-Hot');
      await detailsSummary.click();

      // Secondary count badge stays visible when collapsed
      assert.equal(await catalog.locator('.home-catalog-details').evaluate((el) => el.open), false);
      assert.equal(await catalog.locator('.home-catalog-filter-badge').innerText(), '2 active');

      // Active chips and Clear filters button render with >=44px tap targets
      const chipsList = catalog.getByRole('list', { name: 'Active filters' });
      await chipsList.waitFor();
      const categoryChip = chipsList.getByRole('button', { name: 'Remove Category: Soups & Stews filter' });
      const regionChip = chipsList.getByRole('button', { name: 'Remove Region: Volta & Ewe filter' });
      const heatChip = chipsList.getByRole('button', { name: 'Remove Heat: Medium-hot filter' });
      assert.equal(await chipsList.getByRole('button').count(), 3);
      for (const chip of [categoryChip, regionChip, heatChip]) {
        assert((await chip.boundingBox()).height >= 44);
      }
      const clearBtn = catalog.getByRole('button', { name: 'Clear filters', exact: true });
      await clearBtn.waitFor();
      assert((await clearBtn.boundingBox()).height >= 44);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));

      // Removing one chip clears only that filter and moves focus to an adjacent chip
      await regionChip.press('Enter');
      assert.equal(await catalog.locator('.home-catalog-filter-badge').innerText(), '1 active');
      assert.equal(await chipsList.getByRole('button').count(), 2);
      assert(await heatChip.evaluate((node) => node === document.activeElement));

      // Clicking Clear filters resets all filters and restores focus to #meal-search
      await clearBtn.click();
      assert.equal(await catalog.getByRole('list', { name: 'Active filters' }).count(), 0);
      assert.equal(await catalog.getByRole('button', { name: 'Clear filters', exact: true }).count(), 0);
      assert.equal(await catalog.locator('.home-catalog-filter-badge').count(), 0);
      assert(await search.evaluate((node) => node === document.activeElement));

      // Removing the last single chip also restores focus to #meal-search
      await search.fill('soup');
      const queryChip = catalog.getByRole('button', { name: 'Remove Search: soup filter' });
      await queryChip.press('Enter');
      assert.equal(await search.inputValue(), '');
      assert(await search.evaluate((node) => node === document.activeElement));

      // Preserve search, filters, pagination, and Fridge Matcher state across recipe detail Back navigation
      await search.fill('a');
      await catalog.getByRole('button', { name: /Show \d+ more recipes/ }).click();
      const expandedCount = await catalog.locator('.home-recipe-index article').count();
      assert(expandedCount > 8);
      await catalog.getByRole('button', { name: 'Cook with what you have' }).click();
      const matcher = catalog.getByRole('region', { name: 'What is in your kitchen right now?' });
      await matcher.getByRole('button', { name: 'Rice', exact: true }).click();
      assert.equal(await matcher.getByRole('button', { name: 'Rice', exact: true }).getAttribute('aria-pressed'), 'true');

      const firstRecipeLink = catalog.locator('.home-recipe-index a.home-recipe-link').first();
      await firstRecipeLink.click();
      await page.waitForURL((url) => url.hash.startsWith('#/recipe/'));
      const backBtn = page.getByRole('button', { name: /Back to recipes/i });
      await backBtn.waitFor();
      await backBtn.click();
      await page.waitForURL((url) => url.hash === '' || url.hash === '#/home');

      assert.equal(await search.inputValue(), 'a');
      assert.equal(await catalog.locator('.home-recipe-index article').count(), expandedCount);
      assert(await catalog.getByRole('list', { name: 'Active filters' }).isVisible());
      const restoredMatcher = catalog.getByRole('region', { name: 'What is in your kitchen right now?' });
      await restoredMatcher.waitFor();
      assert.equal(await restoredMatcher.getByRole('button', { name: 'Rice', exact: true }).getAttribute('aria-pressed'), 'true');

      await page.close();
    }
  }));
