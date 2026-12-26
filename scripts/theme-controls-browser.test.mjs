import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const axePath = require.resolve('axe-core');
const base = 'http://127.0.0.1:4196';
const captureScreenshots = process.env.CAPTURE_SCREENSHOTS === '1';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.mp3': 'audio/mpeg',
};

function startDistServer(distDir) {
  const root = resolve(distDir);
  return new Promise((resolveServer) => {
    const server = createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const stripped = urlPath.replace(/^\/va-dunu/, '') || '/';
      let filePath = join(root, stripped);
      if (existsSync(filePath) && statSync(filePath).isDirectory()) {
        filePath = join(filePath, 'index.html');
      }
      if (!existsSync(filePath) && stripped.startsWith('/mobile')) {
        filePath = join(root, 'mobile', 'index.html');
      }
      if (!existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      res.end(readFileSync(filePath));
    });
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolveServer({ server, port: address.port });
    });
  });
}

async function launchBrowser() {
  const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
  return chromium.launch(
    process.env.VA_DUNU_CHROMIUM
      ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
      : { channel: 'chrome', headless: true }
  );
}

test('web theme controls: OS dark pre-paint, live system sync, appearance menu a11y, and persistence', { timeout: 90000 }, async () => {
  const vite = spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4196', '--strictPort'],
    { stdio: 'ignore' }
  );
  let browser;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 40; attempt++) {
      if (vite.exitCode !== null) break;
      try {
        if ((await fetch(base)).ok) {
          ready = true;
          break;
        }
      } catch {}
      await delay(250);
    }
    assert(ready && vite.exitCode === null, 'fresh Vite preview not available');

    browser = await launchBrowser();

    // 1. Fresh web session in dark-mode browser loads in dark mode before first paint
    const context = await browser.newContext({
      viewport: { width: 1280, height: 860 },
      colorScheme: 'dark',
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    const page = await context.newPage();
    await page.goto(`${base}/#/home`, { waitUntil: 'networkidle' });

    const initial = await page.evaluate(() => ({
      dataTheme: document.documentElement.getAttribute('data-theme'),
      colorScheme: getComputedStyle(document.documentElement).colorScheme,
      themeColor: document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
      selectScheme: getComputedStyle(document.querySelector('select')).colorScheme,
    }));
    assert.equal(initial.dataTheme, 'dark');
    assert.equal(initial.colorScheme, 'dark');
    assert.equal(initial.themeColor, '#091712');
    assert.equal(initial.selectScheme, 'dark');

    // 2. Live OS theme change while preference is 'system' updates without reload
    await page.emulateMedia({ colorScheme: 'light' });
    await page.waitForFunction(() => document.documentElement.getAttribute('data-theme') === null);
    const afterLightOs = await page.evaluate(() => ({
      dataTheme: document.documentElement.getAttribute('data-theme'),
      colorScheme: getComputedStyle(document.documentElement).colorScheme,
      themeColor: document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    }));
    assert.equal(afterLightOs.dataTheme, null);
    assert.equal(afterLightOs.colorScheme, 'light');
    assert.equal(afterLightOs.themeColor, '#0D241C');

    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForFunction(() => document.documentElement.getAttribute('data-theme') === 'dark');

    // 3. Appearance menu opens, shows System/Light/Dark, meets 44px tap target, keyboard nav & axe-core
    const trigger = page.locator('.header-theme-btn');
    await trigger.click();
    const menu = page.locator('#header-appearance-menu[role="menu"]');
    await menu.waitFor({ state: 'visible' });

    const menuItems = menu.locator('[role="menuitemradio"]');
    assert.equal(await menuItems.count(), 3);
    assert.equal(await menuItems.nth(0).getAttribute('aria-checked'), 'true');
    assert.match(await menuItems.nth(0).innerText(), /System/);
    assert.match(await menuItems.nth(0).innerText(), /Following dark mode/);

    const tapBoxes = await menuItems.evaluateAll((els) =>
      els.map((el) => ({
        h: el.getBoundingClientRect().height,
        w: el.getBoundingClientRect().width,
      }))
    );
    for (const box of tapBoxes) {
      assert.ok(box.h >= 44, `appearance menu item height ${box.h} < 44px`);
    }

    if (captureScreenshots) {
      await page.screenshot({ path: '/tmp/web-appearance-dark.png' });
    }

    await page.addScriptTag({ path: axePath });
    const darkMenuViolations = await page.evaluate(async () => {
      const results = await window.axe.run(document.querySelector('#header-appearance-menu'));
      return results.violations;
    });
    assert.deepEqual(darkMenuViolations, [], `Dark appearance menu axe violations: ${JSON.stringify(darkMenuViolations)}`);

    // Keyboard navigation: ArrowDown moves to Light, Enter selects Light & returns focus to trigger
    await page.keyboard.press('ArrowDown');
    const focusedLabel = await page.evaluate(() => document.activeElement?.textContent?.trim());
    assert.equal(focusedLabel, 'Light');
    await page.keyboard.press('Enter');
    await menu.waitFor({ state: 'hidden' });

    const afterLightSelect = await page.evaluate(() => ({
      dataTheme: document.documentElement.getAttribute('data-theme'),
      colorScheme: getComputedStyle(document.documentElement).colorScheme,
      themeColor: document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
      stored: localStorage.getItem('va-dunu-v2-theme'),
      focusedTrigger: document.activeElement?.classList.contains('header-theme-btn'),
    }));
    assert.equal(afterLightSelect.dataTheme, null);
    assert.equal(afterLightSelect.colorScheme, 'light');
    assert.equal(afterLightSelect.themeColor, '#0D241C');
    assert.equal(afterLightSelect.stored, '"light"');
    assert.equal(afterLightSelect.focusedTrigger, true);

    // Reload and verify Light persists even when OS is dark
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), null);

    // Open menu on light mode (Dinner Clock) & run axe-core
    await page.goto(`${base}/#/dinner`, { waitUntil: 'networkidle' });
    await page.locator('.site-header.scrolled').waitFor({ state: 'visible' });
    await trigger.click();
    await menu.waitFor({ state: 'visible' });
    if (captureScreenshots) {
      await page.mouse.move(0, 0);
      await page.screenshot({ path: '/tmp/web-appearance-light.png' });
    }
    await page.addScriptTag({ path: axePath });
    const lightMenuViolations = await page.evaluate(async () => {
      const results = await window.axe.run(document.querySelector('#header-appearance-menu'));
      return results.violations;
    });
    assert.deepEqual(lightMenuViolations, [], `Light appearance menu axe violations: ${JSON.stringify(lightMenuViolations)}`);

    // Escape closes menu and returns focus to trigger
    await page.keyboard.press('Escape');
    await menu.waitFor({ state: 'hidden' });
    assert.equal(
      await page.evaluate(() => document.activeElement?.classList.contains('header-theme-btn')),
      true
    );

    // 4. Narrow 320px viewport: no horizontal overflow with appearance menu open
    await page.setViewportSize({ width: 320, height: 640 });
    await trigger.click();
    await menu.waitFor({ state: 'visible' });
    const narrowCheck = await page.evaluate(() => {
      const rect = document.querySelector('#header-appearance-menu').getBoundingClientRect();
      return {
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
        left: rect.left,
        right: rect.right,
        viewport: window.innerWidth,
      };
    });
    assert.equal(narrowCheck.overflowX, false, `320px horizontal overflow: ${JSON.stringify(narrowCheck)}`);
    assert.ok(narrowCheck.left >= 0 && narrowCheck.right <= narrowCheck.viewport + 1, `Menu clipped at 320px: ${JSON.stringify(narrowCheck)}`);

    await context.close();
  } finally {
    if (browser) await browser.close();
    if (vite.exitCode === null) {
      vite.kill('SIGTERM');
      await Promise.race([once(vite, 'exit'), delay(3000)]);
      if (vite.exitCode === null) vite.kill('SIGKILL');
    }
  }
});

