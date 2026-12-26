import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());
const {
  ALL_RECIPES, DINNER_PRESETS, FRESH_LIST_UNDO_WINDOW_MS, GLOBAL_HUBS, MARKET_SECTIONS,
  PRODUCT_BY_ID, RECIPE_BY_ID, STORE_PRODUCTS,
  appendFreshListItems, buildOrchestratedDinnerPlan, calculateBagSubtotalUsd, clampCartQuantity,
  classifyTwoBasket, createFreshListUndoController, deriveGroceryBasketView, formatFreshListText,
  formatScaledAmount, freshListToGroceryLines, groupFreshListBySection, inferMarketSection,
  kitFreshGroceryLine, normalizeGroceryListLine, otherFreshListRecipeBatchSizes,
  partitionGroceryListLines, recipeForTable, recipeKitFreshGroceryLine, toFreshListItem,
  updateCartItemQuantity,
} = await vite.ssrLoadModule('/packages/core/src/index.ts');

function roundTrip(lines) {
  const saved = appendFreshListItems([], lines.map(toFreshListItem));
  return freshListToGroceryLines(JSON.parse(JSON.stringify(saved)));
}

test('a scaled recipe preserves its authored quantity and pack sizing after a saved list reload', () => {
  const recipe = RECIPE_BY_ID['VD-009'];
  const lines = recipe.ingredients.map(ingredient => normalizeGroceryListLine({
    name: ingredient.name,
    quantity: ingredient.usAmount === null ? null : ingredient.usAmount * 2,
    unit: ingredient.usUnit,
    displayAmount: formatScaledAmount(ingredient.usAmount, ingredient.usUnit, 2),
    marketSection: ingredient.marketSection, sourceLabel: recipe.title,
  }));
  const known = (items) => items.filter(item => !item.quantityNeedsReview);
  assert.deepEqual(roundTrip(lines), lines);
  assert.deepEqual(classifyTwoBasket(known(roundTrip(lines))), classifyTwoBasket(known(lines)));
  const rice = roundTrip(lines).find(item => /basmati/i.test(item.name));
  assert(rice && rice.quantity > 1);
});

test('saving the same source twice does not create duplicate quantities or re-check a purchased item', () => {
  const row = toFreshListItem({
    name: 'White rice', quantity: 2, unit: 'cups', displayAmount: '2 cups',
    marketSection: 'Supermarket Pantry', sourceLabel: 'Jollof, 4 guests',
  });
  const first = appendFreshListItems([], [row, row]);
  assert.equal(first.length, 1);
  const checked = [{ ...first[0], checked: true }];
  assert.deepEqual(appendFreshListItems(checked, [row]), checked);
  assert.deepEqual(freshListToGroceryLines(checked), []);
});

test('saving the same authored row after changing display units does not double it', () => {
  const base = { name: 'Rice', sourceLabel: 'Jollof', marketSection: 'Supermarket Pantry', sourceRowKey: 'recipe:VD-009:scratch:6:1' };
  const us = toFreshListItem({ ...base, quantity: 2, unit: 'cups', displayAmount: '2 cups' });
  const metric = toFreshListItem({ ...base, quantity: 390, unit: 'g', displayAmount: '390 g' });
  const state = appendFreshListItems([], [us]);
  assert.deepEqual(appendFreshListItems(state, [metric]), state);
  const secondRow = toFreshListItem({ ...base, sourceRowKey: 'recipe:VD-009:scratch:6:2', quantity: 1, unit: 'cup', displayAmount: '1 cup' });
  assert.equal(appendFreshListItems(state, [secondRow]).length, 2);
});

test('independent sources total compatible quantities without guessing between mass, volume and count', () => {
  const line = { name: 'Plain rice', marketSection: 'Supermarket Pantry' };
  const inputs = [
    { ...line, quantity: 1.5, unit: 'cup', displayAmount: '1 1/2 cups', sourceLabel: 'Dinner one' },
    { ...line, quantity: 2, unit: 'cups', displayAmount: '2 cups', sourceLabel: 'Dinner two' },
    { ...line, quantity: 400, unit: 'g', displayAmount: '400 g', sourceLabel: 'Another recipe' },
  ];
  const result = roundTrip(inputs);
  assert.equal(result.length, 2);
  assert(Math.abs(result[0].volumeMl - 3.5 * 236.588) < 0.001);
  assert.equal(result[0].displayAmount, '1 1/2 cups + 2 cups');
  assert.equal(result[0].sourceLabel, 'Dinner one + Dinner two');
  assert.equal(result[1].quantity, 400);
});

test('summed raw can size and packed cup reach the retail dimensional converter', () => {
  const inputs = [
    { name: 'Whole Peeled Tomatoes', unit: '28-oz cans', marketSection: 'Supermarket Pantry' },
    { name: 'Fresh Lime Juice', unit: 'packed cup', marketSection: 'Produce' },
  ];
  for (const input of inputs) {
    const authored = { ...input, quantity: 1, displayAmount: `1 ${input.unit}`, sourceLabel: 'Recipe one' };
    const [reopened] = roundTrip([authored, { ...authored, sourceLabel: 'Recipe two' }]);
    assert.equal(reopened.quantity, 2);
    assert.equal(reopened.countAmount, undefined);
    const direct = classifyTwoBasket([{ ...authored, quantity: 2 }]).supermarketItems[0];
    const saved = classifyTwoBasket([reopened]).supermarketItems[0];
    assert.equal(saved.packCount, direct.packCount);
    assert(saved.packCount > 1);
  }
});

