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
