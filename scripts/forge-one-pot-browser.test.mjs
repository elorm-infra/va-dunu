// Run the built PWA on loopback with the caller's local Playwright + Chromium.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';

test('Forge gives one locally saveable pot concept and keeps old web shop links readable', { timeout: 45000 }, async () => {
  const origin = new URL(process.env.VA_DUNU_FORGE_TEST_ORIGIN || 'http://127.0.0.1:4191/');
  assert.equal(origin.protocol, 'http:');
  assert.equal(origin.hostname, '127.0.0.1');
  const { chromium } = createRequire(import.meta.url)(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
  const vite = process.env.VA_DUNU_FORGE_TEST_ORIGIN ? null : spawn(
    process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4191', '--strictPort'],
    { stdio: 'ignore' },
  );
  let browser;
  const screenshots = process.env.VA_DUNU_FORGE_SCREENSHOTS;
  const blockedWrites = [];
  const main = (page) => page.locator('#va-dunu-forge');
  const save = (page) => main(page).getByRole('button', { name: 'Bookmark this concept' });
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
      if (request.method() !== 'GET') blockedWrites.push(request.method());
      if (url.origin !== origin.origin || request.method() !== 'GET') return route.abort();
      if (url.pathname.startsWith('/api/')) {
        if (url.pathname.includes('preorder')) blockedWrites.push(request.method());
        return route.fulfill({ status: 503, json: { error: 'No backend in this test' } });
      }
      return route.continue();
    });
    return page;
  };

  try {
    if (vite) {
      let ready = false;
      for (let attempt = 0; attempt < 40 && vite.exitCode === null; attempt++) {
        try { if ((await fetch(origin)).ok) { ready = true; break; } } catch { /* Preview is starting. */ }
        await delay(250);
      }
      assert(ready && vite.exitCode === null, 'fresh Vite preview not available');
    }
    browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true });
    for (const [width, height, theme] of [[320, 800, 'light'], [390, 844, 'dark'], [1440, 960, 'light']]) {
      const page = await newPage({ width, height }, width < 500);
      await page.addInitScript(({ theme, width }) => {
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme));
        if (width === 320) document.documentElement.style.fontSize = '20px';
      }, { theme, width });
      await get(page);
      await heading(page).waitFor();
      const forge = main(page);
      const navigationJump = forge.getByRole('button', { name: 'See the proposed design', exact: true });
      assert.equal(await forge.getByRole('button').count() - await navigationJump.count(), 1);
      const figure = forge.getByRole('img', { name: /Illustration of a wide, low forest-green pot/ });
      await figure.waitFor();
      assert.equal(await figure.evaluate((el) => el.complete && el.naturalWidth === 760), true);
      const text = await forge.innerText();
      assert.match(text, /Concept illustration, not a prototype photo/);
      assert.match(text, /Proposed finish: Volta Forest Matte/);
      assert.match(text, /A cookware design in development, not yet for sale/);
      assert.match(text, /live lid verification are not open/);
      assert.doesNotMatch(text, /\$\d|planned price|[+]28%|7.5 qt/i);
      const archive = forge.getByRole('region', { name: 'Earlier Forge concepts' });
      assert.equal(await archive.getByRole('link').count(), 6);
      assert.equal(await archive.getByRole('img').count(), 0);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
      assert.match(text, /not a tested performance claim/);
      assert.match(text, /separate from your preview bag/);
      assert.match(text, /No waitlist, reservation, or payment/);
      assert.doesNotMatch(text, /founding chef suite|bestseller|reviews|\$45/i);
      assert.equal(await forge.locator('form, input').count(), 0);
      const [titleBox, artBox, saveBox] = await Promise.all([heading(page).boundingBox(), figure.boundingBox(), save(page).boundingBox()]);
      assert.ok(titleBox && artBox && saveBox);
      for (const box of [titleBox, artBox, saveBox]) assert.ok(box.x >= 0 && box.x + box.width <= width);
      assert.ok(saveBox.height >= 44);
      if (width < 500) {
        assert.ok(artBox.y > titleBox.y && artBox.y < saveBox.y);
        if (width === 390) assert.ok(saveBox.y + saveBox.height <= height, 'mobile concept and action share the first viewport');
        const activeTab = await page.getByRole('link', { name: 'Forge', exact: true }).boundingBox();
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
      await page.getByRole('button', { name: 'Open preview bag and fresh list (0 items)', exact: true }).click();
      const bag = page.getByRole('dialog', { name: 'Preview bag and fresh grocery list' });
      await bag.getByText(/Nothing saved yet.*meal kits, bundles, or pantry bases/).waitFor();
      await bag.getByRole('button', { name: 'Close drawer' }).click();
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
    await get(page);
    const archive = main(page).getByRole('region', { name: 'Earlier Forge concepts' });
    const suite = archive.getByRole('link', { name: /Founding Chef 6-Piece Cookware Suite/ });
    await suite.focus();
    await page.keyboard.press('Enter');
    await page.waitForURL('**/#/shop/FORGE-SUITE');
    await main(page).getByRole('heading', { name: 'Founding Chef 6-Piece Cookware Suite' }).waitFor();
    assert.match(await main(page).innerText(), /not available to order/);
    assert.equal(await main(page).getByRole('button').count(), 0);
    await main(page).getByRole('link', { name: 'See the first Forge concept' }).click();
    await heading(page).waitFor();
    for (const sku of ['FORGE-02','FORGE-03','FORGE-04','FORGE-05','FORGE-06']) {
      const link = archive.locator(`a[href="#/shop/${sku}"]`);
      const name = await link.locator('strong').innerText();
      await link.click();
      await page.waitForURL(`**/#/shop/${sku}`);
      await main(page).getByRole('heading', { name, exact: true }).waitFor();
      assert.equal(await main(page).getByRole('button').count(), 0);
      assert.equal(await main(page).getByRole('img').count(), 0);
      await main(page).getByRole('link', { name: 'See the first Forge concept' }).click();
      await heading(page).waitFor();
    }
    await get(page, 'FORGE-01');
    await heading(page).waitFor();
    await page.getByRole('link', { name: /^Meal Kits/i }).click();
    assert.equal(await main(page).count(), 0);
    assert.equal(await page.getByRole('link', { name: /^Meal Kits/i }).getAttribute('aria-current'), 'page');
    await page.getByRole('link', { name: 'Forge', exact: true }).click();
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
    if (browser) await browser.close();
    if (vite?.exitCode === null) { vite.kill('SIGTERM'); await once(vite, 'exit'); }
  }
});
