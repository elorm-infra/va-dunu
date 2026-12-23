import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const base = 'http://127.0.0.1:4188';
const axePath = require.resolve('axe-core');

const ROUTES = [
  { name: 'Home', hash: '#/home' },
  { name: 'Atlas', hash: '#/atlas' },
  { name: 'Pantry', hash: '#/pantry' },
  { name: 'Recipe detail (Jollof with kit strip)', hash: '#/recipe/VD-009' },
  { name: 'Shop', hash: '#/shop' },
  { name: 'Dinner Clock', hash: '#/dinner' },
  { name: 'Partners', hash: '#/partners' },
  { name: 'Chef Studio', hash: '#/partners/studio' },
  { name: 'Kit detail (KIT-JOLLOF)', hash: '#/kit/KIT-JOLLOF' },
];

async function runAxeContrast(page) {
  await page.addScriptTag({ path: axePath });
  return page.evaluate(async () => {
    const results = await window.axe.run(document, {
      runOnly: { type: 'rule', values: ['color-contrast'] },
    });
    return results.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.map((n) => ({
        target: n.target,
        html: n.html.slice(0, 160),
        summary: n.failureSummary,
      })),
    }));
  });
}

test('all core routes, KIT-JOLLOF, and Cook Mode pass axe-core color-contrast in light and dark themes', { timeout: 120000 }, async () => {
  const vite = spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4188', '--strictPort'],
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

    const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
    browser = await chromium.launch(
      process.env.VA_DUNU_CHROMIUM
        ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
        : { channel: 'chrome', headless: true }
    );

    const failures = [];

    for (const theme of ['light', 'dark']) {
      const page = await browser.newPage({
        viewport: { width: 1280, height: 900 },
        colorScheme: theme,
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      });
      page.setDefaultTimeout(12000);

      await page.addInitScript(({ selectedTheme }) => {
        localStorage.setItem('va-dunu-v2-theme', JSON.stringify(selectedTheme));
        class MockSpeechRecognition {
          start() {}
          stop() {}
        }
        window.SpeechRecognition = MockSpeechRecognition;
      }, { selectedTheme: theme });

      await page.route('**/*', (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== base) return route.abort();
        if (url.pathname.startsWith('/api/')) {
          return route.fulfill({ status: 503, json: { error: 'Preview only' } });
        }
        return route.continue();
      });

      for (const route of ROUTES) {
        await page.goto(`${base}/${route.hash}`, { waitUntil: 'domcontentloaded' });
        await page.locator('h1:visible').first().waitFor();
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const violations = await runAxeContrast(page);
        if (violations.length > 0) {
          failures.push({ theme, route: route.name, hash: route.hash, violations });
        }
      }

      // Open Cook Mode from Jollof recipe and activate the hands-free mic toggle
      await page.goto(`${base}/#/recipe/VD-001`, { waitUntil: 'domcontentloaded' });
      const cookTrigger = page.getByRole('button', { name: 'Cook step-by-step', exact: true });
      await cookTrigger.waitFor();
      await cookTrigger.click();
      const cookDialog = page.getByRole('dialog');
      await cookDialog.waitFor();
      const voiceSummary = cookDialog.getByText('Voice & hands-free controls', { exact: true });
      await voiceSummary.click();
      const micButton = cookDialog.getByRole('button', { name: /Hands-free mic/i });
      await micButton.waitFor();
      await micButton.click();
      await cookDialog.getByRole('button', { name: /Listening hands-free/i }).waitFor();
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

      const cookViolations = await runAxeContrast(page);
      if (cookViolations.length > 0) {
        failures.push({ theme, route: 'Cook Mode (active mic)', hash: '#/recipe/VD-001', violations: cookViolations });
      }

      // Open GroceryOrderModal on VD-009 (contains default-excluded pantry staple rows)
      await page.goto(`${base}/#/recipe/VD-009`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: /build grocery list/i }).first().click();
      const groceryDialog = page.getByRole('dialog', { name: 'Grocery shopping list' });
      await groceryDialog.waitFor();
      const excludedRows = groceryDialog.locator('.retail-pack-row.is-shopping-row-muted');
      assert((await excludedRows.count()) > 0, `expected excluded muted rows in GroceryOrderModal (${theme})`);
      for (const opacity of await excludedRows.evaluateAll((els) => els.map((el) => Number(getComputedStyle(el).opacity)))) {
        assert.equal(opacity, 1, `expected muted GroceryOrderModal row opacity to be 1 (${theme})`);
      }
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const groceryViolations = await runAxeContrast(page);
      if (groceryViolations.length > 0) {
        failures.push({ theme, route: 'GroceryOrderModal (excluded rows)', hash: '#/recipe/VD-009', violations: groceryViolations });
      }
      await groceryDialog.getByRole('button', { name: 'Close grocery shopping list' }).click();
      await groceryDialog.waitFor({ state: 'hidden' });

      // Add ingredients to KitchenDock Fresh list and check off rows
      await page.getByRole('button', { name: /add ingredients/i }).first().click();
      const dockDialog = page.getByRole('dialog', { name: 'Preview bag and fresh grocery list' });
      await dockDialog.waitFor();
      const freshTab = dockDialog.getByRole('tab', { name: /^Fresh list/ });
      if ((await freshTab.getAttribute('aria-selected')) !== 'true') await freshTab.click();
      const freshCheckboxes = dockDialog.locator('.fresh-list-item-check input[type="checkbox"]');
      await freshCheckboxes.first().waitFor();
      await freshCheckboxes.nth(0).check();
      if ((await freshCheckboxes.count()) > 1) await freshCheckboxes.nth(1).check();
      const checkedRows = dockDialog.locator('li.ingredient-row.is-shopping-row-muted');
      assert((await checkedRows.count()) > 0, `expected checked muted rows in KitchenDock (${theme})`);
      for (const opacity of await checkedRows.evaluateAll((els) => els.map((el) => Number(getComputedStyle(el).opacity)))) {
        assert.equal(opacity, 1, `expected muted KitchenDock row opacity to be 1 (${theme})`);
      }
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const dockViolations = await runAxeContrast(page);
      if (dockViolations.length > 0) {
        failures.push({ theme, route: 'KitchenDock Fresh list (checked rows)', hash: '#/recipe/VD-009', violations: dockViolations });
      }

      await page.close();
    }

    assert.deepEqual(
      failures,
      [],
      `axe-core color-contrast violations found:\n${JSON.stringify(failures, null, 2)}`
    );
  } finally {
    if (browser) await browser.close();
    if (vite.exitCode === null) {
      vite.kill('SIGTERM');
      await once(vite, 'exit');
    }
  }
});
