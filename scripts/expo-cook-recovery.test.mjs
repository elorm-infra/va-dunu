import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
import {
  ALL_MOBILE_STORAGE_KEYS,
  clearSavedMobileStorage,
  hydrateMobileStorage,
  MOBILE_STORAGE_KEYS,
  safeSetAsyncStorageItem,
} from '../apps/mobile/src/state/mobileStorage.ts';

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

test('hydrateMobileStorage isolates corrupt cart or hub keys while hydrating timers, cookSessions, and cookLogs', async () => {
  const now = 1_800_000_000_000;
  const sig = computeCookPlanSignature(SAMPLE_RECIPE_BY_ID, 'VD-009', 'kit');
  assert.ok(sig);

  const validSession = {
    sessionKey: makeCookSessionKey('VD-009', 6, 'kit'),
    recipeId: 'VD-009',
    recipeTitle: sig.recipeTitle,
    guests: 6,
    mode: 'kit',
    step: 1,
    totalSteps: sig.totalSteps,
    plan: sig.plan,
    updatedAt: now - 10_000,
  };
  const validTimer = {
    id: 'timer-jollof-1',
    label: 'Steam rice',
    recipeTitle: 'Party Jollof Rice',
    totalSeconds: 1200,
    remainingSeconds: 900,
    deadlineAt: now + 900_000,
    running: true,
    completed: false,
  };
  const validCookLog = {
    recipeId: 'VD-009',
    date: '2026-12-20',
    cookModeUsed: 'kit',
    guestsCookedFor: 6,
    rating: 5,
    notes: 'Smoky and rich.',
    verdict: 'House Favorite',
  };

  const makeMockStorage = (entries) => {
    const map = new Map(entries);
    return {
      map,
      async getItem(key) { return map.has(key) ? map.get(key) : null; },
      async setItem(key, value) { map.set(key, value); },
      async removeItem(key) { map.delete(key); },
      async getAllKeys() { return Array.from(map.keys()); },
    };
  };

  // Case 1: corrupt va-dunu-mobile-cart
  const cartCorruptStorage = makeMockStorage([
    [MOBILE_STORAGE_KEYS.hub, JSON.stringify('uk')],
    [MOBILE_STORAGE_KEYS.theme, JSON.stringify('dark')],
    [MOBILE_STORAGE_KEYS.cart, '{corrupt-cart-json'],
    [MOBILE_STORAGE_KEYS.timers, JSON.stringify([validTimer])],
    [MOBILE_STORAGE_KEYS.cookSessions, serializeCookSessionRegistry([validSession])],
    [MOBILE_STORAGE_KEYS.cookLogs, JSON.stringify({ 'VD-009': validCookLog })],
  ]);

  const hydratedCartCorrupt = await hydrateMobileStorage(cartCorruptStorage, SAMPLE_RECIPE_BY_ID, now);
  assert.equal(hydratedCartCorrupt.hubId, 'uk');
  assert.equal(hydratedCartCorrupt.themePreference, 'dark');
  assert.deepEqual(hydratedCartCorrupt.cartItems, []);
  assert.equal(hydratedCartCorrupt.timers.length, 1);
  assert.equal(hydratedCartCorrupt.timers[0].id, 'timer-jollof-1');
  assert.equal(hydratedCartCorrupt.cookSessions.length, 1);
  assert.equal(hydratedCartCorrupt.cookSessions[0].sessionKey, validSession.sessionKey);
  assert.deepEqual(hydratedCartCorrupt.cookLogs, { 'VD-009': validCookLog });
  assert.deepEqual(hydratedCartCorrupt.corruptedKeys, [MOBILE_STORAGE_KEYS.cart]);
  assert.ok(hydratedCartCorrupt.warning && hydratedCartCorrupt.warning.includes('One saved setting'));
  assert.equal(cartCorruptStorage.map.has(MOBILE_STORAGE_KEYS.cart), false, 'corrupt cart key should be reset');

  // Case 2: corrupt va-dunu-mobile-hub
  const hubCorruptStorage = makeMockStorage([
    [MOBILE_STORAGE_KEYS.hub, '<<<not-json>>>'],
    [MOBILE_STORAGE_KEYS.timers, JSON.stringify([validTimer])],
    [MOBILE_STORAGE_KEYS.cookSessions, serializeCookSessionRegistry([validSession])],
    [MOBILE_STORAGE_KEYS.cookLogs, JSON.stringify({ 'VD-009': validCookLog })],
  ]);

  const hydratedHubCorrupt = await hydrateMobileStorage(hubCorruptStorage, SAMPLE_RECIPE_BY_ID, now);
  assert.equal(hydratedHubCorrupt.hubId, 'us');
  assert.equal(hydratedHubCorrupt.timers.length, 1);
  assert.equal(hydratedHubCorrupt.cookSessions.length, 1);
  assert.deepEqual(hydratedHubCorrupt.cookLogs, { 'VD-009': validCookLog });
  assert.deepEqual(hydratedHubCorrupt.corruptedKeys, [MOBILE_STORAGE_KEYS.hub]);
  assert.ok(hydratedHubCorrupt.warning);
  assert.equal(hubCorruptStorage.map.has(MOBILE_STORAGE_KEYS.hub), false, 'corrupt hub key should be reset');
});

