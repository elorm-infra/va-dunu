import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

// Load the same TypeScript modules as the PWA, using the repo's existing toolchain.
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());
const {
  DinnerClock,
  buildOrchestratedDinnerPlan,
  buildDinnerClockBundleSummary,
  buildDinnerClockBundleCartItems,
  recipeForTable,
  getRecipeStepSegments,
  RECIPE_BY_ID,
  ALL_RECIPES,
  formatScaledAmount,
  normalizeUsVolumeFromTeaspoons,
  toKitchenFraction,
  stripInternalRecipeIds,
  FORGE_HARDWARE,
  PRODUCT_BY_ID,
  KITCHEN_EQUIPMENT,
  EQUIPMENT_FTC_DISCLOSURE,
  HOSTING_PLAYBOOKS,
  GLOBAL_HUBS,
  CERTIFIED_PARTNERS,
  MEAL_KITS,
  HUB_BY_ID,
  DINNER_PRESETS,
  GHANA_REGIONS,
  INGREDIENT_TRAILS,
  PANTRY_INGREDIENTS,
  getProvidersForHub,
  getKitTier,
  getScaledKitComponents,
  computeKitPriceUsd,
  computePerPlateUsd,
  computeThreeBoxBundle,
  THREE_BOX_BUNDLE_BOX_SIZES,
  THREE_BOX_BUNDLE_SPICE_LEVELS,
  THREE_BOX_BUNDLE_FULL_NOTICE,
  THREE_BOX_BUNDLE_PREVIEW_NAME,
  createThreeBoxBundleState,
  getThreeBoxBundleSummary,
  addThreeBoxBundleKit,
  removeThreeBoxBundleSlot,
  removeThreeBoxBundleKit,
  setThreeBoxBundleSize,
  setThreeBoxBundleSpiceLevel,
  markThreeBoxBundleSaved,
  resetThreeBoxBundle,
  buildThreeBoxBundleCartItem,
  normalizeForSpeech,
  pickBestWebVoice,
  splitIntoNaturalChunks,
  makeStepClipId,
  makeDishClipId,
  makePhraseClipId,
} = await vite.ssrLoadModule('/packages/core/src/index.ts');

test('elapsed wall time, pause, rehearsal, seek, completion and reset', () => {
  let now = 0;
  const clock = new DinnerClock(600, () => now);
  assert.equal(clock.getSnapshot().speed, 1);
  clock.toggle();
  now += 90_000; // No ticker ran while the screen was asleep.
  clock.toggle();
  assert.equal(clock.getSnapshot().remainingSeconds, 510);
  now += 50_000;
  clock.toggle();
  now += 10_000;
  clock.setSpeed(30);
  now += 2_000;
  clock.toggle();
  assert.equal(clock.getSnapshot().remainingSeconds, 440);
  clock.seek(30);
  clock.toggle();
  now += 2_000;
  clock.toggle();
  assert.deepEqual(clock.getSnapshot(), { running: false, remainingSeconds: 0, speed: 30 });
  clock.reset();
  assert.deepEqual(clock.getSnapshot(), { running: false, remainingSeconds: 600, speed: 1 });
});

test('DinnerClock clamps backward 60s wall-clock jumps and publishes immediately on sync()', () => {
  let now = 1_000_000;
  const clock = new DinnerClock(600, () => now);
  let notifications = 0;
  const unsubscribe = clock.subscribe(() => {
    notifications += 1;
  });
  try {
    clock.toggle();
    assert.equal(clock.getSnapshot().remainingSeconds, 600);
    // Advance 30 seconds and sync immediately without waiting for setInterval.
    now += 30_000;
    clock.sync();
    assert.equal(clock.getSnapshot().remainingSeconds, 570);
    const afterAdvanceNotifications = notifications;

    // Simulate a backward wall-clock jump of 60 seconds (e.g. NTP/DST adjustment).
    now -= 60_000;
    clock.sync();
    assert.equal(
      clock.getSnapshot().remainingSeconds,
      570,
      'backward wall-clock jump must never inflate remainingSeconds',
    );
    assert.equal(notifications, afterAdvanceNotifications);

    // Pausing during a backward jump must also never inflate remainingSeconds.
    clock.toggle();
    assert.equal(clock.getSnapshot().remainingSeconds, 570);
    assert.equal(clock.getSnapshot().running, false);

    // Resume and jump forward 120 seconds, then sync immediately.
    clock.toggle();
    now += 120_000;
    clock.sync();
    assert.equal(clock.getSnapshot().remainingSeconds, 450);
  } finally {
    unsubscribe();
  }
});

test('every recipe timeline fits its timers, without shortening a cook to meet a serving time', () => {
  for (const recipe of ALL_RECIPES) {
    for (const mode of recipe.kitMode ? ['scratch', 'kit'] : ['scratch']) {
      const plan = buildOrchestratedDinnerPlan([{ recipeId: recipe.id, mode }], 6, 'us');
      const phases = plan.phases;
      assert.ok(phases.every(p => p.durationMinutes > 0 && p.durationMinutes >= (p.timerMinutes ?? 0)), recipe.title);
      assert.equal(phases.reduce((sum, p) => sum + p.durationMinutes, 0), plan.dishes[0].effectiveMinutes);
      assert.equal(plan.totalLeadMinutes, phases[0].startBeforeServe);
      for (let i = 1; i < phases.length; i++) assert.equal(phases[i-1].endBeforeServe, phases[i].startBeforeServe);
    }
  }
  const plan = buildOrchestratedDinnerPlan([{ recipeId: 'VD-009', mode: 'kit' }], 6, 'us');
  assert.equal(plan.totalLeadMinutes, 60);
  assert.equal(plan.phases.find(step => step.timerMinutes === 35).durationMinutes, 35);
  assert.equal(plan.minutesSavedByKits, 45);
});

