import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const axeSource = require.resolve('axe-core/axe.min.js');
const base = 'http://127.0.0.1:4192';

test('CommandPaletteModal supports WAI-ARIA combobox navigation, full encyclopedia search, inline expansion, and section navigation', { timeout: 90000 }, async () => {
  const vite = spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4192', '--strictPort'],
    { stdio: 'ignore' },
  );
  let browser;
  try {
    let ready = false;
    for (let attempt = 0; attempt < 40; attempt += 1) {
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
        : { channel: 'chrome', headless: true },
    );

    const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block' });
    const page = await context.newPage();
    await page.goto(base + '/#/home');
    await page.getByRole('button', { name: 'Start cooking', exact: true }).waitFor();

    // Open with Ctrl+K
    await page.keyboard.press('Control+k');
    const palette = page.getByRole('dialog', { name: 'Va Dunu command palette' });
    await palette.waitFor();
    const input = palette.getByRole('combobox', { name: 'Search Va Dunu' });
    assert.equal(await input.evaluate((el) => document.activeElement === el), true);
    assert.equal(await input.getAttribute('aria-expanded'), 'true');
    assert.match(await palette.locator('.command-palette-footer').innerText(), /Navigate[\s\S]*Open[\s\S]*Close/i);

    // Search "tomato": verify exact count (19), inline expansion, and unified groups
    await input.fill('tomato');
    const paletteText = await palette.innerText();
    assert.match(paletteText, /Ghanaian dishes \(19\)/);
    assert.match(paletteText, /Show all 19 dishes/);
    assert.match(paletteText, /Pantry ingredients \(\d+\)/);
    assert.match(paletteText, /Techniques \(\d+\)/);
    assert.match(paletteText, /Glossary & Atlas \(\d+\)/);
    assert.doesNotMatch(paletteText, /Example cooks|Bookings closed|Illustrative/i);

    if (process.env.CAPTURE_SCREENSHOTS === '1') {
      await page.screenshot({ path: '/tmp/command-palette-tomato-light.png' });
    }

    // Run axe-core on open command palette with search results
    await page.addScriptTag({ path: axeSource });
    const axe = await page.evaluate(() => window.axe.run(document.querySelector('dialog.command-palette-dialog')));
    assert.deepEqual(
      axe.violations.map((v) => `${v.id}: ${v.help}`),
      [],
      'command palette combobox/listbox should have zero axe violations',
    );

    // Keyboard navigation: ArrowDown, ArrowUp, Home, End update aria-activedescendant & aria-selected
    const firstId = await input.getAttribute('aria-activedescendant');
    assert(firstId, 'first option should be active by default');
    assert.equal(await page.locator(`[id="${firstId}"]`).getAttribute('aria-selected'), 'true');

    await page.keyboard.press('ArrowDown');
    const secondId = await input.getAttribute('aria-activedescendant');
    assert(secondId && secondId !== firstId, 'ArrowDown advances aria-activedescendant');
    assert.equal(await page.locator(`[id="${secondId}"]`).getAttribute('aria-selected'), 'true');
    assert.equal(await page.locator(`[id="${firstId}"]`).getAttribute('aria-selected'), 'false');

    await page.keyboard.press('ArrowUp');
    assert.equal(await input.getAttribute('aria-activedescendant'), firstId, 'ArrowUp returns to first option');

    await page.keyboard.press('End');
    const lastId = await input.getAttribute('aria-activedescendant');
    assert(lastId && lastId !== firstId, 'End jumps to last option');

    await page.keyboard.press('Home');
    assert.equal(await input.getAttribute('aria-activedescendant'), firstId, 'Home jumps back to first option');

    // Expand all 19 dishes inline via keyboard Enter on "Show all 19 dishes"
    const showAllDishes = palette.getByRole('option', { name: 'Show all 19 dishes' });
    await showAllDishes.waitFor();
    for (let i = 0; i < 6; i += 1) await page.keyboard.press('ArrowDown');
    const expandId = await input.getAttribute('aria-activedescendant');
    assert.match(await page.locator(`[id="${expandId}"]`).innerText(), /Show all 19 dishes/);
    await page.keyboard.press('Enter');
    assert.equal(await showAllDishes.count(), 0, 'Show all 19 dishes disappears after expanding');
    const dishesGroup = palette.getByRole('group', { name: 'Ghanaian dishes (19)' });
    assert.equal(await dishesGroup.getByRole('option').count(), 19, 'all 19 Ghanaian dishes render inline');

    // Search "prekese": select Prekese (Aidan fruit) Pantry entry and land on Pantry
    await input.fill('prekese');
    const prekesePantry = palette.getByRole('option', { name: /Prekese \(Aidan fruit\)/ });
    await prekesePantry.waitFor();
    assert.match(await palette.innerText(), /Glossary & Atlas \(\d+\)/);
    await prekesePantry.click();
    await palette.waitFor({ state: 'hidden' });
    const pantrySearch = page.getByRole('searchbox', { name: 'Search pantry ingredients' });
    await pantrySearch.waitFor();
    assert.equal(new URL(page.url()).hash, '#/pantry');
    assert.equal(await pantrySearch.inputValue(), 'Prekese (Aidan fruit)');

    // Search "asanka": verify Technique, Atlas region, and Glossary results (not empty state)
    await page.keyboard.press('Control+k');
    await palette.waitFor();
    await input.fill('asanka');
    assert.equal(await palette.getByRole('status').filter({ hasText: 'No matches' }).count(), 0);
    const asankaText = await palette.innerText();
    assert.match(asankaText, /Techniques \(\d+\)/);
    assert.match(asankaText, /Glossary & Atlas \(\d+\)/);

    if (process.env.CAPTURE_SCREENSHOTS === '1') {
      await page.screenshot({ path: '/tmp/command-palette-asanka.png' });
    }

    // Select Technique -> lands on Pantry Techniques tab pre-filtered
    const asankaTechnique = palette.getByRole('group', { name: /^Techniques/ }).getByRole('option').first();
    const techniqueTitle = await asankaTechnique.locator('strong').innerText();
    await asankaTechnique.click();
    await palette.waitFor({ state: 'hidden' });
    await page.getByRole('heading', { name: 'Kitchen techniques' }).waitFor();
    assert.equal(new URL(page.url()).hash, '#/pantry');
    assert.equal(await page.getByRole('searchbox', { name: 'Find a technique' }).inputValue(), techniqueTitle);

    // Select Glossary term -> lands on Atlas with glossary pre-filtered
    await page.keyboard.press('Control+k');
    await palette.waitFor();
    await input.fill('asanka');
    const asankaGlossary = palette.getByRole('option', { name: /Asanka \/ Ayewa/ });
    await asankaGlossary.click();
    await palette.waitFor({ state: 'hidden' });
    await page.locator('#glossary-search').waitFor();
    assert.equal(new URL(page.url()).hash, '#/atlas');
    assert.equal(await page.locator('#glossary-search').inputValue(), 'Asanka / Ayewa');

    // Select Atlas region -> lands on Atlas with that region selected
    await page.keyboard.press('Control+k');
    await palette.waitFor();
    await input.fill('asanka');
    const asankaRegion = palette.getByRole('option', { name: /Atlas region/ }).first();
    await asankaRegion.click();
    await palette.waitFor({ state: 'hidden' });
    assert.equal(new URL(page.url()).hash, '#/atlas');

    // Escape closes and restores focus to search trigger
    const trigger = page.locator('[data-search-trigger]').first();
    await trigger.click();
    await palette.waitFor();
    await page.keyboard.press('Escape');
    await palette.waitFor({ state: 'hidden' });
    assert.equal(await trigger.evaluate((el) => document.activeElement === el), true);

    await context.close();
  } finally {
    await browser?.close();
    if (vite.exitCode === null) {
      vite.kill();
      await once(vite, 'exit');
    }
  }
});
