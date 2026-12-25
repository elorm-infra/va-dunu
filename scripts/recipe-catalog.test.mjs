import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());

const {
  ALL_RECIPES,
  DEFAULT_RECIPE_CATALOG_FILTERS,
  RECIPE_BOOK_PARTS,
  RECIPE_FAMILIES,
  RECIPE_HEAT_OPTIONS,
  RECIPE_REGION_OPTIONS,
  countActiveRecipeFilters,
  filterRecipes,
} = await vite.ssrLoadModule('/packages/core/src/index.ts');

test('ALL_RECIPES exports 54 published dishes and excludes VD-039', () => {
  assert.equal(ALL_RECIPES.length, 54);
  assert.equal(ALL_RECIPES.some((r) => r.id === 'VD-039'), false);
  assert.equal(filterRecipes(ALL_RECIPES, {}).length, 54);
  assert.equal(filterRecipes(ALL_RECIPES, DEFAULT_RECIPE_CATALOG_FILTERS).length, 54);
});

test('canonical facet option lists cover all expected catalog facets', () => {
  assert.equal(RECIPE_BOOK_PARTS.length, 9); // All + 8 BookParts
  assert.equal(RECIPE_FAMILIES.length, 4); // All + 3 RecipeFamilies
  assert.equal(RECIPE_REGION_OPTIONS.length, 8); // All regions + 7 GhanaRegionIds
  assert.equal(RECIPE_HEAT_OPTIONS.length, 5); // Any + 4 HeatLevels
});

test('filterRecipes filters by each of the five structured facets independently', () => {
  const soups = filterRecipes(ALL_RECIPES, { part: 'Soups & Stews' });
  assert.ok(soups.length > 0 && soups.length < ALL_RECIPES.length);
  assert.ok(soups.every((r) => r.part === 'Soups & Stews'));

  const canon = filterRecipes(ALL_RECIPES, { family: 'Ghana Canon' });
  assert.ok(canon.length > 0 && canon.length < ALL_RECIPES.length);
  assert.ok(canon.every((r) => r.family === 'Ghana Canon'));

  const ashanti = filterRecipes(ALL_RECIPES, { region: 'forest-akan' });
  assert.ok(ashanti.length > 0 && ashanti.length < ALL_RECIPES.length);
  assert.ok(ashanti.every((r) => r.region === 'forest-akan'));

  const mild = filterRecipes(ALL_RECIPES, { heat: 'Mild' });
  assert.ok(mild.length > 0 && mild.length < ALL_RECIPES.length);
  assert.ok(mild.every((r) => r.heat === 'Mild'));

  const kits = filterRecipes(ALL_RECIPES, { kitOnly: true });
  assert.equal(kits.length, 11);
  assert.ok(kits.every((r) => Boolean(r.kitMode)));
});

test('filterRecipes matches title, localName, descriptor, part, and ingredients case-insensitively', () => {
  // Title
  const jollof = filterRecipes(ALL_RECIPES, { query: '  jollof  ' });
  assert.ok(jollof.some((r) => r.id === 'VD-009'));

  // Local name
  const nkatenkwan = filterRecipes(ALL_RECIPES, { query: 'nkatenkwan' });
  assert.ok(nkatenkwan.length > 0);
  assert.ok(nkatenkwan.every((r) =>
    r.title.toLowerCase().includes('nkatenkwan') ||
    (r.localName && r.localName.toLowerCase().includes('nkatenkwan')) ||
    r.descriptor.toLowerCase().includes('nkatenkwan') ||
    r.part.toLowerCase().includes('nkatenkwan') ||
    r.ingredients.some((i) => i.name.toLowerCase().includes('nkatenkwan'))
  ));

  // Descriptor-only term (picks a recipe whose descriptor has a unique word not in title/localName/part/ingredients)
  const sampleWithDescriptor = ALL_RECIPES.find((r) => {
    const words = r.descriptor.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 6);
    return words.some(
      (w) =>
        !r.title.toLowerCase().includes(w) &&
        !(r.localName && r.localName.toLowerCase().includes(w)) &&
        !r.part.toLowerCase().includes(w) &&
        !r.ingredients.some((i) => i.name.toLowerCase().includes(w))
    );
  });
  assert.ok(sampleWithDescriptor, 'expected a recipe with a descriptor-only keyword');
  const uniqueDescriptorWord = sampleWithDescriptor.descriptor
    .toLowerCase()
    .split(/[^a-z]+/)
    .find(
      (w) =>
        w.length >= 6 &&
        !sampleWithDescriptor.title.toLowerCase().includes(w) &&
        !(sampleWithDescriptor.localName && sampleWithDescriptor.localName.toLowerCase().includes(w)) &&
        !sampleWithDescriptor.part.toLowerCase().includes(w) &&
        !sampleWithDescriptor.ingredients.some((i) => i.name.toLowerCase().includes(w))
    );
  const byDescriptor = filterRecipes(ALL_RECIPES, { query: uniqueDescriptorWord });
  assert.ok(byDescriptor.some((r) => r.id === sampleWithDescriptor.id));

  // Part text match
  const byPart = filterRecipes(ALL_RECIPES, { query: 'fire table' });
  assert.ok(byPart.length > 0);
  assert.ok(byPart.some((r) => r.part === 'Fire Table'));

  // Ingredient text match
  const byIngredient = filterRecipes(ALL_RECIPES, { query: 'dawadawa' });
  assert.ok(byIngredient.length > 0);
});

test('filterRecipes combines multiple facets with text search and handles zero-match inputs', () => {
  const combined = filterRecipes(ALL_RECIPES, {
    part: 'Soups & Stews',
    kitOnly: true,
    query: 'soup',
  });
  assert.ok(combined.length > 0);
  assert.ok(
    combined.every(
      (r) =>
        r.part === 'Soups & Stews' &&
        Boolean(r.kitMode) &&
        (r.title.toLowerCase().includes('soup') ||
          r.descriptor.toLowerCase().includes('soup') ||
          r.part.toLowerCase().includes('soup'))
    )
  );

  const emptyQuery = filterRecipes(ALL_RECIPES, { query: 'nonexistent-dish-xyz-999' });
  assert.equal(emptyQuery.length, 0);

  const emptyCombo = filterRecipes(ALL_RECIPES, {
    part: 'The Bar',
    kitOnly: true,
    heat: 'Medium-Hot',
  });
  assert.equal(emptyCombo.length, 0);
});

test('countActiveRecipeFilters counts only active structured facets and ignores query', () => {
  assert.equal(countActiveRecipeFilters({}), 0);
  assert.equal(countActiveRecipeFilters(DEFAULT_RECIPE_CATALOG_FILTERS), 0);
  assert.equal(countActiveRecipeFilters({ query: 'jollof' }), 0);
  assert.equal(countActiveRecipeFilters({ part: 'Soups & Stews', kitOnly: true }), 2);
  assert.equal(
    countActiveRecipeFilters({
      query: 'banku',
      part: 'Soups & Stews',
      family: 'Ghana Canon',
      region: 'forest-akan',
      heat: 'Mild',
      kitOnly: true,
    }),
    5
  );
});