test('jollof stock reconciles in US and metric recipes, shopping lists and the dinner clock', () => {
  const base = RECIPE_BY_ID['VD-009'];
  const us = recipeForTable(base, 6, 'us');
  assert.match(us.method[1].instruction, /1 cup hot stock/);
  assert.match(us.method[2].instruction, /1\/4 cup hot stock/);
  assert.match(us.ingredients.find(i => i.portionKey === 'stock').prep, /1\/4 cup/);
  const metric = recipeForTable(us, 6, 'metric');
  assert.match(metric.method[1].instruction, /240 ml hot stock/);
  assert.match(metric.method[2].instruction, /60 ml hot stock/);
  assert.match(metric.kitMode.freshItemsNeeded[0], /450 ml/);
  assert.match(metric.kitMode.expressSteps[1].instruction, /360 ml hot stock.*90 ml/);
  const plan = buildOrchestratedDinnerPlan([{ recipeId: base.id, mode: 'scratch' }], 6, 'metric');
  assert.equal(plan.phases[1].instruction, metric.method[1].instruction);
  const single = recipeForTable(base, 1, 'us');
  assert.match(single.method[2].instruction, /2 tsp/);
  for (const recipe of ALL_RECIPES) {
    for (const guests of [1, 6, 40]) {
      assert.doesNotMatch(JSON.stringify(recipeForTable(recipe, guests, 'metric')), /\{\{\w/);
    }
  }
});

test('sensory coaching follows the step and dish', () => {
  const jollof = RECIPE_BY_ID['VD-009'];
  assert.equal(jollof.method[0].sensoryGuide, undefined);
  assert.equal(jollof.method[1].sensoryGuide, 'tomato');
  assert.equal(RECIPE_BY_ID['VD-035'].method[1].sensoryGuide, 'sobolo');
  assert.equal(RECIPE_BY_ID['VD-031'].method[2].sensoryGuide, 'fire');
});

test('culinary unit normalizer eliminates awkward tsp overflows and fractional leaves', () => {
  // Formerly produced "2 cups + 44 tsp" and "8 cups + 38 1/3 tsp"
  assert.doesNotMatch(normalizeUsVolumeFromTeaspoons(96 + 44), /\b\d{2,}\s*tsp\b/);
  assert.doesNotMatch(normalizeUsVolumeFromTeaspoons(8 * 48 + 38.33), /\b\d{2,}\s*tsp\b/);
  assert.equal(normalizeUsVolumeFromTeaspoons(8 * 48 + 38.33), '8 3/4 cups');
  assert.equal(formatScaledAmount(2, 'leaves', 7 / 8), '2 leaves');
  assert.equal(formatScaledAmount(1, 'leaf', 0.4), '1 leaf');
  assert.equal(formatScaledAmount(2, 'tsp', 6), '1/4 cup');

  // Sweep all published recipes across awkward guest counts (1, 3, 5, 7, 11, 17, 40)
  for (const recipe of ALL_RECIPES) {
    for (const guests of [1, 3, 5, 7, 11, 17, 40]) {
      const scaled = recipeForTable(recipe, guests, 'us');
      const scale = guests / recipe.baseServings;
      for (const ing of scaled.ingredients) {
        const formatted = formatScaledAmount(ing.usAmount, ing.usUnit, scale);
        assert.doesNotMatch(formatted, /(?<![/\d])([3-9]|\d{2,})\s+tsp\b/, `${recipe.id} ${ing.name} -> ${formatted}`);
        assert.doesNotMatch(formatted, /\d+\/\d+\s+leaves\b/, `${recipe.id} ${ing.name} -> ${formatted}`);
      }
      for (const step of scaled.method) {
        assert.doesNotMatch(step.instruction, /(?<![/\d])([3-9]|\d{2,})\s+tsp\b/, `${recipe.id} step -> ${step.instruction}`);
      }
    }
  }
});

test('small-batch US volumes floor to Pinch (< 1/8 tsp) and never render 0 tsp or 0', () => {
  assert.equal(normalizeUsVolumeFromTeaspoons(0.02), 'Pinch (< 1/8 tsp)');
  assert.equal(normalizeUsVolumeFromTeaspoons(0.0624), 'Pinch (< 1/8 tsp)');
  assert.equal(normalizeUsVolumeFromTeaspoons(0.0625), '1/8 tsp');
  assert.equal(normalizeUsVolumeFromTeaspoons(0.125), '1/8 tsp');
  assert.equal(toKitchenFraction(0.0625), '1/8');
  assert.notEqual(toKitchenFraction(0.01), '0');
  assert.equal(formatScaledAmount(0.125, 'tsp', 1 / 6), 'Pinch (< 1/8 tsp)');
  assert.equal(formatScaledAmount(0.5, 'tsp', 1 / 12), 'Pinch (< 1/8 tsp)');
});

test('CI scaling drift sweep: all 54 recipes scale cleanly across 1..40 guests in US and metric with zero hardcoded batch step amounts', () => {
  // Literal per-portion / mold / scoop / pour dimensions that intentionally stay fixed regardless of batch size
  const LITERAL_PORTION_ALLOWLIST = [
    /\b30\s*g\b/i, // VD-002 ice-cube tray mold size
    /\b1\s+cup\s+hot\s+mashed\s+rice\b/i, // VD-019 individual rice-ball scoop
    /\b3-tbsp\s+mounds\b/i, // VD-048 individual tatale pancake scoop
    /\b1\/3\s+cup\s+batter\b/i, // VD-054 individual leaf packet scoop
    /\b4-oz\s+(?:servings|pours)\b/i, // VD-036 / VD-037 individual cocktail pour
    /\b2\s+tbsp\s+extra\s+flour/i, // rescue/failure mode guidance (not in method)
  ];
  const BATCH_AMOUNT_IN_STEP_RE =
    /\b\d+(?:[./]\d+)?(?:\s+\d+\/\d+)?\s*(?:cups?|tbsp|tsp|tablespoons?|teaspoons?|ml|l|liters?|g|kg|oz|lbs?|pounds?)\b/i;

  assert.equal(ALL_RECIPES.length, 54);

  for (const recipe of ALL_RECIPES) {
    // 1. Check authored method steps (base vs 2x batch) for un-templated batch culinary amounts
    const atBase = recipeForTable(recipe, recipe.baseServings, 'us');
    const atDouble = recipeForTable(recipe, recipe.baseServings * 2, 'us');

    for (let idx = 0; idx < recipe.method.length; idx++) {
      const baseInstruction = atBase.method[idx].instruction;
      const doubleInstruction = atDouble.method[idx].instruction;
      const doubleSegments = getRecipeStepSegments(recipe, idx, 'scratch', recipe.baseServings * 2, 'us');
      // Only inspect static (non-templated) text segments for leaked hardcoded batch culinary amounts
      const staticText = doubleSegments
        .filter((s) => !s.isScaledAmount)
        .map((s) => s.text)
        .join(' ');
      const cleanedStatic = LITERAL_PORTION_ALLOWLIST.reduce((acc, rx) => acc.replace(rx, ''), staticText);
      const match = cleanedStatic.match(BATCH_AMOUNT_IN_STEP_RE);
      assert.equal(
        match,
        null,
        `Un-templated batch culinary amount "${match?.[0]}" in ${recipe.id} step ${idx + 1}: "${baseInstruction}"`
      );

      // If the step has scaled tokens, doubling servings must actually change the rendered instruction
      const hasTokens = doubleSegments.some((s) => s.isScaledAmount);
      if (hasTokens) {
        assert.notEqual(
          doubleInstruction,
          baseInstruction,
          `${recipe.id} step ${idx + 1} has template tokens but did not change when doubled`
        );
      }
    }

    // 2. Sweep all guest counts 1..40 in both US and metric
    for (const unitSystem of ['us', 'metric']) {
      for (let guests = 1; guests <= 40; guests++) {
        const scaled = recipeForTable(recipe, guests, unitSystem);
        const scale = guests / recipe.baseServings;

        for (const ing of scaled.ingredients) {
          const baseAmt = unitSystem === 'us' ? ing.usAmount : ing.metricAmount;
          const unit = unitSystem === 'us' ? ing.usUnit : ing.metricUnit;
          if (baseAmt !== null && baseAmt > 0) {
            const formatted = formatScaledAmount(baseAmt, unit, scale);
            assert.notEqual(formatted, '0', `${recipe.id} (${guests} ${unitSystem}) ${ing.name} rendered "0"`);
            assert.doesNotMatch(
              formatted,
              /^0\s+(?:tsp|tbsp|cup|cups|oz|lb|g|kg|ml|l)\b/i,
              `${recipe.id} (${guests} ${unitSystem}) ${ing.name} rendered "${formatted}"`
            );
          }
        }

        for (const step of scaled.method) {
          assert.doesNotMatch(step.instruction, /\{\{[^}]+\}\}/, `Unresolved token in ${recipe.id} (${guests} ${unitSystem})`);
          assert.doesNotMatch(
            step.instruction,
            /\b0\s+(?:tsp|tbsp|cups?|oz|lbs?|g|kg|ml|l)\b/i,
            `Zero quantity in ${recipe.id} (${guests} ${unitSystem}) step: "${step.instruction}"`
          );
        }
      }
    }
  }
});

test('Box Kit Express scales all 11 kits across 1..6 boxes in US and metric and highlights scaled step segments', () => {
  const kitRecipes = ALL_RECIPES.filter((r) => Boolean(r.kitMode));
  assert.equal(kitRecipes.length, 11);

  for (const recipe of kitRecipes) {
    assert.ok(
      recipe.kitMode.baseBoxServings > 0,
      `${recipe.id} kitMode must define positive baseBoxServings`
    );

    for (const unitSystem of ['us', 'metric']) {
      const oneBox = recipeForTable(recipe, recipe.kitMode.baseBoxServings, unitSystem, 1);
      const twoBoxes = recipeForTable(recipe, recipe.kitMode.baseBoxServings * 2, unitSystem, 2);

      // Included items must scale from 1 box to 2 boxes
      assert.notDeepEqual(
        twoBoxes.kitMode.includedInBox,
        oneBox.kitMode.includedInBox,
        `${recipe.id} (${unitSystem}) includedInBox should scale between 1 and 2 boxes`
      );
      // Fresh items must scale from 1 box to 2 boxes
      assert.notDeepEqual(
        twoBoxes.kitMode.freshItemsNeeded,
        oneBox.kitMode.freshItemsNeeded,
        `${recipe.id} (${unitSystem}) freshItemsNeeded should scale between 1 and 2 boxes`
      );

      for (let boxes = 1; boxes <= 6; boxes++) {
        const guests = boxes * recipe.kitMode.baseBoxServings;
        const scaled = recipeForTable(recipe, guests, unitSystem, boxes);
        const kitCopy = [
          ...scaled.kitMode.includedInBox,
          ...scaled.kitMode.freshItemsNeeded,
          ...scaled.kitMode.expressSteps.map((s) => s.instruction),
        ].join('\n');
        assert.doesNotMatch(kitCopy, /\{\{[^}]+\}\}/, `Unresolved kit token in ${recipe.id} (${boxes} boxes, ${unitSystem})`);
        assert.doesNotMatch(
          kitCopy,
          /\b0\s+(?:tsp|tbsp|cups?|oz|lbs?|g|kg|ml|l)\b/i,
          `Zero kit quantity in ${recipe.id} (${boxes} boxes, ${unitSystem})`
        );
      }
    }
  }

  // Spot-check Waakye (VD-010) at 2 boxes (16 people) in US units
  const waakye = RECIPE_BY_ID['VD-010'];
  const waakyeTwo = recipeForTable(waakye, 16, 'us', 2);
  assert.equal(waakye.kitMode.baseBoxServings, 8);
  assert.match(waakyeTwo.kitMode.includedInBox[0], /^2 packs /);
  assert.match(waakyeTwo.kitMode.includedInBox[1], /^2 sets /);
  assert.match(waakyeTwo.kitMode.includedInBox[2], /^2 pouches /);
  assert.match(waakyeTwo.kitMode.freshItemsNeeded[0], /^12 cups /);
  assert.match(waakyeTwo.kitMode.freshItemsNeeded[1], /^For 16\b/);
  assert.match(waakyeTwo.kitMode.expressSteps[0].instruction, /8 cups water/);
  assert.match(waakyeTwo.kitMode.expressSteps[1].instruction, /4 cups hot water/);

  const segments = getRecipeStepSegments(waakye, 0, 'kit', 16, 'us', 2);
  assert.ok(
    segments.some((s) => s.isScaledAmount && s.text === '8 cups'),
    'Waakye 2-box step 1 should highlight "8 cups" as a scaled segment'
  );
  const oneBoxSegments = getRecipeStepSegments(waakye, 0, 'kit', 8, 'us', 1);
  assert.ok(
    oneBoxSegments.every((s) => !s.isScaledAmount),
    'Waakye 1-box step 1 should not highlight quantities at baseline 1x'
  );
});

