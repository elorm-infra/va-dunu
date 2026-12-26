import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false },
  resolve: {
    alias: {
      '@va-dunu/core': resolve(process.cwd(), 'packages/core/src/index.ts'),
    },
  },
});
after(() => vite.close());

const {
  ALL_RECIPES,
  DINNER_PRESETS,
  MARKET_SECTIONS,
  buildOrchestratedDinnerPlan,
} = await vite.ssrLoadModule('/packages/core/src/index.ts');
const {
  MAX_DINNER_DISHES,
  MIN_DINNER_DISHES,
  addDinnerDishSelection,
  buildDinnerFreshListItems,
  buildDinnerGroceryLines,
  canAddDinnerDish,
  canRemoveDinnerDish,
  findMatchingPresetId,
  getBuyableManifest,
  groupBuyableManifestBySection,
  removeDinnerDishSelection,
} = await vite.ssrLoadModule('/apps/mobile/src/utils/dinnerClockLineup.ts');

test('findMatchingPresetId matches presets and clears when customized', () => {
  const friday = DINNER_PRESETS[0];
  assert.equal(findMatchingPresetId(friday.dishes, DINNER_PRESETS), friday.id);

  // Removing a dish clears active preset highlight
  const threeDishes = friday.dishes.slice(0, 3);
  assert.equal(findMatchingPresetId(threeDishes, DINNER_PRESETS), null);

  // Swapping in a different dish clears active preset highlight
  const unused = ALL_RECIPES.find((r) => !friday.dishes.some((d) => d.recipeId === r.id));
  assert.ok(unused);
  assert.equal(
    findMatchingPresetId([...threeDishes, { recipeId: unused.id, mode: 'scratch' }], DINNER_PRESETS),
    null
  );
});

test('dish add/remove enforces 1 to 4 bounds, no duplicates, and locks while runStarted', () => {
  const friday = DINNER_PRESETS[0];
  const unused = ALL_RECIPES.find((r) => !friday.dishes.some((d) => d.recipeId === r.id));
  assert.ok(unused);

  // At 4 dishes, cannot add another
  assert.equal(canAddDinnerDish(friday.dishes, false), false);
  assert.equal(addDinnerDishSelection(friday.dishes, unused.id, false), null);

  // Remove down to 1 dish
  let current = friday.dishes;
  while (current.length > MIN_DINNER_DISHES) {
    assert.equal(canRemoveDinnerDish(current, false), true);
    // Locked while running
    assert.equal(canRemoveDinnerDish(current, true), false);
    assert.equal(removeDinnerDishSelection(current, current[current.length - 1].recipeId, true), null);

    const next = removeDinnerDishSelection(current, current[current.length - 1].recipeId, false);
    assert.ok(next);
    assert.equal(next.length, current.length - 1);
    current = next;
  }

  // Cannot remove below 1 dish
  assert.equal(current.length, MIN_DINNER_DISHES);
  assert.equal(canRemoveDinnerDish(current, false), false);
  assert.equal(removeDinnerDishSelection(current, current[0].recipeId, false), null);

  // Cannot add duplicate or add while running
  assert.equal(addDinnerDishSelection(current, current[0].recipeId, false), null);
  assert.equal(addDinnerDishSelection(current, unused.id, true), null);

  // Add unselected recipe appends scratch mode
  const added = addDinnerDishSelection(current, unused.id, false);
  assert.ok(added);
  assert.equal(added.length, 2);
  assert.deepEqual(added[1], { recipeId: unused.id, mode: 'scratch' });
  assert.equal(MAX_DINNER_DISHES, 4);
});

test('groupBuyableManifestBySection returns 100% of buyable items with zero truncation and excludes tap_water', () => {
  const friday = DINNER_PRESETS[0];
  const plan = buildOrchestratedDinnerPlan(friday.dishes, friday.defaultGuests, 'us');
  const buyable = getBuyableManifest(plan.consolidatedIngredients);
  const groups = groupBuyableManifestBySection(plan.consolidatedIngredients);

  // Default preset produces 23 buyable ingredients; none are dropped
  assert.equal(buyable.length, 23);
  const flattened = groups.flatMap((g) => g.items);
  assert.equal(flattened.length, buyable.length);
  assert.equal(
    flattened.some((ing) => ing.retailPack.pantryStatus === 'tap_water'),
    false
  );

  // Section order follows canonical MARKET_SECTIONS
  const groupOrder = groups.map((g) => g.section);
  const canonicalIndices = groupOrder.map((s) => MARKET_SECTIONS.indexOf(s));
  for (let i = 1; i < canonicalIndices.length; i += 1) {
    assert.ok(canonicalIndices[i] > canonicalIndices[i - 1], 'aisles follow canonical MARKET_SECTIONS order');
  }
});

test('buildDinnerFreshListItems maps all buyable ingredients via toFreshListItem and excludes tap_water', () => {
  const friday = DINNER_PRESETS[0];
  const plan = buildOrchestratedDinnerPlan(friday.dishes, 6, 'us');
  const buyable = getBuyableManifest(plan.consolidatedIngredients);
  const freshItems = buildDinnerFreshListItems(plan.consolidatedIngredients, 6);

  assert.equal(freshItems.length, buyable.length);
  assert.ok(freshItems.length === 23);
  for (const item of freshItems) {
    assert.ok(item.name.length > 0);
    assert.ok(item.amountLabel.length > 0);
    assert.ok(item.sourceLabel.includes('(6 guests)'));
    assert.ok(item.groceryLine);
  }
});

test('buildDinnerGroceryLines forwards ConsolidatedIngredient.quantityNeedsReview identically for Box Kit plans', () => {
  const sundayFeastKits = DINNER_PRESETS[0].dishes.map((dish) => ({ ...dish, mode: 'kit' }));
  const plan = buildOrchestratedDinnerPlan(sundayFeastKits, 24, 'us');
  const mobileLines = buildDinnerGroceryLines(plan.consolidatedIngredients, 24);

  assert.equal(mobileLines.length, plan.consolidatedIngredients.length);
  for (let i = 0; i < mobileLines.length; i += 1) {
    assert.equal(mobileLines[i].quantityNeedsReview, plan.consolidatedIngredients[i].quantityNeedsReview);
    assert.equal(mobileLines[i].weightGrams, plan.consolidatedIngredients[i].weightGrams);
    assert.equal(mobileLines[i].volumeMl, plan.consolidatedIngredients[i].volumeMl);
    assert.equal(mobileLines[i].countAmount, plan.consolidatedIngredients[i].countAmount);
    assert.equal(mobileLines[i].countUnit, plan.consolidatedIngredients[i].countUnit);
  }

  const buyable = getBuyableManifest(plan.consolidatedIngredients);
  assert.equal(buyable.some((ing) => /bell peppers/i.test(ing.name)), true);
  assert.equal(buyable.some((ing) => /frying oil/i.test(ing.name)), true);
  assert.equal(buyable.some((ing) => ing.retailPack.pantryStatus === 'tap_water'), false);
});

