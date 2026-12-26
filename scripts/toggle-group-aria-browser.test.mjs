import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withViteBrowser } from './lib/browser-test-harness.mjs';

test('HomeView, RecipeDetailView, DinnerClockView, and PartnersView expose ToggleGroup and disclosure ARIA semantics', { timeout: 90000 }, () =>
  withViteBrowser(async ({ browser, origin: base, isolate }) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
    page.setDefaultTimeout(9000);
    await isolate(page, { apiError: 'Preview only' });

    // 1. HomeView: Cooking mode ToggleGroup
    await page.goto(base + '/');
    const cookingModeGroup = page.getByRole('group', { name: 'Cooking mode' });
    await cookingModeGroup.waitFor();
    const mealKitBtn = cookingModeGroup.getByRole('button', { name: 'Meal kit', exact: true });
    const fromScratchBtn = cookingModeGroup.getByRole('button', { name: 'From scratch', exact: true });
    assert.equal(await fromScratchBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(await mealKitBtn.getAttribute('aria-pressed'), 'false');
    await mealKitBtn.click();
    assert.equal(await mealKitBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(await fromScratchBtn.getAttribute('aria-pressed'), 'false');
    await fromScratchBtn.click();
    assert.equal(await fromScratchBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(await mealKitBtn.getAttribute('aria-pressed'), 'false');

    // 2. RecipeDetailView: Unit system, Prep track, Local substitutions disclosure, Cook log verdict
    await page.goto(base + '/#/recipe/VD-009');
    const unitGroup = page.getByRole('group', { name: 'Unit system' });
    await unitGroup.waitFor();
    const usBtn = unitGroup.getByRole('button', { name: 'U.S.', exact: true });
    const metricBtn = unitGroup.getByRole('button', { name: 'Metric', exact: true });
    const initialUs = await usBtn.getAttribute('aria-pressed');
    assert(initialUs === 'true' || initialUs === 'false');
    await metricBtn.click();
    assert.equal(await metricBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(await usBtn.getAttribute('aria-pressed'), 'false');
    await usBtn.click();
    assert.equal(await usBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(await metricBtn.getAttribute('aria-pressed'), 'false');

    const prepGroup = page.getByRole('group', { name: 'Scratch or Box Kit' });
    await prepGroup.waitFor();
    const scratchTrack = prepGroup.getByRole('button', { name: 'From scratch', exact: true });
    const kitTrack = prepGroup.getByRole('button', { name: 'Box kit express', exact: true });
    assert.equal(await scratchTrack.getAttribute('aria-pressed'), 'true');
    assert.equal(await kitTrack.getAttribute('aria-pressed'), 'false');
    await kitTrack.click();
    assert.equal(await scratchTrack.getAttribute('aria-pressed'), 'false');
    assert.equal(await kitTrack.getAttribute('aria-pressed'), 'true');
    await scratchTrack.click();
    assert.equal(await scratchTrack.getAttribute('aria-pressed'), 'true');

    // Local substitutions disclosure (aria-expanded + aria-controls)
    const subButton = page.getByRole('button', { name: /^Local substitutions/ }).first();
    await subButton.waitFor();
    assert.equal(await subButton.getAttribute('aria-expanded'), 'false');
    const subControlsId = await subButton.getAttribute('aria-controls');
    assert(subControlsId && subControlsId.length > 0, 'local substitutions button must set aria-controls');
    assert.equal(await page.locator(`[id="${subControlsId}"]`).count(), 0);
    await subButton.click();
    const openSubButton = page.locator(`button[aria-controls="${subControlsId}"]`);
    assert.equal(await openSubButton.getAttribute('aria-expanded'), 'true');
    assert.equal(await page.locator(`[id="${subControlsId}"]`).count(), 1);
    await openSubButton.click();
    assert.equal(await openSubButton.getAttribute('aria-expanded'), 'false');
    assert.equal(await page.locator(`[id="${subControlsId}"]`).count(), 0);

    // Cook log verdict ToggleGroup (inside Kitchen journal drawer)
    await page.getByRole('button', { name: 'Kitchen journal', exact: true }).click();
    const journalDrawer = page.getByRole('dialog', { name: 'Kitchen journal' });
    await journalDrawer.waitFor();
    const verdictGroup = journalDrawer.getByRole('group', { name: 'Cook log verdict' });
    await verdictGroup.waitFor();
    const retestBtn = verdictGroup.getByRole('button', { name: 'Retest', exact: true });
    const savedBtn = verdictGroup.getByRole('button', { name: 'Saved', exact: true });
    const favoriteBtn = verdictGroup.getByRole('button', { name: 'House Favorite', exact: true });
    assert.equal(await savedBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(await retestBtn.getAttribute('aria-pressed'), 'false');
    assert.equal(await favoriteBtn.getAttribute('aria-pressed'), 'false');
    await favoriteBtn.click();
    assert.equal(await favoriteBtn.getAttribute('aria-pressed'), 'true');
    assert.equal(await savedBtn.getAttribute('aria-pressed'), 'false');
    await page.keyboard.press('Escape');
    await journalDrawer.waitFor({ state: 'hidden' });

    // 3. DinnerClockView: Voice cues, Rehearsal speed ToggleGroup, Gantt phase bars, Run-of-show buttons
    await page.goto(base + '/#/dinner/friday-jollof-fire');
    const voiceBtn = page.getByRole('button', { name: /^Voice cues/ });
    await voiceBtn.waitFor();
    assert.equal(await voiceBtn.getAttribute('aria-pressed'), 'false');
    await voiceBtn.click();
    assert.equal(await voiceBtn.getAttribute('aria-pressed'), 'true');
    await voiceBtn.click();
    assert.equal(await voiceBtn.getAttribute('aria-pressed'), 'false');

    const speedGroup = page.getByRole('group', { name: 'Clock rehearsal speed' });
    await speedGroup.waitFor();
    const speed1 = speedGroup.getByRole('button', { name: 'Live 1×', exact: true });
    const speed30 = speedGroup.getByRole('button', { name: '30×', exact: true });
    const speed120 = speedGroup.getByRole('button', { name: '120×', exact: true });
    assert.equal(await speed1.getAttribute('aria-pressed'), 'true');
    assert.equal(await speed30.getAttribute('aria-pressed'), 'false');
    assert.equal(await speed120.getAttribute('aria-pressed'), 'false');
    await speed30.click();
    assert.equal(await speed30.getAttribute('aria-pressed'), 'true');
    assert.equal(await speed1.getAttribute('aria-pressed'), 'false');

    // Gantt phase bars and Run-of-show inspect buttons
    const ganttBars = page.locator('.gantt-phase-bar');
    const rosButtons = page.locator('.clock-ros-row');
    assert((await ganttBars.count()) >= 2, 'expected at least 2 Gantt phase bars');
    assert((await rosButtons.count()) >= 2, 'expected at least 2 Run-of-show buttons');
    assert.equal(await page.locator('.gantt-phase-bar[aria-pressed="false"]').count(), await ganttBars.count());
    assert.equal(await page.locator('.clock-ros-row[aria-pressed="false"]').count(), await rosButtons.count());
    await rosButtons.nth(1).click();
    assert.equal(await rosButtons.nth(1).getAttribute('aria-pressed'), 'true');
    assert.equal(await rosButtons.nth(0).getAttribute('aria-pressed'), 'false');
    assert.equal(await page.locator('.gantt-phase-bar[aria-pressed="true"]').count(), 1);
    await ganttBars.nth(0).click();
    assert.equal(await ganttBars.nth(0).getAttribute('aria-pressed'), 'true');
    assert.equal(await ganttBars.nth(1).getAttribute('aria-pressed'), 'false');
    assert.equal(await page.locator('.clock-ros-row[aria-pressed="true"]').count(), 1);

    // 4. PartnersView: Hosting service choices and Example menu playbooks ToggleGroups
    await page.goto(base + '/#/partners');
    const hostChoiceGroup = page.getByRole('group', { name: 'How would you like to host?' });
    await hostChoiceGroup.waitFor();
    const hostButtons = hostChoiceGroup.getByRole('button');
    assert((await hostButtons.count()) >= 2, 'expected hosting service options');
    assert.equal(await hostButtons.nth(0).getAttribute('aria-pressed'), 'true');
    assert.equal(await hostButtons.nth(1).getAttribute('aria-pressed'), 'false');
    await hostButtons.nth(1).click();
    assert.equal(await hostButtons.nth(1).getAttribute('aria-pressed'), 'true');
    assert.equal(await hostButtons.nth(0).getAttribute('aria-pressed'), 'false');

    const playbookGroup = page.getByRole('group', { name: 'Set your table' });
    await playbookGroup.waitFor();
    const playbookButtons = playbookGroup.getByRole('button');
    assert((await playbookButtons.count()) >= 2, 'expected menu playbook options');
    assert.equal(await playbookButtons.nth(0).getAttribute('aria-pressed'), 'true');
    assert.equal(await playbookButtons.nth(1).getAttribute('aria-pressed'), 'false');
    await playbookButtons.nth(1).click();
    assert.equal(await playbookButtons.nth(1).getAttribute('aria-pressed'), 'true');
    assert.equal(await playbookButtons.nth(0).getAttribute('aria-pressed'), 'false');

    await page.close();
  }));
