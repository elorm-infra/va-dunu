import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

// Load the same TypeScript modules as the PWA, using the repo's existing toolchain.
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());
const { DinnerClock, buildOrchestratedDinnerPlan, recipeForTable, RECIPE_BY_ID, ALL_RECIPES } =
  await vite.ssrLoadModule('/packages/core/src/index.ts');

test('elapsed wall time, pause, rehearsal, seek, completion and reset', () => {
  let now = 0;
  const clock = new DinnerClock(600, () => now);
  assert.equal(clock.getSnapshot().speed, 1);
  clock.toggle();
  now += 90_000; // No ticker ran while the screen was asleep.
  clock.toggle();
  assert.equal(clock.getSnapshot().remainingSeconds, 510);
  now += 50_000;
  clock.toggle();
  now += 10_000;
  clock.setSpeed(30);
  now += 2_000;
  clock.toggle();
  assert.equal(clock.getSnapshot().remainingSeconds, 440);
  clock.seek(30);
  clock.toggle();
  now += 2_000;
  clock.toggle();
  assert.deepEqual(clock.getSnapshot(), { running: false, remainingSeconds: 0, speed: 30 });
  clock.reset();
  assert.deepEqual(clock.getSnapshot(), { running: false, remainingSeconds: 600, speed: 1 });
});

test('every recipe timeline fits its timers, without shortening a cook to meet a serving time', () => {
  for (const recipe of ALL_RECIPES) {
    for (const mode of recipe.kitMode ? ['scratch', 'kit'] : ['scratch']) {
      const plan = buildOrchestratedDinnerPlan([{ recipeId: recipe.id, mode }], 6, 'us');
      const phases = plan.phases;
      assert.ok(phases.every(p => p.durationMinutes > 0 && p.durationMinutes >= (p.timerMinutes ?? 0)), recipe.title);
      assert.equal(phases.reduce((sum, p) => sum + p.durationMinutes, 0), plan.dishes[0].effectiveMinutes);
      assert.equal(plan.totalLeadMinutes, phases[0].startBeforeServe);
      for (let i = 1; i < phases.length; i++) assert.equal(phases[i-1].endBeforeServe, phases[i].startBeforeServe);
    }
  }
  const plan = buildOrchestratedDinnerPlan([{ recipeId: 'VD-009', mode: 'kit' }], 6, 'us');
  assert.equal(plan.totalLeadMinutes, 60);
  assert.equal(plan.phases.find(step => step.timerMinutes === 35).durationMinutes, 35);
  assert.equal(plan.minutesSavedByKits, 45);
});

test('jollof stock reconciles in US and metric recipes, shopping lists and the dinner clock', () => {
  const base = RECIPE_BY_ID['VD-009'];
  const us = recipeForTable(base, 6, 'us');
  assert.match(us.method[1].instruction, /1 cup hot stock/);
  assert.match(us.method[2].instruction, /1\/4 cup hot stock/);
  assert.match(us.ingredients.find(i => i.portionKey === 'stock').prep, /1\/4 cup/);
  const metric = recipeForTable(us, 6, 'metric');
  assert.match(metric.method[1].instruction, /240 ml hot stock/);
  assert.match(metric.method[2].instruction, /60 ml hot stock/);
  assert.match(metric.kitMode.freshItemsNeeded[0], /450 ml/);
  assert.match(metric.kitMode.expressSteps[1].instruction, /360 ml hot stock.*90 ml/);
  const plan = buildOrchestratedDinnerPlan([{ recipeId: base.id, mode: 'scratch' }], 6, 'metric');
  assert.equal(plan.phases[1].instruction, metric.method[1].instruction);
  const single = recipeForTable(base, 1, 'us');
  assert.match(single.method[2].instruction, /2 tsp/);
  for (const recipe of ALL_RECIPES) {
    for (const guests of [1, 6, 40]) {
      assert.doesNotMatch(JSON.stringify(recipeForTable(recipe, guests, 'metric')), /\{\{\w/);
    }
  }
});

test('sensory coaching follows the step and dish', () => {
  const jollof = RECIPE_BY_ID['VD-009'];
  assert.equal(jollof.method[0].sensoryGuide, undefined);
  assert.equal(jollof.method[1].sensoryGuide, 'tomato');
  assert.equal(RECIPE_BY_ID['VD-035'].method[1].sensoryGuide, 'sobolo');
  assert.equal(RECIPE_BY_ID['VD-031'].method[2].sensoryGuide, 'fire');
});
