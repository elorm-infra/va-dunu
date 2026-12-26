import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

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

    // Section jumps: Hosting and Chef Studio surface in search and move focus to destination instead of search trigger
    await trigger.click();
    await palette.waitFor();
    await input.fill('hosting');
    const hostingOpt = palette.getByRole('group', { name: /^Jump to section/ }).getByRole('option', { name: /Hosting/ });
    await hostingOpt.click();
    await palette.waitFor({ state: 'hidden' });
    await page.waitForURL('**/#/partners');
    await page.waitForFunction(() => document.activeElement?.id === 'main-content');
    assert.equal(await trigger.evaluate((el) => document.activeElement === el), false);

    await trigger.click();
    await palette.waitFor();
    await input.fill('studio');
    const studioOpt = palette.getByRole('group', { name: /^Jump to section/ }).getByRole('option', { name: /Chef Studio/ });
    await studioOpt.click();
    await palette.waitFor({ state: 'hidden' });
    await page.waitForURL('**/#/partners/studio');
    await page.getByRole('heading', { name: 'Chef Studio', exact: true }).waitFor();
    await page.waitForFunction(() => document.activeElement?.id === 'main-content');
    assert.equal(await trigger.evaluate((el) => document.activeElement === el), false);

    await context.close();
  } finally {
    await browser?.close();
    if (vite.exitCode === null) {
      vite.kill();
      await once(vite, 'exit');
    }
  }
});

