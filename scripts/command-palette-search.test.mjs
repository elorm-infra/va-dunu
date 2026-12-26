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
const { searchCommandPalette } = await vite.ssrLoadModule('/src/utils/commandPaletteSearch.ts');

test('tomato query returns all 19 Ghanaian dishes plus Pantry, Techniques, and Glossary & Atlas matches', () => {
  const results = searchCommandPalette('tomato', { activeHubId: 'us', mealKitPreview: true });
  assert.equal(results.recipes.length, 19);
  assert(results.pantry.length > 0, 'expected matching Pantry ingredients for tomato');
  assert(results.techniques.length > 0, 'expected matching Techniques for tomato');
  assert(results.atlasGlossary.length > 0, 'expected matching Glossary & Atlas entries for tomato');
  assert(results.techniques.some((guide) => /tomato paste/i.test(guide.title)));
});

test('prekese query returns Prekese (Aidan fruit) Pantry entry and Glossary matches alongside recipes', () => {
  const results = searchCommandPalette('prekese', { activeHubId: 'us', mealKitPreview: true });
  assert(results.recipes.length > 0, 'expected matching recipes for prekese');
  assert(
    results.pantry.some((item) => item.name === 'Prekese (Aidan fruit)'),
    'expected Prekese (Aidan fruit) in Pantry results',
  );
  assert(
    results.atlasGlossary.some((entry) => entry.kind === 'glossary' && /prekese/i.test(entry.term.term)),
    'expected Prekese in Glossary results',
  );
});

test('asanka query returns Technique guide, Atlas regions, and Glossary terms', () => {
  const results = searchCommandPalette('asanka', { activeHubId: 'us', mealKitPreview: true });
  assert(results.techniques.length > 0, 'expected Technique guide match for asanka');
  assert(
    results.atlasGlossary.some((entry) => entry.kind === 'region'),
    'expected Atlas region match for asanka',
  );
  assert(
    results.atlasGlossary.some((entry) => entry.kind === 'glossary' && /asanka/i.test(entry.term.term)),
    'expected Asanka glossary match',
  );
});

test('unindexed equipment query returns zero matches and mealKitPreview flag gates meal kits', () => {
  const empty = searchCommandPalette('Wide-Floor Jollof Dutch Oven', { activeHubId: 'us', mealKitPreview: true });
  assert.equal(empty.sections.length, 0);
  assert.equal(empty.recipes.length, 0);
  assert.equal(empty.pantry.length, 0);
  assert.equal(empty.techniques.length, 0);
  assert.equal(empty.atlasGlossary.length, 0);
  assert.equal(empty.products.length, 0);
  assert.equal(empty.hubs.length, 0);

  const withoutKits = searchCommandPalette('jollof', { activeHubId: 'us', mealKitPreview: false });
  assert.equal(
    withoutKits.products.some((product) => product.category === 'Meal Kits'),
    false,
    'meal kits must be excluded when mealKitPreview is false',
  );
});

test('section jumps surface Hosting, Chef Studio, Atlas, and Pantry entries', () => {
  const initial = searchCommandPalette('', { activeHubId: 'us', mealKitPreview: true });
  assert.deepEqual(
    initial.sections.map((section) => section.target),
    ['home', 'dinner', 'shop', 'partners', 'studio', 'atlas', 'pantry'],
  );

  for (const [query, expectedTarget] of [
    ['hosting', 'partners'],
    ['studio', 'studio'],
    ['atlas', 'atlas'],
    ['pantry', 'pantry'],
  ]) {
    const results = searchCommandPalette(query, { activeHubId: 'us', mealKitPreview: true });
    assert(
      results.sections.some((section) => section.target === expectedTarget),
      `expected section target ${expectedTarget} for query "${query}"`,
    );
  }
});
