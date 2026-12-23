import assert from 'node:assert/strict';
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

const {
  ALL_RECIPES,
  RECIPE_BY_ID,
  formatYieldCount,
  getBatchBarGuide,
  getBatchMultiplierPresets,
  getPotentScalingWarning,
  getRecipeTimeBreakdown,
  getRecipeYieldUnit,
} = await vite.ssrLoadModule('/packages/core/src/index.ts');

const { readPrepChecks } = await vite.ssrLoadModule('/src/utils/storageGuards.ts');

test('yield units are cocktail/drink/glass/serving-aware while keeping people for food dishes', () => {
  assert.deepEqual(getRecipeYieldUnit(RECIPE_BY_ID['VD-036']), {
    singular: 'cocktail',
    plural: 'cocktails',
    controlVerb: 'Mixing for:',
  });
  assert.equal(formatYieldCount(RECIPE_BY_ID['VD-036'], 1), '1 cocktail');
  assert.equal(formatYieldCount(RECIPE_BY_ID['VD-036'], 12), '12 cocktails');

  assert.equal(getRecipeYieldUnit(RECIPE_BY_ID['VD-035']).plural, 'drinks');
  assert.equal(getRecipeYieldUnit(RECIPE_BY_ID['VD-040']).plural, 'glasses');
  assert.equal(getRecipeYieldUnit(RECIPE_BY_ID['VD-001']).plural, 'servings');
  assert.equal(getRecipeYieldUnit(RECIPE_BY_ID['VD-008']).plural, 'drinks');
  assert.equal(getRecipeYieldUnit(RECIPE_BY_ID['VD-009']).plural, 'people');
  assert.equal(formatYieldCount(RECIPE_BY_ID['VD-023'], 1), '1 person');
});

test('batch multiplier presets stay bounded and deduplicated', () => {
  assert.deepEqual(getBatchMultiplierPresets(12), [
    { label: '½×', multiplier: 0.5, servings: 6 },
    { label: '1×', multiplier: 1, servings: 12 },
    { label: '2×', multiplier: 2, servings: 24 },
    { label: '3×', multiplier: 3, servings: 36 },
  ]);

  assert.deepEqual(getBatchMultiplierPresets(16), [
    { label: '½×', multiplier: 0.5, servings: 8 },
    { label: '1×', multiplier: 1, servings: 16 },
    { label: '2×', multiplier: 2, servings: 32 },
  ]);

  assert.deepEqual(getBatchMultiplierPresets(1), [
    { label: '1×', multiplier: 1, servings: 1 },
    { label: '2×', multiplier: 2, servings: 2 },
    { label: '3×', multiplier: 3, servings: 3 },
  ]);
});

test('time breakdown splits active and passive time cleanly across Bar, Kit, and Scratch modes', () => {
  const marg = getRecipeTimeBreakdown(RECIPE_BY_ID['VD-036'], false);
  assert.equal(marg.activeMinutes, 15);
  assert.equal(marg.passiveMinutes, 120);
  assert.equal(marg.passiveLabel, 'Chill / steep');

  const jollofScratch = getRecipeTimeBreakdown(RECIPE_BY_ID['VD-009'], false);
  assert.equal(jollofScratch.activeMinutes, 35);
  assert.equal(jollofScratch.passiveMinutes, 70);

  const jollofKit = getRecipeTimeBreakdown(RECIPE_BY_ID['VD-009'], true);
  assert.equal(jollofKit.totalMinutes, RECIPE_BY_ID['VD-009'].kitMode.expressMinutes);
  assert.equal(jollofKit.activeMinutes + jollofKit.passiveMinutes, jollofKit.totalMinutes);
});

test('potent scaling warnings fire only above 1.5x and exclude garlic cloves and linked bases', () => {
  const smoke = RECIPE_BY_ID['VD-037'];
  const prekese = smoke.ingredients.find((i) => /prekese/i.test(i.name));
  const paradise = smoke.ingredients.find((i) => /grains of paradise/i.test(i.name));
  assert.ok(prekese && paradise);
  assert.equal(getPotentScalingWarning(prekese, 1), null);
  assert.equal(getPotentScalingWarning(prekese, 1.5), null);
  assert.match(getPotentScalingWarning(prekese, 2), /Concentrated spice/i);
  assert.match(getPotentScalingWarning(paradise, 2), /Concentrated spice/i);

  const shito = RECIPE_BY_ID['VD-001'];
  const garlicCloves = shito.ingredients.find((i) => /garlic cloves/i.test(i.name));
  const scotchBonnet = shito.ingredients.find((i) => /scotch bonnet/i.test(i.name));
  assert.ok(garlicCloves && scotchBonnet);
  assert.equal(getPotentScalingWarning(garlicCloves, 2), null);
  assert.match(getPotentScalingWarning(scotchBonnet, 2), /Potent heat/i);

  const angwaMo = RECIPE_BY_ID['VD-011'];
  const linkedShito = angwaMo.ingredients.find((i) => i.dependencyRecipeId === 'VD-001');
  assert.ok(linkedShito);
  assert.equal(getPotentScalingWarning(linkedShito, 3), null);

  const waakye = RECIPE_BY_ID['VD-010'];
  const bakingSoda = waakye.ingredients.find((i) => /baking soda/i.test(i.name));
  assert.ok(bakingSoda);
  assert.match(getPotentScalingWarning(bakingSoda, 2), /Active leavener or alkali/i);
});