test('Dinner Clock scales all 11 Box Kit recipes by whole boxes across 1x, 2x, 3x in US and metric without capping at 6', () => {
  const kitRecipes = ALL_RECIPES.filter((r) => Boolean(r.kitMode));
  assert.equal(kitRecipes.length, 11);

  for (const unitSystem of ['us', 'metric']) {
    let recipesWithScaledExpressSteps = 0;

    for (const recipe of kitRecipes) {
      const baseBoxServings = recipe.kitMode.baseBoxServings;
      const kitProductId = recipe.kitMode.kitProductId;

      const plan1x = buildOrchestratedDinnerPlan([{ recipeId: recipe.id, mode: 'kit' }], baseBoxServings, unitSystem);
      const plan2x = buildOrchestratedDinnerPlan([{ recipeId: recipe.id, mode: 'kit' }], baseBoxServings * 2, unitSystem);
      const plan3x = buildOrchestratedDinnerPlan([{ recipeId: recipe.id, mode: 'kit' }], baseBoxServings * 3, unitSystem);

      assert.equal(plan1x.dishes[0].kitBoxes, 1, `${recipe.id} (${unitSystem}) 1x kitBoxes`);
      assert.equal(plan2x.dishes[0].kitBoxes, 2, `${recipe.id} (${unitSystem}) 2x kitBoxes`);
      assert.equal(plan3x.dishes[0].kitBoxes, 3, `${recipe.id} (${unitSystem}) 3x kitBoxes`);

      assert.deepEqual(plan1x.recommendedKitProductIds, [kitProductId]);
      assert.equal(plan1x.recommendedKitQuantities[kitProductId], 1);
      assert.equal(plan2x.recommendedKitQuantities[kitProductId], 2);
      assert.equal(plan3x.recommendedKitQuantities[kitProductId], 3);

      // Exact parity with recipeForTable(..., boxes) for 1x, 2x, 3x
      const expected1x = recipeForTable(recipe, baseBoxServings, unitSystem, 1);
      const expected2x = recipeForTable(recipe, baseBoxServings * 2, unitSystem, 2);
      const expected3x = recipeForTable(recipe, baseBoxServings * 3, unitSystem, 3);
      assert.deepEqual(plan1x.dishes[0].recipe.kitMode, expected1x.kitMode);
      assert.deepEqual(plan2x.dishes[0].recipe.kitMode, expected2x.kitMode);
      assert.deepEqual(plan3x.dishes[0].recipe.kitMode, expected3x.kitMode);

      // Included items and fresh items must scale at 2x and 3x relative to 1x
      assert.notDeepEqual(
        plan2x.dishes[0].recipe.kitMode.includedInBox,
        plan1x.dishes[0].recipe.kitMode.includedInBox,
        `${recipe.id} (${unitSystem}) includedInBox should scale at 2x`
      );
      assert.notDeepEqual(
        plan3x.dishes[0].recipe.kitMode.includedInBox,
        plan2x.dishes[0].recipe.kitMode.includedInBox,
        `${recipe.id} (${unitSystem}) includedInBox should scale at 3x`
      );
      assert.notDeepEqual(
        plan2x.dishes[0].recipe.kitMode.freshItemsNeeded,
        plan1x.dishes[0].recipe.kitMode.freshItemsNeeded,
        `${recipe.id} (${unitSystem}) freshItemsNeeded should scale at 2x`
      );
      assert.notDeepEqual(
        plan3x.dishes[0].recipe.kitMode.freshItemsNeeded,
        plan2x.dishes[0].recipe.kitMode.freshItemsNeeded,
        `${recipe.id} (${unitSystem}) freshItemsNeeded should scale at 3x`
      );

      // Verify templated expressSteps scale across 1x -> 2x -> 3x
      const steps1x = plan1x.dishes[0].recipe.kitMode.expressSteps.map((s) => s.instruction);
      const steps2x = plan2x.dishes[0].recipe.kitMode.expressSteps.map((s) => s.instruction);
      const steps3x = plan3x.dishes[0].recipe.kitMode.expressSteps.map((s) => s.instruction);
      if (JSON.stringify(steps1x) !== JSON.stringify(steps2x)) {
        recipesWithScaledExpressSteps += 1;
        assert.notDeepEqual(
          steps3x,
          steps2x,
          `${recipe.id} (${unitSystem}) expressSteps should continue scaling at 3x`
        );
      }

      // Scheduled phases and fresh items must have no unresolved tokens or zero quantities
      for (const [boxes, plan] of [[1, plan1x], [2, plan2x], [3, plan3x]]) {
        const renderedCopy = [
          ...plan.dishes[0].recipe.kitMode.includedInBox,
          ...plan.dishes[0].recipe.kitMode.freshItemsNeeded,
          ...plan.dishes[0].recipe.kitMode.expressSteps.map((s) => s.instruction),
          ...plan.phases.map((p) => p.instruction),
        ].join('\n');
        assert.doesNotMatch(
          renderedCopy,
          /\{\{[^}]+\}\}/,
          `Unresolved template token in ${recipe.id} (${boxes} boxes, ${unitSystem})`
        );
        assert.doesNotMatch(
          renderedCopy,
          /\b0\s+(?:tsp|tbsp|cups?|oz|lbs?|g|kg|ml|l)\b/i,
          `Zero quantity in ${recipe.id} (${boxes} boxes, ${unitSystem})`
        );
      }
    }

    assert.equal(
      recipesWithScaledExpressSteps,
      9,
      `Expected all 9 kits with templated expressSteps to scale in ${unitSystem}`
    );
  }

  // Scratch mode leaves kitBoxes undefined and does not add kit quantities
  const scratchPlan = buildOrchestratedDinnerPlan([{ recipeId: 'VD-010', mode: 'scratch' }], 16, 'us');
  assert.equal(scratchPlan.dishes[0].kitBoxes, undefined);
  assert.deepEqual(scratchPlan.recommendedKitProductIds, []);
  assert.deepEqual(scratchPlan.recommendedKitQuantities, {});

  // Do not cap kitBoxes at 6: 30 guests with a 4-serving kit requires 8 boxes
  const thirtyGuestBanku = buildOrchestratedDinnerPlan([{ recipeId: 'VD-015', mode: 'kit' }], 30, 'us');
  assert.equal(thirtyGuestBanku.dishes[0].kitBoxes, 8);
  assert.equal(thirtyGuestBanku.recommendedKitQuantities['KIT-BANKU'], 8);
});

test('Dinner Clock deduplicates shared kits to max box count and computes scaled bundle totals and bag quantities', () => {
  // Coastal Banku preset pair: VD-015 and VD-032 share KIT-BANKU (baseBoxServings = 4)
  const coastal12 = buildOrchestratedDinnerPlan(
    [
      { recipeId: 'VD-015', mode: 'kit' },
      { recipeId: 'VD-032', mode: 'kit' },
      { recipeId: 'VD-004', mode: 'scratch' },
    ],
    12,
    'us'
  );
  assert.equal(coastal12.dishes[0].kitBoxes, 3);
  assert.equal(coastal12.dishes[1].kitBoxes, 3);
  assert.equal(coastal12.dishes[2].kitBoxes, undefined);
  assert.deepEqual(coastal12.recommendedKitProductIds, ['KIT-BANKU']);
  assert.equal(coastal12.recommendedKitQuantities['KIT-BANKU'], 3);

  const coastalSummary = buildDinnerClockBundleSummary(coastal12);
  const bankuProduct = PRODUCT_BY_ID['KIT-BANKU'];
  assert.equal(coastalSummary.items.length, 1);
  assert.equal(coastalSummary.items[0].quantity, 3);
  assert.equal(coastalSummary.items[0].lineTotalUsd, bankuProduct.priceUsd * 3);
  assert.equal(coastalSummary.totalUsd, bankuProduct.priceUsd * 3);
  assert.equal(coastalSummary.totalBoxes, 3);

  const coastalCartItems = buildDinnerClockBundleCartItems(coastal12);
  assert.equal(coastalCartItems.length, 1);
  assert.equal(coastalCartItems[0].productId, 'KIT-BANKU');
  assert.equal(coastalCartItems[0].unitPriceUsd, bankuProduct.priceUsd);
  assert.equal(coastalCartItems[0].quantity, 3);

  // Mixed portions on shared kit should take the maximum required box count
  const mixedShared = buildOrchestratedDinnerPlan(
    [
      { recipeId: 'VD-015', mode: 'kit', portions: 12 },
      { recipeId: 'VD-032', mode: 'kit', portions: 8 },
    ],
    8,
    'us'
  );
  assert.equal(mixedShared.dishes[0].kitBoxes, 3);
  assert.equal(mixedShared.dishes[1].kitBoxes, 2);
  assert.equal(mixedShared.recommendedKitQuantities['KIT-BANKU'], 3);

  // Multi-kit bundle (Weeknight Gob3 for 18 guests: VD-012 KIT-REDRED baseBoxServings=6 -> 3 boxes, VD-035 PANTRY-SOBOLO baseBoxServings=12 -> 2 boxes)
  const multiKit18 = buildOrchestratedDinnerPlan(
    [
      { recipeId: 'VD-012', mode: 'kit' },
      { recipeId: 'VD-035', mode: 'kit' },
    ],
    18,
    'us'
  );
  assert.equal(multiKit18.dishes[0].kitBoxes, 3);
  assert.equal(multiKit18.dishes[1].kitBoxes, 2);
  assert.deepEqual(multiKit18.recommendedKitQuantities, {
    'KIT-REDRED': 3,
    'PANTRY-SOBOLO': 2,
  });

  const multiSummary = buildDinnerClockBundleSummary(multiKit18);
  const expectedTotal =
    PRODUCT_BY_ID['KIT-REDRED'].priceUsd * 3 + PRODUCT_BY_ID['PANTRY-SOBOLO'].priceUsd * 2;
  assert.equal(multiSummary.totalUsd, expectedTotal);
  assert.equal(multiSummary.totalBoxes, 5);

  const multiCartItems = buildDinnerClockBundleCartItems(multiKit18);
  assert.deepEqual(
    multiCartItems.map((item) => ({ productId: item.productId, quantity: item.quantity })),
    [
      { productId: 'KIT-REDRED', quantity: 3 },
      { productId: 'PANTRY-SOBOLO', quantity: 2 },
    ]
  );
});

