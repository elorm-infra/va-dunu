import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  changeCookTimer,
  cookRemaining,
  nextCookTimerBoundaryMs,
  nextCookTimerDeadlineMs,
  readCookRecovery,
} from '../apps/mobile/src/navigation/cookRecovery.ts';
import {
  computeCookPlanSignature,
  makeCookSessionKey,
  makeCookStepTimerId,
  makeLegacyCookStorageKey,
  migrateLegacyCookEntry,
  parseLegacyCookKey,
  readCookSessionRegistry,
  removeCookSession,
  resetCookSessionStep,
  serializeCookSessionRegistry,
  upsertCookSession,
} from '../apps/mobile/src/navigation/cookSessionRegistry.ts';

const SAMPLE_RECIPE_BY_ID = {
  'VD-009': {
    id: 'VD-009',
    title: 'Party Jollof Rice',
    method: [
      { title: 'Reduce tomato base', instruction: 'Simmer.', timerMinutes: 15, timerLabel: 'Simmer base' },
      { title: 'Steam the spiced rice', instruction: 'Cover tightly.', timerMinutes: 20, timerLabel: 'Steam rice' },
      { title: 'Rest and fluff', instruction: 'Rest covered.' },
    ],
    kitMode: {
      expressSteps: [
        { title: 'Warm stew pouch', instruction: 'Heat gently.', timerMinutes: 5, timerLabel: 'Warm stew' },
        { title: 'Steam rice', instruction: 'Cover tightly.', timerMinutes: 15, timerLabel: 'Simmer covered' },
      ],
    },
  },
};

test('cook recovery preserves timers for another step and uses wall-clock time after reopening', () => {
  const plan = 'steps-v1';
  const start = changeCookTimer(undefined, 60000, 1000);
  const session = readCookRecovery(JSON.stringify({ version: 1, plan, step: 1, timers: { 0: start } }), plan, [60000, 30000]);
  assert.deepEqual(session, { step: 1, timers: { 0: start } });
  assert.equal(cookRemaining(session.timers[0], 21000), 40000);
  assert.equal(cookRemaining(session.timers[0], 100000), 0);
  const paused = changeCookTimer(start, 60000, 21000);
  assert.deepEqual(paused, { remainingMs: 40000, deadlineAt: null });
  assert.equal(cookRemaining(paused, 100000), 40000);
  assert.equal(changeCookTimer(paused, 60000, 100000).deadlineAt, 140000);
  assert.equal(changeCookTimer(start, 60000, 100000).deadlineAt, 160000);
});

test('invalid, stale or out-of-range cook recovery is ignored', () => {
  const empty = { step: 0, timers: {} };
  assert.deepEqual(readCookRecovery('!', 'v1', [60000]), empty);
  assert.deepEqual(readCookRecovery('x'.repeat(16001), 'v1', [60000]), empty);
  assert.deepEqual(readCookRecovery(JSON.stringify({ version: 1, plan: 'old', step: 0 }), 'v1', [60000]), empty);
  assert.deepEqual(readCookRecovery(JSON.stringify({ version: 1, plan: 'v1', step: 99 }), 'v1', [60000]), empty);
  assert.deepEqual(readCookRecovery(JSON.stringify({ version: 1, plan: 'v1', step: 0, timers: {
    0: { remainingMs: 60001, deadlineAt: 1 }, 99: { remainingMs: 1, deadlineAt: 2 },
  } }), 'v1', [60000]), empty);
});