test('mobile web preferences sheet switches market and theme immediately, persists across reload, and isolates Hosting planner', { timeout: 90000 }, async () => {
  assert(existsSync('dist/mobile/index.html'), 'dist/mobile/index.html must exist (run build:mobile-web + assemble-pages.mjs)');
  const { server, port } = await startDistServer('dist');
  let browser;
  try {
    browser = await launchBrowser();
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      colorScheme: 'light',
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:${port}/va-dunu/mobile/`, { waitUntil: 'networkidle' });

    // 1. Header Preferences trigger meets 44px touch target
    const preferencesBtn = page.getByRole('button', { name: /Preferences:/i }).first();
    await preferencesBtn.waitFor({ state: 'visible', timeout: 15000 });
    const btnBox = await preferencesBtn.boundingBox();
    assert.ok(btnBox && btnBox.height >= 44 && btnBox.width >= 44, `Mobile preferences button too small: ${JSON.stringify(btnBox)}`);

    // 2. Cook hero market pill opens Preferences sheet with all 6 GLOBAL_HUBS markets
    const heroMarketPill = page.getByRole('button', { name: /Measures for United States \(U\.S\. · USD\)/i }).first();
    await heroMarketPill.waitFor({ state: 'visible', timeout: 10000 });
    const pillBox = await heroMarketPill.boundingBox();
    assert.ok(pillBox && pillBox.height >= 44, `Cook hero market pill too short: ${JSON.stringify(pillBox)}`);
    await heroMarketPill.click();

    const ukOption = page.getByRole('radio', { name: /United Kingdom \(Metric · GBP\)/i });
    await ukOption.waitFor({ state: 'visible', timeout: 10000 });
    for (const label of [
      /United States \(U\.S\. · USD\)/i,
      /Australia \(Metric · AUD\)/i,
      /United Kingdom \(Metric · GBP\)/i,
      /Canada \(Metric · CAD\)/i,
      /European Union \(Metric · EUR\)/i,
      /Ghana \(Metric · GHS\)/i,
    ]) {
      const row = page.getByRole('radio', { name: label });
      await row.waitFor({ state: 'visible', timeout: 5000 });
      const rowBox = await row.boundingBox();
      assert.ok(rowBox && rowBox.height >= 44, `Market row too short for ${label}: ${JSON.stringify(rowBox)}`);
    }

    // Select United Kingdom (2-tap switch)
    await ukOption.click();
    const ukHeroPill = page.getByRole('button', { name: /Measures for United Kingdom \(Metric · GBP\)/i }).first();
    await ukHeroPill.waitFor({ state: 'visible', timeout: 10000 });
    assert.equal(await page.evaluate(() => localStorage.getItem('va-dunu-mobile-hub')), '"uk"');

    if (captureScreenshots) {
      await page.screenshot({ path: '/tmp/mobile-cook-hero-uk.png' });
      await ukHeroPill.click();
      await page.getByRole('radio', { name: /United Kingdom \(Metric · GBP\)/i }).waitFor({ state: 'visible' });
      await page.screenshot({ path: '/tmp/mobile-preferences-sheet-light.png' });
      await page.getByRole('button', { name: /Close preferences/i }).last().click();
    }

    // 3. Switch to Dark appearance via header Preferences button
    await page.getByRole('button', { name: /Preferences: United Kingdom/i }).first().click();
    const darkOption = page.getByRole('radio', { name: /^Dark$/i });
    await darkOption.waitFor({ state: 'visible', timeout: 10000 });

    await darkOption.click();
    await page.waitForFunction(() => document.documentElement.style.colorScheme === 'dark');

    const darkState = await page.evaluate(() => ({
      colorScheme: document.documentElement.style.colorScheme,
      themeColor: document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
      stored: localStorage.getItem('va-dunu-mobile-theme'),
      storedHub: localStorage.getItem('va-dunu-mobile-hub'),
    }));
    assert.equal(darkState.colorScheme, 'dark');
    assert.equal(darkState.themeColor, '#091712');
    assert.equal(darkState.stored, '"dark"');
    assert.equal(darkState.storedHub, '"uk"');

    if (captureScreenshots) {
      await page.getByRole('button', { name: /Preferences: United Kingdom, Dark/i }).first().click();
      await page.getByRole('radio', { name: /^Dark$/i }).waitFor({ state: 'visible' });
      await page.screenshot({ path: '/tmp/mobile-appearance-sheet.png' });
      await page.getByRole('button', { name: /Close preferences/i }).last().click();
    }

    // 4. Reload and confirm both market ('uk') and theme ('dark') persist
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.documentElement.style.colorScheme === 'dark', { timeout: 10000 });
    await page.getByRole('button', { name: /Measures for United Kingdom \(Metric · GBP\)/i }).first().waitFor({ state: 'visible', timeout: 10000 });
    assert.equal(await page.evaluate(() => localStorage.getItem('va-dunu-mobile-theme')), '"dark"');
    assert.equal(await page.evaluate(() => localStorage.getItem('va-dunu-mobile-hub')), '"uk"');

    // 5. Shop tab shows GBP prices and allows switching to Ghana (GHS) from tab header
    await page.getByRole('tab', { name: /Shop/i }).first().click();
    await page.waitForFunction(() => document.body.innerText.includes('£'), { timeout: 10000 });
    await page.getByRole('button', { name: /Preferences: United Kingdom/i }).first().click();
    await page.getByRole('radio', { name: /Ghana \(Metric · GHS\)/i }).click();
    await page.waitForFunction(() => document.body.innerText.includes('GH₵'), { timeout: 10000 });
    assert.equal(await page.evaluate(() => localStorage.getItem('va-dunu-mobile-hub')), '"gh"');

    // 6. Hosting planner region chip does NOT mutate global hubId
    await page.getByRole('tab', { name: /Host & chefs/i }).first().click();
    const canadaChip = page.getByRole('button', { name: /Canada/i }).first();
    await canadaChip.waitFor({ state: 'visible', timeout: 10000 });
    await canadaChip.click();
    assert.equal(await page.evaluate(() => localStorage.getItem('va-dunu-mobile-hub')), '"gh"');

    await context.close();
  } finally {
    if (browser) await browser.close();
    server.close();
  }
});