test('no raw internal VD-xxx IDs leak into user-facing recipe or dinner clock copy', () => {
  assert.equal(stripInternalRecipeIds('Fix VD-003 before combining.'), 'Fix Tomato Stew Base before combining.');
  assert.equal(stripInternalRecipeIds('Serve with Fufu (VD-018) or Banku (VD-015).'), 'Serve with Fufu or Banku.');
  assert.equal(stripInternalRecipeIds('VD-008 Sobolo Concentrate'), 'Sobolo Concentrate');

  for (const recipe of ALL_RECIPES) {
    const userCopy = [
      recipe.title,
      recipe.descriptor,
      recipe.promise,
      recipe.identityNote,
      recipe.holdingAndStorage,
      ...(recipe.checkpoints || []),
      ...recipe.ingredients.flatMap((i) => [i.name, i.prep || '']),
      ...recipe.method.flatMap((m) => [m.title, m.instruction, m.checkpoint || '']),
      ...(recipe.failureModes || []).flatMap((f) => [f.failure, f.cause, f.countermeasure]),
      recipe.research.agreement,
      recipe.research.variations,
      recipe.research.vaDunuChoice,
      ...(recipe.kitMode
        ? [
            ...recipe.kitMode.includedInBox,
            ...recipe.kitMode.freshItemsNeeded,
            ...recipe.kitMode.expressSteps.flatMap((s) => [s.title, s.instruction, s.checkpoint || '']),
          ]
        : []),
    ].join('\n');
    assert.doesNotMatch(userCopy, /\bVD-\d{3}\b/, `Leaked internal ID in ${recipe.id}`);
  }
});

test('forge ship windows are 2027, pantry photos are distinct, and equipment split is FTC-ready', () => {
  for (const piece of FORGE_HARDWARE) {
    assert.match(piece.shipWindow, /2027/, `${piece.sku} should ship in 2027`);
  }
  assert.notEqual(PRODUCT_BY_ID['PANTRY-STEW'].image, PRODUCT_BY_ID['PANTRY-SHITO'].image);

  assert.equal(KITCHEN_EQUIPMENT.length, 10);
  const essential = KITCHEN_EQUIPMENT.filter((e) => e.monetization === 'essential');
  const affiliate = KITCHEN_EQUIPMENT.filter((e) => e.monetization === 'affiliate');
  assert.equal(essential.length, 4);
  assert.equal(affiliate.length, 6);
  for (const eq of essential) {
    assert.doesNotMatch(`${eq.recommendedProduct} ${eq.priceRangeLabel} ${eq.economicsNote}`, /FORGE-0|gross margin|refundable deposit/i);
  }
  assert.ok(EQUIPMENT_FTC_DISCLOSURE.includes('Paid link'));
  for (const eq of affiliate) {
    assert.ok(eq.affiliateOffers && eq.affiliateOffers.length > 0, `${eq.id} needs affiliate offers`);
    for (const offer of eq.affiliateOffers) {
      if (offer.url.includes('amazon.com')) {
        assert.match(offer.url, /i=kitchen/, `${eq.id} Amazon link must use Kitchen category`);
      }
    }
  }
});

test('host marketplace datasets are complete and leak zero raw IDs', () => {
  for (const pb of HOSTING_PLAYBOOKS) {
    const pbCopy = [
      pb.title,
      pb.subtitle,
      pb.purpose,
      pb.commandCard,
      pb.liveFireHero,
      pb.leftoverTarget,
      ...pb.menu.flatMap((m) => [m.role, m.dish, m.reason]),
      ...pb.workback.flatMap((w) => [w.offsetLabel, w.work, w.stopPoint]),
      ...pb.stations.flatMap((s) => [s.station, s.contains, s.rule]),
      ...pb.roles.flatMap((r) => [r.role, r.duties]),
      ...pb.foodSafety,
      ...pb.quantities.map((q) => q.item),
    ].join('\n');
    assert.doesNotMatch(pbCopy, /\b(VD-\d{3}|HP-\d{2})\b/, `Leaked internal ID in playbook ${pb.id}`);
  }

  for (const hub of GLOBAL_HUBS) {
    const hubChefs = CERTIFIED_PARTNERS.filter((p) => p.hubId === hub.id);
    assert.ok(hubChefs.length >= 1, `Hub ${hub.id} needs at least one verified chef`);
    for (const chef of hubChefs) {
      assert.ok(chef.reviews.length >= 1, `${chef.id} needs verified host reviews`);
      assert.ok(chef.repeatRatePct >= 50, `${chef.id} should track repeat host rate`);
      assert.ok(chef.ratingBreakdown.taste >= 4.5);
    }
  }
});

test('every meal kit defines live-scaled Table/Gathering/Feast tiers, unboxing contents, fresh items, and bundle math', () => {
  assert.equal(MEAL_KITS.length, 6);

  for (const kit of MEAL_KITS) {
    assert.equal(kit.grossMarginLabel, undefined, `${kit.id} should not expose internal grossMarginLabel`);
    assert.ok(kit.kitDetails, `${kit.id} must include structured kitDetails`);
    assert.equal(kit.kitDetails.tiers.length, 3, `${kit.id} must define Table, Gathering, and Feast tiers`);
    assert.ok(kit.kitDetails.components.length >= 4, `${kit.id} needs at least 4 itemized box components`);
    assert.ok(kit.kitDetails.freshAdditions.length >= 2, `${kit.id} needs structured fresh additions`);
    assert.ok(kit.kitDetails.reviews.length >= 1, `${kit.id} needs verified cook reviews`);

    const table = getKitTier(kit, 'table');
    const gathering = getKitTier(kit, 'gathering');
    const feast = getKitTier(kit, 'feast');

    assert.ok(table.feedsMax < gathering.feedsMax && gathering.feedsMax < feast.feedsMax);
    assert.ok(table.priceUsd < gathering.priceUsd && gathering.priceUsd < feast.priceUsd);
    assert.ok(computePerPlateUsd(table.priceUsd, table) < 10);

    // Ensure scalable component quantities genuinely scale up from Table -> Gathering -> Feast
    const tableParts = getScaledKitComponents(kit, 'table');
    const gatheringParts = getScaledKitComponents(kit, 'gathering');
    const feastParts = getScaledKitComponents(kit, 'feast');
    const firstScalable = kit.kitDetails.components.find((c) => !c.fixedCount);
    assert.ok(firstScalable, `${kit.id} must have scalable pouch/grain components`);
    const tCount = tableParts.find((p) => p.item.id === firstScalable.id).count;
    const gCount = gatheringParts.find((p) => p.item.id === firstScalable.id).count;
    const fCount = feastParts.find((p) => p.item.id === firstScalable.id).count;
    assert.ok(tCount < gCount && gCount < fCount, `${kit.id} component counts must scale across tiers`);

    // Monthly Club 12% discount check
    assert.equal(computeKitPriceUsd(table.priceUsd, 'once'), table.priceUsd);
    assert.equal(computeKitPriceUsd(table.priceUsd, 'monthly'), Math.round(table.priceUsd * 0.88));
  }

  // 3-Box Bundle 15% savings + free shipping check
  const partial = computeThreeBoxBundle(['KIT-JOLLOF', 'KIT-WAAKYE'], 'table');
  assert.equal(partial.isComplete, false);
  assert.equal(partial.savingsUsd, 0);

  const complete = computeThreeBoxBundle(['KIT-JOLLOF', 'KIT-WAAKYE', 'KIT-SOUPS'], 'table');
  assert.equal(complete.isComplete, true);
  assert.equal(complete.retailTotalUsd, 29 + 34 + 39);
  assert.equal(complete.bundlePriceUsd, Math.round(102 * 0.85));
  assert.equal(complete.freeShippingUnlocked, true);
  assert.ok(complete.savingsUsd >= 15);
});