test('mobile deadline and whole-second boundary scheduling track earliest running step timers', () => {
  const step0 = changeCookTimer(undefined, 10_000, 1000);
  const step1 = changeCookTimer(undefined, 3_000, 1250);
  const paused = changeCookTimer(step0, 10_000, 2250);

  assert.equal(nextCookTimerDeadlineMs({ 0: step0, 1: step1 }, 1500), 2750);
  assert.equal(nextCookTimerDeadlineMs({ 0: step0, 1: step1 }, 4250), 6750);
  assert.equal(nextCookTimerDeadlineMs({ 0: paused }, 5000), null);

  assert.equal(nextCookTimerBoundaryMs(step0, 1000), 1001);
  assert.equal(nextCookTimerBoundaryMs(step0, 1250), 751);
  assert.equal(nextCookTimerBoundaryMs(step0, 11_000), null);
  assert.equal(nextCookTimerBoundaryMs(paused, 5000), null);
  assert.equal(nextCookTimerBoundaryMs(undefined, 5000), null);
});

test('cook session registry persists, resets, removes, and validates sessions against authored plans', () => {
  const sig = computeCookPlanSignature(SAMPLE_RECIPE_BY_ID, 'VD-009', 'kit');
  assert.ok(sig);
  assert.equal(sig.totalSteps, 2);

  const key = makeCookSessionKey('VD-009', 8, 'kit');
  const record = {
    sessionKey: key,
    recipeId: 'VD-009',
    recipeTitle: sig.recipeTitle,
    guests: 8,
    mode: 'kit',
    step: 1,
    totalSteps: sig.totalSteps,
    plan: sig.plan,
    updatedAt: 1_800_000_000_000,
  };

  const saved = upsertCookSession([], record);
  const restored = readCookSessionRegistry(serializeCookSessionRegistry(saved), SAMPLE_RECIPE_BY_ID);
  assert.deepEqual(restored, [record]);

  const restarted = resetCookSessionStep(restored, key, 1_800_000_005_000);
  assert.equal(restarted[0].step, 0);
  assert.equal(restarted[0].updatedAt, 1_800_000_005_000);

  const cleared = removeCookSession(restarted, key);
  assert.deepEqual(cleared, []);

  // Invalid / stale plan entries are safely dropped.
  const stale = serializeCookSessionRegistry([{ ...record, plan: 'stale-plan' }]);
  assert.deepEqual(readCookSessionRegistry(stale, SAMPLE_RECIPE_BY_ID), []);
});

test('legacy va-dunu-native-cook-v1 keys migrate step progress and timers into shared registry and KitchenTimerContext', () => {
  const sig = computeCookPlanSignature(SAMPLE_RECIPE_BY_ID, 'VD-009', 'kit');
  assert.ok(sig);
  const legacyKey = makeLegacyCookStorageKey('VD-009', 8, 'kit');
  assert.deepEqual(parseLegacyCookKey(legacyKey), {
    recipeId: 'VD-009',
    guests: 8,
    mode: 'kit',
    sessionKey: 'VD-009:8:kit',
  });
  assert.equal(parseLegacyCookKey('unrelated-key'), null);

  const startedAt = 1_800_000_000_000;
  const runningStepTimer = changeCookTimer(undefined, sig.durationsMs[1], startedAt);
  const legacyPayload = JSON.stringify({
    version: 1,
    plan: sig.plan,
    step: 1,
    timers: { 1: runningStepTimer },
  });

  const migrated = migrateLegacyCookEntry(legacyKey, legacyPayload, startedAt + 60_000, SAMPLE_RECIPE_BY_ID);
  assert.ok(migrated.session);
  assert.equal(migrated.session.sessionKey, 'VD-009:8:kit');
  assert.equal(migrated.session.guests, 8);
  assert.equal(migrated.session.mode, 'kit');
  assert.equal(migrated.session.step, 1);
  assert.equal(migrated.timers.length, 1);
  assert.equal(migrated.timers[0].id, makeCookStepTimerId('VD-009:8:kit', 1));
  assert.equal(migrated.timers[0].label, 'Simmer covered');
  assert.equal(migrated.timers[0].running, true);
  assert.equal(migrated.timers[0].remainingSeconds, 14 * 60);
  assert.deepEqual(migrated.timers[0].cookMeta, {
    recipeId: 'VD-009',
    stepIndex: 1,
    guests: 8,
    mode: 'kit',
    sessionKey: 'VD-009:8:kit',
  });
});
