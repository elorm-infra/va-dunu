import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());

const {
  ALL_RECIPES,
  DINNER_PRESETS,
  buildInstacartDisplayText,
  buildOrchestratedDinnerPlan,
  classifyTwoBasket,
  convertToRetailPack,
  toInstacartPackLine,
} = await vite.ssrLoadModule('/packages/core/src/index.ts');

test('converts recipe rice cups into real US and metric store bags', () => {
  const oneCup = convertToRetailPack({
    name: 'Golden Sella parboiled basmati rice',
    quantity: 1,
    unit: 'cup',
    displayAmount: '1 cup',
    marketSection: 'Supermarket Pantry',
    unitSystem: 'us',
  });
  assert.equal(oneCup.packCount, 1);
  assert.equal(oneCup.packUnit, 'bag');
  assert.equal(oneCup.retailSummary, '1 × 2 lb bag');
  assert.equal(oneCup.idpUnit, 'bag');
  assert.equal(oneCup.pantryStatus, 'buy');

  const twelveCupsUs = convertToRetailPack({
    name: 'Golden Sella parboiled basmati rice',
    quantity: 12,
    unit: 'cups',
    displayAmount: '12 cups',
    marketSection: 'Supermarket Pantry',
    unitSystem: 'us',
  });
  assert.equal(twelveCupsUs.packSizeLabel, '5 lb bag');
  assert.equal(twelveCupsUs.packCount, 2);
  assert.equal(twelveCupsUs.retailSummary, '2 × 5 lb bag');

  const oneCupMetric = convertToRetailPack({
    name: 'Golden Sella parboiled basmati rice',
    quantity: 200,
    unit: 'g',
    displayAmount: '200 g',
    marketSection: 'Supermarket Pantry',
    unitSystem: 'metric',
  });
  assert.equal(oneCupMetric.retailSummary, '1 × 1 kg bag');
});

test('converts citrus juice, fractional produce, and butcher weights into buyable store quantities', () => {
  const limeJuice = convertToRetailPack({
    name: 'Fresh lime juice',
    quantity: 0.33,
    unit: 'cup',
    displayAmount: '1/3 cup',
    marketSection: 'Produce',
    unitSystem: 'us',
  });
  assert.equal(limeJuice.retailName, 'Fresh Limes');
  assert.equal(limeJuice.packCount, 3);
  assert.equal(limeJuice.retailSummary, '3 fresh limes');
  assert.equal(buildInstacartDisplayText(limeJuice.retailSummary, limeJuice.retailName), '3 fresh limes');

  const peppers = convertToRetailPack({
    name: 'Red bell peppers, sliced',
    quantity: 1.5,
    unit: 'large',
    displayAmount: '1 1/2 large',
    marketSection: 'Produce',
    unitSystem: 'us',
  });
  assert.equal(peppers.packCount, 2);
  assert.equal(peppers.retailSummary, '2 whole');

  const beefUs = convertToRetailPack({
    name: 'Beef sirloin, cubed',
    quantity: null,
    unit: '',
    displayAmount: '2 lb 6 oz',
    marketSection: 'Butcher & Fishmonger',
    unitSystem: 'us',
  });
  assert.equal(beefUs.packCount, 3);
  assert.equal(beefUs.retailSummary, '3 lb');
  assert.equal(beefUs.idpUnit, 'pound');

  const beefMetric = convertToRetailPack({
    name: 'Beef sirloin, cubed',
    quantity: null,
    unit: '',
    displayAmount: '1.1 kg',
    weightGrams: 1100,
    marketSection: 'Butcher & Fishmonger',
    unitSystem: 'metric',
  });
  assert.equal(beefMetric.retailSummary, '1.5 kg');
  assert.equal(beefMetric.idpUnit, 'kilogram');
  assert.equal(beefMetric.idpUnitMultiplier, 0.5);

  const tilapia = convertToRetailPack({
    name: '4 whole gutted tilapia',
    quantity: null,
    unit: '',
    displayAmount: 'For 6 guests',
    marketSection: 'Produce',
    unitSystem: 'us',
  });
  assert.equal(tilapia.retailName, 'Whole Cleaned Tilapia');
  assert.equal(tilapia.packCount, 4);
  assert.equal(tilapia.retailSummary, '4 whole fish');
  assert.equal(buildInstacartDisplayText(tilapia.retailSummary, tilapia.retailName), '4 Whole Cleaned Tilapia');

  const mushroomsForSkewers = convertToRetailPack({
    name: 'Cremini or king oyster mushrooms (for plant-forward skewers)',
    quantity: null,
    unit: '',
    displayAmount: '1 lb 3 oz',
    marketSection: 'Produce',
    unitSystem: 'us',
  });
  assert.equal(mushroomsForSkewers.retailName, 'King Oyster / Cremini Mushrooms');
  assert.equal(mushroomsForSkewers.retailSummary, '3 × 8 oz pack');
});

