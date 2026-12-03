// Run the built PWA on loopback with the caller's local Playwright + Chromium.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';

test('Forge gives one locally saveable pot concept and keeps old web shop links readable', { timeout: 45000 }, async () => {
  const origin = new URL(process.env.VA_DUNU_FORGE_TEST_ORIGIN || 'http://127.0.0.1:4191/');
  assert.equal(origin.protocol, 'http:');
  assert.equal(origin.hostname, '127.0.0.1');
  const { chromium } = createRequire(import.meta.url)(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
  const browser = await chromium.launch({
    executablePath: process.env.VA_DUNU_CHROMIUM,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const screenshots = process.env.VA_DUNU_FORGE_SCREENSHOTS;
  const blockedWrites = [];
  const main = (page) => page.locator('#va-dunu-forge');
  const save = (page) => main(page).getByRole('button', { name: 'Save first batch on this device' });
  const heading = (page) => main(page).getByRole('heading', { name: 'A wider pot for party jollof', exact: true });
  const get = (page, path = 'forge') => page.goto(new URL(`#/shop/${path}`, origin).href);

  const newPage = async (viewport, mobile = false) => {
    const page = await browser.newPage({
      viewport, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block', reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(5000);
    await page.route('**/*', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin.origin) return route.abort();
      if (url.pathname.startsWith('/api/')) {
        if (request.method() !== 'GET' || url.pathname.includes('preorder')) blockedWrites.push(request.method());
        return route.fulfill({ status: 503, json: { error: 'No backend in this test' } });
      }
      return route.continue();
    });
    return page;
  };

  try {
    for (const [width, height] of [[390, 844], [1440, 960]]) {
      const page = await newPage({ width, height }, width < 500);
      await get(page);
      await heading(page).waitFor();
      const forge = main(page);
      assert.equal(await forge.getByRole('button').count(), 1);
      const figure = forge.getByRole('img', { name: /Illustration of a wide, low forest-green pot/ });
      await figure.waitFor();
      assert.equal(await figure.evaluate((el) => el.complete && el.naturalWidth === 760), true);
      const text = await forge.innerText();
      assert.match(text, /Concept illustration, not a prototype photo/);
      assert.match(text, /Proposed finish: Volta Forest Matte/);
      assert.match(text, /\$185 USD\s+Planned price/);
      assert.match(text, /not a tested performance claim/);
      assert.match(text, /No waitlist, reservation, or payment/);
      assert.doesNotMatch(text, /founding chef suite|bestseller|reviews|\$45/i);
      assert.equal(await forge.locator('form, input').count(), 0);
      const [titleBox, artBox, saveBox] = await Promise.all([heading(page).boundingBox(), figure.boundingBox(), save(page).boundingBox()]);
      assert.ok(titleBox && artBox && saveBox);
      for (const box of [titleBox, artBox, saveBox]) assert.ok(box.x >= 0 && box.x + box.width <= width);
      assert.ok(saveBox.height >= 44);
      if (width === 390) {
        assert.ok(artBox.y > titleBox.y && artBox.y < saveBox.y);
        assert.ok(saveBox.y + saveBox.height <= height, 'mobile concept and action share the first viewport');
        const activeTab = await page.getByRole('tab', { name: 'Forge', exact: true }).boundingBox();
        assert.ok(activeTab && activeTab.height >= 44 && activeTab.x + activeTab.width <= width);
      } else {
        assert.ok(artBox.x > titleBox.x + titleBox.width - 1 && Math.abs(artBox.y - titleBox.y) < 230);
      }
      if (screenshots) await page.screenshot({ path: join(screenshots, `forge-${width}.png`), fullPage: true });

      assert.equal(await save(page).getAttribute('aria-pressed'), 'false');
      await save(page).focus();
      await page.keyboard.press('Enter');
      assert.equal(await save(page).getAttribute('aria-pressed'), 'true');
      assert.match(await forge.getByRole('status').innerText(), /Bookmarked in this browser/);
      await page.reload();
      await heading(page).waitFor();
      assert.equal(await save(page).getAttribute('aria-pressed'), 'true');
      await save(page).click();
      await page.reload();
      await heading(page).waitFor();
      assert.equal(await save(page).getAttribute('aria-pressed'), 'false');
      await page.close();
    }

    const page = await newPage({ width: 390, height: 844 }, true);
    await get(page, 'FORGE-SUITE');
    await main(page).getByRole('heading', { name: 'Founding Chef 6-Piece Cookware Suite' }).waitFor();
    assert.match(await main(page).innerText(), /not available to order/);
    assert.equal(await main(page).getByRole('button').count(), 0);
    await main(page).getByRole('link', { name: 'See the first Forge concept' }).click();
    await heading(page).waitFor();
    await get(page, 'FORGE-01');
    await heading(page).waitFor();
    await page.getByRole('tab', { name: /^Meal Kits/i }).click();
    assert.equal(await main(page).count(), 0);
    assert.equal(await page.getByRole('tab', { name: /^Meal Kits/i }).getAttribute('aria-selected'), 'true');
    await page.getByRole('tab', { name: 'Va Dunu Forge Cookware' }).click();
    await heading(page).waitFor();
    assert.match(page.url(), /#\/shop\/forge$/);

    const locked = await newPage({ width: 390, height: 844 }, true);
    await locked.addInitScript(() => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'va-dunu:forge:wide-floor-pot:first-batch') throw new DOMException('Test disabled storage', 'QuotaExceededError');
        return write.call(this, key, value);
      };
    });
    await get(locked);
    await save(locked).click();
    assert.equal(await save(locked).getAttribute('aria-pressed'), 'false');
    assert.match(await main(locked).getByRole('status').innerText(), /Could not update your bookmark/);
    assert.deepEqual(blockedWrites, []);
  } finally {
    await browser.close();
  }
});