test('CommandPaletteModal targets are consumed once, cleared on navigation, update in place, and do not override Back restoration', { timeout: 90000 }, () =>
  withViteBrowser(async ({ browser, origin, isolate }) => {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 860 },
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    const writes = await isolate(context, { stubApi: false });
    const page = await context.newPage();
    page.setDefaultTimeout(9000);

    const openPalette = async () => {
      await page.keyboard.press('Control+k');
      const palette = page.getByRole('dialog', { name: 'Va Dunu command palette' });
      await palette.waitFor();
      const input = palette.getByRole('combobox', { name: 'Search Va Dunu' });
      return { palette, input };
    };

    const headerNav = page.getByRole('banner');

    await page.goto(origin + '/#/home');
    await page.getByRole('button', { name: 'Start cooking', exact: true }).waitFor();

    // 1. Pantry ingredient jump applies once; revisiting Pantry via site nav opens clean default view.
    {
      const { palette, input } = await openPalette();
      await input.fill('prekese');
      await palette.getByRole('option', { name: /Prekese \(Aidan fruit\)/ }).click();
      await palette.waitFor({ state: 'hidden' });

      const pantrySearch = page.getByRole('searchbox', { name: 'Search pantry ingredients' });
      await pantrySearch.waitFor();
      assert.equal(new URL(page.url()).hash, '#/pantry');
      assert.equal(await pantrySearch.inputValue(), 'Prekese (Aidan fruit)');
      await page.waitForFunction(() => document.activeElement?.id === 'pantry-search');

      if (process.env.CAPTURE_SCREENSHOTS === '1') {
        await page.screenshot({ path: '/tmp/pantry-palette-jump.png' });
      }

      // Navigate to Home and back to Pantry via site header navigation.
      await headerNav.getByRole('button', { name: 'Cook', exact: true }).click();
      await page.getByRole('button', { name: 'Start cooking', exact: true }).waitFor();
      await headerNav.getByRole('button', { name: 'Pantry', exact: true }).click();
      await pantrySearch.waitFor();
      assert.equal(await pantrySearch.inputValue(), '', 'revisiting Pantry via nav clears stale ingredient search');
      assert.equal(await page.getByRole('combobox', { name: 'Filter ingredient category' }).inputValue(), 'All');
      assert.equal(await page.evaluate(() => window.scrollY), 0, 'revisiting Pantry via nav starts at top');

      if (process.env.CAPTURE_SCREENSHOTS === '1') {
        await page.screenshot({ path: '/tmp/pantry-revisit-clean.png' });
      }
    }

    // 2. Two consecutive Command Palette jumps while already on Pantry update in place without unmounting.
    {
      const pantrySearch = page.getByRole('searchbox', { name: 'Search pantry ingredients' });
      const { palette, input } = await openPalette();
      await input.fill('prekese');
      await palette.getByRole('option', { name: /Prekese \(Aidan fruit\)/ }).click();
      await palette.waitFor({ state: 'hidden' });
      assert.equal(await pantrySearch.inputValue(), 'Prekese (Aidan fruit)');
      await page.waitForFunction(() => document.activeElement?.id === 'pantry-search');

      const second = await openPalette();
      await second.input.fill('dawadawa');
      await second.palette.getByRole('option', { name: /Dawadawa/ }).first().click();
      await second.palette.waitFor({ state: 'hidden' });
      assert.equal(await pantrySearch.inputValue(), 'Dawadawa', 'second Command Palette jump updates mounted PantryView');
      await page.waitForFunction(() => document.activeElement?.id === 'pantry-search');

      // 3. Clearing filters, opening a recipe, and pressing browser Back restores PantryReturn (not Command Palette target).
      const category = page.getByRole('combobox', { name: 'Filter ingredient category' });
      await pantrySearch.fill('Afeti');
      await category.selectOption('Spices & Aromatics');
      const entry = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Dawadawa', exact: true }) });
      await entry.locator('summary').press('Enter');
      const dish = entry.getByRole('link').first();
      const dishId = await dish.getAttribute('id');
      const targetHref = await dish.getAttribute('href');
      assert.equal(targetHref, '#/recipe/VD-041');
      await dish.press('Enter');
      await page.locator('.recipe-reading h1').waitFor();
      await page.goBack();
      await pantrySearch.waitFor();
      assert.equal(await pantrySearch.inputValue(), 'Afeti', 'browser Back restores PantryReturn query');
      assert.equal(await category.inputValue(), 'Spices & Aromatics', 'browser Back restores PantryReturn category');
      assert.equal(await entry.locator('details').evaluate((el) => el.open), true, 'browser Back restores disclosure state');
      await page.waitForFunction((id) => document.activeElement?.id === id, dishId);
    }

    // 4. Pantry Techniques jump: consecutive jump while mounted, tab switch does not replay, revisit via nav resets to default.
    {
      const { palette, input } = await openPalette();
      await input.fill('asanka');
      const firstTech = palette.getByRole('group', { name: /^Techniques/ }).getByRole('option').first();
      const firstTitle = await firstTech.locator('strong').innerText();
      await firstTech.click();
      await palette.waitFor({ state: 'hidden' });
      const techSearch = page.getByRole('searchbox', { name: 'Find a technique' });
      await techSearch.waitFor();
      assert.equal(await techSearch.inputValue(), firstTitle);
      await page.waitForFunction(() => document.activeElement?.getAttribute('type') === 'search');

      // Second technique jump while already on Techniques tab.
      const second = await openPalette();
      await second.input.fill('tomato');
      const secondTech = second.palette.getByRole('group', { name: /^Techniques/ }).getByRole('option').first();
      const secondTitle = await secondTech.locator('strong').innerText();
      assert.notEqual(secondTitle, firstTitle);
      await secondTech.click();
      await second.palette.waitFor({ state: 'hidden' });
      assert.equal(await techSearch.inputValue(), secondTitle, 'second technique jump updates mounted PantryTechniques');

      // Switch tabs to Ingredients and back to Techniques -> old technique query must not replay.
      const sectionTabs = page.getByRole('group', { name: 'Kitchen handbook sections' });
      await sectionTabs.getByRole('button', { name: 'Ingredients', exact: true }).click();
      await page.getByRole('searchbox', { name: 'Search pantry ingredients' }).waitFor();
      await sectionTabs.getByRole('button', { name: 'Techniques', exact: true }).click();
      await techSearch.waitFor();
      assert.equal(await techSearch.inputValue(), '', 'switching tabs after a technique jump does not replay old query');

      // Navigate to Home and back to Pantry via site nav -> opens default Ingredients tab.
      await headerNav.getByRole('button', { name: 'Cook', exact: true }).click();
      await page.getByRole('button', { name: 'Start cooking', exact: true }).waitFor();
      await headerNav.getByRole('button', { name: 'Pantry', exact: true }).click();
      const pantrySearch = page.getByRole('searchbox', { name: 'Search pantry ingredients' });
      await pantrySearch.waitFor();
      assert.equal(await pantrySearch.inputValue(), '');
    }

    // 5. Atlas region & glossary jumps: consecutive in-place jump, clean revisit via site nav, and AtlasReturn on browser Back.
    {
      const { palette, input } = await openPalette();
      await input.fill('ashanti');
      await palette.getByRole('option', { name: /Atlas region/ }).first().click();
      await palette.waitFor({ state: 'hidden' });

      const regionSwitches = page.getByRole('group', { name: 'Regions quick switch' });
      await regionSwitches.waitFor();
      assert.equal(new URL(page.url()).hash, '#/atlas');
      assert.equal(
        await regionSwitches.getByRole('button', { name: 'Ashanti', exact: true }).getAttribute('aria-pressed'),
        'true',
      );
      await page.waitForFunction(() => document.activeElement?.classList.contains('atlas-map-heading'));

      // Consecutive Command Palette jump to Glossary term while already on Atlas.
      const second = await openPalette();
      await second.input.fill('asanka');
      await second.palette.getByRole('option', { name: /Asanka \/ Ayewa/ }).click();
      await second.palette.waitFor({ state: 'hidden' });
      const glossarySearch = page.locator('#glossary-search');
      assert.equal(await glossarySearch.inputValue(), 'Asanka / Ayewa');
      await page.waitForFunction(() => document.activeElement?.id === 'glossary-search');

      if (process.env.CAPTURE_SCREENSHOTS === '1') {
        await page.screenshot({ path: '/tmp/atlas-glossary-jump.png' });
      }

      // Navigate to Home and return to Atlas via site header navigation -> clean default view.
      await headerNav.getByRole('button', { name: 'Cook', exact: true }).click();
      await page.getByRole('button', { name: 'Start cooking', exact: true }).waitFor();
      await headerNav.getByRole('button', { name: 'Atlas', exact: true }).click();
      await regionSwitches.waitFor();
      assert.equal(
        await regionSwitches.getByRole('button', { name: 'Volta', exact: true }).getAttribute('aria-pressed'),
        'true',
        'revisiting Atlas via nav restores default Volta region',
      );
      assert.equal(await glossarySearch.inputValue(), '', 'revisiting Atlas via nav clears glossary query');
      assert.equal(await page.evaluate(() => window.scrollY), 0, 'revisiting Atlas via nav starts at top');

      // Jump to Glossary term, change filters, open recipe, press browser Back -> restores AtlasReturn.
      const third = await openPalette();
      await third.input.fill('asanka');
      await third.palette.getByRole('option', { name: /Asanka \/ Ayewa/ }).click();
      await third.palette.waitFor({ state: 'hidden' });
      assert.equal(await glossarySearch.inputValue(), 'Asanka / Ayewa');
      await page.waitForFunction(() => document.activeElement?.id === 'glossary-search');

      const languages = page.getByRole('region', { name: 'Languages of the Ghana table' });
      const langFilters = languages.getByRole('group', { name: 'Filter glossary by language' });
      const hausa = langFilters.getByRole('button', { name: 'Hausa', exact: true });
      await hausa.click();
      await glossarySearch.fill('Waakye');
      const termCard = languages.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Waakye', exact: true }) });
      await termCard.getByRole('button', { name: /^Cook Waakye/ }).click();
      await page.waitForURL((url) => url.hash === '#/recipe/VD-010');
      await page.getByRole('heading', { name: /Waakye/, level: 1 }).first().waitFor();
      await page.goBack();
      await glossarySearch.waitFor();
      await page.waitForFunction(() => document.activeElement?.id === 'atlas-return-term-Waakye');
      assert.equal(await hausa.getAttribute('aria-pressed'), 'true', 'browser Back restores AtlasReturn language filter');
      assert.equal(await glossarySearch.inputValue(), 'Waakye', 'browser Back restores AtlasReturn glossary query');
    }

    assert.deepEqual(writes, []);
    await context.close();
  }));