test('meal kit tiers scale exact counts and preserve ambiguous authored ranges as manual lines', () => {
  const kit = PRODUCT_BY_ID['KIT-JOLLOF'];
  const count = kit.kitDetails.freshAdditions.find(item => item.amountUs === '2 plantains');
  const range = kit.kitDetails.freshAdditions.find(item => item.amountUs.includes('–'));
  assert(count && range);
  const exact = kitFreshGroceryLine(count, 2, 'us', kit.name);
  assert.equal(exact.quantity, 4);
  assert.equal(exact.displayAmount, '4 plantains');
  assert.equal(exact.quantityNeedsReview, false);
  const uncertain = kitFreshGroceryLine(range, 2, 'metric', kit.name);
  assert.equal(uncertain.quantity, null);
  assert.equal(uncertain.displayAmount, `(${range.amountMetric}) × 2`);
  assert.equal(uncertain.quantityNeedsReview, true);
  assert.deepEqual(roundTrip([exact, uncertain]), [exact, uncertain]);
});

test('Dinner Clock dimensional totals survive persistence and produce the same pack plan', () => {
  const plan = buildOrchestratedDinnerPlan(DINNER_PRESETS[0].dishes, 8);
  const lines = plan.consolidatedIngredients.map(input => normalizeGroceryListLine({
    name: input.name, marketSection: input.marketSection, sourceLabel: input.sourceDishes.join(' + '),
    quantity: input.countAmount ?? null, unit: input.countUnit ?? '',
    displayAmount: input.amountSummary, weightGrams: input.weightGrams,
    volumeMl: input.volumeMl, countAmount: input.countAmount, countUnit: input.countUnit,
  }));
  const known = lines.filter(line => !line.quantityNeedsReview);
  const reopened = roundTrip(lines).filter(line => !line.quantityNeedsReview);
  assert(known.some(line => line.weightGrams || line.volumeMl));
  assert.deepEqual(classifyTwoBasket(reopened), classifyTwoBasket(known));
});

test('older local rows remain readable instead of becoming one guessed unit', () => {
  const legacy = {
    id: 'old', name: 'Tomatoes and onions', amountLabel: '6 tomatoes + 2 onions',
    marketSection: 'Produce', sourceLabel: 'Old list', checked: false,
  };
  assert.deepEqual(freshListToGroceryLines([legacy]), [{
    name: legacy.name, quantity: null, unit: '', displayAmount: legacy.amountLabel,
    marketSection: legacy.marketSection, sourceLabel: legacy.sourceLabel, quantityNeedsReview: true,
  }]);
});

test('resized recipes recognize both saved batch key formats without counting other dishes or tracks', () => {
  const item = (sourceRowKey, checked = false) => ({
    id:sourceRowKey, checked, groceryLine:{sourceRowKey},
  });
  const saved = [
    item('recipe:VD-009:scratch:12:0', true),
    item('recipe:VD-009:12:scratch:1'),
    item('recipe:VD-009:6:scratch:0'),
    item('recipe:VD-009:kit:8:0'),
    item('recipe:VD-023:scratch:4:0'),
    item('kit:KIT-JOLLOF:large:0'),
    item('recipe:VD-009:scratch:0:0'),
  ];
  assert.deepEqual(otherFreshListRecipeBatchSizes(saved,'VD-009','scratch',13),[6,12]);
  assert.deepEqual(otherFreshListRecipeBatchSizes(saved,'VD-009','scratch',12),[]);
  assert.deepEqual(otherFreshListRecipeBatchSizes(saved,'VD-009','kit',9),[8]);
  assert.deepEqual(otherFreshListRecipeBatchSizes(saved,'VD-010','scratch',13),[]);
});