test('shared three-box bundle controller transitions, full-bundle feedback, and cart item serialization', () => {
  assert.deepEqual(
    THREE_BOX_BUNDLE_BOX_SIZES.map((s) => s.id),
    ['table', 'gathering']
  );
  assert.deepEqual([...THREE_BOX_BUNDLE_SPICE_LEVELS], ['Mild', 'House Medium', 'Accra Fire']);

  // Default empty state
  let state = createThreeBoxBundleState();
  assert.deepEqual(state.kitIds, []);
  assert.equal(state.sizeId, 'table');
  assert.equal(state.spiceLevel, 'House Medium');
  assert.equal(state.fullBundleFeedback, null);
  assert.equal(state.fullBundleAttemptCount, 0);
  assert.equal(state.saved, false);
  assert.equal(buildThreeBoxBundleCartItem(state), null);

  // Unknown kit ID is ignored
  assert.equal(addThreeBoxBundleKit(state, 'KIT-DOES-NOT-EXIST'), state);

  // Add 1/3 and remove at 1/3
  state = addThreeBoxBundleKit(state, 'KIT-JOLLOF');
  assert.deepEqual(state.kitIds, ['KIT-JOLLOF']);
  assert.equal(buildThreeBoxBundleCartItem(state), null);
  state = removeThreeBoxBundleSlot(state, 0);
  assert.deepEqual(state.kitIds, []);

  // Add 2/3 and remove slot 0 at 2/3
  state = addThreeBoxBundleKit(state, 'KIT-JOLLOF');
  state = addThreeBoxBundleKit(state, 'KIT-WAAKYE');
  assert.deepEqual(state.kitIds, ['KIT-JOLLOF', 'KIT-WAAKYE']);
  state = removeThreeBoxBundleSlot(state, 0);
  assert.deepEqual(state.kitIds, ['KIT-WAAKYE']);

  // Out-of-bounds removal is a no-op
  assert.equal(removeThreeBoxBundleSlot(state, 5), state);
  assert.equal(removeThreeBoxBundleSlot(state, -1), state);

  // Fill to 3/3: KIT-JOLLOF + KIT-WAAKYE + KIT-SOUPS at table size
  state = resetThreeBoxBundle();
  state = addThreeBoxBundleKit(state, 'KIT-JOLLOF');
  state = addThreeBoxBundleKit(state, 'KIT-WAAKYE');
  state = addThreeBoxBundleKit(state, 'KIT-SOUPS');
  assert.deepEqual(state.kitIds, ['KIT-JOLLOF', 'KIT-WAAKYE', 'KIT-SOUPS']);
  assert.equal(state.fullBundleFeedback, null);

  const tableSummary = getThreeBoxBundleSummary(state);
  assert.equal(tableSummary.isComplete, true);
  assert.equal(tableSummary.retailTotalUsd, 102);
  assert.equal(tableSummary.bundlePriceUsd, 87);
  assert.equal(tableSummary.savingsUsd, 15);

  const tableItem = buildThreeBoxBundleCartItem(state);
  assert.deepEqual(tableItem, {
    productId: 'BUNDLE-3BOX-table-KIT-JOLLOF-KIT-WAAKYE-KIT-SOUPS',
    name: THREE_BOX_BUNDLE_PREVIEW_NAME,
    category: 'Meal Kits',
    variantLabel: 'Party Jollof + Complete Waakye Feast + Sunday Soup & Fufu Double-Pot · Table Boxes (4–6 ea) · House Medium',
    unitPriceUsd: 87,
    quantity: 1,
    image: PRODUCT_BY_ID['KIT-JOLLOF'].image,
  });

  // Attempting to add a 4th box returns fullBundleFeedback without mutating kitIds
  state = addThreeBoxBundleKit(state, 'KIT-REDRED');
  assert.deepEqual(state.kitIds, ['KIT-JOLLOF', 'KIT-WAAKYE', 'KIT-SOUPS']);
  assert.equal(state.fullBundleFeedback, THREE_BOX_BUNDLE_FULL_NOTICE);
  assert.equal(state.fullBundleAttemptCount, 1);

  // Marking saved, then changing size or spice clears saved flag
  state = markThreeBoxBundleSaved(state);
  assert.equal(state.saved, true);
  state = setThreeBoxBundleSize(state, 'gathering');
  assert.equal(state.sizeId, 'gathering');
  assert.equal(state.saved, false);
  state = setThreeBoxBundleSpiceLevel(state, 'Accra Fire');
  assert.equal(state.spiceLevel, 'Accra Fire');

  const gatheringSummary = getThreeBoxBundleSummary(state);
  const gatheringItem = buildThreeBoxBundleCartItem(state);
  assert.equal(gatheringItem.unitPriceUsd, gatheringSummary.bundlePriceUsd);
  assert.equal(gatheringItem.productId, 'BUNDLE-3BOX-gathering-KIT-JOLLOF-KIT-WAAKYE-KIT-SOUPS');
  assert.match(gatheringItem.variantLabel, /Gathering Boxes \(8–10 ea\) · Accra Fire$/);

  // Removing a kit by ID clears fullBundleFeedback
  state = removeThreeBoxBundleKit(state, 'KIT-WAAKYE');
  assert.deepEqual(state.kitIds, ['KIT-JOLLOF', 'KIT-SOUPS']);
  assert.equal(state.fullBundleFeedback, null);

  // Reset returns clean empty state
  state = resetThreeBoxBundle();
  assert.deepEqual(state, createThreeBoxBundleState());
});

test('cross-platform referential integrity across Recipes, Kits, Forge, Dinner Clock, Atlas, Pantry, and Partners', () => {
  const forgeSkus = new Set(FORGE_HARDWARE.map((f) => f.sku));

  // 1. Every recipe's kitProductId, recommendedProductIds, and pairings must resolve
  for (const recipe of ALL_RECIPES) {
    if (recipe.kitMode) {
      assert.ok(
        PRODUCT_BY_ID[recipe.kitMode.kitProductId],
        `Recipe ${recipe.id} references missing kitProductId ${recipe.kitMode.kitProductId}`
      );
    }
    for (const prodId of recipe.recommendedProductIds || []) {
      assert.ok(
        PRODUCT_BY_ID[prodId],
        `Recipe ${recipe.id} references missing recommendedProductId ${prodId}`
      );
    }
    for (const pairId of recipe.pairings || []) {
      assert.ok(
        RECIPE_BY_ID[pairId],
        `Recipe ${recipe.id} references missing pairing ${pairId}`
      );
    }
  }

  // 2. Every Meal Kit's linkedRecipeIds must resolve and have a valid primary recipe
  for (const kit of MEAL_KITS) {
    assert.ok(kit.linkedRecipeIds.length > 0, `Kit ${kit.id} must link at least one recipe`);
    for (const rId of kit.linkedRecipeIds) {
      assert.ok(RECIPE_BY_ID[rId], `Kit ${kit.id} references missing recipe ${rId}`);
    }
  }

  // 3. Every Dinner Clock preset dish must resolve
  for (const preset of DINNER_PRESETS) {
    assert.ok(preset.dishes.length >= 2, `Dinner preset ${preset.id} must have >= 2 dishes`);
    for (const d of preset.dishes) {
      assert.ok(RECIPE_BY_ID[d.recipeId], `Dinner preset ${preset.id} references missing recipe ${d.recipeId}`);
    }
  }

  // 4. Every Hosting Playbook menu item recipeId must resolve
  for (const pb of HOSTING_PLAYBOOKS) {
    assert.ok(pb.menu.length >= 3, `Playbook ${pb.id} must have >= 3 menu items`);
    for (const item of pb.menu) {
      if (item.recipeId) {
        assert.ok(RECIPE_BY_ID[item.recipeId], `Playbook ${pb.id} references missing recipe ${item.recipeId}`);
      }
    }
  }

  // 5. No active Pantry equipment or Atlas region vessel carries retired Forge SKUs
  for (const eq of KITCHEN_EQUIPMENT) {
    assert.equal(eq.forgeSku, undefined, `Equipment ${eq.name} should not carry retired forgeSku`);
  }
  for (const region of GHANA_REGIONS) {
    assert.equal(region.signatureVessel?.forgeSku, undefined, `Region ${region.id} should not carry retired forgeSku`);
    for (const dishId of region.signatureDishIds) {
      assert.ok(RECIPE_BY_ID[dishId], `Region ${region.id} references missing signature dish ${dishId}`);
    }
  }
  assert.ok(forgeSkus.size > 0);
  assert.ok(ALL_RECIPES.filter((r) => r.region === 'central-fante').length >= 3, 'Central & Western Coast needs >= 3 tagged recipes');
  assert.ok(ALL_RECIPES.filter((r) => r.region === 'volta-ewe').length >= 4, 'Volta / Ewe Coast needs >= 4 tagged recipes');

  // 6. Every Atlas spice trail recipeId and Pantry ingredient recipeId must resolve (zero held/dangling IDs)
  for (const trail of INGREDIENT_TRAILS) {
    assert.ok(RECIPE_BY_ID[trail.recipeId], `Spice trail ${trail.id} references missing recipe ${trail.recipeId}`);
  }
  for (const ing of PANTRY_INGREDIENTS) {
    for (const rId of ing.usedInIds || []) {
      assert.ok(RECIPE_BY_ID[rId], `Pantry ingredient ${ing.name} references missing or held recipe ${rId}`);
    }
  }

  // 7. Every Partner hubId resolves and every Global Hub has grocery providers
  for (const p of CERTIFIED_PARTNERS) {
    assert.ok(HUB_BY_ID[p.hubId], `Partner ${p.id} references unknown hub ${p.hubId}`);
  }
  for (const hub of GLOBAL_HUBS) {
    const providers = getProvidersForHub(hub.id);
    assert.ok(providers.length >= 1, `Hub ${hub.id} must have at least one grocery provider`);
  }
});

