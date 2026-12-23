import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

const require = createRequire(import.meta.url);
const origin = 'http://127.0.0.1:4210';

test('Partners makes a clear, local-only host plan and a separate Chef Studio front door', { timeout: 90000 }, async () => {
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4210', '--strictPort'], { stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let i = 0; i < 40 && vite.exitCode === null; i++) {
      try { if ((await fetch(origin)).ok) { ready = true; break; } } catch { /* Preview is starting. */ }
      await delay(250);
    }
    assert(ready && vite.exitCode === null);
    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true });
    for (const [width, theme] of [[320, 'light'], [390, 'dark'], [1440, 'light']]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      page.setDefaultTimeout(9000);
      await page.addInitScript(({ theme, width }) => {
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme));
        if (width === 320) document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = '20px'; });
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
          writeText: async (value) => {
            if (width === 390) throw new Error('permission declined for this fixture');
            window.copiedPlanForTest = value;
          },
        } });
      }, { width, theme });
      const networkEffects = [];
      await page.route('**/*', route => {
        const req = route.request();
        const url = new URL(req.url());
        if (req.method() !== 'GET' || url.pathname.startsWith('/api/hosting/')) networkEffects.push(req.method() + ' ' + url.pathname);
        if (url.origin !== origin || req.method() !== 'GET') return route.abort();
        if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Local preview' } });
        return route.continue();
      });
      await page.goto(origin + '/#/partners');
      const front = page.getByRole('region', { name: 'Good food. Great company.' });
      await front.waitFor();
      assert.match(await front.innerText(), /Bookings aren’t open/);
      assert.equal(await page.getByRole('button', { name: /invited.*sign in/i }).count(), 0);
      const jump = front.getByRole('button', { name: 'Plan a gathering' });
      const box = await jump.boundingBox();
      assert(box && box.height >= 44 && box.y + box.height <= 844);
      const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
      assert(await noOverflow(), `Hosting overflow at ${width}px`);
      if (process.env.PARTNERS_CAPTURE_DIR && width !== 320) await front.screenshot({ path: `${process.env.PARTNERS_CAPTURE_DIR}/partners-front-${width}.png` });
      await jump.press('Enter');
      const planHeading = page.getByRole('heading', { name: 'Start with the gathering' });
      assert(await planHeading.evaluate(node => node === document.activeElement));
      const guests = page.getByRole('spinbutton', { name: 'Guests' });
      await guests.fill('');
      assert.equal(await guests.inputValue(), '');
      // Invalid guest input blocks copyPlan and View plan text without exposing stale counts
      await page.evaluate(() => { window.copiedPlanForTest = null; });
      await page.getByText('Guest count needed', { exact: true }).waitFor();
      await page.getByText('Fix the guest count to save, copy, or view plan text.', { exact: true }).waitFor();
      const copyBtn = page.getByRole('button', { name: 'Copy plan', exact: true });
      const saveBtn = page.getByRole('button', { name: 'Save on this device', exact: true });
      assert.equal(await copyBtn.getAttribute('aria-disabled'), 'true');
      assert.equal(await saveBtn.getAttribute('aria-disabled'), 'true');
      await copyBtn.click({ force: true });
      assert.equal(await page.evaluate(() => window.copiedPlanForTest), null);
      assert(await guests.evaluate(node => node === document.activeElement));
      await page.getByText(/Enter a number of guests from 1 to 500/).waitFor();
      await page.getByRole('button', { name: 'View plan text', exact: true }).click();
      await page.getByRole('textbox', { name: 'Gathering plan' }).waitFor({ state: 'hidden' });
      assert(await guests.evaluate(node => node === document.activeElement));
      await guests.fill('0');
      await copyBtn.click({ force: true });
      assert.equal(await page.evaluate(() => window.copiedPlanForTest), null);
      await page.getByText(/Enter between 1 and 500 guests/).waitFor();
      await guests.fill('18');
      await page.getByRole('combobox', { name: 'Region' }).selectOption('uk');
      await page.getByRole('combobox', { name: 'City' }).selectOption('London');
      await page.getByRole('combobox', { name: 'Region' }).selectOption('us');
      assert.equal(await page.getByRole('combobox', { name: 'City' }).inputValue(), '');
      await page.getByRole('combobox', { name: 'City' }).selectOption('Washington DC');
      const sample = page.getByRole('heading', { name: 'Potomac Gold Kitchen' });
      await sample.waitFor();
      const review = page.getByRole('heading', { name: 'Your gathering plan' });
      assert(await review.evaluate((node, sample) =>
        Boolean(node.compareDocumentPosition(sample) & Node.DOCUMENT_POSITION_FOLLOWING), await sample.elementHandle()));
      if (width < 961) assert((await review.boundingBox()).y < (await sample.boundingBox()).y, 'the usable plan comes before the example cooks');
      assert(await page.getByRole('button', { name: 'Save on this device' }).isVisible());
      await page.getByLabel('Date (optional)').fill('2027-02-13');
      await page.getByRole('checkbox', { name: 'Include plant-forward options' }).check();
      await page.getByText(/doesn’t change the example menu/).waitFor();
      const recipe = page.getByRole('link', { name: 'Party Jollof', exact: true });
      assert.equal(await recipe.getAttribute('href'), '#/recipe/VD-009');
      const [recipeTab] = await Promise.all([page.waitForEvent('popup'), recipe.click()]);
      await recipeTab.waitForURL('**/#/recipe/VD-009');
      await recipeTab.close();
      assert.equal(await guests.inputValue(), '18');
      assert.equal(await page.getByLabel('Date (optional)').inputValue(), '2027-02-13');
      const cookDay = page.getByText('Cooking day · One oven', { exact: true });
      assert.equal(await cookDay.count(), 0, 'assisted hosting should not see the DIY checklist');
      const missing = page.getByRole('region', { name: 'Ghana Tomato Stew Base' });
      assert.equal(await missing.count(), 0, 'chef-prepared preview must not suggest DIY sourcing');
      await page.getByRole('button', { name: /I’ll cook/ }).press('Enter');
      const mark = missing.getByRole('button', { name: 'Add sourcing note', exact: true });
      await mark.waitFor();
      assert.equal(await mark.getAttribute('aria-pressed'), 'false');
      assert.match(await missing.innerText(), /9 cups estimated for 18 guests/);
      await mark.press('Space');
      assert.equal(await mark.getAttribute('aria-pressed'), 'true');
      assert(await mark.evaluate(node => node === document.activeElement));
      assert.equal(await page.evaluate(() => localStorage.getItem('va-dunu-gathering-plan-v1')), null);
      const makeBase = missing.getByRole('link', { name: /Make the base/ });
      const [baseTab] = await Promise.all([page.waitForEvent('popup'), makeBase.click()]);
      await baseTab.waitForURL('**/#/recipe/VD-003');
      await baseTab.getByRole('heading', { name: 'Ghana Tomato Stew Base', exact: true, level: 1 }).waitFor();
      await baseTab.close();
      assert.equal(await mark.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.getByRole('heading', { name: /what a cook could offer/ }).count(), 0);
      await cookDay.press('Enter');
      const oven = page.getByRole('checkbox', { name: 'Rice passed its check and is out of the oven.' });
      const checklist = cookDay.locator('..');
      const ovenCue = checklist.getByRole('status');
      await ovenCue.getByText(/Oven reserved for Party Jollof/).waitFor();
      await checklist.getByText(/Offer Sobolo first/).waitFor();
      await checklist.getByText(/Set out the main spread when ready/).waitFor();
      const eventDate = page.getByLabel('Date (optional)');
      await eventDate.fill('2027-02-14');
      await cookDay.press('Enter');
      assert.equal(await oven.isChecked(), false, 'a change to the event date never releases the oven');
      await oven.press('Space');
      await ovenCue.getByText(/Oven free/).waitFor();
      await oven.press('Space');
      await ovenCue.getByText(/Oven reserved for Party Jollof/).waitFor();
      await eventDate.fill('2027-02-13');
      assert.equal(await oven.isVisible(), false);
      const menus = page.getByRole('region', { name: 'Set your table' });
      await menus.getByRole('button', { pressed: false }).first().click();
      assert.equal(await cookDay.count(), 0, 'other menus do not inherit the sample checklist');
      await menus.getByRole('button', { name: /^Casual Ghana Cookout/ }).click();
      await cookDay.waitFor();
      assert.equal(await mark.getAttribute('aria-pressed'), 'false', 'switching menus clears an incompatible mark');
      await guests.fill('12');
      await mark.press('Space');
      assert.match(await missing.innerText(), /6 cups estimated for 12 guests/);
      if (width === 390) {
        await page.getByRole('combobox', { name: 'Region' }).selectOption('uk');
        assert.match(await missing.innerText(), /1\.45 L estimated for 12 guests/);
        await page.getByRole('combobox', { name: 'Region' }).selectOption('us');
        await page.getByRole('combobox', { name: 'City' }).selectOption('Washington DC');
      }
      assert((await mark.boundingBox()).height >= 44);
      if (process.env.PARTNERS_CAPTURE_DIR && width === 390) await page.locator('.hosting-brief-card').screenshot({ path: `${process.env.PARTNERS_CAPTURE_DIR}/missing-piece-390.png` });
      await guests.fill('18');
      const show = page.getByRole('button', { name: 'View plan text' });
      const brief = page.getByRole('textbox', { name: 'Gathering plan' });
      await brief.waitFor({ state: 'hidden' });
      await page.getByRole('button', { name: 'Copy plan', exact: true }).press('Enter');
      if (width === 390) {
        await page.getByText('Automatic copy isn’t available. Copy the selected plan manually.', { exact: true }).waitFor();
        assert(await brief.evaluate(node => node === document.activeElement && node.selectionStart === 0 && node.selectionEnd === node.value.length));
      } else {
        await page.getByText('Gathering plan copied.', { exact: true }).waitFor();
        await brief.waitFor({ state: 'hidden' });
        await show.press('Enter');
        assert.equal(await page.evaluate(() => window.copiedPlanForTest), await brief.inputValue());
      }
      assert.match(await brief.inputValue(), /18 guests/);
      assert.match(await brief.inputValue(), /Still to source: Ghana Tomato Stew Base for Party Jollof \(recipe estimate: 9 cups for 18 guests\)\. Not ordered\./);
      await mark.press('Space');
      assert.doesNotMatch(await brief.inputValue(), /Still to source/);
      await mark.press('Space');
      assert.match(await brief.inputValue(), /not a booking/);
      assert.equal(await brief.getAttribute('readonly'), '');
      assert.match(await brief.inputValue(), /Washington DC/);
      assert.match(await brief.inputValue(), /2027-02-13/);
      assert.equal(await page.evaluate(() => localStorage.getItem('va-dunu-gathering-plan-v1')), null);
      await page.getByRole('button', { name: 'Save on this device', exact: true }).press('Enter');
      await page.getByText('Gathering plan saved on this device.', { exact: true }).waitFor();
      await guests.fill('23');
      assert.match(await missing.innerText(), /Check the recipe before sizing this batch/);
      assert.doesNotMatch(await brief.inputValue(), /recipe estimate:/);
      await mark.press('Space');
      await page.getByText(/Unsaved edits/).waitFor();
      await page.getByRole('button', { name: 'Restore saved version' }).click();
      assert.equal(await guests.inputValue(), '18');
      assert.equal(await mark.getAttribute('aria-pressed'), 'true');
      assert(await review.evaluate(node => node === document.activeElement));
      await page.getByText('Saved version restored.', { exact: true }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Plan saved', exact: true }).getAttribute('aria-disabled'), 'true');
      await guests.fill('21');
      await page.getByRole('button', { name: 'Save changes', exact: true }).press('Enter');
      await page.getByText('Gathering plan saved on this device.', { exact: true }).waitFor();
      assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('va-dunu-gathering-plan-v1'))).guests, 21);
      if (width === 390) {
        // Deny only this plan's writes and all network access while the loaded app is in use.
        await page.evaluate(() => {
          const original = Storage.prototype.setItem;
          Storage.prototype.setItem = function (key, value) {
            if (key === 'va-dunu-gathering-plan-v1') throw new DOMException('Fixture storage is full', 'QuotaExceededError');
            return original.call(this, key, value);
          };
        });
        await page.context().setOffline(true);
        await guests.fill('34');
        await page.getByRole('button', { name: 'Save changes', exact: true }).press('Enter');
        await page.getByText('This browser couldn’t save the plan. Copy the selected text to keep these changes.', { exact: true }).waitFor();
        assert.match(await brief.inputValue(), /34 guests/);
        assert(await brief.evaluate(node => node === document.activeElement && node.selectionStart === 0 && node.selectionEnd === node.value.length));
        assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('va-dunu-gathering-plan-v1'))).guests, 21);
        await page.evaluate(() => { window.location.hash = '#/home'; });
        await page.waitForURL('**/#/home');
        await page.goBack();
        await page.waitForURL('**/#/partners');
        await guests.waitFor();
        assert.equal(await guests.inputValue(), '21');
        await page.context().setOffline(false);
      }
      if (process.env.PARTNERS_CAPTURE_DIR && width !== 320) await page.locator('.hosting-brief-card').screenshot({ path: `${process.env.PARTNERS_CAPTURE_DIR}/gathering-plan-${width}.png` });
      await page.reload();
      assert.equal(await page.getByRole('spinbutton', { name: 'Guests' }).inputValue(), '21');
      await page.getByRole('button', { name: 'View plan text' }).press('Enter');
      assert.match(await brief.inputValue(), /Washington DC.*2027-02-13/s);
      assert.equal(await mark.getAttribute('aria-pressed'), 'true');
      assert.match(await brief.inputValue(), /Still to source: Ghana Tomato Stew Base for Party Jollof\. Not ordered\./);
      await cookDay.press('Enter');
      assert.equal(await oven.isChecked(), false, 'saved plan reopens without stale oven readiness');
      await cookDay.press('Enter');
      await page.getByRole('button', { name: 'Remove saved plan', exact: true }).press('Enter');
      await page.getByText('Saved plan removed. The open plan hasn’t changed.', { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => localStorage.getItem('va-dunu-gathering-plan-v1')), null);
      assert.equal(await page.getByRole('spinbutton', { name: 'Guests' }).inputValue(), '21');
      await page.getByRole('button', { name: 'Hide plan text' }).press('Enter');
      await brief.waitFor({ state: 'hidden' });
      await front.getByRole('link', { name: 'Explore Chef Studio' }).press('Enter');
      await page.waitForURL('**/#/partners/studio');
      await page.getByRole('heading', { name: 'Chef Studio', exact: true }).waitFor();
      assert.match(await page.locator('main').innerText(), /Professional access isn’t open to the public/);
      assert.equal(await page.getByRole('button', { name: /sign in/i }).count(), 0);
      assert(await noOverflow(), `Studio overflow at ${width}px`);
      assert.equal(await page.getByRole('navigation', { name: 'Chef Studio previews' }).count(), 0);
      assert.equal(await page.locator('main').getByRole('button', { name: /sign in|enrol|book|order|pay/i }).count(), 0);
      for (const title of [
        'Bookings & customers', 'Menus & production', 'Wholesale & equipment', 'Freshness & logistics', 'Kitchen access',
      ]) {
        await page.getByRole('heading', { name: title, exact: true }).waitFor();
      }
      for (const hash of ['bookings', 'wholesale', 'kits', 'kitchens', 'tiers']) {
        await page.goto(origin + '/#/partners/studio/' + hash);
        await page.getByRole('heading', { name: 'Chef Studio', exact: true }).waitFor();
        assert.equal(await page.getByRole('navigation', { name: 'Chef Studio previews' }).count(), 0);
        assert.equal(await page.getByRole('heading', { name: /preview$/i }).count(), 0);
      }
      for (const [id, kitchen] of [
        ['US-01', 'Potomac Gold Kitchen'], ['US-02', 'Peachtree Live-Fire Collective'], ['US-03', 'Hudson Volta Table'],
        ['UK-01', 'Thames Table Culinary Studio'], ['UK-02', 'Southbank Smoke & Palm'],
        ['AU-01', 'Harbour Hearth Ghanaian Kitchen'], ['AU-02', 'Yarra Ember & Spice'],
        ['CA-01', 'Northshore Volta Kitchen'], ['EU-01', 'Spree & Lagoon Table'], ['GH-01', 'Osu Coastal Fire Guild'],
      ]) {
        await page.goto(origin + '/#/partners/chef/PTN-' + id);
        const profile = page.getByRole('region', { name: kitchen, exact: true });
        await profile.getByText(/Example kitchen/).waitFor();
        await profile.waitFor();
        assert.match(await profile.innerText(), /Bookings aren’t open/);
        await profile.getByRole('link', { name: /Back to Hosting/ }).press('Enter');
        await page.waitForURL('**/#/partners');
        await front.waitFor();
      }
      assert.deepEqual(networkEffects, [], 'public previews must neither call Hosting nor write');
      await page.close();
    }
  } finally {
    await browser?.close();
    if (vite.exitCode === null) { vite.kill(); await once(vite, 'exit'); }
  }
});