test('freshListToGroceryLines merges spelled-out and quart unit aliases while keeping packed cup uncollapsed', () => {
  const weightResult = roundTrip([
    { name: 'Fresh ginger', quantity: 2, unit: 'oz', displayAmount: '2 oz', marketSection: 'Produce', sourceLabel: 'Dish A' },
    { name: 'Fresh ginger', quantity: 1, unit: 'ounce', displayAmount: '1 ounce', marketSection: 'Produce', sourceLabel: 'Dish B' },
  ]);
  assert.equal(weightResult.length, 1);
  assert.equal(weightResult[0].unit, 'g');
  assert(Math.abs(weightResult[0].weightGrams - 3 * 28.3495) < 0.001);

  const volumeResult = roundTrip([
    { name: 'Chicken stock', quantity: 1, unit: 'quart', displayAmount: '1 quart', marketSection: 'Supermarket Pantry', sourceLabel: 'Dish A' },
    { name: 'Chicken stock', quantity: 2, unit: 'cups', displayAmount: '2 cups', marketSection: 'Supermarket Pantry', sourceLabel: 'Dish B' },
  ]);
  assert.equal(volumeResult.length, 1);
  assert.equal(volumeResult[0].unit, 'ml');
  assert(Math.abs(volumeResult[0].volumeMl - (946.353 + 2 * 236.588)) < 0.001);

  const spoonResult = roundTrip([
    { name: 'Palm oil', quantity: 2, unit: 'tbsp', displayAmount: '2 tbsp', marketSection: 'African & International Grocer', sourceLabel: 'Dish A' },
    { name: 'Palm oil', quantity: 1, unit: 'tablespoons', displayAmount: '1 tablespoons', marketSection: 'African & International Grocer', sourceLabel: 'Dish B' },
  ]);
  assert.equal(spoonResult.length, 1);
  assert.equal(spoonResult[0].unit, 'ml');
  assert(Math.abs(spoonResult[0].volumeMl - 3 * 14.7868) < 0.001);
});

test('groupFreshListBySection orders items by canonical MARKET_SECTIONS and omits empty aisles', () => {
  assert.deepEqual(MARKET_SECTIONS, [
    'African & International Grocer',
    'Produce',
    'Butcher & Fishmonger',
    'Supermarket Pantry',
  ]);
  assert.equal(FRESH_LIST_UNDO_WINDOW_MS, 8000);
  const items = [
    { id: '1', name: 'Basmati rice', amountLabel: '2 cups', marketSection: 'Supermarket Pantry', sourceLabel: 'Party Jollof', checked: false },
    { id: '2', name: 'Okra pods', amountLabel: '1 lb', marketSection: 'Produce', sourceLabel: 'Okro Stew', checked: false },
    { id: '3', name: 'Zomi palm oil', amountLabel: '1/2 cup', marketSection: 'African & International Grocer', sourceLabel: 'Red Red', checked: true },
    { id: '4', name: 'Ripe plantains', amountLabel: '3 plantains', marketSection: 'Produce', sourceLabel: 'Kelewele', checked: false },
  ];
  const groups = groupFreshListBySection(items);
  assert.deepEqual(groups.map((g) => g.section), [
    'African & International Grocer',
    'Produce',
    'Supermarket Pantry',
  ]);
  assert.deepEqual(groups[1].items.map((i) => i.name), ['Okra pods', 'Ripe plantains']);
});

test('formatFreshListText exports only unchecked items grouped under aisle headers', () => {
  const items = [
    { id: '1', name: 'Basmati rice', amountLabel: '2 cups', marketSection: 'Supermarket Pantry', sourceLabel: 'Party Jollof', checked: false },
    { id: '2', name: 'Okra pods', amountLabel: '1 lb', marketSection: 'Produce', sourceLabel: 'Okro Stew', checked: false },
    { id: '3', name: 'Zomi palm oil', amountLabel: '1/2 cup', marketSection: 'African & International Grocer', sourceLabel: 'Red Red', checked: true },
  ];
  const text = formatFreshListText(items, 'United States');
  assert.equal(text, [
    'VA DUNU FRESH MARKET LIST (United States)',
    '',
    'Produce',
    '[ ] 1 lb Okra pods (Okro Stew)',
    '',
    'Supermarket Pantry',
    '[ ] 2 cups Basmati rice (Party Jollof)',
    '',
  ].join('\n'));
});

test('cart quantity clamping and bag subtotal math keep quantity-one items intact', () => {
  assert.equal(clampCartQuantity(1, -1), 1);
  assert.equal(clampCartQuantity(1, -5), 1);
  assert.equal(clampCartQuantity(2, -1), 1);
  assert.equal(clampCartQuantity(2, 1), 3);

  const cart = [
    { id: 'c1', productId: 'P1', name: 'Tomato Stew Base', variantLabel: '16 oz jar', category: 'Pantry', unitPriceUsd: 12.5, quantity: 1 },
    { id: 'c2', productId: 'P2', name: 'Black Shito', variantLabel: '8 oz jar', category: 'Pantry', unitPriceUsd: 14, quantity: 2 },
  ];
  assert.equal(calculateBagSubtotalUsd(cart), 40.5);

  const afterDecrementAtOne = updateCartItemQuantity(cart, 'c1', -1);
  assert.equal(afterDecrementAtOne.length, 2);
  assert.equal(afterDecrementAtOne[0].quantity, 1);

  const afterIncrement = updateCartItemQuantity(cart, 'c1', 1);
  assert.equal(afterIncrement[0].quantity, 2);
  assert.equal(calculateBagSubtotalUsd(afterIncrement), 53);

  const afterDecrementFromTwo = updateCartItemQuantity(cart, 'c2', -1);
  assert.equal(afterDecrementFromTwo[1].quantity, 1);
});

