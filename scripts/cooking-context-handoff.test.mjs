import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const coreIndexPath = fileURLToPath(new URL('../packages/core/src/index.ts', import.meta.url));
const vite = await createServer({
  configFile: false,
  oxc: {
    tsconfig: false,
  },
  resolve: {
    alias: {
      '@va-dunu/core': coreIndexPath,
    },
  },
  server: { middlewareMode: true, hmr: false },
});
after(() => vite.close());

const {
  createCookingContextHandoff,
  deriveGroceryBasketView,
  HUB_BY_ID,
  normalizeCookingContextHandoff,
  normalizeCookingGuests,
  normalizeCookingPrepMode,
  normalizeCookingUnitSystem,
  RECIPE_BY_ID,
  RECIPE_SUMMARY_BY_ID,
  resolveCookingUnitSystem,
  serializeCookingContextParams,
} = await vite.ssrLoadModule('/packages/core/src/index.ts');
const { resolveRecipeLink } = await vite.ssrLoadModule('/apps/mobile/src/navigation/recipeLink.ts');
const {
  readPersistedGroceryState,
  serializePersistedGroceryState,
} = await vite.ssrLoadModule('/apps/mobile/src/state/groceryPersistence.ts');

const lookupFullRecipe = (id) => (Object.hasOwn(RECIPE_BY_ID, id) ? RECIPE_BY_ID[id] : undefined);
const lookupRecipeSummary = (id) =>
  Object.hasOwn(RECIPE_SUMMARY_BY_ID, id) ? RECIPE_SUMMARY_BY_ID[id] : undefined;

const KIT_RECIPE = Object.values(RECIPE_BY_ID).find((r) => Boolean(r.kitMode));
const SCRATCH_ONLY_RECIPE = Object.values(RECIPE_BY_ID).find((r) => !r.kitMode);

test('CookingContextHandoff normalizes valid, clamped, and fallback payloads across recipe and dinner transitions', () => {
  assert.ok(KIT_RECIPE, 'expected at least one recipe with kitMode');
  assert.ok(SCRATCH_ONLY_RECIPE, 'expected at least one scratch-only recipe');

  // Valid kit handoff
  const validKit = createCookingContextHandoff(
    { recipeId: KIT_RECIPE.id, guests: 8, mode: 'kit', unitSystem: 'metric' },
    lookupFullRecipe,
  );
  assert.deepEqual(validKit, {
    recipeId: KIT_RECIPE.id,
    guests: 8,
    mode: 'kit',
    unitSystem: 'metric',
  });

  // Mode falls back to scratch when recipe has no kitMode
  const scratchOnly = createCookingContextHandoff(
    { recipeId: SCRATCH_ONLY_RECIPE.id, guests: 6, mode: 'kit' },
    lookupFullRecipe,
  );
  assert.deepEqual(scratchOnly, {
    recipeId: SCRATCH_ONLY_RECIPE.id,
    guests: 6,
    mode: 'scratch',
  });

  // Mode falls back to scratch when allowKitMode is false (e.g. mealKitPreview === false on web)
  const previewOff = createCookingContextHandoff(
    { recipeId: KIT_RECIPE.id, guests: 8, mode: 'kit' },
    lookupFullRecipe,
    { allowKitMode: false },
  );
  assert.equal(previewOff?.mode, 'scratch');
  assert.equal(previewOff?.guests, 8);

  // Clamping out-of-range integer/float guests
  const maxKitGuests = Math.max(40, KIT_RECIPE.kitMode.baseBoxServings * 6);
  assert.equal(
    normalizeCookingContextHandoff(
      { recipeId: KIT_RECIPE.id, guests: 999, mode: 'kit' },
      lookupFullRecipe,
    )?.guests,
    maxKitGuests,
  );
  assert.equal(
    normalizeCookingContextHandoff(
      { recipeId: SCRATCH_ONLY_RECIPE.id, guests: 999, mode: 'scratch' },
      lookupFullRecipe,
    )?.guests,
    40,
  );
  assert.equal(
    normalizeCookingContextHandoff(
      { recipeId: SCRATCH_ONLY_RECIPE.id, guests: 0, mode: 'scratch' },
      lookupFullRecipe,
    )?.guests,
    1,
  );
  assert.equal(
    normalizeCookingContextHandoff(
      { recipeId: SCRATCH_ONLY_RECIPE.id, guests: -5, mode: 'scratch' },
      lookupFullRecipe,
    )?.guests,
    1,
  );
  assert.equal(
    normalizeCookingContextHandoff(
      { recipeId: SCRATCH_ONLY_RECIPE.id, guests: 7.6, mode: 'scratch' },
      lookupFullRecipe,
    )?.guests,
    8,
  );

  // Malformed guests fall back to recipe.baseServings
  for (const badGuests of [undefined, null, '', 'abc', NaN, Infinity, -Infinity, {}]) {
    const normalized = normalizeCookingContextHandoff(
      { recipeId: SCRATCH_ONLY_RECIPE.id, guests: badGuests, mode: 'scratch' },
      lookupFullRecipe,
    );
    assert.equal(normalized?.guests, SCRATCH_ONLY_RECIPE.baseServings);
  }

  // Unknown recipe or malformed payload returns null
  assert.equal(normalizeCookingContextHandoff(null, lookupFullRecipe), null);
  assert.equal(normalizeCookingContextHandoff([], lookupFullRecipe), null);
  assert.equal(
    normalizeCookingContextHandoff({ recipeId: 'VD-NOPE', guests: 4, mode: 'scratch' }, lookupFullRecipe),
    null,
  );
});