test('brand voice copy guardrail: zero software-defined, Cook OS, SQLite, or SaaS jargon in user-facing copy', async () => {
  const { readFileSync } = await import('node:fs');
  const banned = [
    /software-defined/i,
    /operating platform/i,
    /operating system shortcuts/i,
    /\bcook os\b/i,
    /\blive sqlite\b/i,
    /\bconnect_test_mode\b/i,
    /\barithmetic unit merging\b/i,
    /\bretort pouch/i,
    /\bhardware kit\b/i,
    /\bhardware suite\b/i,
    /\bby va dunu cloud\b/i,
    /\bidp synced\b/i,
    /\bview cart payload\b/i,
  ];
  const files = [
    'index.html',
    'public/manifest.webmanifest',
    'src/App.tsx',
    'src/components/HomeView.tsx',
    'src/components/RecipeDetailView.tsx',
    'src/components/DinnerClockView.tsx',
    'src/components/CookModeOverlay.tsx',
    'src/components/BoxScannerModal.tsx',
    'src/components/CommandPaletteModal.tsx',
    'src/components/GroceryOrderModal.tsx',
    'src/components/KitchenDock.tsx',
    'src/components/ShopView.tsx',
    'src/components/KitDetailView.tsx',
    'src/components/PartnersView.tsx',
    'src/components/AtlasView.tsx',
    'src/components/PantryView.tsx',
    'packages/core/src/data/commerce.ts',
    'packages/core/src/data/forge.ts',
    'packages/core/src/data/partners.ts',
    'packages/core/src/data/principles.ts',
    'apps/mobile/app/+html.tsx',
    'apps/mobile/app/+not-found.tsx',
    'apps/mobile/app/scan.tsx',
    'apps/mobile/app/grocery.tsx',
    'apps/mobile/app/(tabs)/clock.tsx',
    'apps/mobile/public/manifest.webmanifest',
  ];
  for (const file of files) {
    const content = readFileSync(file, 'utf8');
    // Strip code comments before scanning user-facing copy
    const visible = content.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const pattern of banned) {
      assert.doesNotMatch(visible, pattern, `Banned jargon ${pattern} found in ${file}`);
    }
  }
});

