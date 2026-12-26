import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  resolve: {
    alias: {
      '@va-dunu/core': fileURLToPath(new URL('../packages/core/src/index.ts', import.meta.url)),
    },
  },
  server: { middlewareMode: true, hmr: false },
});
after(() => vite.close());
const { parseHashRoute, parseWebRoute } = await vite.ssrLoadModule('/src/utils/routes.ts');

test('known routes select exactly the requested catalog destination', () => {
  const examples = [
    ['', { section: 'home' }],
    ['#/recipe/%56D-009', { section: 'recipe', recipeId: 'VD-009' }],
    ['#/recipe/VD-010/tomato-base', { section: 'recipe', recipeId: 'VD-010', focusStep: 'tomato-base' }],
    ['#/kit/KIT-JOLLOF', { section: 'kit', kitId: 'KIT-JOLLOF' }],
    ['#/dinner/friday-jollof-fire', { section: 'dinner', presetId: 'friday-jollof-fire' }],
    ['#/partners/studio', { section: 'partners', mode: 'studio' }],
    ['#/partners/studio/bookings', { section: 'partners', mode: 'studio' }],
    ['#/partners/studio/wholesale', { section: 'partners', mode: 'studio' }],
    ['#/partners/studio/kits', { section: 'partners', mode: 'studio' }],
    ['#/partners/studio/kitchens', { section: 'partners', mode: 'studio' }],
    ['#/partners/studio/tiers', { section: 'partners', mode: 'studio' }],
    ['#/partners/chef/PTN-US-01', { section: 'partners', mode: 'host', chefId: 'PTN-US-01' }],
  ];
  for (const [hash, result] of examples) assert.deepEqual(parseHashRoute(hash), result, hash);
});

test('unavailable, ambiguous, and path-escape-shaped links always use recovery', () => {
  const bad = [
    '#/recipe/toString', '#/recipe/KIT-JOLLOF', '#/kit/VD-009',
    '#/recipe/%', '#/recipe/VD-009%2Fextra', '#/recipe/VD-009/extra',
    '#/recipe/VD-003/tomato-base', '#/recipe/VD-039/tomato-base',
    '#/recipe/VD-009/', '#/shop/FORGE-404', '#/shop/FORGE-01', '#/shop/forge', '#/dinner/missing',
    '#/partners/studio/other', '#/partners/chef/unknown', '#/atlas/other',
  ];
  for (const hash of bad) assert.deepEqual(parseHashRoute(hash), { section: 'not-found' }, hash);
});

test('root and Pages builds reject unknown pathname even with a valid hash', () => {
  for (const base of ['/', '/va-dunu/', './']) {
    const path = base === '/va-dunu/' ? base : '/';
    assert.equal(parseWebRoute(path, '#/atlas', base).section, 'atlas');
    assert.equal(parseWebRoute(path + 'index.html', '#/pantry', base).section, 'pantry');
    assert.equal(parseWebRoute(path + 'wrong/path', '#/recipe/VD-009', base).section, 'not-found');
  }
  assert.equal(parseWebRoute('/va-dunu/', '#/atlas', './').section, 'atlas');
});

test('lightweight routeRegistry stays synchronized with commerce, partners, and orchestrator data', async () => {
  const registry = await vite.ssrLoadModule('/packages/core/src/data/routeRegistry.ts');
  const commerce = await vite.ssrLoadModule('/packages/core/src/data/commerce.ts');
  const partners = await vite.ssrLoadModule('/packages/core/src/data/partners.ts');
  const orchestrator = await vite.ssrLoadModule('/packages/core/src/utils/orchestrator.ts');

  const mealKits = commerce.STORE_PRODUCTS.filter((product) => product.category === 'Meal Kits');
  assert.deepEqual(
    Object.keys(registry.MEAL_KIT_ROUTE_META).sort(),
    mealKits.map((kit) => kit.id).sort()
  );
  for (const kit of mealKits) {
    assert.equal(registry.MEAL_KIT_ROUTE_META[kit.id].name, kit.name);
    assert.deepEqual(registry.MEAL_KIT_ROUTE_META[kit.id].linkedRecipeIds, kit.linkedRecipeIds ?? []);
  }
  assert.deepEqual(
    [...registry.DINNER_PRESET_IDS].sort(),
    orchestrator.DINNER_PRESETS.map((preset) => preset.id).sort()
  );
  assert.deepEqual(
    [...registry.CERTIFIED_PARTNER_IDS].sort(),
    partners.CERTIFIED_PARTNERS.map((partner) => partner.id).sort()
  );
});

