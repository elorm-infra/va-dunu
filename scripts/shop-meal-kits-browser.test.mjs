import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

const require = createRequire(import.meta.url);
const origin = 'http://127.0.0.1:4197';

test('Shop leads with a truthful Jollof preview and the kit keeps one sized contents list', { timeout: 90000 }, async () => {
  const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4197', '--strictPort'], { stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 40 && vite.exitCode === null; attempt++) {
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
      await page.addInitScript(({ width, theme }) => {
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme));
        if (width === 320) document.documentElement.style.fontSize = '20px';
      }, { width, theme });
      const writes = [];
      await page.route('**/*', route => {
        const req = route.request();
        const url = new URL(req.url());
        if (req.method() !== 'GET') writes.push(req.method());
        if (url.origin !== origin || req.method() !== 'GET') return route.abort();
        if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 503, json: { error: 'Local preview' } });
        return route.continue();
      });
      await page.goto(origin + '/#/shop');
      const shop = page.getByRole('region', { name: 'Ghanaian meal kit previews' });
      const lead = shop.getByRole('link', { name: 'Explore the Party Jollof kit' });
      await lead.waitFor();
      await page.keyboard.press('Tab');
      await lead.focus();
      assert.ok(await lead.evaluate(element => {
        const probe = document.createElement('span');
        probe.style.color = 'var(--focus-ring-on-forest)';
        element.append(probe);
        const expected = getComputedStyle(probe).color;
        probe.remove();
        return element.matches(':focus-visible') && getComputedStyle(element).outlineColor === expected;
      }), 'featured kit has a contrasting keyboard focus ring');
      assert.match(await shop.innerText(), /ordering isn’t open/i);
      assert.match(await shop.innerText(), /serving inspiration/i);
      const leadBox = await lead.boundingBox();
      assert(leadBox && leadBox.height >= 44 && leadBox.y + leadBox.height <= 844);
      assert.equal(await shop.getByRole('article').count(), 6);
      for (const card of await shop.getByRole('article').all()) {
        const href = await card.getByRole('link').getAttribute('href');
        const cardText = await card.innerText();
        if (href === '#/kit/KIT-JOLLOF') assert.doesNotMatch(cardText, /box-to-table|Est\. \d+ min/i);
        else assert.match(cardText, /Est\. \d+ min/);
        assert.match(cardText, /Example\s+\$\d+/);
        assert.doesNotMatch(cardText, /saves? \d/i);
      }
      const fast = shop.getByRole('button', { name: '40 min or less (est.)' });
      await fast.press('Enter');
      assert.equal(await fast.getAttribute('aria-pressed'), 'true');
      assert.equal(await shop.getByRole('status').innerText(), '3 kits');
      const fastCards = await shop.getByRole('article').all();
      assert.equal(fastCards.length, 3);
      const fastHrefs = [];
      for (const card of fastCards) {
        assert.equal(await card.getByRole('link').count(), 1);
        fastHrefs.push(await card.getByRole('link').getAttribute('href'));
      }
      assert.deepEqual(fastHrefs, ['#/kit/KIT-CHICHINGA', '#/kit/KIT-REDRED', '#/kit/KIT-BANKU']);
      const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
      assert(await noOverflow());
      if (process.env.SHOP_CAPTURE_DIR && width !== 320) await page.screenshot({ path: `${process.env.SHOP_CAPTURE_DIR}/shop-lead-${width}.png` });
      await lead.press('Enter');
      await page.waitForURL('**/#/kit/KIT-JOLLOF');
      const detail = page.locator('.kit-edit');
      assert.doesNotMatch(await detail.innerText(), /Est\. 60 min box-to-table/);
      assert.match(await detail.innerText(), /Black Shito contains fish and crustacean shellfish/);
      assert.match(await detail.locator('.kit-edit-allergens').innerText(), /Follow storage directions on the ingredients you actually use/);
      assert.doesNotMatch(await detail.innerText(), /saves? \d/i);
      const contents = detail.getByRole('region', { name: 'What’s inside' });
      const freshSection = detail.getByRole('region', { name: 'Add fresh' });
      assert.equal(await detail.getByRole('heading', { name: 'What’s inside', exact: true }).count(), 1);
      const table = await contents.innerText();
      const tableFreshHeader = await freshSection.locator('.meta-line').innerText();
      assert.match(tableFreshHeader, /Fresh additions est\. \$\d+/);
      const gathering = detail.getByRole('radio', { name: /^Gathering/ });
      await gathering.focus();
      await page.keyboard.press('Space');
      assert(await gathering.isChecked());
      assert.notEqual(await contents.innerText(), table);
      const gatheringFreshHeader = await freshSection.locator('.meta-line').innerText();
      assert.match(gatheringFreshHeader, /Fresh additions est\. \$\d+/);
      assert.notEqual(gatheringFreshHeader, tableFreshHeader);
      assert.match(await detail.innerText(), /example price/i);
      assert.match(await detail.innerText(), /not available to buy/i);
      await detail.getByRole('button', { name: 'Build grocery list' }).click();
      await page.getByRole('dialog', { name: 'Grocery shopping list' }).waitFor();
      await page.getByRole('button', { name: 'Close grocery shopping list' }).click();
      await detail.getByRole('button', { name: /Save Gathering.*preview bag/ }).click();
      await detail.getByRole('button', { name: /Added Gathering.*preview bag/ }).waitFor();
      const drawer = page.getByRole('dialog', { name: 'Preview bag and fresh grocery list' });
      await drawer.waitFor();
      assert.match(await drawer.innerText(), /party jollof/i);
      await page.keyboard.press('Escape');
      await drawer.waitFor({ state: 'hidden' });
      assert(await noOverflow());
      if (process.env.SHOP_CAPTURE_DIR && width !== 320) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: `${process.env.SHOP_CAPTURE_DIR}/shop-kit-${width}.png` });
      }
      for (const [kitId, allergenPattern] of [
        ['KIT-CHICHINGA', /proposed crust contains peanuts.*fish and crustacean shellfish/i],
        ['KIT-SOUPS', /proposed groundnut paste contains peanuts.*shrimp or fish/i],
      ]) {
        await page.goto(`${origin}/#/kit/${kitId}`);
        await detail.locator('.kit-edit-hero-allergens').waitFor();
        assert.match(await detail.locator('.kit-edit-hero').innerText(), allergenPattern);
        assert.match(await detail.locator('.kit-edit-allergens').innerText(), allergenPattern);
        assert.match(await detail.locator('.kit-edit-allergens').innerText(), /Follow storage directions on the ingredients you actually use/);
        assert(await noOverflow());
      }
      await detail.getByRole('button', { name: 'Back to Meal Kits' }).click();
      await page.waitForURL(/#\/shop(?:\/kits)?$/);
      assert.deepEqual(writes, []);
      await page.close();
    }
  } finally {
    if (browser) await browser.close();
    if (vite.exitCode === null) { vite.kill('SIGTERM'); await once(vite, 'exit'); }
  }
});