function createFakeTimers() {
  let nextId = 1;
  const scheduled = new Map();
  const cleared = [];
  return {
    scheduled,
    cleared,
    setTimer(fn, delay) {
      const id = nextId++;
      scheduled.set(id, { fn, delay });
      return id;
    },
    clearTimer(id) {
      cleared.push(id);
      scheduled.delete(id);
    },
    fireAll() {
      const entries = [...scheduled.entries()];
      scheduled.clear();
      for (const [, entry] of entries) entry.fn();
    },
  };
}

const SAMPLE_FRESH_ITEMS = [
  { id: 'f1', name: 'Okra pods', amountLabel: '1 lb', marketSection: 'Produce', sourceLabel: 'Okro Stew', checked: false },
  { id: 'f2', name: 'Basmati rice', amountLabel: '2 cups', marketSection: 'Supermarket Pantry', sourceLabel: 'Party Jollof', checked: false },
];

test('createFreshListUndoController ignores empty lists without scheduling timers or notifying listeners', () => {
  const timers = createFakeTimers();
  let clears = 0;
  let finalizes = 0;
  let announcements = 0;
  let notifications = 0;
  const controller = createFreshListUndoController({
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    onClear: () => { clears++; },
    onFinalize: () => { finalizes++; },
    onAnnounce: () => { announcements++; },
  });
  controller.subscribe(() => { notifications++; });

  assert.equal(controller.clear([]), false);
  assert.equal(controller.getSnapshot().clearedSnapshot, null);
  assert.equal(timers.scheduled.size, 0);
  assert.equal(clears, 0);
  assert.equal(finalizes, 0);
  assert.equal(announcements, 0);
  assert.equal(notifications, 0);
});

test('createFreshListUndoController formats singular and plural copy and restores before expiry', () => {
  const timers = createFakeTimers();
  const announcements = [];
  const restored = [];
  let clears = 0;
  let finalizes = 0;
  const controller = createFreshListUndoController({
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    onClear: () => { clears++; },
    onRestore: (items) => { restored.push(items); },
    onFinalize: () => { finalizes++; },
    onAnnounce: (msg) => { announcements.push(msg); },
  });

  // Singular
  assert.equal(controller.clear([SAMPLE_FRESH_ITEMS[0]]), true);
  assert.equal(clears, 1);
  assert.equal(controller.getSnapshot().clearedSnapshot.length, 1);
  assert.equal(timers.scheduled.size, 1);
  assert.equal([...timers.scheduled.values()][0].delay, FRESH_LIST_UNDO_WINDOW_MS);
  assert.equal(announcements.at(-1), 'Cleared 1 ingredient from Fresh list. Undo available for 8 seconds.');

  assert.equal(controller.undo(), true);
  assert.equal(controller.getSnapshot().clearedSnapshot, null);
  assert.equal(timers.scheduled.size, 0);
  assert.deepEqual(restored[0], [SAMPLE_FRESH_ITEMS[0]]);
  assert.equal(announcements.at(-1), 'Restored 1 ingredient to Fresh list.');

  // Calling undo twice is a no-op
  assert.equal(controller.undo(), false);
  assert.equal(restored.length, 1);
  assert.equal(announcements.length, 2);

  // Plural
  assert.equal(controller.clear(SAMPLE_FRESH_ITEMS), true);
  assert.equal(announcements.at(-1), 'Cleared 2 ingredients from Fresh list. Undo available for 8 seconds.');
  assert.equal(controller.undo(), true);
  assert.equal(announcements.at(-1), 'Restored 2 ingredients to Fresh list.');
  assert.deepEqual(restored[1], SAMPLE_FRESH_ITEMS);
  assert.equal(finalizes, 0);
});

test('createFreshListUndoController timeout expiry invokes the latest updated onFinalize callback', () => {
  const timers = createFakeTimers();
  let staleFinalizeCalls = 0;
  let freshFinalizeCalls = 0;
  let notifications = 0;
  const controller = createFreshListUndoController({
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    onFinalize: () => { staleFinalizeCalls++; },
  });
  controller.subscribe(() => { notifications++; });

  assert.equal(controller.clear(SAMPLE_FRESH_ITEMS), true);
  assert.equal(notifications, 1);

  controller.setCallbacks({ onFinalize: () => { freshFinalizeCalls++; } });
  timers.fireAll();

  assert.equal(staleFinalizeCalls, 0);
  assert.equal(freshFinalizeCalls, 1);
  assert.equal(controller.getSnapshot().clearedSnapshot, null);
  assert.equal(notifications, 2);
});

test('createFreshListUndoController finalize is idempotent and cancels active timer', () => {
  const timers = createFakeTimers();
  let finalizes = 0;
  let notifications = 0;
  const controller = createFreshListUndoController({
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    onFinalize: () => { finalizes++; },
  });
  controller.subscribe(() => { notifications++; });

  controller.clear(SAMPLE_FRESH_ITEMS);
  assert.equal(timers.scheduled.size, 1);

  controller.finalize();
  controller.finalize();

  assert.equal(timers.scheduled.size, 0);
  assert.equal(finalizes, 1);
  assert.equal(controller.getSnapshot().clearedSnapshot, null);
  assert.equal(notifications, 2);
});

