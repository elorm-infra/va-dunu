import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());

const { ALL_RECIPES, QUICK_PANTRY_TOKENS, RECIPE_BY_ID } = await vite.ssrLoadModule('/packages/core/src/index.ts');
const { scoreRecipeListByPantry, scoreRecipesByPantry } = await vite.ssrLoadModule(
  '/packages/core/src/utils/pantryMatcher.ts'
);
const { scoreRecipeItemsByPantry, scoreRecipeSummariesByPantry } = await vite.ssrLoadModule(
  '/packages/core/src/utils/pantrySummaryMatcher.ts'
);

test('eggs excludes garden eggs and eggplants and returns genuine egg dishes', () => {
  const results = scoreRecipesByPantry(['eggs']);
  const ids = results.map((r) => r.recipe.id);

  assert.equal(ALL_RECIPES.length, 54);
  assert(!ids.includes('VD-028'), 'Garden-Egg Stew must not match eggs');
  assert(!ids.includes('VD-023'), 'Light Soup (garden eggs) must not match eggs');
  assert(ids.includes('VD-022'), 'Etor must match eggs');
  assert(ids.includes('VD-043'), 'Ghanaian Corned Beef and Egg Stew must match eggs');
  assert(ids.includes('VD-014'), 'Gari Foto must match eggs');
  assert(ids.includes('VD-011'), 'Angwa Mo must match eggs');
  assert.equal(results.length, 4);
});

test('cornmeal excludes corned beef and peppercorns and ignores parenthetical water notes', () => {
  const results = scoreRecipesByPantry(['cornmeal']);
  const ids = results.map((r) => r.recipe.id);

  assert(!ids.includes('VD-008'), 'Sobolo Concentrate (peppercorns) must not match cornmeal');
  assert(!ids.includes('VD-043'), 'Ghanaian Corned Beef and Egg Stew must not match cornmeal');
  assert(ids.includes('VD-015'), 'Banku must match cornmeal');
  assert(ids.includes('VD-016'), 'Akple must match cornmeal');
  assert(ids.includes('VD-020'), 'Ga Kenkey must match cornmeal');
  assert(ids.includes('VD-018'), 'Fufu (sweet cassava) must match cornmeal');

  const fufu = results.find((r) => r.recipe.id === 'VD-018');
  assert(fufu);
  assert.equal(
    fufu.missingCount,
    RECIPE_BY_ID['VD-018'].ingredients.length - 1,
    'Fufu water note must not double-count cassava'
  );

  const kenkey = results.find((r) => r.recipe.id === 'VD-020');
  assert(kenkey);
  assert.equal(
    kenkey.missingCount,
    RECIPE_BY_ID['VD-020'].ingredients.length - 1,
    'Dried corn husks must not double-count corn dough'
  );
});

test('beef excludes fish steaks and chicken excludes chicken stock', () => {
  const beefIds = scoreRecipesByPantry(['beef']).map((r) => r.recipe.id);
  assert(!beefIds.includes('VD-049'), 'Fante Fante (tilapia steaks) must not match beef');
  assert(beefIds.includes('VD-031'), 'Beef and Mushroom Chichinga must match beef');
  assert(beefIds.includes('VD-044'), 'Spicy Braised Goat must match beef');

  const chickenIds = scoreRecipesByPantry(['chicken']).map((r) => r.recipe.id);
  assert(!chickenIds.includes('VD-009'), 'Party Jollof (chicken stock) must not match chicken');
  assert(chickenIds.includes('VD-034'), 'Ghana-Style Grilled Chicken must match chicken');
  assert(chickenIds.includes('VD-024'), 'Groundnut Soup must match chicken');
});

test('plantain excludes unripe plantains and dried plantain leaves', () => {
  const results = scoreRecipesByPantry(['plantain']);
  const ids = results.map((r) => r.recipe.id);

  assert(!ids.includes('VD-018'), 'Fufu (Green unripe plantains) must not match ripe plantains');
  assert(!ids.includes('VD-020'), 'Ga Kenkey (dried plantain leaves) must not match ripe plantains');
  assert(ids.includes('VD-029'), 'Kelewele must match ripe plantains');
  assert(ids.includes('VD-048'), 'Tatale must match ripe plantains');
  assert(ids.includes('VD-022'), 'Etor must match ripe plantains');
  assert(ids.includes('VD-012'), 'Red Red must match ripe plantains');
});

