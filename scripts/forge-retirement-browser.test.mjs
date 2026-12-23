import assert from 'node:assert/strict';
import test from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

test('retired cookware goes to recovery; kits, recipes, and saved records remain', { timeout: 90000 }, () =>
  withViteBrowser(async ({ browser, origin, isolate }) => {
    for (const [width, theme] of [[320, 'light'], [390, 'dark'], [1440, 'light']]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, serviceWorkers: 'block' });
      await page.addInitScript(theme => {
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme));
        localStorage.setItem('va-dunu-v2-cart', JSON.stringify([
          { id: 'legacy', productId: 'GEAR-DUTCHOVEN', name: 'Archived pot', category: 'Cookware', variantLabel: '', unitPriceUsd: 185, quantity: 1 },
        ]));
      }, theme);
      const effects = await isolate(page, { trackPathPrefixes: ['/api/preorders'] });
      for (const route of ['forge', 'FORGE-01', 'FORGE-06', 'FORGE-SUITE']) {
        await page.goto(origin + '/#/shop/' + route);
        await page.getByRole('navigation', { name: 'Page recovery' }).waitFor();
        assert.equal(await page.getByRole('button', { name: 'Bookmark this concept' }).count(), 0);
      }
      await page.goto(origin + '/#/shop');
      const tabs = page.getByRole('navigation', { name: 'Shop collections' });
      await tabs.waitFor();
      assert.deepEqual(await tabs.getByRole('link').allTextContents(), ['Meal kits', 'Bundles', 'Pantry Bases']);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.getByRole('button', { name: 'Open preview bag and fresh list (0 items)', exact: true }).click();
      const bag = page.getByRole('dialog', { name: 'Preview bag and fresh grocery list' });
      await bag.getByText(/Nothing saved yet/).waitFor();
      assert.equal(await bag.getByText('Archived pot').count(), 0);
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('va-dunu-v2-cart')).at(0).id), 'legacy');
      await page.goto(origin + '/#/recipe/VD-009');
      await page.getByRole('heading', { name: 'Party Jollof', exact: true }).waitFor();
      assert.equal(await page.getByText('Wide-Floor Jollof Dutch Oven').count(), 0);
      assert.deepEqual(effects, []);
      await page.close();
    }
  }));
