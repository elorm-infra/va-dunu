import assert from 'node:assert/strict';
import test from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

const SCREENSHOT_DIR = process.env.VA_DUNU_MARKET_SWITCH_SCREENSHOT_DIR || '';

test('RecipeDetailView and KitDetailView preserve local state across market switches', { timeout: 90000 }, () =>
  withViteBrowser(async ({ browser, origin, isolate }) => {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 900 },
      colorScheme: 'light',
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    });
    page.setDefaultTimeout(9000);

    await page.addInitScript(() => {
      localStorage.setItem('va-dunu-v2-theme', JSON.stringify('light'));
      localStorage.setItem('va-dunu-v2-hub', JSON.stringify('us'));
      localStorage.removeItem('va-dunu-v2-cooklogs');
      localStorage.removeItem('va-dunu-v2-prep-checks');
    });
    await isolate(page);

    const hubSelect = page.locator('#global-hub-select');

    // --- 1. RecipeDetailView ---
    await page.goto(`${origin}/#/recipe/VD-009`);
    const reading = page.locator('.recipe-reading');
    await reading.getByRole('heading', { name: 'Party Jollof', exact: true }).first().waitFor();

    const unitGroup = reading.getByRole('group', { name: 'Unit system' });
    const usUnitBtn = unitGroup.getByRole('button', { name: 'U.S.', exact: true });
    const metricUnitBtn = unitGroup.getByRole('button', { name: 'Metric', exact: true });
    assert.equal(await usUnitBtn.getAttribute('aria-pressed'), 'true', 'Starts in U.S. units on US hub');

    // Adjust guest count in scratch mode.
    const guestStepper = reading.getByRole('group', { name: 'Adjust guest count' });
    const initialGuestsText = (await guestStepper.locator('.measure-inline').innerText()).trim();
    await guestStepper.getByRole('button', { name: 'More people' }).click();
    await guestStepper.getByRole('button', { name: 'More people' }).click();
    const updatedGuestsText = (await guestStepper.locator('.measure-inline').innerText()).trim();
    assert.notEqual(updatedGuestsText, initialGuestsText, 'Guest count incremented before market switch');

    const openKitchenJournal = async () => {
      await reading.getByRole('button', { name: 'Kitchen journal', exact: true }).click();
      const drawer = page.getByRole('dialog', { name: 'Kitchen journal' });
      await drawer.waitFor();
      return drawer;
    };

    const closeKitchenJournal = async (drawer) => {
      await page.keyboard.press('Escape');
      await drawer.waitFor({ state: 'hidden' });
    };

    const readPrivateNote = async () => {
      const drawer = await openKitchenJournal();
      const value = await drawer.getByRole('textbox', { name: 'Private kitchen note' }).inputValue();
      await closeKitchenJournal(drawer);
      return value;
    };

    // Enter an unsaved private kitchen note.
    const unsavedNote = 'Toast the tomato base 5 min longer for deeper smokiness';
    const initialJournalDrawer = await openKitchenJournal();
    await initialJournalDrawer.getByRole('textbox', { name: 'Private kitchen note' }).fill(unsavedNote);
    await closeKitchenJournal(initialJournalDrawer);

    // Switch market US (us) -> UK (metric): local state survives, unitSystem follows UK default (Metric).
    await hubSelect.selectOption('uk');
    assert.equal(await readPrivateNote(), unsavedNote, 'Unsaved cook-log note survives US -> UK switch');
    assert.equal(
      (await guestStepper.locator('.measure-inline').innerText()).trim(),
      updatedGuestsText,
      'Guest count survives US -> UK switch'
    );
    assert.equal(await metricUnitBtn.getAttribute('aria-pressed'), 'true', 'unitSystem updates to Metric on UK hub');
    assert.match(await reading.innerText(), /United Kingdom \(Metric\)/, 'Recipe hub label updates to United Kingdom');

    // Switch prep mode to Box kit express, then switch UK (metric) -> Ghana (metric).
    const prepGroup = reading.getByRole('group', { name: 'Scratch or Box Kit' });
    const kitPrepBtn = prepGroup.getByRole('button', { name: 'Box kit express', exact: true });
    await kitPrepBtn.click();
    assert.equal(await kitPrepBtn.getAttribute('aria-pressed'), 'true');

    await hubSelect.selectOption('gh');
    assert.equal(await readPrivateNote(), unsavedNote, 'Unsaved cook-log note survives UK -> GH switch');
    assert.equal(await kitPrepBtn.getAttribute('aria-pressed'), 'true', 'Prep mode survives UK -> GH switch');
    assert.equal(await metricUnitBtn.getAttribute('aria-pressed'), 'true', 'unitSystem stays Metric on GH hub');
    assert.match(await reading.innerText(), /Ghana \(Metric\)/, 'Recipe hub label updates to Ghana');

    // Manually toggle unitSystem to U.S., then switch GH (metric) -> EU (metric): manual override persists.
    await usUnitBtn.click();
    assert.equal(await usUnitBtn.getAttribute('aria-pressed'), 'true');

    await hubSelect.selectOption('eu');
    assert.equal(await readPrivateNote(), unsavedNote, 'Unsaved note survives GH -> EU switch');
    assert.equal(await kitPrepBtn.getAttribute('aria-pressed'), 'true', 'Prep mode survives GH -> EU switch');
    assert.equal(await usUnitBtn.getAttribute('aria-pressed'), 'true', 'Manual U.S. override persists on EU hub');
    assert.match(await reading.innerText(), /European Union \(U\.S\.\)/, 'Recipe hub label updates while keeping U.S. override');

    if (SCREENSHOT_DIR) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: `${SCREENSHOT_DIR}/recipe-after-market-switch.png`, fullPage: false });
    }

    // Navigating to a different recipe resets local state and reverts unitSystem to the active hub default (EU -> Metric).
    await page.goto(`${origin}/#/recipe/VD-001`);
    await reading.getByRole('heading', { level: 1 }).first().waitFor();
    await page.waitForFunction(() => !document.querySelector('.recipe-reading h1')?.textContent?.includes('Party Jollof'));
    assert.equal(
      await reading.getByRole('group', { name: 'Unit system' }).getByRole('button', { name: 'Metric', exact: true }).getAttribute('aria-pressed'),
      'true',
      'Navigating to a new recipe resets unitSystem to active hub default (Metric)'
    );
    assert.equal(
      await readPrivateNote(),
      '',
      'Navigating to a new recipe clears previous unsaved cook-log note'
    );

    // --- 2. KitDetailView ---
    await hubSelect.selectOption('us');
    await page.goto(`${origin}/#/kit/KIT-JOLLOF`);
    const kitDetail = page.locator('.kit-edit');
    await kitDetail.getByRole('heading', { name: 'Party Jollof Box Kit', exact: true }).waitFor();

    const gatheringRadio = kitDetail.getByRole('radio', { name: /^Gathering/ });
    await gatheringRadio.check();
    assert.equal(await gatheringRadio.isChecked(), true);

    const spiceSelect = kitDetail.getByLabel('Spice level');
    await spiceSelect.selectOption('Accra Fire');
    assert.equal(await spiceSelect.inputValue(), 'Accra Fire');

    const priceLine = kitDetail.locator('.kit-edit-price');
    const contentsRegion = kitDetail.getByRole('region', { name: 'What’s inside' });
    assert.match(await priceLine.innerText(), /\$\d+/, 'US hub displays USD price');
    const usContentsText = await contentsRegion.innerText();

    // Switch market US -> UK: sizeId and heatPref survive, currency & weights update to GBP/metric.
    await hubSelect.selectOption('uk');
    assert.equal(await gatheringRadio.isChecked(), true, 'Kit box size survives US -> UK switch');
    assert.equal(await spiceSelect.inputValue(), 'Accra Fire', 'Kit spice preference survives US -> UK switch');
    assert.match(await priceLine.innerText(), /£\d+/, 'UK hub updates kit price to GBP');
    assert.notEqual(await contentsRegion.innerText(), usContentsText, 'UK hub updates kit weights to metric');

    // Switch market UK -> GH: sizeId and heatPref survive, currency updates to GHS.
    await hubSelect.selectOption('gh');
    assert.equal(await gatheringRadio.isChecked(), true, 'Kit box size survives UK -> GH switch');
    assert.equal(await spiceSelect.inputValue(), 'Accra Fire', 'Kit spice preference survives UK -> GH switch');
    assert.match(await priceLine.innerText(), /GH₵/, 'Ghana hub updates kit price to GHS');

    if (SCREENSHOT_DIR) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: `${SCREENSHOT_DIR}/kit-after-market-switch.png`, fullPage: false });
    }

    // Navigating to a different kit resets box size and spice preference.
    await page.goto(`${origin}/#/kit/KIT-CHICHINGA`);
    await kitDetail.getByRole('heading', { level: 1 }).waitFor();
    await page.waitForFunction(() => !document.querySelector('.kit-edit h1')?.textContent?.includes('Party Jollof'));
    assert.equal(
      await kitDetail.getByRole('radio', { name: /^Table/ }).isChecked(),
      true,
      'Navigating to a different kit resets box size to Table'
    );
    assert.equal(
      await kitDetail.getByLabel('Spice level').inputValue(),
      'House Medium',
      'Navigating to a different kit resets spice preference to House Medium'
    );

    await page.close();
  })
);