test('CookingContextHandoff validates lightweight web route summary lookups and mealKitPreview gating', () => {
  assert.ok(KIT_RECIPE);
  const webSummaryKit = normalizeCookingContextHandoff(
    { recipeId: KIT_RECIPE.id, guests: 10, mode: 'kit' },
    lookupRecipeSummary,
    { allowKitMode: true },
  );
  assert.deepEqual(webSummaryKit, {
    recipeId: KIT_RECIPE.id,
    guests: 10,
    mode: 'kit',
  });

  const webSummaryNoPreview = normalizeCookingContextHandoff(
    { recipeId: KIT_RECIPE.id, guests: 10, mode: 'kit' },
    lookupRecipeSummary,
    { allowKitMode: false },
  );
  assert.deepEqual(webSummaryNoPreview, {
    recipeId: KIT_RECIPE.id,
    guests: 10,
    mode: 'scratch',
  });

  assert.equal(normalizeCookingPrepMode('kit', { hasKitMode: false }, true), 'scratch');
  assert.equal(normalizeCookingUnitSystem('metric'), 'metric');
  assert.equal(normalizeCookingUnitSystem('imperial', 'us'), 'us');
  assert.equal(normalizeCookingGuests('12', { minGuests: 1, maxGuests: 40, fallbackGuests: 4 }), 12);
});

test('Kit-to-recipe serialization and mobile resolveRecipeLink preserve guests, mode, and unitSystem', () => {
  assert.ok(KIT_RECIPE);
  assert.ok(SCRATCH_ONLY_RECIPE);

  const kitHandoff = createCookingContextHandoff(
    { recipeId: KIT_RECIPE.id, guests: 12, mode: 'kit', unitSystem: 'metric' },
    lookupFullRecipe,
  );
  assert.ok(kitHandoff);
  const params = serializeCookingContextParams(kitHandoff);
  assert.deepEqual(params, {
    id: KIT_RECIPE.id,
    guests: '12',
    mode: 'kit',
    unitSystem: 'metric',
  });

  const resolved = resolveRecipeLink(params.id, params.guests, params.mode, params.unitSystem);
  assert.ok(resolved);
  assert.equal(resolved.recipe.id, KIT_RECIPE.id);
  assert.equal(resolved.guests, 12);
  assert.equal(resolved.mode, 'kit');
  assert.equal(resolved.unitSystem, 'metric');

  // Out-of-range & malformed query params on mobile deep-links fall back to recipe.baseServings
  const outOfRangeHigh = resolveRecipeLink(SCRATCH_ONLY_RECIPE.id, '999', 'kit');
  assert.equal(outOfRangeHigh?.guests, SCRATCH_ONLY_RECIPE.baseServings);
  assert.equal(outOfRangeHigh?.mode, 'scratch');

  const outOfRangeLow = resolveRecipeLink(SCRATCH_ONLY_RECIPE.id, '0', 'scratch');
  assert.equal(outOfRangeLow?.guests, SCRATCH_ONLY_RECIPE.baseServings);

  const fallbackMalformed = resolveRecipeLink(SCRATCH_ONLY_RECIPE.id, 'invalid', 'scratch');
  assert.equal(fallbackMalformed?.guests, SCRATCH_ONLY_RECIPE.baseServings);

  // Explicit guests flag is preserved when provided
  const untouchedHandoff = createCookingContextHandoff(
    { recipeId: SCRATCH_ONLY_RECIPE.id, guests: 12, mode: 'scratch', guestsExplicit: false },
    lookupFullRecipe,
  );
  assert.equal(untouchedHandoff?.guestsExplicit, false);

  assert.equal(resolveRecipeLink('VD-MISSING', '4', 'scratch'), null);
});

test('Grocery transition honors explicit unitSystem override over hub.defaultUnit and persists on mobile', () => {
  assert.equal(resolveCookingUnitSystem('metric', HUB_BY_ID.us.defaultUnit), 'metric');
  assert.equal(resolveCookingUnitSystem(undefined, HUB_BY_ID.us.defaultUnit), 'us');
  assert.equal(resolveCookingUnitSystem(undefined, HUB_BY_ID.uk.defaultUnit), 'metric');

  const sampleItems = [
    {
      name: 'Plum Tomatoes',
      quantity: 500,
      unit: 'g',
      displayAmount: '500 g',
      marketSection: 'Produce',
      sourceLabel: 'Test Recipe (4 guests)',
      weightGrams: 500,
    },
  ];
  const metricBasket = deriveGroceryBasketView({
    hubId: 'us',
    unitSystem: resolveCookingUnitSystem('metric', HUB_BY_ID.us.defaultUnit),
    items: sampleItems,
  });
  const usBasket = deriveGroceryBasketView({
    hubId: 'us',
    unitSystem: resolveCookingUnitSystem(undefined, HUB_BY_ID.us.defaultUnit),
    items: sampleItems,
  });
  assert.ok(metricBasket.supermarketRows.length > 0);
  assert.ok(usBasket.supermarketRows.length > 0);

  // Mobile grocery persistence preserves valid unitSystem and strips invalid values
  const persisted = {
    request: {
      requestId: 'req-unit-1',
      mode: 'recipe',
      title: 'Test Recipe (4 guests)',
      servings: 4,
      cookTimeMinutes: 30,
      unitSystem: 'metric',
      items: [{ name: 'Plum Tomatoes', quantity: 500, unit: 'g', sourceLabel: 'Test' }],
    },
    excludedOverrides: {},
    packOverrides: {},
  };
  const restored = readPersistedGroceryState(serializePersistedGroceryState(persisted));
  assert.equal(restored?.request.unitSystem, 'metric');

  const invalidUnitRestored = readPersistedGroceryState(
    JSON.stringify({
      ...persisted,
      request: { ...persisted.request, unitSystem: 'stone' },
    }),
  );
  assert.equal(invalidUnitRestored?.request.unitSystem, undefined);
});