test('excludes tap water, auto-unchecks pantry staples, and keeps large frying oil active', () => {
  const split = classifyTwoBasket(
    [
      {
        name: 'Cold water',
        quantity: 4,
        unit: 'cups',
        displayAmount: '4 cups',
        marketSection: 'Supermarket Pantry',
        sourceLabel: 'Sobolo',
      },
      {
        name: 'Fine sea / kosher salt',
        quantity: 2,
        unit: 'tsp',
        displayAmount: '2 tsp',
        marketSection: 'Supermarket Pantry',
        sourceLabel: 'Jollof',
      },
      {
        name: 'Neutral cooking oil',
        quantity: 2,
        unit: 'tbsp',
        displayAmount: '2 tbsp',
        marketSection: 'Supermarket Pantry',
        sourceLabel: 'Chichinga',
      },
      {
        name: 'Neutral frying oil',
        quantity: 4,
        unit: 'cups',
        displayAmount: '4 cups',
        marketSection: 'Supermarket Pantry',
        sourceLabel: 'Kelewele',
      },
    ],
    undefined,
    'us'
  );

  assert.equal(split.excludedTapItems.length, 1);
  assert.equal(split.excludedTapItems[0].retailName, 'Water');

  const salt = split.supermarketItems.find((i) => i.retailName.includes('Salt'));
  const smallOil = split.supermarketItems.find((i) => i.retailName === 'Neutral Cooking Oil');
  const fryOil = split.supermarketItems.find((i) => i.retailName === 'Neutral Frying Oil');

  assert.ok(salt && salt.pantryStatus === 'pantry_staple' && salt.selected === false);
  assert.ok(smallOil && smallOil.pantryStatus === 'pantry_staple' && smallOil.selected === false);
  assert.ok(fryOil && fryOil.pantryStatus === 'buy' && fryOil.selected === true);
  assert.equal(fryOil.retailSummary, '1 × 48 fl oz bottle');
  assert.equal(split.pantryStapleCount, 2);
});

test('routes Va Dunu house bases to Basket 2 even when listed as Supermarket Pantry', () => {
  const split = classifyTwoBasket(
    [
      {
        name: 'Ghana Tomato Stew Base',
        quantity: 3,
        unit: 'cups',
        displayAmount: '3 cups',
        marketSection: 'Supermarket Pantry',
        sourceLabel: 'Party Jollof',
      },
      {
        name: 'Sobolo Concentrate',
        quantity: 2,
        unit: 'cups',
        displayAmount: '2 cups',
        marketSection: 'Supermarket Pantry',
        sourceLabel: 'Ruby Sobolo',
      },
      {
        name: 'Chichinga Dry Seasoning',
        quantity: 4,
        unit: 'tbsp',
        displayAmount: '4 tbsp',
        marketSection: 'Supermarket Pantry',
        sourceLabel: 'Chichinga',
      },
      {
        name: 'Golden Sella parboiled basmati rice',
        quantity: 3.33,
        unit: 'cups',
        displayAmount: '3 1/3 cups',
        marketSection: 'Supermarket Pantry',
        sourceLabel: 'Party Jollof',
      },
    ],
    undefined,
    'us'
  );

  assert.equal(split.supermarketItems.length, 1);
  assert.equal(split.supermarketItems[0].retailName, 'Golden Sella Basmati Rice');
  assert.equal(split.specialtyItems.length, 3);
  const productIds = split.recommendedVaDunuProducts.map((p) => p.product.id);
  assert.ok(productIds.includes('PANTRY-STEW'));
  assert.ok(productIds.includes('PANTRY-SOBOLO'));
  assert.ok(productIds.includes('KIT-CHICHINGA'));
});