test('safeSetAsyncStorageItem surfaces write failures and clearSavedMobileStorage resets all mobile keys', async () => {
  const failingStorage = {
    async setItem() { throw new Error('QuotaExceededError'); },
  };
  assert.equal(await safeSetAsyncStorageItem(MOBILE_STORAGE_KEYS.cart, '[]', failingStorage), false);

  const okMap = new Map();
  const okStorage = {
    async setItem(key, value) { okMap.set(key, value); },
    async removeItem(key) { okMap.delete(key); },
    async getAllKeys() { return Array.from(okMap.keys()); },
  };
  assert.equal(await safeSetAsyncStorageItem(MOBILE_STORAGE_KEYS.cart, '[]', okStorage), true);
  assert.equal(okMap.get(MOBILE_STORAGE_KEYS.cart), '[]');

  for (const key of ALL_MOBILE_STORAGE_KEYS) {
    okMap.set(key, '"saved"');
  }
  const legacyKey = makeLegacyCookStorageKey('VD-009', 6, 'kit');
  okMap.set(legacyKey, '{"version":1}');
  okMap.set('unrelated-third-party-key', 'keep-me');

  await clearSavedMobileStorage(okStorage);
  for (const key of ALL_MOBILE_STORAGE_KEYS) {
    assert.equal(okMap.has(key), false, `expected ${key} to be cleared`);
  }
  assert.equal(okMap.has(legacyKey), false, 'expected legacy cook key to be cleared');
  assert.equal(okMap.get('unrelated-third-party-key'), 'keep-me');
});

test('mobile AppStateContext, root _layout, and recipe detail enforce global storage warning and root ErrorBoundary', () => {
  const appStateSource = readFileSync('apps/mobile/src/state/AppStateContext.tsx', 'utf8');
  assert.doesNotMatch(
    appStateSource,
    /AsyncStorage\.setItem/,
    'AppStateContext.tsx must route all writes through persistMobileStorage/safeSetAsyncStorageItem',
  );

  const layoutSource = readFileSync('apps/mobile/app/_layout.tsx', 'utf8');
  assert.match(layoutSource, /<MobileStorageWarningBanner\s*\/>/);
  assert.match(layoutSource, /<MobileErrorBoundary>/);
  assert.match(layoutSource, /export\s*\{\s*MobileRouteErrorBoundary\s+as\s+ErrorBoundary\s*\}/);

  const recipeSource = readFileSync('apps/mobile/app/recipe/[id].tsx', 'utf8');
  assert.doesNotMatch(recipeSource, /storageWarning/, 'recipe/[id].tsx should not render a duplicate recipe-only storageWarning banner');
});