test('createFreshListUndoController dispose cancels active timer and flushes onFinalize without notifying listeners', () => {
  const timers = createFakeTimers();
  let staleFinalizes = 0;
  let latestFinalizes = 0;
  let notifications = 0;
  const controller = createFreshListUndoController({
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    onFinalize: () => { staleFinalizes++; },
  });
  controller.subscribe(() => { notifications++; });

  controller.clear(SAMPLE_FRESH_ITEMS);
  assert.equal(notifications, 1);
  assert.equal(timers.scheduled.size, 1);

  controller.setCallbacks({ onFinalize: () => { latestFinalizes++; } });
  controller.dispose();

  assert.equal(timers.scheduled.size, 0);
  assert.equal(staleFinalizes, 0);
  assert.equal(latestFinalizes, 1);
  assert.equal(notifications, 1);
  assert.equal(controller.getSnapshot().clearedSnapshot, null);

  // Subsequent dispose or finalize is a no-op
  controller.dispose();
  controller.finalize();
  assert.equal(latestFinalizes, 1);
});

test('inferMarketSection classifies all 4 aisles and never misfiles kit meats, seafood, oils, stocks, or liquor under Produce', () => {
  assert.equal(inferMarketSection('2 1/2 lb bone-in chicken'), 'Butcher & Fishmonger');
  assert.equal(inferMarketSection('4 whole gutted tilapia'), 'Butcher & Fishmonger');
  assert.equal(inferMarketSection('For 8 Smoked fish'), 'Butcher & Fishmonger');
  assert.equal(inferMarketSection('Chicken or vegetable stock (plus 1 medium onion for topping)'), 'Supermarket Pantry');
  assert.equal(inferMarketSection('3/4 cup + 2 tbsp neutral oil'), 'Supermarket Pantry');
  assert.equal(inferMarketSection('3 cups blanco tequila'), 'Supermarket Pantry');
  assert.equal(inferMarketSection('3/4 cup orange liqueur'), 'Supermarket Pantry');
  assert.equal(inferMarketSection('For 8 Roasted peanuts'), 'Supermarket Pantry');
  assert.equal(inferMarketSection('Zomi spiced red palm oil'), 'African & International Grocer');
  assert.equal(inferMarketSection('4 firm yellow speckled plantains'), 'Produce');
  assert.equal(inferMarketSection('1 1/2 cups fresh lime juice'), 'Produce');

  const nonProduceKeyword = /\b(beef|sirloin|chicken|goat|tilapia|snapper|fish|oil|stock|broth|tequila|liqueur|water|peanuts?)\b/i;

  for (const recipe of ALL_RECIPES.filter((r) => r.kitMode)) {
    const scaled = recipeForTable(recipe, recipe.kitMode.baseBoxServings, 'us', 1);
    for (const fresh of scaled.kitMode.freshItemsNeeded) {
      const line = recipeKitFreshGroceryLine(fresh, recipe.title);
      if (nonProduceKeyword.test(fresh)) {
        assert.notEqual(line.marketSection, 'Produce', `Expected non-Produce section for ${recipe.id}: ${fresh}`);
      }
    }
  }

  for (const kit of STORE_PRODUCTS.filter((p) => p.kitDetails)) {
    for (const addition of kit.kitDetails.freshAdditions) {
      const line = kitFreshGroceryLine(addition, 1, 'us', kit.name);
      if (nonProduceKeyword.test(addition.name)) {
        assert.notEqual(line.marketSection, 'Produce', `Expected non-Produce section for ${kit.id}: ${addition.name}`);
      }
    }
  }
});

