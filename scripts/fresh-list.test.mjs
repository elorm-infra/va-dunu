import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());
const {
  DINNER_PRESETS, PRODUCT_BY_ID, RECIPE_BY_ID, appendFreshListItems, buildOrchestratedDinnerPlan,
  classifyTwoBasket, formatScaledAmount, freshListToGroceryLines, kitFreshGroceryLine,
  normalizeGroceryListLine, otherFreshListRecipeBatchSizes, toFreshListItem,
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