test('Vercel + Supabase migration readiness: 12-table schema parity, vercel.json routes, and Supabase REST adapter', async () => {
  const { readFileSync } = await import('node:fs');
  const { createSupabaseStore, isSupabaseConfigured } = await import('../server/store.mjs');
  const { handleApiRequest } = await import('../server/handler.mjs');

  // 1. Verify every SQLite table in server/db.mjs exists in supabase/schema.sql with RLS enabled
  const sqliteSql = readFileSync('server/db.mjs', 'utf8');
  const postgresSql = readFileSync('supabase/schema.sql', 'utf8');
  const sqliteTables = [...sqliteSql.matchAll(/CREATE TABLE IF NOT EXISTS\s+(\w+)/gi)].map((m) => m[1]);
  assert.equal(sqliteTables.length, 12, 'Expected 12 SQLite tables in server/db.mjs');
  for (const table of sqliteTables) {
    assert.match(
      postgresSql,
      new RegExp(`create table if not exists public\\.${table}\\b`, 'i'),
      `Missing table public.${table} in supabase/schema.sql`
    );
    assert.match(
      postgresSql,
      new RegExp(`alter table public\\.${table} enable row level security`, 'i'),
      `Missing RLS on public.${table} in supabase/schema.sql`
    );
  }
  assert.match(postgresSql, /create or replace function public\.reserve_forge_preorder/i);

  // Every SECURITY DEFINER function in supabase/schema.sql must pin search_path = pg_catalog
  // and explicitly revoke EXECUTE from PUBLIC, anon, and authenticated.
  const fnMatches = [
    ...postgresSql.matchAll(
      /create\s+(?:or\s+replace\s+)?function\s+([\w.]+)\s*\(([^)]*)\)([\s\S]*?)\bas\s+\$/gi
    ),
  ];
  const securityDefinerFns = fnMatches.filter((m) => /\bsecurity\s+definer\b/i.test(m[3]));
  assert.ok(securityDefinerFns.length >= 1, 'Expected at least one SECURITY DEFINER function in supabase/schema.sql');
  for (const [, fnName, rawParams, fnHeader] of securityDefinerFns) {
    assert.match(
      fnHeader,
      /\bset\s+search_path\s*=\s*pg_catalog\b/i,
      `SECURITY DEFINER function ${fnName} must set search_path = pg_catalog`
    );
    const paramTypes = rawParams
      .split(',')
      .map((param) => param.trim())
      .filter(Boolean)
      .map((param) => param.replace(/^(?:in|out|inout|variadic)\s+/i, '').split(/\s+/).slice(1).join(' ') || param);
    const escapedFnName = fnName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const escapedParams = paramTypes
      .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'))
      .join('\\s*,\\s*');
    const revokeRegex = new RegExp(
      `revoke\\s+(?:all|execute)\\s+on\\s+function\\s+${escapedFnName}\\s*\\(\\s*${escapedParams}\\s*\\)\\s+from\\s+([^;]+);`,
      'gi'
    );
    const revokedRoles = new Set(
      [...postgresSql.matchAll(revokeRegex)].flatMap((m) =>
        m[1]
          .split(',')
          .map((r) => r.trim().toLowerCase())
          .filter(Boolean)
      )
    );
    for (const role of ['public', 'anon', 'authenticated']) {
      assert.ok(
        revokedRoles.has(role),
        `SECURITY DEFINER function ${fnName} must revoke EXECUTE from ${role} in supabase/schema.sql`
      );
    }
  }

  // Forward migration for existing deployments must guard on to_regprocedure(...) and revoke PUBLIC/anon/authenticated
  const revokeMigrationSql = readFileSync(
    'supabase/migrations/20261220153700_revoke_public_execute_reserve_forge_preorder.sql',
    'utf8'
  );
  assert.match(
    revokeMigrationSql,
    /to_regprocedure\([^)]+\)\s+is\s+not\s+null/i,
    'Forward migration must guard on to_regprocedure(...) IS NOT NULL'
  );
  assert.match(
    revokeMigrationSql,
    /alter\s+function\s+public\.reserve_forge_preorder\s*\([^)]+\)\s+set\s+search_path\s*=\s*pg_catalog/i,
    'Forward migration must harden search_path = pg_catalog'
  );
  assert.match(
    revokeMigrationSql,
    /revoke\s+all\s+on\s+function\s+public\.reserve_forge_preorder\s*\(\s*text(?:\s*,\s*text){8}\s*\)\s+from\s+public\s*,\s*anon\s*,\s*authenticated\s*;/i,
    'Forward migration must revoke ALL on public.reserve_forge_preorder from PUBLIC, anon, authenticated'
  );

  // 1b. Verify public.cook_logs scopes primary key to (user_id, recipe_id) and has a forward migration
  const cookLogsBlock = postgresSql.match(/create table if not exists public\.cook_logs\s*\([\s\S]*?\);/i)?.[0] || '';
  assert.ok(cookLogsBlock, 'Expected public.cook_logs table definition in supabase/schema.sql');
  assert.doesNotMatch(cookLogsBlock, /recipe_id\s+text\s+primary\s+key/i, 'public.cook_logs must not use global recipe_id primary key');
  assert.match(
    cookLogsBlock,
    /user_id\s+uuid\s+not\s+null\s+default\s+auth\.uid\(\)\s+references\s+auth\.users\(id\)\s+on\s+delete\s+cascade/i,
    'public.cook_logs.user_id must be NOT NULL DEFAULT auth.uid() referencing auth.users(id)'
  );
  assert.match(cookLogsBlock, /primary\s+key\s*\(\s*user_id\s*,\s*recipe_id\s*\)/i, 'public.cook_logs must use composite primary key (user_id, recipe_id)');
  assert.match(
    postgresSql,
    /create policy "Users manage own cook logs" on public\.cook_logs\s+for all using \(auth\.uid\(\) = user_id\) with check \(auth\.uid\(\) = user_id\)/i,
    'public.cook_logs must retain RLS policy enforcing auth.uid() = user_id'
  );

  const cookLogsMigration = readFileSync('supabase/migrations/20261220080000_scope_cook_logs_primary_key.sql', 'utf8');
  assert.match(cookLogsMigration, /to_regclass\('public\.cook_logs'\)\s+is\s+not\s+null/i);
  assert.match(cookLogsMigration, /delete\s+from\s+public\.cook_logs\s+where\s+user_id\s+is\s+null/i);
  assert.match(cookLogsMigration, /drop\s+constraint\s+if\s+exists\s+cook_logs_pkey/i);
  assert.match(cookLogsMigration, /alter\s+column\s+user_id\s+set\s+default\s+auth\.uid\(\)/i);
  assert.match(cookLogsMigration, /alter\s+column\s+user_id\s+set\s+not\s+null/i);
  assert.match(cookLogsMigration, /add\s+constraint\s+cook_logs_pkey\s+primary\s+key\s*\(\s*user_id\s*,\s*recipe_id\s*\)/i);
  // 2. Verify vercel.json configures build:vercel, outputDirectory dist, and /mobile + SPA rewrites
  const vercelConfig = JSON.parse(readFileSync('vercel.json', 'utf8'));
  assert.equal(vercelConfig.buildCommand, 'npm run build:vercel');
  assert.equal(vercelConfig.outputDirectory, 'dist');
  assert.ok(
    vercelConfig.rewrites.some((r) => r.source === '/mobile' && r.destination === '/mobile/index.html'),
    'vercel.json must route /mobile to /mobile/index.html'
  );

  // 3. Verify Supabase PostgREST + RPC adapter formats headers, count queries, and atomic reservations cleanly
  assert.equal(isSupabaseConfigured({}), false);
  assert.equal(
    isSupabaseConfigured({ SUPABASE_URL: 'https://demo.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'srv-key' }),
    true
  );

  const recordedCalls = [];
  const mockFetch = async (url, init = {}) => {
    recordedCalls.push({ url, method: init.method || 'GET', headers: init.headers, body: init.body });
    if (init.method === 'HEAD') {
      return { ok: true, status: 200, headers: new Headers({ 'content-range': '0-0/7' }), text: async () => '' };
    }
    return { ok: true, status: 200, headers: new Headers(), text: async () => '[]' };
  };

  const sbStore = createSupabaseStore({
    url: 'https://demo.supabase.co/',
    serviceRoleKey: 'secret-role-key',
    fetchImpl: mockFetch,
  });
  assert.equal(sbStore.engine, 'supabase-postgres');

  // Invoke shared Vercel/Node handler directly against the mocked Supabase store
  const runRequest = async (method, url, body) => {
    let statusCode = 0;
    let payload = '';
    const req = { method, url, body };
    const res = {
      writeHead(code) {
        statusCode = code;
      },
      end(chunk = '') {
        payload += chunk;
      },
    };
    await handleApiRequest(req, res, { store: sbStore, env: { VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true' } });
    return { statusCode, json: payload ? JSON.parse(payload) : null };
  };

  const healthRes = await runRequest('GET', '/api/health');
  assert.equal(healthRes.statusCode, 200);
  assert.equal(healthRes.json.engine, 'supabase-postgres');
  assert.equal(healthRes.json.ordersCount, 7);

  const callsBeforeRetired = recordedCalls.length;
  const reserveRes = await runRequest('POST', '/api/preorders', { sku: 'FORGE-01' });
  const statsRes = await runRequest('GET', '/api/preorders/stats');
  assert.equal(reserveRes.statusCode, 410);
  assert.equal(statsRes.statusCode, 410);
  assert.equal(reserveRes.json.code, 'PREORDERS_RETIRED');
  assert.equal(recordedCalls.length, callsBeforeRetired, 'retired surface must not call any store adapter');

  // 4. Verify Supabase cook_logs adapter enforces caller-scoped user_id and composite conflict target
  await assert.rejects(
    () => sbStore.upsertCookLog({ recipe_id: 'VD-009', date: '2026-12-20', rating: 5 }),
    (err) => err.name === 'HttpError' && err.statusCode === 400
  );
  await assert.rejects(
    () => sbStore.upsertCookLog({ user_id: '   ', recipe_id: 'VD-009', date: '2026-12-20', rating: 5 }),
    (err) => err.name === 'HttpError' && err.statusCode === 400
  );

  const callsBeforeCookLogs = recordedCalls.length;
  await sbStore.upsertCookLog({
    user_id: '11111111-1111-4111-8111-111111111111',
    recipe_id: 'VD-009',
    date: '2026-12-20',
    cook_mode_used: 'scratch',
    guests_cooked_for: 4,
    rating: 5,
    notes: 'Perfect Jollof',
    verdict: 'Saved',
  });
  const upsertCall = recordedCalls[callsBeforeCookLogs];
  assert.equal(upsertCall.method, 'POST');
  assert.equal(upsertCall.url, 'https://demo.supabase.co/rest/v1/cook_logs?on_conflict=user_id,recipe_id');
  assert.equal(upsertCall.headers.Prefer, 'resolution=merge-duplicates,return=minimal');
  assert.equal(JSON.parse(upsertCall.body).user_id, '11111111-1111-4111-8111-111111111111');
  assert.equal(JSON.parse(upsertCall.body).recipe_id, 'VD-009');

  await assert.rejects(
    () => sbStore.listCookLogs(),
    (err) => err.name === 'HttpError' && err.statusCode === 400
  );
  await assert.rejects(
    () => sbStore.listCookLogs('   '),
    (err) => err.name === 'HttpError' && err.statusCode === 400
  );
  await assert.rejects(
    () => sbStore.listCookLogs({ userId: '' }),
    (err) => err.name === 'HttpError' && err.statusCode === 400
  );

  await sbStore.listCookLogs('11111111-1111-4111-8111-111111111111');
  assert.equal(
    recordedCalls[callsBeforeCookLogs + 1].url,
    'https://demo.supabase.co/rest/v1/cook_logs?select=*&user_id=eq.11111111-1111-4111-8111-111111111111'
  );
});

test('voice engine & Gemini 3.8 Flash TTS pipeline: Ghanaian phonetics, neural voice ranking, and /api/tts WAV synthesis', async () => {
  const { readFileSync } = await import('node:fs');
  const { handleApiRequest } = await import('../server/handler.mjs');

  // 1. Ghanaian phonetic normalization & culinary unit expansion
  assert.equal(normalizeForSpeech('Waakye', 'WAH-cheh'), 'wah-cheh');
  assert.equal(normalizeForSpeech('Fetri Detsi', 'FEH-tree deh-TSEE'), 'feh-tree deh-tsee');
  const stepSpeech = normalizeForSpeech(
    'Stir 2 tbsp Zomi palm oil with 1/2 tsp prekese at 375°F for 10-12 min alongside Kelewele and Waakye.'
  );
  assert.match(stepSpeech, /2 tablespoons/i);
  assert.match(stepSpeech, /half teaspoons/i);
  assert.match(stepSpeech, /375 degrees Fahrenheit/i);
  assert.match(stepSpeech, /10 to 12 minutes/i);
  assert.match(stepSpeech, /zoh-mee/i);
  assert.match(stepSpeech, /preh-keh-seh/i);
  assert.match(stepSpeech, /keh-leh-weh-leh/i);
  assert.match(stepSpeech, /wah-cheh/i);

  // 2. Ranked neural voice selection prefers Natural/Premium voices over robotic defaults
  const picked = pickBestWebVoice([
    { name: 'Microsoft David', lang: 'en-US', voiceURI: 'david' },
    { name: 'eSpeak English', lang: 'en-GB', voiceURI: 'espeak' },
    { name: 'Microsoft Sonia Online (Natural)', lang: 'en-GB', voiceURI: 'sonia-neural' },
    { name: 'Samantha', lang: 'en-US', voiceURI: 'samantha' },
  ]);
  assert.equal(picked?.voiceURI, 'sonia-neural');

  // 3. Natural sentence chunking & deterministic clip IDs
  const longStep =
    'Heat your wide-floor pot over medium-high heat until shimmering. Add shallots and fry until translucent and sweet. Pour in the tomato reduction and cook until the oil separates cleanly along the rim. Fold in the washed rice and seal with foil.';
  const chunks = splitIntoNaturalChunks(longStep);
  assert.ok(chunks.length >= 2 && chunks.every((c) => c.length <= 185));
  assert.equal(makeStepClipId('VD-009', 'scratch', 0), 'step-VD-009-scratch-0');
  assert.equal(makeDishClipId('VD-009'), 'dish-VD-009');
  assert.equal(makePhraseClipId('Va ɖu nu'), 'phrase-va-du-nu');

  // 4. Static voice manifest exists and is valid JSON
  const manifest = JSON.parse(readFileSync('public/audio/manifest.json', 'utf8'));
  assert.equal(manifest.provider, 'gemini-3.8-flash-tts');
  assert.equal(typeof manifest.clips, 'object');

  // 5. POST /api/tts fails closed without opt-in/auth, and returns valid RIFF/WAV in local demo mode
  const runTts = async (env, body, fetchImpl, headers = {}) => {
    let statusCode = 0;
    let responseHeaders = {};
    const chunksOut = [];
    const req = { method: 'POST', url: '/api/tts', body, headers };
    const res = {
      writeHead(code, hdrs = {}) {
        statusCode = code;
        responseHeaders = hdrs;
      },
      end(chunk) {
        if (chunk) chunksOut.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      },
    };
    await handleApiRequest(req, res, { env, fetchImpl });
    return { statusCode, headers: responseHeaders, buffer: Buffer.concat(chunksOut) };
  };

  const disabledRes = await runTts({}, { text: 'Va du nu' });
  assert.equal(disabledRes.statusCode, 503);

  const ungatedRes = await runTts(
    { GEMINI_API_KEY: 'test-gemini-key', GEMINI_VOICE_NAME: 'Aoede' },
    { text: 'Va du nu' }
  );
  assert.equal(ungatedRes.statusCode, 503);

  const fakePcm = Buffer.alloc(480, 0).toString('base64');
  const mockGeminiFetch = async (url, init) => {
    assert.match(url, /models\/gemini-3\.8-flash-lite-tts:generateContent$/);
    assert.equal(init.headers['x-goog-api-key'], 'test-gemini-key');
    const payload = JSON.parse(init.body);
    assert.deepEqual(payload.generationConfig.responseModalities, ['AUDIO']);
    assert.equal(payload.generationConfig.speechConfig.voiceConfig.voice, 'Aoede');
    assert.equal(payload.contents[0].parts[0].text, 'Va du nu, come and eat.');
    assert.ok(payload.contents[0].parts[0].speechMetadata?.style, 'Expected speechMetadata.style on part');
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [{ inlineData: { data: fakePcm, mimeType: 'audio/L16;codec=pcm;rate=24000' } }],
            },
          },
        ],
      }),
    };
  };

  const wavRes = await runTts(
    { VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true', GEMINI_API_KEY: 'test-gemini-key', GEMINI_VOICE_NAME: 'Aoede' },
    { text: 'Va du nu, come and eat.' },
    mockGeminiFetch
  );
  assert.equal(wavRes.statusCode, 200);
  assert.equal(wavRes.headers['Content-Type'], 'audio/wav');
  assert.equal(wavRes.headers['Access-Control-Allow-Origin'], undefined);
  assert.equal(wavRes.buffer.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(wavRes.buffer.subarray(8, 12).toString('ascii'), 'WAVE');
  assert.equal(wavRes.buffer.length, 44 + 480);
});