test('batch Bar guide covers all Bar recipes with accurate per-glass math and safe copy', () => {
  assert.equal(getBatchBarGuide(RECIPE_BY_ID['VD-009'], 12, 'us'), null);

  const barRecipes = ALL_RECIPES.filter(
    (r) => r.part === 'The Bar' || r.hostingRole === 'Cocktail' || r.hostingRole === 'Zero-Proof Drink'
  );
  assert.equal(barRecipes.length, 6);

  for (const recipe of barRecipes) {
    const guide = getBatchBarGuide(recipe, recipe.baseServings, 'us');
    assert.ok(guide, recipe.id);
    assert.ok(guide.estimatedVolumeMl > 0, recipe.id);
    const copy = [
      guide.vesselRecommendation,
      guide.zeroProofVesselRecommendation,
      guide.dilutionGuidance,
      guide.spiritOnSideGuidance,
    ].join(' ');
    assert.doesNotMatch(copy, /—/, `${recipe.id} copy must not contain em-dashes`);
    assert.doesNotMatch(copy, /[57]\s*days/i, `${recipe.id} copy must not make unsafe multi-day claims`);
  }

  const margUs = getBatchBarGuide(RECIPE_BY_ID['VD-036'], 12, 'us');
  assert.equal(margUs.supportsSpiritOnSide, true);
  assert.equal(margUs.hasPreDilution, true);
  assert.equal(margUs.spiritPerGlass[0].perGlassLabel, '2 fl oz per glass');
  assert.equal(margUs.spiritPerGlass[1].perGlassLabel, '1/2 fl oz per glass');

  const margMetric = getBatchBarGuide(RECIPE_BY_ID['VD-036'], 12, 'metric');
  assert.equal(margMetric.spiritPerGlass[0].perGlassLabel, '60 ml per glass');
  assert.equal(margMetric.spiritPerGlass[1].perGlassLabel, '15 ml per glass');

  const margDouble = getBatchBarGuide(RECIPE_BY_ID['VD-036'], 24, 'metric');
  assert.equal(margDouble.estimatedVolumeMl, margMetric.estimatedVolumeMl * 2);

  const smokeUs = getBatchBarGuide(RECIPE_BY_ID['VD-037'], 8, 'us');
  assert.equal(smokeUs.supportsSpiritOnSide, true);
  assert.equal(smokeUs.spiritPerGlass[0].perGlassLabel, '2 fl oz per glass');

  const smokeMetric = getBatchBarGuide(RECIPE_BY_ID['VD-037'], 8, 'metric');
  assert.equal(smokeMetric.spiritPerGlass[0].perGlassLabel, '60 ml per glass');
});

test('all dependencyRecipeId links resolve to published recipes without self-references', () => {
  for (const recipe of ALL_RECIPES) {
    for (const ing of recipe.ingredients) {
      if (!ing.dependencyRecipeId) continue;
      assert.notEqual(ing.dependencyRecipeId, recipe.id, `${recipe.id} must not link to itself`);
      assert.ok(
        RECIPE_BY_ID[ing.dependencyRecipeId],
        `${recipe.id} links missing recipe ${ing.dependencyRecipeId} on "${ing.name}"`
      );
    }
  }

  const gizzard = RECIPE_BY_ID['VD-045'];
  const gizzardDeps = new Set(gizzard.ingredients.map((i) => i.dependencyRecipeId).filter(Boolean));
  assert.equal(gizzardDeps.has('VD-002'), true);
  assert.equal(gizzardDeps.has('VD-003'), true);
  assert.equal(gizzard.dependencies.includes('VD-003'), true);
});

test('readPrepChecks rejects malformed shapes, forbidden keys, and duplicate/blank entries', () => {
  assert.deepEqual(readPrepChecks(null), {});
  assert.deepEqual(readPrepChecks([]), {});
  assert.deepEqual(readPrepChecks('bad'), {});
  const cleaned = readPrepChecks({
    __proto__: ['evil'],
    constructor: ['evil'],
    'VD-009': ['Basmati rice', 'Basmati rice', '', '   ', 42, 'Dried thyme'],
    'VD-010': 'not-an-array',
    'VD-011': [''],
  });
  assert.deepEqual(cleaned, {
    'VD-009': ['Basmati rice', 'Dried thyme'],
  });
});
