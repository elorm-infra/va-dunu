import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
test('mobile cover launches without a scroll and bottom dock stays out of Cook Mode', { timeout: 60_000 }, async () => {
  const origin = new URL(process.env.VA_DUNU_MOBILE_COVER_ORIGIN || 'http://127.0.0.1:4181/');
  assert.equal(origin.hostname, '127.0.0.1');
  assert.equal(origin.protocol, 'http:');
  const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
  const browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
    ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
    : { channel: 'chrome', headless: true });
  try {
    for (const [width, height, theme] of [[320, 640, 'light'], [390, 844, 'dark'], [1440, 900, 'light']]) {
      const page = await browser.newPage({
        viewport: { width, height }, isMobile: width < 500, hasTouch: width < 500,
        serviceWorkers: 'block', reducedMotion: 'reduce',
      });
      page.setDefaultTimeout(8000);
      const writes = [];
      await page.route('**/*', route => {
        const request = route.request();
        const url = new URL(request.url());
        if (request.method() !== 'GET') writes.push(request.method() + ' ' + url.pathname);
        if (url.origin !== origin.origin) return route.abort();
        if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Preview only' } });
        return route.continue();
      });
      await page.addInitScript((mode) => localStorage.setItem('va-dunu-v2-theme', JSON.stringify(mode)), theme);
      await page.goto(origin.href);
      const cover = page.getByRole('region', { name: 'Va Dunu Ghanaian home kitchen' });
      const start = cover.getByRole('button', { name: 'Start cooking', exact: true });
      const choose = cover.getByLabel('Choose a Ghanaian meal');
      const dock = page.getByRole('navigation', { name: 'Mobile navigation', exact: true });
      await start.waitFor();
      const steam = cover.locator('.food-steam[data-scene="home"]');
      assert.equal(await steam.getAttribute('aria-hidden'), 'true');
      assert.equal(await steam.evaluate(el => getComputedStyle(el).display), 'none', 'Reduce Motion hides the effect');
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await steam.locator('.food-steam-wisp').first().waitFor({ state: 'attached' });
      await page.waitForFunction(() => document.querySelector('.food-steam[data-scene="home"]')?.getAttribute('data-in-frame') === 'true');
      await page.waitForFunction(() => document.querySelector('.hero-os-backdrop img')?.naturalWidth > 0);
      const steamGeometry = await steam.evaluate(el => {
        const photo = el.parentElement.querySelector('img');
        const { width, height, left, top } = photo.getBoundingClientRect();
        const [x, y] = getComputedStyle(photo).objectPosition.split(' ').map(value => parseFloat(value) / 100);
        const scale = Math.max(width / photo.naturalWidth, height / photo.naturalHeight);
        const sourceWidth = photo.naturalWidth * scale;
        const sourceHeight = photo.naturalHeight * scale;
        const anchorErrors = [...el.querySelectorAll('.food-steam-origin')].map(wisp => {
          const rect = wisp.getBoundingClientRect();
          return Math.max(
            Math.abs(rect.left + rect.width / 2 - (left + (width - sourceWidth) * x + sourceWidth * Number(wisp.dataset.originX) / 100)),
            Math.abs(rect.bottom - (top + (height - sourceHeight) * y + sourceHeight * Number(wisp.dataset.originY) / 100)),
          );
        });
        const motion = getComputedStyle(el.querySelector('.food-steam-wisp'));
        return { anchorErrors, name: motion.animationName, repeats: motion.animationIterationCount,
          duration: parseFloat(motion.animationDuration), target: getComputedStyle(el).pointerEvents };
      });
      assert(steamGeometry.anchorErrors.every(error => error < 2), 'steam anchors follow the actual image crop');
      assert.deepEqual([steamGeometry.name, steamGeometry.repeats, steamGeometry.target], ['foodSteamRise', '1', 'none']);
      assert(steamGeometry.duration < 5);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      if (width > 500) {
        assert(await choose.isVisible());
        assert.equal(await dock.count(), 0);
        assert.equal(await cover.getByRole('button', { name: 'Change', exact: true }).count(), 0);
      } else {
        await dock.waitFor();
        assert.equal(await choose.isVisible(), false);
        const action = await start.boundingBox();
        const tabs = await dock.boundingBox();
        assert(action && tabs && action.y >= 0 && action.y + action.height < tabs.y, 'Start cooking must clear the dock with no scroll');
        assert(await page.evaluate(() => scrollY === 0 && document.documentElement.scrollWidth <= document.documentElement.clientWidth));
        for (const control of await dock.locator('a, button').all()) {
          const box = await control.boundingBox();
          assert(box && box.width >= 44 && box.height >= 44, 'every dock item needs a 44px target');
        }
        assert.equal(await dock.getByRole('link', { name: 'Cook', exact: true }).getAttribute('aria-current'), 'page');
        const change = cover.getByRole('button', { name: 'Change', exact: true });
        await change.click();
        await choose.selectOption('VD-023');
        await cover.getByRole('button', { name: 'Increase guests' }).click();
        await page.keyboard.press('Escape');
        assert(await change.evaluate(el => el === document.activeElement));
        assert.equal(await choose.isVisible(), false);
        assert.match(await cover.locator('.mobile-launcher-summary').innerText(), /Light Soup.*7 people/s);
        await start.click();
        await page.waitForURL('**/#/recipe/VD-023');
        await page.getByRole('button', { name: 'Cook step-by-step', exact: true }).click();
        await page.getByRole('dialog').getByRole('button', { name: 'Exit cook mode' }).waitFor();
        assert.equal(await dock.count(), 0);
        await page.keyboard.press('Escape');
        await dock.waitFor();
        const explore = dock.getByRole('button', { name: 'Explore' });
        await explore.click();
        const sheet = page.getByRole('dialog', { name: 'Explore', exact: true });
        await sheet.waitFor();
        assert(await sheet.getByRole('button', { name: 'Close Explore' }).evaluate(el => el === document.activeElement));
        await page.keyboard.press('Escape');
        await sheet.waitFor({ state: 'hidden' });
        assert(await explore.evaluate(el => el === document.activeElement));
        await explore.click();
        await sheet.getByRole('link', { name: /Pantry & techniques/ }).click();
        await page.waitForURL('**/#/pantry');
        assert.equal(await explore.getAttribute('aria-current'), 'true');
        await explore.click();
        await sheet.getByRole('link', { name: /Host & chefs/ }).click();
        await page.waitForURL('**/#/partners');
        assert.equal(await explore.getAttribute('aria-current'), 'true');
        for (const [label, path] of [['Dinner clock', 'dinner'], ['Shop', 'shop'], ['Cook', 'home']]) {
          await dock.getByRole('link', { name: label, exact: true }).click();
          await page.waitForURL('**/#/' + path);
        }
        const marketTrigger = page.getByRole('button', { name: /Select market and units/ });
        await marketTrigger.waitFor();
        const marketBox = await marketTrigger.boundingBox();
        assert(marketBox && marketBox.width >= 44 && marketBox.height >= 44, 'market pill needs a 44px target');
        await marketTrigger.click();
        const marketSheet = page.getByRole('dialog', { name: 'Market & units', exact: true });
        await marketSheet.waitFor();
        await marketSheet.getByRole('radio', { name: /United Kingdom/ }).click();
        await marketSheet.waitFor({ state: 'hidden' });
        assert.equal((await marketTrigger.innerText()).trim(), 'UK · GBP');
      }
      assert.deepEqual(writes, []);
      await page.close();
    }
  } finally {
    await browser.close();
  }
});