test('prototype API fails closed without an isolated local demo opt-in', async () => {
  const { handleApiRequest } = await import('../server/handler.mjs');
  const configurations = [{}, { NODE_ENV: 'production', VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true' }, { VERCEL: '1', VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true' }, { VERCEL_ENV: 'preview', VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true' }, { SUPABASE_URL: 'https://example.invalid', VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true' }, { SUPABASE_SERVICE_ROLE_KEY: 'test', VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true' }, { STRIPE_SECRET_KEY: 'test', VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true' }];
  for (const env of configurations) {
    for (const [method, url] of [['GET', '/api/orders'], ['GET', '/api/bookings'], ['GET', '/api/partners/dispatch'], ['POST', '/api/orders'], ['POST', '/api/bookings'], ['POST', '/api/partners/example/reviews'], ['PATCH', '/api/partners/dispatch/example/stage'], ['GET', '/api/cook-logs']]) {
      let status, payload;
      const store = new Proxy({}, { get() { throw new Error('Disabled API must not access storage'); } });
      await handleApiRequest({ method, url, body: {} }, { writeHead(code) { status = code; }, end(body) { payload = JSON.parse(body); } }, { env, store });
      assert.equal(status, 503, method + ' ' + url);
      assert.equal(payload.code, 'COMMERCE_DISABLED');
    }
    let status, payload;
    await handleApiRequest({ method: 'GET', url: '/api/health' }, { writeHead(code) { status = code; }, end(body) { payload = JSON.parse(body); } }, { env });
    assert.equal(status, 200);
    assert.equal(payload.commerceEnabled, false);
    assert.equal(payload.stripeConnectMode, 'disabled');
  }
});

test('preview commerce writes never contact the backend or manufacture receipts', async () => {
  const api = await vite.ssrLoadModule('/packages/core/src/services/api.ts');
  const oldFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('Unexpected network call'); };
  try {
    for (const [name, args] of [['submitForgePreorder', [{}]], ['submitCheckoutOrder', [{}]], ['submitHostBooking', [{}]], ['submitChefReview', ['chef', {}]], ['submitKitReview', ['kit', {}]], ['submitCommissaryReservation', [{}]], ['submitPartnerApplication', [{}]], ['advanceDispatchOrderStage', ['id', []]]]) {
      await assert.rejects(() => api[name](...args), { name: 'CommercePreviewError', message: api.COMMERCE_PREVIEW_MESSAGE });
    }
    assert.equal(calls, 0);
    assert.deepEqual(api.loadLocalChefReviews('chef'), []);
    assert.deepEqual(api.loadLocalKitReviews('kit'), []);
  } finally {
    globalThis.fetch = oldFetch;
  }
});

test('hosting preview matches only relevant examples and never projects operational claims', async () => {
  const { hostingSamples, hostingSampleCities, hostingBriefSummary } = await vite.ssrLoadModule('/packages/core/src/hosting/preview.ts');
  const city = hostingSampleCities('us')[0];
  const brief = { hubId:'us', city, guests:1, menuId:'HP-01', service:'dropoff', plantForward:false, date:'' };
  const matches=hostingSamples(brief);
  assert.ok(matches.length > 0);
  for(const p of matches) {
    assert.equal(p.city,city);
    assert.equal(p.kind,'example');
    assert.deepEqual(Object.keys(p).sort(), ['capacity','city','dishes','id','image','kind','kitchenName'].sort());
  }
  assert.deepEqual(hostingSamples({...brief,city:''}),[]);
  assert.deepEqual(hostingSamples({...brief,guests:10000}),[]);
  assert.deepEqual(hostingSamples({...brief,service:'cook'}),[]);
  assert.deepEqual(hostingSamples({...brief,hubId:'gh',city:'Not a city'}),[]);
  assert.match(hostingBriefSummary(brief), /not a booking/);
});

test('recipes held for review are excluded from public discovery and direct recipe lookups', () => {
  assert.equal(ALL_RECIPES.some(recipe => recipe.id === 'VD-039'), false);
  assert.equal(Object.hasOwn(RECIPE_BY_ID, 'VD-039'), false);
});

test('menu-to-kitchen handoff preserves mixed portions, manual dishes and pending requests', async () => {
  const { createSharedTable, editDish, applyGuestCommand, buildGatheringHandoff } =
    await vite.ssrLoadModule('/packages/core/src/index.ts');
  const slot = (id, dish, recipeRef, portions, hostOwned, bringBy = '18:00') =>
    ({ id, dish, recipeRef, portions, hostOwned, bringBy });
  let table = createSharedTable('Sunday supper', [
    slot('rice', 'Party Jollof', 'VD-009', 12, true),
    slot('stew', 'Red Red', 'VD-012', 6, false, '17:45'),
    slot('side', 'Kelewele', 'VD-029', 12, false),
    slot('dessert', 'Auntie’s dessert', null, 12, true, '17:50'),
  ]);
  const claim = (guestId, slotId, method) => {
    const result = applyGuestCommand(table, guestId, { kind: 'claim', slotId, revision: 1, method });
    assert.equal(result.ok, true);
    table = result.table;
  };
  claim('ama', 'stew', 'cook');
  claim('kojo', 'side', 'request-prepared');

  const host = () => buildGatheringHandoff(table, { host: true }, '18:00', 'metric');
  const ama = () => buildGatheringHandoff(table, { guestId: 'ama' }, '18:00', 'metric');
  const kojo = () => buildGatheringHandoff(table, { guestId: 'kojo' }, '18:00', 'metric');
  const weights = (handoff, pattern) =>
    handoff.plan.consolidatedIngredients.find(i => pattern.test(i.name))?.weightGrams;
  assert.deepEqual(host().selections.map(s => [s.recipeId, s.portions]), [['VD-009', 12]]);
  assert.equal(weights(host(), /basmati|parboiled|long-grain/i), 1000);
  assert.equal(weights(host(), /black.eyed peas/i), undefined);
  assert.equal(weights(ama(), /black.eyed peas/i), 360);
  assert.deepEqual(ama().plan.dishes[0].recipe.method, recipeForTable(RECIPE_BY_ID['VD-012'], 6, 'metric').method);
  assert.equal(Math.min(...ama().plan.phases.map(p => p.endBeforeServe)), 15);
  assert.deepEqual(kojo().plan.consolidatedIngredients, []);
  assert.equal(kojo().menu.find(d => d.id === 'side').coverage, 'cook-not-confirmed');
  assert.deepEqual(Array.from(host().manualTasks), [{
    slotId: 'dessert', dish: 'Auntie’s dessert', portions: 12, bringBy: '17:50', reason: 'manual-recipe',
  }]);

  table = editDish(table, 'rice', { ...table.slots[0], portions: 16 });
  assert.equal(host().selections[0].portions, 16);
  assert.equal(ama().selections[0].portions, 6);
  const previousPhase = ama().plan.phases[0].id;
  table = editDish(table, 'stew', { ...table.slots[1], portions: 8 });
  assert.equal(ama().menu.find(d => d.id === 'stew').coverage, 'needs-reconfirmation');
  assert.equal(ama().plan.dishes.length, 0);
  assert.equal(kojo().menu.find(d => d.id === 'side').coverage, 'cook-not-confirmed');
  const again = applyGuestCommand(table, 'ama', { kind: 'reconfirm', slotId: 'stew', revision: 2 });
  assert.equal(again.ok, true);
  table = again.table;
  assert.equal(weights(ama(), /black.eyed peas/i), 480);
  assert.notEqual(ama().plan.phases[0].id, previousPhase);
});

test('two slots for the same recipe keep separate steps and bad deadlines remain visible', async () => {
  const { createSharedTable, buildGatheringHandoff } = await vite.ssrLoadModule('/packages/core/src/index.ts');
  const table = createSharedTable('Double batch', [
    { id: 'stove', dish: 'Party Jollof', recipeRef: 'VD-009', portions: 6, bringBy: '17:30', hostOwned: true },
    { id: 'oven', dish: 'Party Jollof', recipeRef: 'VD-009', portions: 12, bringBy: '18:00', hostOwned: true },
    { id: 'late', dish: 'Late stew', recipeRef: 'VD-012', portions: 6, bringBy: '18:05', hostOwned: true },
  ]);
  const { plan, manualTasks, ingredientsForCook } = buildGatheringHandoff(table, { host: true }, '18:00', 'metric');
  assert.equal(plan.dishes.length, 2);
  assert.equal(new Set(plan.phases.map(p => p.id)).size, plan.phases.length);
  assert.equal(plan.consolidatedIngredients.find(i => /basmati|parboiled|long-grain/i.test(i.name)).weightGrams, 1500);
  assert.equal(manualTasks[0].reason, 'check-time');
  assert.equal(manualTasks[0].recipeId, 'VD-012');
  assert.equal(plan.phases.some(phase => phase.recipeId === 'VD-012'), false);
  assert.equal(ingredientsForCook.find(i => /black.eyed peas/i.test(i.name)).weightGrams, 360);
  assert.equal(ingredientsForCook.find(i => /basmati|parboiled|long-grain/i.test(i.name)).weightGrams, 1500);
});

test('normalizeMeasurement classifies packed cup aliases as volume for dinner planning', async () => {
  const { normalizeMeasurement } = await vite.ssrLoadModule('/packages/core/src/index.ts');
  assert.deepEqual(normalizeMeasurement(1, 'packed cup', 1), {
    family: 'volume',
    baseAmount: 236.588,
  });
  assert.deepEqual(normalizeMeasurement(2, 'packed cups', 1.5), {
    family: 'volume',
    baseAmount: 3 * 236.588,
  });
});