test('lightweight recipeSummaries stays synchronized with ALL_RECIPES and pantry matcher', async () => {
  const summariesMod = await vite.ssrLoadModule('/packages/core/src/data/recipeSummaries.ts');
  const recipesMod = await vite.ssrLoadModule('/packages/core/src/data/recipes.ts');
  const summaryMatcher = await vite.ssrLoadModule('/packages/core/src/utils/pantrySummaryMatcher.ts');
  const fullMatcher = await vite.ssrLoadModule('/packages/core/src/utils/pantryMatcher.ts');
  const issuesMod = await vite.ssrLoadModule('/src/data/ghanaTableIssues.ts');
  const atlasMod = await vite.ssrLoadModule('/packages/core/src/data/atlasAndGlossary.ts');

  assert.equal(summariesMod.RECIPE_SUMMARIES.length, 54);
  assert.equal(summariesMod.RECIPE_SUMMARIES.length, recipesMod.ALL_RECIPES.length);
  assert.equal(Object.hasOwn(summariesMod.RECIPE_SUMMARY_BY_ID, 'VD-039'), false);
  assert.deepEqual(
    summariesMod.RECIPE_SUMMARIES.map((summary) => summary.id),
    recipesMod.ALL_RECIPES.map((recipe) => recipe.id)
  );

  for (const recipe of recipesMod.ALL_RECIPES) {
    const summary = summariesMod.RECIPE_SUMMARY_BY_ID[recipe.id];
    assert.ok(summary, `Missing recipe summary for ${recipe.id}`);
    assert.equal(summary.title, recipe.title);
    assert.equal(summary.localName, recipe.localName);
    assert.equal(summary.descriptor, recipe.descriptor);
    assert.equal(summary.part, recipe.part);
    assert.equal(summary.family, recipe.family);
    assert.equal(summary.region, recipe.region);
    assert.equal(summary.heat, recipe.heat);
    assert.equal(summary.totalMinutes, recipe.totalMinutes);
    assert.equal(summary.featuredImage, recipe.featuredImage);
    assert.equal(summary.liveFire, recipe.liveFire);
    assert.equal(summary.hasKitMode, Boolean(recipe.kitMode));
    assert.equal(summary.kitProductId, recipe.kitMode?.kitProductId);
    assert.equal(summary.kitExpressMinutes, recipe.kitMode?.expressMinutes);
    assert.equal(summary.primaryRecommendedProductId, recipe.recommendedProductIds?.[0]);
    assert.deepEqual(
      summary.ingredientNames,
      recipe.ingredients.map((item) => item.name)
    );
    assert.equal(summary.methodStepCount, recipe.method.length);
    assert.equal(summary.ingredientCount, recipe.ingredients.length);
    assert.equal(summary.kitStepCount, recipe.kitMode?.expressSteps.length);
    assert.equal(
      summary.kitIngredientCount,
      recipe.kitMode
        ? recipe.kitMode.includedInBox.length + recipe.kitMode.freshItemsNeeded.length
        : undefined
    );
  }

  for (const tokenIds of [['rice'], ['plantain'], ['rice', 'tomatoes', 'chicken'], ['fish', 'ginger', 'peanuts']]) {
    const summaryResults = summaryMatcher.scoreRecipeSummariesByPantry(tokenIds);
    const fullResults = fullMatcher.scoreRecipesByPantry(tokenIds);
    assert.deepEqual(
      summaryResults.map((item) => ({
        id: item.recipe.id,
        matchPercent: item.matchPercent,
        matchedLabels: item.matchedLabels,
        missingCount: item.missingCount,
        bridgeProductId: item.bridgeProductId,
      })),
      fullResults.map((item) => ({
        id: item.recipe.id,
        matchPercent: item.matchPercent,
        matchedLabels: item.matchedLabels,
        missingCount: item.missingCount,
        bridgeProductId: item.bridgeProductId,
      })),
      `Pantry scoring mismatch for tokens: ${tokenIds.join(',')}`
    );
  }

  const regionById = new Map(atlasMod.GHANA_REGIONS.map((region) => [region.id, region]));
  for (const issue of issuesMod.GHANA_TABLE_ISSUES) {
    const region = regionById.get(issue.region);
    assert.ok(region?.greeting, `Missing atlas region greeting for ${issue.region}`);
    assert.equal(issue.greeting.phrase, region.greeting.phrase);
    assert.equal(issue.greeting.translation, region.greeting.translation);
  }

  const plannerMod = await vite.ssrLoadModule('/packages/core/src/hosting/planner.ts');
  const partyJollof = recipesMod.RECIPE_BY_ID[plannerMod.MISSING_PIECE_BASE_SPEC.recipeId];
  assert.ok(partyJollof, `Missing recipe ${plannerMod.MISSING_PIECE_BASE_SPEC.recipeId} for hosting planner parity`);
  const stewBaseRow = partyJollof.ingredients.find(
    (row) => row.dependencyRecipeId === plannerMod.MISSING_PIECE_BASE_SPEC.dependencyRecipeId
  );
  assert.ok(stewBaseRow, 'Missing VD-003 ingredient row on VD-009 Party Jollof');
  assert.equal(plannerMod.MISSING_PIECE_BASE_SPEC.baseServings, partyJollof.baseServings);
  assert.equal(plannerMod.MISSING_PIECE_BASE_SPEC.usAmount, stewBaseRow.usAmount);
  assert.equal(plannerMod.MISSING_PIECE_BASE_SPEC.usUnit, stewBaseRow.usUnit);
  assert.equal(plannerMod.MISSING_PIECE_BASE_SPEC.metricAmount, stewBaseRow.metricAmount);
  assert.equal(plannerMod.MISSING_PIECE_BASE_SPEC.metricUnit, stewBaseRow.metricUnit);
});