test('recipeKitFreshGroceryLine parses leading fractions, compound measures, and count units while guarding ambiguous lines', () => {
  const chicken = recipeKitFreshGroceryLine('2 1/2 lb bone-in chicken', 'Groundnut Soup', 'recipe:VD-024:kit:6:0');
  assert.equal(chicken.quantityNeedsReview, false);
  assert.equal(chicken.quantity, 2.5);
  assert.equal(chicken.unit, 'lb');
  assert.equal(chicken.displayAmount, '2 1/2 lb');
  assert.equal(chicken.name, 'Bone-in chicken');
  assert.equal(chicken.marketSection, 'Butcher & Fishmonger');
  assert.equal(chicken.sourceRowKey, 'recipe:VD-024:kit:6:0');

  const plantains = recipeKitFreshGroceryLine('4 firm yellow speckled plantains', 'Kelewele');
  assert.equal(plantains.quantityNeedsReview, false);
  assert.equal(plantains.quantity, 4);
  assert.equal(plantains.countAmount, 4);
  assert.equal(plantains.countUnit, 'each');
  assert.equal(plantains.displayAmount, '4');
  assert.equal(plantains.name, 'Firm yellow speckled plantains');
  assert.equal(plantains.marketSection, 'Produce');

  const tilapia = recipeKitFreshGroceryLine('4 whole gutted tilapia', 'Whole Charcoal-Grilled Tilapia');
  assert.equal(tilapia.quantityNeedsReview, false);
  assert.equal(tilapia.quantity, 4);
  assert.equal(tilapia.countAmount, 4);
  assert.equal(tilapia.countUnit, 'whole');
  assert.equal(tilapia.displayAmount, '4 whole');
  assert.equal(tilapia.name, 'Gutted tilapia');
  assert.equal(tilapia.marketSection, 'Butcher & Fishmonger');

  const compoundOil = recipeKitFreshGroceryLine('3/4 cup + 2 tbsp neutral oil', 'Chichinga');
  assert.equal(compoundOil.quantityNeedsReview, false);
  assert.equal(compoundOil.displayAmount, '3/4 cup + 2 tbsp');
  assert.equal(compoundOil.name, 'Neutral oil');
  assert.equal(compoundOil.marketSection, 'Supermarket Pantry');
  assert(compoundOil.volumeMl && Math.abs(compoundOil.volumeMl - (0.75 * 236.588 + 2 * 14.7868)) < 0.01);

  for (const ambiguous of [
    '3 lb cubed beef sirloin or mushrooms',
    '2 1/2 cups water or low-sodium stock',
    '4 tomatoes, 1 onion, ginger',
    'For 8 Optional: avocado, boiled eggs, fried ripe plantain',
    'For 10 Red onion & bell peppers',
    '2-3 ripe plantains',
    '2 to 3 lbs chicken thighs',
  ]) {
    const line = recipeKitFreshGroceryLine(ambiguous, 'Test Recipe');
    assert.equal(line.quantityNeedsReview, true, `Expected manual review for "${ambiguous}"`);
    assert.equal(line.quantity, null);
    assert.equal(line.unit, '');
  }
});

test('all 11 kitMode recipes with unambiguous fresh items produce supermarket packs, non-zero estimates, and retailer search URLs', () => {
  const usHub = GLOBAL_HUBS.find((h) => h.defaultUnit === 'us');
  const metricHub = GLOBAL_HUBS.find((h) => h.defaultUnit === 'metric');
  assert(usHub && metricHub);

  const kitRecipes = ALL_RECIPES.filter((r) => r.kitMode);
  assert.equal(kitRecipes.length, 11);

  const expectedWithPacks = new Set(['VD-012', 'VD-024', 'VD-029', 'VD-031', 'VD-032', 'VD-036']);
  const expectedTapExcluded = new Set(['VD-010', 'VD-015', 'VD-035']);

  for (const hub of [usHub, metricHub]) {
    for (const recipe of kitRecipes) {
      const scaled = recipeForTable(recipe, recipe.kitMode.baseBoxServings, hub.defaultUnit, 1);
      const lines = scaled.kitMode.freshItemsNeeded.map((fresh, index) =>
        recipeKitFreshGroceryLine(fresh, recipe.title, `recipe:${recipe.id}:kit:${recipe.kitMode.baseBoxServings}:${index}`),
      );
      const { knownLines, manualLines } = partitionGroceryListLines(lines, hub.defaultUnit);
      const basket = deriveGroceryBasketView({
        items: knownLines,
        hub,
        defaultKitProductId: recipe.kitMode.kitProductId,
      });

      if (expectedWithPacks.has(recipe.id)) {
        assert(basket.split.supermarketItems.length > 0, `${recipe.id} (${hub.defaultUnit}) should suggest supermarket packs`);
        assert(basket.estimatedActiveUsd > 0, `${recipe.id} (${hub.defaultUnit}) should have a non-zero cost estimate`);
        assert(basket.providerSearchUrl, `${recipe.id} (${hub.defaultUnit}) should have an active providerSearchUrl`);
      }
      if (expectedTapExcluded.has(recipe.id)) {
        assert(basket.split.excludedTapItems.length > 0, `${recipe.id} (${hub.defaultUnit}) should exclude tap water`);
      }
      for (const manual of manualLines) {
        assert.equal(manual.quantityNeedsReview, true);
      }
    }
  }
});

test('adding Box Kit recipe fresh items twice merges unambiguous numeric quantities in freshListToGroceryLines', () => {
  const recipe = RECIPE_BY_ID['VD-024'];
  const usScaled = recipeForTable(recipe, 6, 'us', 1);
  const metricScaled = recipeForTable(recipe, 6, 'metric', 1);

  const firstBatch = usScaled.kitMode.freshItemsNeeded.map((fresh, index) =>
    toFreshListItem(recipeKitFreshGroceryLine(fresh, 'Groundnut Soup (1 box, 6 guests)', `recipe:VD-024:kit:6:${index}`)),
  );
  const secondBatch = metricScaled.kitMode.freshItemsNeeded.map((fresh, index) =>
    toFreshListItem(recipeKitFreshGroceryLine(fresh, 'Groundnut Soup (2 boxes, 12 guests)', `recipe:VD-024:kit:12:${index}`)),
  );

  const saved = appendFreshListItems(appendFreshListItems([], firstBatch), secondBatch);
  const merged = freshListToGroceryLines(saved);

  const chickenLines = merged.filter((line) => /bone-in chicken/i.test(line.name));
  assert.equal(chickenLines.length, 1);
  assert.equal(chickenLines[0].marketSection, 'Butcher & Fishmonger');
  assert.equal(chickenLines[0].unit, 'g');
  assert(chickenLines[0].weightGrams && chickenLines[0].weightGrams > 2200);
  assert.equal(chickenLines[0].displayAmount, '2 1/2 lb + 1.13 kg');

  const plantainBatch1 = toFreshListItem(recipeKitFreshGroceryLine('4 firm yellow speckled plantains', 'Kelewele (1 box)', 'recipe:VD-029:kit:8:0'));
  const plantainBatch2 = toFreshListItem(recipeKitFreshGroceryLine('4 firm yellow speckled plantains', 'Kelewele (2 boxes)', 'recipe:VD-029:kit:16:0'));
  const mergedPlantains = freshListToGroceryLines(appendFreshListItems([], [plantainBatch1, plantainBatch2]));
  assert.equal(mergedPlantains.length, 1);
  assert.equal(mergedPlantains[0].countAmount, 8);
  assert.equal(mergedPlantains[0].displayAmount, '4 + 4');
});

