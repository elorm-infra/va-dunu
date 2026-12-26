import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());

const { ALL_RECIPES, QUICK_PANTRY_TOKENS, RECIPE_BY_ID, RECIPE_SUMMARIES } = await vite.ssrLoadModule(
  '/packages/core/src/index.ts'
);
const { scoreRecipeListByPantry, scoreRecipesByPantry } = await vite.ssrLoadModule(
  '/packages/core/src/utils/pantryMatcher.ts'
);
const { ingredientMatchesToken, scoreRecipeItemsByPantry, scoreRecipeSummariesByPantry } = await vite.ssrLoadModule(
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

function referenceScoreRecipes(recipes, selectedTokenIds) {
  const activeTokens = QUICK_PANTRY_TOKENS.filter((token) => selectedTokenIds.includes(token.id));
  if (activeTokens.length === 0) return [];
  const results = [];
  for (const recipe of recipes) {
    const matchedTokenIds = new Set();
    let matchedIngredientCount = 0;
    for (const ingredient of recipe.ingredients) {
      let ingredientMatched = false;
      for (const token of activeTokens) {
        if (ingredientMatchesToken(ingredient, token)) {
          matchedTokenIds.add(token.id);
          ingredientMatched = true;
        }
      }
      if (ingredientMatched) matchedIngredientCount += 1;
    }
    const matchedLabels = activeTokens
      .filter((token) => matchedTokenIds.has(token.id))
      .map((token) => token.label);
    if (matchedLabels.length === 0) continue;
    const coreIngredientsCount = Math.max(3, Math.min(8, recipe.ingredients.length));
    const matchPercent = Math.min(
      98,
      Math.round(
        (matchedLabels.length / activeTokens.length) * 55 +
          (Math.min(matchedIngredientCount, coreIngredientsCount) / coreIngredientsCount) * 45
      )
    );
    results.push({
      id: recipe.id,
      matchPercent,
      matchedLabels,
      missingCount: Math.max(0, recipe.ingredients.length - matchedIngredientCount),
      bridgeProductId: recipe.kitMode?.kitProductId || recipe.recommendedProductIds?.[0],
    });
  }
  return results.sort((a, b) => b.matchPercent - a.matchPercent || a.missingCount - b.missingCount);
}

function projectMatchResults(results) {
  return results.map((item) => ({
    id: item.recipe.id,
    matchPercent: item.matchPercent,
    matchedLabels: item.matchedLabels,
    missingCount: item.missingCount,
    bridgeProductId: item.bridgeProductId,
  }));
}

test('exact parity between scoreRecipeSummariesByPantry, scoreRecipesByPantry, and ingredientMatchesToken across 1, 4, and 12 tokens', () => {
  const tokenSelections = [
    ['rice'],
    ['ginger', 'fish', 'tomatoes', 'plantain'],
    QUICK_PANTRY_TOKENS.map((token) => token.id),
    [...QUICK_PANTRY_TOKENS.map((token) => token.id).reverse(), 'rice', 'unknown-token'],
  ];

  for (const selectedTokenIds of tokenSelections) {
    const expected = referenceScoreRecipes(ALL_RECIPES, selectedTokenIds);
    const fullResults = projectMatchResults(scoreRecipesByPantry(selectedTokenIds));
    const summaryResults = projectMatchResults(scoreRecipeSummariesByPantry(selectedTokenIds, RECIPE_SUMMARIES));

    assert.deepEqual(
      fullResults,
      expected,
      `scoreRecipesByPantry parity mismatch for [${selectedTokenIds.join(', ')}]`
    );
    assert.deepEqual(
      summaryResults,
      expected,
      `scoreRecipeSummariesByPantry parity mismatch for [${selectedTokenIds.join(', ')}]`
    );
  }
});

test('synthetic frozen recipes and custom PantryToken objects work without mutating inputs', () => {
  const baseRecipe = RECIPE_BY_ID['VD-019'];
  const syntheticRecipe = Object.freeze({
    ...baseRecipe,
    id: 'VD-SYNTH-FROZEN',
    ingredients: Object.freeze([
      Object.freeze({
        name: 'Sweet cassava (peeled, no garden eggs)',
        usAmount: 1,
        usUnit: 'lb',
        metricAmount: 450,
        metricUnit: 'g',
        marketSection: 'Produce',
      }),
      Object.freeze({
        name: 'Fine salt (adjusted after tasting fish)',
        usAmount: 1,
        usUnit: 'tsp',
        metricAmount: 5,
        metricUnit: 'g',
        marketSection: 'Pantry',
      }),
      Object.freeze({
        name: 'House grain staple',
        usAmount: 1,
        usUnit: 'cup',
        metricAmount: 200,
        metricUnit: 'g',
        marketSection: 'Pantry',
        pantryId: 'VD-I021',
      }),
    ]),
  });

  const syntheticSummary = Object.freeze({
    ...RECIPE_SUMMARIES.find((summary) => summary.id === 'VD-019'),
    id: 'VD-SYNTH-FROZEN',
    ingredientNames: Object.freeze(syntheticRecipe.ingredients.map((item) => item.name)),
    ingredientPantryIds: Object.freeze(syntheticRecipe.ingredients.map((item) => item.pantryId)),
  });

  const selection = ['rice', 'fish', 'cornmeal', 'eggs'];
  const expected = referenceScoreRecipes([syntheticRecipe], selection);
  const fullResults = projectMatchResults(scoreRecipeListByPantry([syntheticRecipe], selection));
  const summaryResults = projectMatchResults(scoreRecipeSummariesByPantry(selection, [syntheticSummary]));

  assert.deepEqual(fullResults, expected);
  assert.deepEqual(summaryResults, expected);
  assert.deepEqual(fullResults[0].matchedLabels, ['Rice', 'Corn / Cassava Dough']);

  const customToken = {
    id: 'custom-dawadawa',
    label: 'Dawadawa',
    pantryIds: ['VD-CUSTOM-1'],
    keywords: ['Dawadawa!', 'Fermented Locust-Bean', '---'],
    excludePhrases: ['Vanilla Bean', 'Artificial Dawadawa'],
  };

  assert.equal(ingredientMatchesToken({ name: 'Ground dawadawa (toasted)' }, customToken), true);
  assert.equal(ingredientMatchesToken({ name: 'Fresh fermented locust-bean paste' }, customToken), true);
  assert.equal(ingredientMatchesToken({ name: 'Unlabeled spice', pantryId: 'VD-CUSTOM-1' }, customToken), true);
  assert.equal(ingredientMatchesToken({ name: 'Artificial dawadawa powder', pantryId: 'VD-CUSTOM-1' }, customToken), false);
  assert.equal(ingredientMatchesToken({ name: 'Vanilla bean pod (fermented locust-bean note)' }, customToken), false);
  assert.equal(ingredientMatchesToken({ name: 'Seasoning (dawadawa optional)' }, customToken), false);
  assert.equal(ingredientMatchesToken({ name: '---' }, customToken), false);
});

test('warm scoring of RECIPE_SUMMARIES and ALL_RECIPES performs zero regex calls', () => {
  const allTokenIds = QUICK_PANTRY_TOKENS.map((token) => token.id);
  const oneTokenIds = [allTokenIds[0]];
  const fourTokenIds = allTokenIds.slice(0, 4);

  scoreRecipeSummariesByPantry(oneTokenIds, RECIPE_SUMMARIES);
  scoreRecipesByPantry(oneTokenIds);

  const originalReplace = String.prototype.replace;
  let regexCalls = 0;
  String.prototype.replace = function instrumentedReplace(pattern, ...rest) {
    if (pattern instanceof RegExp) {
      regexCalls += 1;
    }
    return originalReplace.call(this, pattern, ...rest);
  };

  try {
    for (const tokenIds of [oneTokenIds, fourTokenIds, allTokenIds]) {
      const summaryResults = scoreRecipeSummariesByPantry(tokenIds, RECIPE_SUMMARIES);
      const fullResults = scoreRecipesByPantry(tokenIds);
      assert(summaryResults.length > 0);
      assert.equal(summaryResults.length, fullResults.length);
    }
  } finally {
    String.prototype.replace = originalReplace;
  }

  assert.equal(regexCalls, 0, `Expected 0 regex calls during warm scoring, observed ${regexCalls}`);
});
