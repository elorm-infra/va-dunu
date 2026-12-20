import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const forbidden = /verified home.cook reviews|allergen.free|free shipping|verified ghanaian chefs|store.ready cart prepared|open checkout|reserve your (?:pot|serial)/i;

test('public pages explain preview limits and a recipe can produce a local grocery list without a write', { timeout: 140000 }, async () => {
  const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
  const origin = 'http://127.0.0.1:4186';
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4186', '--strictPort'], { stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 40 && vite.exitCode === null; attempt++) {
      try {
        if ((await fetch(origin)).ok) { ready = true; break; }
      } catch {}
      await delay(250);
    }
    assert(ready && vite.exitCode === null, 'Vite preview did not start');
    browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true });
    for (const width of [320, 390, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      page.setDefaultTimeout(8000);
      const writes = [];
      await page.route('**/*', async (route) => {
        const req = route.request();
        const url = new URL(req.url());
        if (!['GET', 'HEAD'].includes(req.method())) writes.push(req.method() + ' ' + url.pathname);
        if (url.origin !== origin) return route.abort();
        if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Public preview' } });
        return route.continue();
      });
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => {
          if (!window.allowCopyForTest) throw new Error('Denied for test');
          window.copiedGroceryForTest = text;
        } } });
      });
      await page.goto(origin);
      await page.getByRole('button', { name: 'Start cooking', exact: true }).waitFor();
      assert.doesNotMatch(await page.locator('body').innerText(), forbidden);
      await page.keyboard.press('Control+k');
      await page.getByText('Live lid verification is not open', { exact: true }).waitFor();
      assert.doesNotMatch(await page.locator('body').innerText(), forbidden);
      const palette = page.getByRole('dialog', { name: 'Va Dunu command palette' });
      await palette.getByRole('button', { name: /Preview the kit lid scanner/ }).click();
      const scanner = page.getByRole('dialog', { name: 'Lid verification isn’t open yet' });
      await scanner.waitFor();
      await palette.waitFor({ state: 'hidden' });
      await page.keyboard.press('Escape');
      await scanner.waitFor({ state: 'hidden' });
      await page.goto(origin + '/#/shop/pantry');
      await page.getByText('Black Shito', { exact: false }).first().waitFor();
      assert.doesNotMatch(await page.locator('body').innerText(), /lab.validated|sustainably harvested/i);
      await page.goto(origin);
      await page.getByRole('link', { name: /Preview help.*privacy/i }).click();
      await page.getByRole('heading', { name: 'Preview help and privacy' }).waitFor();
      await page.goto(origin + '/#/kit/KIT-JOLLOF');
      await page.getByRole('heading', { name: /Party Jollof/i }).first().waitFor();
      assert.doesNotMatch(await page.locator('body').innerText(), forbidden);
      await page.getByText(/concept ingredient list/i).waitFor();
      const bagDrawer = page.getByRole('dialog', { name: 'Preview bag and fresh grocery list' });
      const bagTrigger = page.getByRole('button', { name: /Open preview bag and fresh list/ });
      const saveKit = page.getByRole('button', { name: /^Save .+ to preview bag$/ });
      const spice = page.getByRole('combobox', { name: 'Spice level' });
      await spice.selectOption('Mild');
      await saveKit.click();
      await bagDrawer.getByText('Mild · Box preview', { exact: false }).waitFor();
      await bagDrawer.getByRole('button', { name: 'Close drawer' }).click();
      await spice.selectOption('Accra Fire');
      await saveKit.click();
      const spicy = bagDrawer.getByRole('listitem').filter({ hasText: 'Accra Fire · Box preview' });
      const mild = bagDrawer.getByRole('listitem').filter({ hasText: 'Mild · Box preview' });
      const down = spicy.getByRole('button', { name: /Decrease.*Accra Fire/ });
      const up = spicy.getByRole('button', { name: /Increase.*Accra Fire/ });
      const quantity = spicy.getByRole('status', { name: /Quantity.*Accra Fire/ });
      assert.equal(await down.getAttribute('aria-disabled'), 'true');
      await down.press('Enter');
      assert.equal(await quantity.innerText(), '1');
      await up.press('Space');
      assert.equal(await quantity.innerText(), '2');
      await down.press('Enter');
      assert.equal(await quantity.innerText(), '1');
      assert.equal(await mild.getByRole('status').innerText(), '1');
      assert((await up.boundingBox()).height >= 44);
      assert.doesNotMatch(await bagDrawer.innerText(), /place order|proceed to checkout/i);
      await page.reload();
      await bagTrigger.click();
      const bagTab = bagDrawer.getByRole('tab', { name: /^Preview bag/ });
      if (await bagTab.getAttribute('aria-selected') !== 'true') await bagTab.click();
      await spicy.getByRole('button', { name: /Remove.*Accra Fire/ }).press('Enter');
      await spicy.waitFor({ state: 'detached' });
      assert(await bagDrawer.evaluate(dialog => dialog.contains(document.activeElement)));
      await mild.getByRole('button', { name: /Remove.*Mild/ }).press('Enter');
      await bagDrawer.getByText(/Nothing saved yet/).waitFor();
      await page.keyboard.press('Escape');
      await bagDrawer.waitFor({ state: 'hidden' });
      await page.goto(origin + '/#/recipe/VD-009');
      await page.getByRole('button', { name: 'Plan store packs', exact: true }).first().click();
      const modal = page.getByRole('dialog', { name: 'Grocery shopping list' });
      await modal.waitFor();
      assert.doesNotMatch(await modal.innerText(), forbidden);
      const selected = modal.locator('.retail-pack-row').filter({ has: page.locator('input:checked') }).first();
      await selected.getByRole('button', { name: /^Increase/ }).click();
      const name = await selected.locator('.retail-pack-name').innerText();
      const badge = await selected.locator('.retail-pack-badge').innerText();
      await modal.getByRole('button', { name: 'Copy grocery list' }).click();
      const list = modal.getByRole('textbox', { name: 'Grocery list text' });
      await list.waitFor();
      assert(await list.evaluate(node => node === document.activeElement && node.selectionStart === 0 && node.selectionEnd === node.value.length));
      await modal.getByRole('status').filter({ hasText: 'Copy the selected list manually' }).waitFor();
      assert((await list.inputValue()).includes(name + ': ' + badge));
      await selected.getByRole('checkbox').uncheck();
      assert(!(await list.inputValue()).includes(name + ': ' + badge));
      assert.equal(await modal.getByText('Copy the selected list manually', { exact: false }).count(), 0);
      assert.match(await modal.getByRole('link', { name: /^Search on Instacart/ }).getAttribute('href'), /^https:\/\/www\.instacart\.com\//);
      await modal.getByRole('button', { name: 'Walmart Grocery', exact: true }).click();
      assert.match(await modal.getByRole('link', { name: /^Search on Walmart/ }).getAttribute('href'), /^https:\/\/www\.walmart\.com\//);
      if (width === 1440) {
        const drawer = page.getByRole('dialog', { name: 'Preview bag and fresh grocery list' });
        const openGrocery = (fromDrawer = false) => (fromDrawer ? drawer : page)
          .getByRole('button', { name: /^(?:Plan store packs|Build grocery list)$/ }).first().click();
        const closeGroceries = () => modal.getByRole('button', { name: 'Close grocery shopping list' }).click();
        const openFresh = async () => {
          await page.getByRole('button', { name: /Open preview bag and fresh list/ }).click();
          const fresh = page.getByRole('tab', { name: /^Fresh list/ });
          await fresh.waitFor();
          if (await fresh.getAttribute('aria-selected') !== 'true') await fresh.click();
        };
        const pack = async (pattern) => {
          const target = modal.locator('.retail-pack-row').filter({ has: page.getByText(pattern) }).first();
          await target.waitFor();
          const values = await target.locator('.retail-pack-badge, .retail-pack-need').allInnerTexts();
          assert.equal(values.length, 2);
          return values;
        };
        for (const [hash, savedButton, savedStatus, item] of [
          ['recipe/VD-009', 'Add to Fresh list', null, /basmati rice/i],
          ['kit/KIT-JOLLOF', 'Add to Fresh List', 'Saved to Fresh List', /plantains/i],
          ['dinner', 'Save to fresh list', 'Saved to list', /basmati rice/i],
        ]) {
          await page.goto(origin + '/#/' + hash);
          await page.evaluate(() => localStorage.removeItem('va-dunu-v2-market'));
          await page.reload();
          const save = page.getByRole('button', { name: savedButton, exact: true });
          await save.waitFor();
          await openGrocery();
          const expected = await pack(item);
          await closeGroceries();
          await save.click();
          if (savedStatus) {
            await page.getByRole('button', { name: savedStatus, exact: true }).waitFor();
          } else {
            const fresh = page.getByRole('tab', { name: /^Fresh list/ });
            await fresh.waitFor();
            assert.equal(await fresh.getAttribute('aria-selected'), 'true');
          }
          await page.reload();
          await openFresh();
          await openGrocery(true);
          assert.deepEqual(await pack(item), expected, `fresh list changed the ${hash} quantity`);
          await closeGroceries();
        }
        // Legacy data remains readable but is never turned into a guessed store pack.
        await page.evaluate(() => localStorage.setItem('va-dunu-v2-market', JSON.stringify([{
          id: 'legacy', name: 'Old produce mix', amountLabel: '3 onions + 2 tomatoes',
          marketSection: 'Produce', sourceLabel: 'Old list', checked: false,
        }])));
        await page.reload();
        await openFresh();
        await openGrocery(true);
        await modal.getByText('3 onions + 2 tomatoes', { exact: false }).first().waitFor();
        assert.equal(await modal.locator('.retail-pack-row').count(), 0);
        assert.equal(await modal.getByRole('link', { name: /^Search on/ }).count(), 0);
        await modal.getByText(/No retailer search is available for these items/).waitFor();
        await modal.getByRole('button', { name: 'Copy grocery list' }).click();
        assert.match(await list.inputValue(), /3 onions \+ 2 tomatoes/);
        await page.goto(origin + '/#/recipe/VD-009');
        await page.evaluate(() => localStorage.setItem('va-dunu-v2-hub', JSON.stringify('gh')));
        await page.reload();
        await openGrocery();
        await modal.getByRole('link', { name: /^Search on Hubtel/ }).waitFor();
        assert.equal(await modal.getByRole('button', { name: /Instacart|Walmart/ }).count(), 0);
        assert.match(await modal.getByRole('link', { name: /^Search on Hubtel/ }).getAttribute('href'), /^https:\/\/hubtel\.com\//);
        await page.evaluate(() => { window.allowCopyForTest = true; });
        await modal.getByRole('button', { name: 'Copy grocery list' }).click();
        await modal.getByRole('status').filter({ hasText: 'Grocery list copied.' }).waitFor();
        assert.match(await page.evaluate(() => window.copiedGroceryForTest), /Supermarket groceries/);
        assert.equal(await list.isVisible(), false, 'success does not open the manual-copy fallback');
      }
      assert.deepEqual(writes, [], 'Preview must never send a write');
      await page.close();
    }
  } finally {
    if (browser) await browser.close();
    if (vite.exitCode === null) { vite.kill('SIGTERM'); await once(vite, 'exit'); }
  }
});
