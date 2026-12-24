import assert from 'node:assert/strict';
import test from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

const examples = [
  ['Party Jollof', 'VD-009', 'Build and taste the simmering stew base'],
  ['Waakye', 'VD-010', 'Rest, fluff, and set the Waakye table'],
  ['Corned Beef & Egg Stew', 'VD-043', 'Warm tomato stew base with crisp vegetables'],
];

test('Pantry tomato feature opens and focuses three exact scratch steps without writes', { timeout: 90000 }, () =>
  withViteBrowser(async ({ browser, origin, isolate }) => {
    for (const [width, colorScheme] of [[320, 'light'], [390, 'dark'], [1440, 'light']]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, colorScheme, reducedMotion: 'reduce', serviceWorkers: 'block' });
      await page.addInitScript(theme => localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme)), colorScheme);
      const writes = await isolate(page);
      await page.goto(origin + '/#/pantry');
      const feature = page.getByRole('region', { name: 'One base, three ways.' });
      await feature.waitFor();
      assert.equal(await feature.getByRole('listitem').count(), 3);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      for (const [label, id, title] of examples) {
        const link = feature.getByRole('link', { name: 'See the step in ' + label });
        await link.press('Enter');
        await page.waitForURL('**/#/recipe/' + id + '/tomato-base');
        await page.waitForFunction(t => {
          const heading = document.activeElement;
          if (heading?.id !== 'tomato-base-method-step' || !heading.textContent?.includes(t)) return false;
          const box = heading.getBoundingClientRect();
          return box.top >= 0 && box.bottom <= innerHeight;
        }, title);
        await page.getByRole('complementary', { name: 'Pantry note: tomato stew base' }).waitFor();
        assert.equal(await page.getByRole('heading', { name: 'Step-by-step method', exact: true }).count(), 1);
        await page.goBack();
        await feature.waitFor();
      }
      await page.goto(origin + '/#/kit/KIT-JOLLOF');
      await page.locator('.kit-edit-hero-allergens').getByText('Allergens: The proposed Black Shito contains fish and crustacean shellfish. Check actual labels and cross-contact information.', { exact: true }).waitFor();
      await page.getByRole('region', { name: 'What’s inside' }).waitFor();
      await page.getByRole('region', { name: 'Add fresh' }).waitFor();
      await page.getByRole('link', { name: 'See where the base goes in scratch Jollof' }).press('Enter');
      await page.waitForFunction(() => document.activeElement?.id === 'tomato-base-method-step');
      assert.deepEqual(writes, []);
      await page.close();
    }
  }));