test('ginger strips parenthetical syrup notes so Smoke in the Garden counts only its ginger line', () => {
  const results = scoreRecipesByPantry(['ginger']);
  const smoke = results.find((r) => r.recipe.id === 'VD-037');
  const houseBase = results.find((r) => r.recipe.id === 'VD-002');

  assert(smoke, 'Smoke in the Garden should still match for its single ginger line');
  assert(houseBase, 'Va Dunu House Seasoning Base should match ginger and onions');
  assert.equal(
    smoke.missingCount,
    RECIPE_BY_ID['VD-037'].ingredients.length - 1,
    'Smoke in the Garden must count only 1 ginger ingredient line, not 5 syrup notes'
  );
  assert(
    results.indexOf(houseBase) < results.indexOf(smoke),
    'Core onion-and-ginger seasoning base should outrank Smoke in the Garden'
  );
});

test('fish ignores salt seasoning notes and beans matches structured pantryId without locust beans', () => {
  const fishResults = scoreRecipesByPantry(['fish']);
  const gardenEggStew = fishResults.find((r) => r.recipe.id === 'VD-028');
  assert(gardenEggStew);
  assert.equal(
    gardenEggStew.missingCount,
    RECIPE_BY_ID['VD-028'].ingredients.length - 1,
    'Fine salt adjusted after fish must not count as a fish ingredient'
  );

  const beanIds = scoreRecipesByPantry(['beans']).map((r) => r.recipe.id);
  assert(!beanIds.includes('VD-041'), 'Ayoyo Soup (locust bean) must not match black-eyed peas');
  assert(beanIds.includes('VD-054'), 'Tubaani (VD-I014 black-eyed pea flour) must match beans');
});

test('scoreRecipeListByPantry checks structured pantryId first and computes missingCount down to zero', () => {
  const baseRecipe = RECIPE_BY_ID['VD-019'];
  const syntheticRecipe = {
    ...baseRecipe,
    id: 'VD-SYNTH-0',
    title: 'Synthetic Pantry Match',
    ingredients: [
      {
        name: 'House grain staple',
        usAmount: 1,
        usUnit: 'cup',
        metricAmount: 200,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
        pantryId: 'VD-I021',
      },
      {
        name: 'Tomatoes and ginger blend',
        usAmount: 1,
        usUnit: 'cup',
        metricAmount: 240,
        metricUnit: 'ml',
        marketSection: 'Produce',
      },
    ],
  };

  const results = scoreRecipeListByPantry([syntheticRecipe], ['rice', 'tomatoes', 'ginger']);
  assert.equal(results.length, 1);
  assert.deepEqual(results[0].matchedLabels, ['Rice', 'Tomatoes / Paste', 'Ginger & Onions']);
  assert.equal(results[0].missingCount, 0, 'missingCount must reach 0 when every ingredient line is matched');
});

test('all 12 QUICK_PANTRY_TOKENS return valid PantryMatchResult entries', () => {
  assert.equal(QUICK_PANTRY_TOKENS.length, 12);
  for (const token of QUICK_PANTRY_TOKENS) {
    const matches = scoreRecipesByPantry([token.id]);
    assert(matches.length > 0, `Token ${token.id} should match at least one recipe`);
    for (const match of matches) {
      assert.equal(typeof match.matchPercent, 'number');
      assert(Array.isArray(match.matchedLabels) && match.matchedLabels.includes(token.label));
      assert(match.missingCount >= 0 && match.missingCount < match.recipe.ingredients.length);
    }
  }
});

test('scoreRecipeItemsByPantry scores arbitrary recipe shapes and keeps summary/full parity across all tokens', () => {
  const customItems = [
    {
      slug: 'custom-jollof',
      items: [{ name: 'Jasmine rice' }, { name: 'Tomato paste' }, { name: 'Salt' }],
      bridge: 'KIT-CUSTOM',
    },
  ];
  const customResults = scoreRecipeItemsByPantry(customItems, ['rice', 'tomatoes'], {
    getIngredients: (item) => item.items,
    getBridgeProductId: (item) => item.bridge,
  });
  assert.equal(customResults.length, 1);
  assert.equal(customResults[0].recipe.slug, 'custom-jollof');
  assert.deepEqual(customResults[0].matchedLabels, ['Rice', 'Tomatoes / Paste']);
  assert.equal(customResults[0].missingCount, 1);
  assert.equal(customResults[0].bridgeProductId, 'KIT-CUSTOM');

  for (const token of QUICK_PANTRY_TOKENS) {
    const full = scoreRecipesByPantry([token.id]).map((m) => ({
      id: m.recipe.id,
      matchPercent: m.matchPercent,
      matchedLabels: m.matchedLabels,
      missingCount: m.missingCount,
      bridgeProductId: m.bridgeProductId,
    }));
    const summary = scoreRecipeSummariesByPantry([token.id]).map((m) => ({
      id: m.recipe.id,
      matchPercent: m.matchPercent,
      matchedLabels: m.matchedLabels,
      missingCount: m.missingCount,
      bridgeProductId: m.bridgeProductId,
    }));
    assert.deepEqual(summary, full, `Summary/full pantry parity mismatch for token ${token.id}`);
  }
});
