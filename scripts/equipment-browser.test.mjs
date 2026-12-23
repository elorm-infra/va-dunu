import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

test('Equipment retains the affiliate tool guide without the retired cookware', { timeout: 90000 }, () =>
  withViteBrowser(async ({ browser, origin, isolate }) => {
    for (const [width, theme] of [[320, 'light'], [390, 'dark'], [1440, 'light']]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      await page.addInitScript(({ theme, width }) => {
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme));
        if (width === 320) document.documentElement.style.fontSize = '20px';
      }, { width, theme });
      const writes = await isolate(page, { stubApi: false });
      await page.goto(origin + '/#/pantry');
      await page.getByRole('button', { name: 'Equipment', exact: true }).click();
      await page.getByRole('heading', { name: 'Tools that earn their place.' }).waitFor();
      const retail = page.getByRole('region', { name: 'The kitchen edit' });
      const concepts = page.getByRole('region', { name: 'Va Dunu Forge' });
      assert.equal(await retail.getByRole('article').count(), 6);
      assert.equal(await concepts.count(), 0);
      assert.doesNotMatch(await retail.innerText(), /\$\d|refund|gross margin|recommended partner/i);
      assert.equal(await retail.getByRole('link').count(), 6);
      if (width === 390) {
        await page.evaluate(() => window.scrollTo(0, 0));
        const firstLink = await retail.getByRole('link').first().boundingBox();
        assert(firstLink && firstLink.y + firstLink.height <= 844, 'first retailer link fits in the phone viewport');
      }
      for (const link of await retail.getByRole('link').all()) {
        assert.match(await link.innerText(), /Paid link/);
        assert.match(await link.getAttribute('rel'), /sponsored/);
        assert.equal(await link.getAttribute('target'), '_blank');
        assert((await link.boundingBox()).height >= 44);
      }
      const byTask = retail.getByRole('button', { name: 'Live fire' });
      await byTask.press('Enter');
      assert.equal(await byTask.getAttribute('aria-pressed'), 'true');
      assert.equal(await retail.getByRole('status').innerText(), '2 tools');
      assert.equal(await retail.getByRole('article').count(), 2);
      const direct = retail.getByRole('link', { name: /View at ThermoWorks for ThermoWorks Thermapen ONE/ });
      assert.equal(new URL(await direct.getAttribute('href')).hostname, 'www.thermoworks.com');
      await retail.getByText('Another place to look for ThermoWorks Thermapen ONE').press('Enter');
      const liveFireSecondary = retail.locator('details.gear-alternatives').getByRole('link', { name: /Search Amazon for ThermoWorks Thermapen ONE/ });
      assert.equal(await liveFireSecondary.count(), 1);
      assert.equal(new URL(await liveFireSecondary.getAttribute('href')).pathname, '/s');
      assert.match(await liveFireSecondary.innerText(), /Paid link/);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      await retail.getByRole('button', { name: 'All tools' }).click();
      await retail.getByText('Another place to look for Vitamix 5200').press('Enter');
      assert.equal(await retail.locator('details.gear-alternatives[open]').count(), 2);
      for (const [title, expectedName] of [
        ['Vitamix 5200', /Search Williams Sonoma for Vitamix 5200/],
        ['ThermoWorks Thermapen ONE', /Search Amazon for ThermoWorks Thermapen ONE/],
      ]) {
        const card = retail.getByRole('article').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
        const secondaryLinks = card.locator('details.gear-alternatives').getByRole('link');
        assert.equal(await secondaryLinks.count(), 1);
        const namedSecondary = card.locator('details.gear-alternatives').getByRole('link', { name: expectedName });
        assert.equal(await namedSecondary.count(), 1);
        assert.match(await namedSecondary.innerText(), /Paid link/);
      }
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      if (process.env.GEAR_SCREENSHOT_DIR && width !== 320) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: `${process.env.GEAR_SCREENSHOT_DIR}/equipment-${width}.png` });
      }
      assert.deepEqual(writes, []);
      await page.close();
    }
  }));
