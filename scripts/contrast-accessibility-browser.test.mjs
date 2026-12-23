import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

const require = createRequire(import.meta.url);
const axePath = require.resolve('axe-core');

const ROUTES = [
  { name: 'Home', hash: '#/home' },
  { name: 'Atlas', hash: '#/atlas' },
  { name: 'Pantry', hash: '#/pantry' },
  { name: 'Recipe detail (Jollof with kit strip)', hash: '#/recipe/VD-009' },
  { name: 'Recipe detail (Sobolo Margarita batch bar)', hash: '#/recipe/VD-036' },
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

test('all core routes, KIT-JOLLOF, and Cook Mode pass axe-core color-contrast in light and dark themes', { timeout: 120000 }, () =>
  withViteBrowser(async ({ browser, origin: base, isolate }) => {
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

      await isolate(page, { apiError: 'Preview only' });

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

      await page.close();
    }

    assert.deepEqual(
      failures,
      [],
      `axe-core color-contrast violations found:\n${JSON.stringify(failures, null, 2)}`
    );
  }));