test('Dinner Clock plan -> classifyTwoBasket -> toInstacartPackLine emits store-buyable packs', () => {
  const friday = DINNER_PRESETS[0];
  const plan = buildOrchestratedDinnerPlan(friday.dishes, friday.defaultGuests, 'us');

  const split = classifyTwoBasket(
    plan.consolidatedIngredients.map((ing) => ({
      name: ing.name,
      quantity: ing.countAmount ?? null,
      unit: ing.countUnit ?? '',
      displayAmount: ing.amountSummary,
      marketSection: ing.marketSection,
      sourceLabel: ing.sourceDishes.join(' + '),
      weightGrams: ing.weightGrams,
      volumeMl: ing.volumeMl,
      countAmount: ing.countAmount,
      countUnit: ing.countUnit,
    })),
    plan.recommendedKitProductIds[0],
    'us'
  );

  // Tap water excluded; Va Dunu house bases routed to Basket 2
  assert.ok(split.excludedTapItems.some((i) => i.retailName === 'Water'));
  assert.ok(split.specialtyItems.some((i) => /stew base/i.test(i.name)));

  const activeBuyLines = split.supermarketItems.filter((i) => i.selected);
  assert.ok(activeBuyLines.length >= 6);

  for (const item of activeBuyLines) {
    const line = toInstacartPackLine(item);
    assert.ok(line.quantity >= 0.5, `Expected positive quantity for ${line.name}`);
    assert.ok(
      !['cup', 'tablespoon', 'teaspoon'].includes(line.idpUnit),
      `Instacart line should not use raw recipe unit "${line.idpUnit}" for ${line.name}`
    );
    assert.ok(line.displayText.length > 0);
  }

  // Verify user pack stepper override works cleanly
  const rice = activeBuyLines.find((i) => /basmati rice/i.test(i.retailName));
  assert.ok(rice, 'Expected basmati rice in Basket 1');
  const bumpedRice = toInstacartPackLine(rice, 2);
  assert.equal(bumpedRice.quantity, 2);
  assert.equal(bumpedRice.displayAmount, '2 × 2 lb bag');
  assert.equal(bumpedRice.displayText, '2 × 2 lb bag Golden Sella Basmati Rice');
});

test('every ingredient across all recipes converts cleanly to a retail pack', () => {
  assert.ok(ALL_RECIPES.length >= 40);
  for (const recipe of ALL_RECIPES) {
    for (const ing of recipe.ingredients) {
      const pack = convertToRetailPack({
        name: ing.name,
        quantity: ing.usAmount,
        unit: ing.usUnit,
        displayAmount: ing.usAmount !== null ? `${ing.usAmount} ${ing.usUnit}`.trim() : 'To taste',
        marketSection: ing.marketSection,
        unitSystem: 'us',
      });
      assert.ok(pack.retailName.length > 0, `Missing retailName for ${ing.name} in ${recipe.id}`);
      assert.ok(pack.retailSummary.length > 0, `Missing retailSummary for ${ing.name} in ${recipe.id}`);
      assert.ok(pack.pantryStatus === 'tap_water' ? pack.packCount === 0 : pack.packCount >= 1);
    }
  }
});
