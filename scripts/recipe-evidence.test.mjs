import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());
const { ALL_RECIPES } = await vite.ssrLoadModule('/packages/core/src/data/recipes.ts');

test('serialized recipe records do not supply unverified badges or claimed kit savings', () => {
  const records = JSON.parse(JSON.stringify(ALL_RECIPES));
  let kits = 0;
  assert.ok(records.length > 0);
  for (const recipe of records) {
    assert.equal(Object.hasOwn(recipe, 'status'), false, recipe.id);
    assert.ok(recipe.totalMinutes > 0, recipe.id);
    if (recipe.kitMode) {
      kits++;
      assert.ok(recipe.kitMode.expressMinutes > 0, recipe.id);
      assert.equal(Object.hasOwn(recipe.kitMode, 'timeSavedMinutes'), false, recipe.id);
    }
  }
  assert.ok(kits > 0);
});