test('buildOrchestratedDinnerPlan parses quantifiable kit fresh lines and isolates manual lines across all 11 Box Kit recipes (US & metric)', () => {
  const usHub = GLOBAL_HUBS.find((h) => h.defaultUnit === 'us');
  const metricHub = GLOBAL_HUBS.find((h) => h.defaultUnit === 'metric');
  assert(usHub && metricHub);

  const kitRecipes = ALL_RECIPES.filter((r) => r.kitMode);
  assert.equal(kitRecipes.length, 11);

  const expectedWithPacks = new Set(['VD-012', 'VD-024', 'VD-029', 'VD-031', 'VD-032', 'VD-036']);
  const expectedTapExcluded = new Set(['VD-010', 'VD-015', 'VD-035']);

  for (const hub of [usHub, metricHub]) {
    for (const recipe of kitRecipes) {
      const plan = buildOrchestratedDinnerPlan(
        [{ recipeId: recipe.id, mode: 'kit' }],
        recipe.kitMode.baseBoxServings,
        hub.defaultUnit,
      );
      const groceryLines = plan.consolidatedIngredients.map((ing) => ({
        name: ing.name,
        quantity: ing.countAmount ?? null,
        unit: ing.countUnit ?? '',
        displayAmount: ing.amountSummary,
        marketSection: ing.marketSection,
        sourceLabel: `${ing.sourceDishes.join(' + ')} (${recipe.kitMode.baseBoxServings} guests)`,
        weightGrams: ing.weightGrams,
        volumeMl: ing.volumeMl,
        countAmount: ing.countAmount,
        countUnit: ing.countUnit,
        quantityNeedsReview: ing.quantityNeedsReview,
      }));
      const { knownLines, manualLines } = partitionGroceryListLines(groceryLines, hub.defaultUnit);
      const basket = deriveGroceryBasketView({
        items: knownLines,
        hub,
        defaultKitProductId: recipe.kitMode.kitProductId,
      });

      if (expectedWithPacks.has(recipe.id)) {
        assert(
          basket.split.supermarketItems.length > 0,
          `${recipe.id} (${hub.defaultUnit}) should produce selectable store packs`,
        );
        assert(
          basket.estimatedActiveUsd > 0,
          `${recipe.id} (${hub.defaultUnit}) should have a non-zero estimated total`,
        );
        assert(
          basket.providerSearchUrl,
          `${recipe.id} (${hub.defaultUnit}) should produce an active retailer search link`,
        );
      }
      if (expectedTapExcluded.has(recipe.id)) {
        assert(
          basket.split.excludedTapItems.length > 0,
          `${recipe.id} (${hub.defaultUnit}) should exclude tap water`,
        );
      }
      for (const ing of plan.consolidatedIngredients) {
        if (ing.quantityNeedsReview && ing.retailPack.pantryStatus !== 'tap_water') {
          assert.equal(ing.retailPack.retailName, ing.name);
          assert.equal(ing.retailPack.retailSummary, 'Check recipe');
          assert.equal(ing.retailPack.packCount, 0);
        }
      }
      for (const manual of manualLines) {
        assert.equal(manual.quantityNeedsReview, true);
      }
    }
  }
});

