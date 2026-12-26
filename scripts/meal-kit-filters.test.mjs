import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());

const {
  MEAL_KIT_FILTERS,
  MEAL_KITS,
  filterMealKits,
  matchesMealKitFilter,
} = await vite.ssrLoadModule('/packages/core/src/index.ts');

test('MEAL_KIT_FILTERS exposes the five shared Shop filter definitions in order', () => {
  assert.deepEqual(
    MEAL_KIT_FILTERS.map((f) => [f.value, f.label]),
    [
      ['all', 'All kits'],
      ['plant', 'Plant-based'],
      ['fast', '40 min or less (est.)'],
      ['fire', 'Grill & fire'],
      ['double', 'Sunday feast'],
    ],
  );
});

test('filterMealKits returns consistent counts and IDs across all five shared filters', () => {
  assert.equal(filterMealKits(MEAL_KITS, 'all').length, 6);
  assert.deepEqual(
    filterMealKits(MEAL_KITS, 'fast').map((k) => k.id),
    ['KIT-CHICHINGA', 'KIT-REDRED', 'KIT-BANKU'],
  );
  assert.deepEqual(
    filterMealKits(MEAL_KITS, 'fire').map((k) => k.id),
    ['KIT-CHICHINGA', 'KIT-BANKU'],
  );
  assert.deepEqual(
    filterMealKits(MEAL_KITS, 'double').map((k) => k.id),
    ['KIT-WAAKYE', 'KIT-SOUPS'],
  );
  const plantIds = filterMealKits(MEAL_KITS, 'plant').map((k) => k.id);
  assert.ok(plantIds.length > 0);
  for (const kit of MEAL_KITS) {
    assert.equal(
      matchesMealKitFilter(kit, 'plant'),
      plantIds.includes(kit.id),
    );
  }
});

test('web and mobile PWA manifests contain no retired Forge or Cookware copy', () => {
  const webManifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
  const mobileManifest = JSON.parse(readFileSync('apps/mobile/public/manifest.webmanifest', 'utf8'));

  assert.doesNotMatch(JSON.stringify(webManifest), /\b(forge|cookware)\b/i);
  assert.doesNotMatch(JSON.stringify(mobileManifest), /\b(forge|cookware)\b/i);

  const shopShortcut = webManifest.shortcuts.find((s) => s.url === './#/shop');
  assert.ok(shopShortcut, 'web manifest has a Shop shortcut');
  assert.equal(shopShortcut.name, 'Shop Preview');
  assert.equal(shopShortcut.short_name, 'Shop');
});
