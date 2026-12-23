import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

test('Pantry returns to the same ingredient, filters, disclosure and link after reading a recipe', { timeout: 60000 }, () =>
  withViteBrowser(async ({ browser, origin: base, isolate }) => {
    for (const [width, theme] of [[320, 'light'], [390, 'dark'], [1440, 'light']]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, colorScheme: theme, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const writes = await isolate(page, { stubApi: false });
      await page.addInitScript(({ theme, width }) => {
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme));
        if (width === 320) document.addEventListener('DOMContentLoaded', () => {document.documentElement.style.fontSize = '20px';});
      }, { theme, width });
      await page.goto(base + '/#/pantry');
      const search = page.getByRole('searchbox',{name:'Search pantry ingredients'});
      const category = page.getByRole('combobox', { name: 'Filter ingredient category' });
      const dawadawaCategory = 'Spices & Aromatics';
      await search.fill('Afeti');
      await category.selectOption(dawadawaCategory);
      const entry = page.getByRole('article').filter({has:page.getByRole('heading',{name:'Dawadawa',exact:true})});
      await entry.locator('summary').press('Enter');
      const dish = entry.getByRole('link').first();
      const target = await dish.getAttribute('href');
      assert.equal(target, '#/recipe/VD-041', 'the ingredient links to the intended dish');
      await dish.press('Enter');
      await page.locator('.recipe-reading h1').waitFor();
      assert(page.url().endsWith(target));
      await page.goBack();
      await search.waitFor();
      assert.equal(await search.inputValue(), 'Afeti');
      assert.equal(await category.inputValue(), dawadawaCategory);
      assert(await entry.locator('details').evaluate(el => el.open));
      await dish.evaluate(el => {
        if (document.activeElement === el) return;
        return new Promise(resolve => el.addEventListener('focus', resolve, { once: true }));
      });
      assert(await dish.evaluate(el => document.activeElement === el));
      await search.fill('no-match-example');
      await page.getByRole('button', { name: 'Clear search and filters' }).press('Enter');
      assert.equal(await search.inputValue(), '');
      assert.equal(await category.inputValue(), 'All');
      await page.goto(base + '/#/recipe/VD-009');
      await page.goBack();
      await search.waitFor();
      assert.equal(await search.inputValue(), '', 'the consumed return does not revive old filters');
      assert.deepEqual(writes, []);
      await page.close();
    }
  }));