test('primary navigation registry enforces canonical labels across web and mobile surfaces', async () => {
  const registry = await vite.ssrLoadModule('/packages/core/src/data/routeRegistry.ts');

  assert.deepEqual(
    registry.PRIMARY_NAV_ITEMS.map((item) => [item.key, item.label, item.webHash]),
    [
      ['home', 'Cook', '#/home'],
      ['dinner', 'Dinner clock', '#/dinner'],
      ['shop', 'Shop', '#/shop'],
      ['partners', 'Host & chefs', '#/partners'],
      ['atlas', 'Atlas', '#/atlas'],
      ['pantry', 'Pantry', '#/pantry'],
    ]
  );

  assert.deepEqual(
    registry.MOBILE_NAV_SLOTS.map((slot) => [slot.key, slot.label, slot.mobileTabName]),
    [
      ['home', 'Cook', 'index'],
      ['dinner', 'Dinner clock', 'clock'],
      ['explore', 'Explore', 'explore'],
      ['shop', 'Shop', 'forge'],
      ['partners', 'Host & chefs', 'partners'],
    ]
  );

  assert.deepEqual(
    registry.EXPLORE_NAV_ITEMS.map((item) => [item.key, item.label, item.mobilePath]),
    [
      ['atlas', 'Atlas', '/atlas'],
      ['pantry', 'Pantry', '/pantry'],
    ]
  );

  const readRepoFile = (relPath) =>
    readFileSync(fileURLToPath(new URL(`../${relPath}`, import.meta.url)), 'utf8');

  assert.match(readRepoFile('src/components/SiteHeader.tsx'), /\bPRIMARY_NAV_ITEMS\b/);
  assert.match(readRepoFile('src/components/MobileBottomDock.tsx'), /\bMOBILE_NAV_SLOTS\b/);
  assert.match(readRepoFile('src/components/MobileBottomDock.tsx'), /\bEXPLORE_NAV_ITEMS\b/);
  assert.match(readRepoFile('src/App.tsx'), /\bPRIMARY_NAV_ITEMS\b/);
  assert.match(readRepoFile('apps/mobile/app/(tabs)/_layout.tsx'), /\bPRIMARY_NAV_BY_KEY\b/);
  assert.match(readRepoFile('apps/mobile/app/(tabs)/_layout.tsx'), /\bEXPLORE_NAV_LABEL\b/);
  assert.match(readRepoFile('apps/mobile/app/(tabs)/explore.tsx'), /\bEXPLORE_NAV_ITEMS\b/);

  const headerWayfindingCss = readRepoFile('src/components/SiteHeaderWayfinding.css');
  assert.equal(headerWayfindingCss.includes('header-mobile-hub'), false);
  assert.equal(headerWayfindingCss.includes('max-width: 480px'), false);
});