test('Sunday Feast 4-Box-Kit plan at 24 guests preserves bell peppers and frying oil and restores packs for plantains and neutral oil', () => {
  const usHub = GLOBAL_HUBS.find((h) => h.defaultUnit === 'us');
  const metricHub = GLOBAL_HUBS.find((h) => h.defaultUnit === 'metric');
  assert(usHub && metricHub);

  const sundayFeastKits = DINNER_PRESETS[0].dishes.map((dish) => ({ ...dish, mode: 'kit' }));

  for (const hub of [usHub, metricHub]) {
    const plan = buildOrchestratedDinnerPlan(sundayFeastKits, 24, hub.defaultUnit);
    const names = plan.consolidatedIngredients.map((ing) => ing.name);

    // Zero dropped ingredients from canonical key collisions
    assert(names.some((name) => /bell peppers/i.test(name)), `Bell peppers must be preserved (${hub.defaultUnit})`);
    assert(names.some((name) => /red onion garnish/i.test(name)), `Red onion garnish must be preserved (${hub.defaultUnit})`);
    assert(names.some((name) => /frying oil/i.test(name)), `Frying oil must be preserved (${hub.defaultUnit})`);

    // Quantifiable kit items are parsed with quantityNeedsReview: false
    const plantains = plan.consolidatedIngredients.find((ing) => /plantains/i.test(ing.name));
    const neutralOil = plan.consolidatedIngredients.find((ing) => /^Neutral cooking oil$/i.test(ing.name));
    assert(plantains && plantains.quantityNeedsReview === false && (plantains.countAmount ?? 0) > 0);
    assert(neutralOil && neutralOil.quantityNeedsReview === false && (neutralOil.volumeMl ?? 0) > 0);

    // Compound / alternative strings never turn into a single wrong retail product
    for (const ing of plan.consolidatedIngredients) {
      assert.notEqual(ing.retailPack.retailName, 'Cremini Mushrooms');
      assert.notEqual(ing.retailPack.retailName, 'Fresh Ginger Root');
    }

    const lines = plan.consolidatedIngredients.map((ing) => ({
      name: ing.name,
      quantity: ing.countAmount ?? null,
      unit: ing.countUnit ?? '',
      displayAmount: ing.amountSummary,
      marketSection: ing.marketSection,
      sourceLabel: `${ing.sourceDishes.join(' + ')} (24 guests)`,
      weightGrams: ing.weightGrams,
      volumeMl: ing.volumeMl,
      countAmount: ing.countAmount,
      countUnit: ing.countUnit,
      quantityNeedsReview: ing.quantityNeedsReview,
    }));
    const { knownLines, manualLines } = partitionGroceryListLines(lines, hub.defaultUnit);
    const basket = deriveGroceryBasketView({
      items: knownLines,
      hub,
      defaultKitProductId: plan.recommendedKitProductIds[0],
    });

    assert(basket.split.supermarketItems.length >= 2);
    assert(basket.estimatedActiveUsd > 0);
    assert(basket.providerSearchUrl);
    assert(manualLines.some((line) => /bell peppers/i.test(line.name)));
    assert(manualLines.some((line) => /frying oil/i.test(line.name)));
    assert(manualLines.some((line) => /beef sirloin or mushrooms/i.test(line.name)));
    assert(basket.split.excludedTapItems.some((item) => item.retailName === 'Water'));
  }
});

test('mixed kit + scratch Dinner Clock plans merge quantifiable kit items with matching scratch items and isolate manual kit lines', () => {
  for (const unitSystem of ['us', 'metric']) {
    // Chichinga (kit: neutral oil + manual red onion & bell peppers) + Party Jollof (scratch: neutral oil + red onions)
    const mixedPlan = buildOrchestratedDinnerPlan(
      [
        { recipeId: 'VD-031', mode: 'kit' },
        { recipeId: 'VD-009', mode: 'scratch' },
      ],
      8,
      unitSystem,
    );
    const jollofOnly = buildOrchestratedDinnerPlan([{ recipeId: 'VD-009', mode: 'scratch' }], 8, unitSystem);

    const mixedOil = mixedPlan.consolidatedIngredients.find((ing) => ing.name === 'Neutral cooking oil');
    const scratchOil = jollofOnly.consolidatedIngredients.find((ing) => ing.name === 'Neutral cooking oil');
    assert(mixedOil && scratchOil);
    assert.equal(mixedOil.quantityNeedsReview, false);
    assert.equal(mixedOil.mergedAcrossDishes, true);
    assert((mixedOil.volumeMl ?? 0) > (scratchOil.volumeMl ?? 0));

    // Manual kit line stays isolated and never overwrites scratch items
    const manualPeppers = mixedPlan.consolidatedIngredients.find((ing) => /red onion & bell peppers/i.test(ing.name));
    assert(manualPeppers && manualPeppers.quantityNeedsReview === true);
    assert.equal(manualPeppers.mergedAcrossDishes, false);

    // Coastal Banku Night preset (2 kit dishes + 1 scratch dish)
    const coastalPreset = DINNER_PRESETS.find((preset) => preset.id === 'coastal-banku-night');
    assert(coastalPreset);
    const coastalPlan = buildOrchestratedDinnerPlan(coastalPreset.dishes, coastalPreset.defaultGuests, unitSystem);
    const tilapia = coastalPlan.consolidatedIngredients.find((ing) => /gutted tilapia$/i.test(ing.name));
    assert(tilapia && tilapia.quantityNeedsReview === false && tilapia.countAmount === 4);
    const bankuChoice = coastalPlan.consolidatedIngredients.find((ing) => /tilapia or snappers/i.test(ing.name));
    assert(bankuChoice && bankuChoice.quantityNeedsReview === true && bankuChoice.retailPack.retailSummary === 'Check recipe');
  }
});

