import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

const require = createRequire(import.meta.url);
const origin = 'http://127.0.0.1:4198';

async function launchBrowser() {
  const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
  return chromium.launch(
    process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true },
  );
}

test('home has single h1, dinner clock mounts on demand, SafeImage guards broken images, and hero fills caption gap', { timeout: 90000 }, async () => {
  const vite = spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4198', '--strictPort'],
    { stdio: 'ignore' },
  );
  let browser;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 40 && vite.exitCode === null; attempt++) {
      try {
        if ((await fetch(origin)).ok) {
          ready = true;
          break;
        }
      } catch {
        // Preview server is still starting.
      }
      await delay(250);
    }
    assert(ready && vite.exitCode === null, 'vite preview server started');

    browser = await launchBrowser();
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(10000);

    let failHeroUrl = null;
    await page.route('**/*', (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Local preview' } });
      if (failHeroUrl && url.pathname.endsWith(failHeroUrl)) return route.abort('failed');
      return route.continue();
    });

    // 1. Home route: single <h1> and DinnerClockView not mounted
    await page.goto(origin + '/#/home');
    await page.getByRole('heading', { level: 1, name: 'Cook Ghana anywhere' }).waitFor();
    const homeH1s = await page.locator('h1').allTextContents();
    assert.deepEqual(homeH1s, ['Cook Ghana anywhere'], 'Home should render exactly one h1 before dinner clock starts');

    // Verify all Home <img> elements have explicit width, height, and decoding="async"
    const homeImgCheck = await page.evaluate(() =>
      Array.from(document.querySelectorAll('img')).map((img) => ({
        src: img.getAttribute('src'),
        width: img.getAttribute('width'),
        height: img.getAttribute('height'),
        decoding: img.getAttribute('decoding'),
      })),
    );
    assert(homeImgCheck.length >= 2, 'Home should render SafeImage elements');
    for (const img of homeImgCheck) {
      assert(img.width && img.height, `Expected width and height on ${img.src}`);
      assert.equal(img.decoding, 'async', `Expected decoding="async" on ${img.src}`);
    }

    if (process.env.CAPTURE_DIR) {
      await page.screenshot({ path: `${process.env.CAPTURE_DIR}/home-desktop.png` });
    }

    // 2. Shop and Kit Detail: zero gap between hero img and figcaption
    await page.goto(origin + '/#/shop');
    const shopHeroImg = page.locator('.shop-edit-hero figure img');
    const shopHeroCaption = page.locator('.shop-edit-hero figure figcaption');
    await shopHeroImg.waitFor();
    const shopImgBox = await shopHeroImg.boundingBox();
    const shopCaptionBox = await shopHeroCaption.boundingBox();
    assert(shopImgBox && shopCaptionBox, 'Shop hero img and figcaption should have bounding boxes');
    const shopGap = Math.abs(shopCaptionBox.y - (shopImgBox.y + shopImgBox.height));
    assert(shopGap <= 1, `Expected zero gap between shop hero img and figcaption, got ${shopGap}px`);

    if (process.env.CAPTURE_DIR) {
      await page.screenshot({ path: `${process.env.CAPTURE_DIR}/shop-hero-desktop.png` });
    }

    await page.goto(origin + '/#/kit/KIT-JOLLOF');
    const kitHeroImg = page.locator('.kit-edit-hero figure img');
    const kitHeroCaption = page.locator('.kit-edit-hero figure figcaption');
    await kitHeroImg.waitFor();
    const kitImgBox = await kitHeroImg.boundingBox();
    const kitCaptionBox = await kitHeroCaption.boundingBox();
    assert(kitImgBox && kitCaptionBox, 'Kit hero img and figcaption should have bounding boxes');
    const kitGap = Math.abs(kitCaptionBox.y - (kitImgBox.y + kitImgBox.height));
    assert(kitGap <= 1, `Expected zero gap between kit hero img and figcaption, got ${kitGap}px`);

    if (process.env.CAPTURE_DIR) {
      await page.screenshot({ path: `${process.env.CAPTURE_DIR}/kit-hero-desktop.png` });
    }

    // 3. DinnerClockView on-demand mounting and state preservation when started
    await page.goto(origin + '/#/dinner/friday-jollof-fire');
    await page.getByRole('button', { name: 'Start live dinner clock', exact: true }).waitFor();
    // Navigate away before starting -> DinnerClockView should unmount
    await page.goto(origin + '/#/home');
    await page.getByRole('heading', { level: 1, name: 'Cook Ghana anywhere' }).waitFor();
    assert.deepEqual(await page.locator('h1').allTextContents(), ['Cook Ghana anywhere']);

    // Navigate back to Dinner Clock, start it, switch to Home, then return
    await page.goto(origin + '/#/dinner/friday-jollof-fire');
    await page.getByRole('button', { name: 'Start live dinner clock', exact: true }).click();
    await page.getByRole('region', { name: 'Live dinner plan', exact: true }).waitFor();

    await page.goto(origin + '/#/home');
    await page.getByRole('heading', { level: 1, name: 'Cook Ghana anywhere' }).waitFor();
    // Hidden wrapper keeps live clock mounted while on Home
    const hiddenWrapper = page.locator('div[hidden][aria-hidden="true"] .clock-page');
    assert.equal(await hiddenWrapper.count(), 1, 'Started DinnerClockView stays mounted in hidden wrapper');

    await page.goto(origin + '/#/dinner/friday-jollof-fire');
    await page.getByRole('button', { name: 'Pause clock', exact: true }).waitFor();

    // 4. SafeImage fallback on broken image + recovery when src changes (fresh context to avoid cached images)
    const errorPage = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    errorPage.setDefaultTimeout(10000);
    failHeroUrl = '/images/dish-party-jollof.jpg';
    await errorPage.route('**/*', (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Local preview' } });
      if (failHeroUrl && url.pathname.endsWith(failHeroUrl)) return route.abort('failed');
      return route.continue();
    });

    await errorPage.goto(origin + '/#/shop');
    const heroFallback = errorPage.locator('.shop-edit-hero figure [data-safe-image-fallback="true"]');
    await heroFallback.waitFor();
    assert.equal(await heroFallback.getAttribute('role'), 'img');
    assert.equal(await heroFallback.getAttribute('aria-label'), 'A serving of Ghanaian Party Jollof rice');
    const fallbackBox = await heroFallback.boundingBox();
    const fallbackCapBox = await errorPage.locator('.shop-edit-hero figure figcaption').boundingBox();
    assert(fallbackBox && fallbackBox.height >= 240, 'Hero SafeImage fallback should not collapse');
    assert(
      fallbackCapBox && Math.abs(fallbackCapBox.y - (fallbackBox.y + fallbackBox.height)) <= 1,
      'Hero SafeImage fallback should fill cleanly to figcaption',
    );

    // On Atlas, fail Volta hero image, then switch region to verify error state resets for new src
    failHeroUrl = '/images/dish-fetri-akple.jpg';
    await errorPage.goto(origin + '/#/atlas');
    await errorPage.locator('.atlas-hero-card [data-safe-image-fallback="true"]').waitFor();
    failHeroUrl = null;
    await errorPage.getByRole('button', { name: 'Accra', exact: true }).click();
    await errorPage.locator('.atlas-hero-card img.atlas-hero-img').waitFor();

    await errorPage.close();
    await page.close();
  } finally {
    if (browser) await browser.close();
    if (vite.exitCode === null) {
      vite.kill('SIGTERM');
      await once(vite, 'exit');
    }
  }
});
