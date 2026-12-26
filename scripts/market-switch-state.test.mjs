import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { resolveRecipeUnitSystem } from '../src/utils/recipeUnitSystem.ts';

test('resolveRecipeUnitSystem follows hub.defaultUnit until the user sets a manual override', () => {
  assert.equal(resolveRecipeUnitSystem(null, 'VD-009', 'us'), 'us');
  assert.equal(resolveRecipeUnitSystem(null, 'VD-009', 'metric'), 'metric');
  // Switching between two hubs sharing the same defaultUnit keeps metric without an override.
  assert.equal(resolveRecipeUnitSystem(null, 'VD-009', 'metric'), 'metric');
});

test('resolveRecipeUnitSystem preserves a manual override across market switches on the active recipe', () => {
  // User manually chose U.S. while viewing a metric market, then switched to another metric market.
  const usOverride = { recipeId: 'VD-009', unit: 'us' };
  assert.equal(resolveRecipeUnitSystem(usOverride, 'VD-009', 'metric'), 'us');
  assert.equal(resolveRecipeUnitSystem(usOverride, 'VD-009', 'us'), 'us');

  // User manually chose Metric matching a metric hub, then switched to a U.S. hub.
  const metricOverride = { recipeId: 'VD-009', unit: 'metric' };
  assert.equal(resolveRecipeUnitSystem(metricOverride, 'VD-009', 'metric'), 'metric');
  assert.equal(resolveRecipeUnitSystem(metricOverride, 'VD-009', 'us'), 'metric');
});

test('resolveRecipeUnitSystem ignores an override from a previous recipe after navigating', () => {
  const previousOverride = { recipeId: 'VD-009', unit: 'us' };
  assert.equal(resolveRecipeUnitSystem(previousOverride, 'VD-001', 'metric'), 'metric');
  assert.equal(resolveRecipeUnitSystem(previousOverride, 'VD-001', 'us'), 'us');
});

test('App.tsx omits hubId from RecipeDetailView and KitDetailView React keys', () => {
  const appSource = readFileSync(resolve('src/App.tsx'), 'utf8');
  const recipeKeyMatch = appSource.match(/<RecipeDetailView\s+key=\{([^\n]+)\}/);
  const kitKeyMatch = appSource.match(/<KitDetailView\s+key=\{([^\n]+)\}/);

  assert.ok(recipeKeyMatch, 'Expected RecipeDetailView to define a React key in src/App.tsx');
  assert.ok(kitKeyMatch, 'Expected KitDetailView to define a React key in src/App.tsx');

  assert.doesNotMatch(recipeKeyMatch[1], /\bhubId\b/, 'RecipeDetailView key must not include hubId');
  assert.match(recipeKeyMatch[1], /activeRecipeSummary\.id/, 'RecipeDetailView key must preserve recipe identity');
  assert.match(recipeKeyMatch[1], /launchedGuests/, 'RecipeDetailView key must preserve launchedGuests reset');
  assert.match(recipeKeyMatch[1], /launchedPrepMode/, 'RecipeDetailView key must preserve launchedPrepMode reset');

  assert.doesNotMatch(kitKeyMatch[1], /\bhubId\b/, 'KitDetailView key must not include hubId');
  assert.match(kitKeyMatch[1], /activeKitId/, 'KitDetailView key must preserve kit identity');
});
