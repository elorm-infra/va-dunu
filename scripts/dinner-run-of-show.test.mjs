import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
import { dinnerPhaseWindow, dinnerRunOfShow, formatShiftedServeTime } from '../packages/core/src/utils/dinnerRunOfShow.ts';
import {
  computeRestoredRemainingSeconds,
  dinnerScheduleKey,
  validateDinnerRecovery,
} from '../packages/core/src/utils/dinnerRecovery.ts';
import {
  createDinnerRecoveryStatusStore,
  DINNER_RECOVERY_SAVE_ERROR,
  keepDinnerRecovery,
  readDinnerRecovery,
} from '../src/utils/dinnerRecovery.ts';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());
const { formatTimelineScrubValueText } = await vite.ssrLoadModule('/packages/core/src/utils/formatters.ts');

const phase = (id, laneIndex, startBeforeServe, endBeforeServe, stepIndex = 0) => ({
  id, recipeId: id, recipeTitle: id, stepIndex, stepTitle: id, instruction: '',
  mode: 'scratch', startBeforeServe, endBeforeServe, laneIndex,
  durationMinutes: startBeforeServe - endBeforeServe, liveFire: false,
});

test('a phase starts inclusively and leaves Now exactly at its end; elapsed is not completion', () => {
  const first = phase('prep', 0, 30, 20);
  const second = phase('cook', 0, 20, 0, 1);
  const phases = [first, second];
  assert.deepEqual(dinnerRunOfShow(phases, 1800.1), { now: [], next: [first] });
  assert.deepEqual(dinnerRunOfShow(phases, 1800), { now: [first], next: [second] });
  assert.deepEqual(dinnerRunOfShow(phases, 1200.1), { now: [first], next: [second] });
  assert.deepEqual(dinnerRunOfShow(phases, 1200), { now: [second], next: [] });
  assert.deepEqual(dinnerRunOfShow(phases, 0.1), { now: [second], next: [] });
  assert.deepEqual(dinnerRunOfShow(phases, 0), { now: [], next: [] });
});

test('Next is the nearest T-minus start group including ties in lane order', () => {
  const nearB = phase('near B', 2, 18, 10);
  const far = phase('far', 3, 8, 0);
  const live = phase('live', 0, 24, 3);
  const nearA = phase('near A', 1, 18, 4);
  const elapsed = phase('elapsed', 4, 35, 20);
  const inputs = [nearB, far, live, nearA, elapsed];

  assert.deepEqual(dinnerRunOfShow(inputs, 60 * 19), { now: [live], next: [nearA, nearB] });
  assert.deepEqual(dinnerRunOfShow(inputs, 60 * 18), { now: [live, nearA, nearB], next: [far] });
  assert.deepEqual(inputs, [nearB, far, live, nearA, elapsed], 'input order is not mutated');
});

test('invalid phase or wall-clock values cannot produce phantom steps', () => {
  const invalid = [phase('inverted', 0, 10, 12), phase('zero', 0, 10, 10), phase('infinite', 0, Infinity, 0)];
  assert.deepEqual(dinnerRunOfShow(invalid, 1000), { now: [], next: [] });
  assert.deepEqual(dinnerRunOfShow([phase('valid', 0, 2, 0)], NaN), { now: [], next: [] });
});

test('serve time is deterministic and announces midnight and day rollover', () => {
  assert.equal(formatShiftedServeTime('19:00', 5), '7:05 PM');
  assert.equal(formatShiftedServeTime('11:55', 5), '12:00 PM');
  assert.equal(formatShiftedServeTime('23:59', 1), '12:00 AM (next day)');
  assert.equal(formatShiftedServeTime('23:55', 10), '12:05 AM (next day)');
  assert.equal(formatShiftedServeTime('23:55', 1450), '12:05 AM (2 days later)');
  assert.equal(formatShiftedServeTime('00:00', 0), '12:00 AM');
  assert.equal(formatShiftedServeTime('24:00', 15), '7:15 PM');
  assert.equal(formatShiftedServeTime('n/a', Infinity), '7:00 PM');
});

test('phase windows mark exact elapsed boundaries without asserting completion', () => {
  const step = phase('inspect', 0, 10, 4);
  assert.equal(dinnerPhaseWindow(step,601),'upcoming');
  assert.equal(dinnerPhaseWindow(step,600),'scheduled');
  assert.equal(dinnerPhaseWindow(step,241),'scheduled');
  assert.equal(dinnerPhaseWindow(step,240),'elapsed');
  assert.equal(dinnerPhaseWindow(step,0),'elapsed');
  assert.equal(dinnerPhaseWindow(step,-1),'unknown');
  assert.equal(dinnerPhaseWindow(step,NaN),'unknown');
  assert.equal(dinnerPhaseWindow(phase('invalid',0,4,4),200),'unknown');
});

test('platform-agnostic dinnerRecovery validates payloads and clamps backward clock jumps on restore', () => {
  const now = 1_700_000_000_000;
  const schedule = dinnerScheduleKey([phase('p1', 0, 30, 10)]);
  const validPayload = {
    path: 'mobile:clock',
    savedAt: now - 60_000,
    remainingSeconds: 1800,
    running: true,
    guests: 6,
    serveTime: '19:00',
    serveShift: 10,
    selections: [{ recipeId: 'VD-009', mode: 'scratch' }],
    schedule,
    checkedPrep: ['Base stew'],
  };
  const parsed = validateDinnerRecovery(validPayload, 'mobile:clock', now, (id) => id === 'VD-009');
  assert.ok(parsed);
  assert.equal(parsed.serveShift, 10);
  assert.equal(computeRestoredRemainingSeconds(parsed, now), 1740);
  // Backward wall-clock jump before savedAt never inflates remaining seconds
  assert.equal(computeRestoredRemainingSeconds(parsed, now - 120_000), 1800);
  // Mismatched path or stale session (> 12h) is rejected
  assert.equal(validateDinnerRecovery(validPayload, 'other:path', now, () => true), null);
  assert.equal(validateDinnerRecovery({ ...validPayload, savedAt: now - 13 * 60 * 60 * 1000 }, 'mobile:clock', now, () => true), null);
});

test('formatTimelineScrubValueText formats countdown and clock times for assistive technologies', () => {
  // Start of 2-hour dinner plan (7:00 PM serve)
  assert.equal(formatTimelineScrubValueText(7200, 19, 0), '2 hours before serving, 5:00 PM');
  assert.equal(formatTimelineScrubValueText(6900, 19, 0), '1 hour 55 minutes before serving, 5:05 PM');

  // Half-minute steps
  assert.equal(formatTimelineScrubValueText(6870, 19, 0), '1 hour 54 minutes 30 seconds before serving, 5:05 PM');
  assert.equal(formatTimelineScrubValueText(90, 19, 0), '1 minute 30 seconds before serving, 6:58 PM');
  assert.equal(formatTimelineScrubValueText(30, 19, 0), '30 seconds before serving, 6:59 PM');

  // Under one hour
  assert.equal(formatTimelineScrubValueText(2700, 19, 0), '45 minutes before serving, 6:15 PM');
  assert.equal(formatTimelineScrubValueText(60, 19, 0), '1 minute before serving, 6:59 PM');

  // Midnight rollover (serve at 12:15 AM, 30 minutes before serving -> 11:45 PM)
  assert.equal(formatTimelineScrubValueText(1800, 0, 15), '30 minutes before serving, 11:45 PM');
  // Shifted serve past midnight (serveHour = 24, serveMinute = 5 -> 12:05 AM)
  assert.equal(formatTimelineScrubValueText(1800, 24, 5), '30 minutes before serving, 11:35 PM');
  assert.equal(formatTimelineScrubValueText(0, 24, 5), 'Serving window, 12:05 AM');

  // Zero seconds and clamped invalid values
  assert.equal(formatTimelineScrubValueText(0, 19, 0), 'Serving window, 7:00 PM');
  assert.equal(formatTimelineScrubValueText(-30, 19, 0), 'Serving window, 7:00 PM');
  assert.equal(formatTimelineScrubValueText(NaN, 19, 0), 'Serving window, 7:00 PM');
});

test('createDinnerRecoveryStatusStore notifies subscribers on live save failures and clears on success or reset', () => {
  let allowSave = false;
  const store = createDinnerRecoveryStatusStore(() => allowSave);
  const notifications = [];
  const unsubscribe = store.subscribe(() => notifications.push(store.getSnapshot()));

  const payload = {
    path: '#/dinner',
    savedAt: 1_700_000_000_000,
    remainingSeconds: 1800,
    running: true,
    guests: 4,
    serveTime: '19:00',
    serveShift: 0,
    selections: [{ recipeId: 'VD-009', mode: 'scratch' }],
    schedule: dinnerScheduleKey([phase('p1', 0, 30, 10)]),
    checkedPrep: [],
  };

  assert.equal(store.getSnapshot(), '');
  assert.equal(store.save(payload), false);
  assert.equal(store.getSnapshot(), DINNER_RECOVERY_SAVE_ERROR);
  assert.deepEqual(notifications, [DINNER_RECOVERY_SAVE_ERROR]);

  // Repeated identical failure does not trigger redundant notifications
  assert.equal(store.save(payload), false);
  assert.equal(notifications.length, 1);

  // Subsequent successful save clears the notice
  allowSave = true;
  assert.equal(store.save(payload), true);
  assert.equal(store.getSnapshot(), '');
  assert.deepEqual(notifications, [DINNER_RECOVERY_SAVE_ERROR, '']);

  // clearNotice clears an active failure notice
  allowSave = false;
  assert.equal(store.save(payload), false);
  assert.equal(store.getSnapshot(), DINNER_RECOVERY_SAVE_ERROR);
  store.clearNotice();
  assert.equal(store.getSnapshot(), '');

  // Unsubscribed listeners stop receiving updates
  unsubscribe();
  assert.equal(store.save(payload), false);
  assert.equal(notifications.length, 4);
});

test('web dinnerRecovery persists in sessionStorage alongside history.state and recovers after pushState', () => {
  const originalWindow = globalThis.window;
  try {
    let historyState = null;
    let blockHistory = false;
    const sessionMap = new Map();
    globalThis.window = {
      history: {
        get state() {
          return historyState;
        },
        replaceState(nextState) {
          if (blockHistory) throw new DOMException('Blocked', 'SecurityError');
          historyState = nextState;
        },
      },
      sessionStorage: {
        getItem(key) {
          return sessionMap.has(key) ? sessionMap.get(key) : null;
        },
        setItem(key, val) {
          sessionMap.set(key, String(val));
        },
        removeItem(key) {
          sessionMap.delete(key);
        },
      },
    };

    const now = 1_700_000_000_000;
    const payload = {
      path: '/#/dinner/friday-jollof-fire',
      savedAt: now - 30_000,
      remainingSeconds: 1800,
      running: true,
      guests: 4,
      serveTime: '19:00',
      serveShift: 0,
      selections: [{ recipeId: 'VD-009', mode: 'scratch' }],
      schedule: dinnerScheduleKey([phase('p1', 0, 30, 10)]),
      checkedPrep: ['Base stew'],
    };

    assert.equal(keepDinnerRecovery(payload), true);
    assert.ok(historyState?.vaDunuLiveDinnerV1);
    assert.ok(sessionMap.has('vaDunuLiveDinnerV1'));

    // Simulate pushPage creating a new history entry without vaDunuLiveDinnerV1
    historyState = { vaDunuLaunch: {} };

    // Exact preset path recovers from sessionStorage
    const fromPreset = readDinnerRecovery('/#/dinner/friday-jollof-fire', now, (id) => id === 'VD-009');
    assert.ok(fromPreset);
    assert.equal(fromPreset.remainingSeconds, 1800);

    // Plain #/dinner header route also recovers an active live dinner from the same tab
    const fromPlainDinner = readDinnerRecovery('/#/dinner', now, (id) => id === 'VD-009');
    assert.ok(fromPlainDinner);
    assert.equal(fromPlainDinner.path, '/#/dinner');

    // A different preset route must NOT inherit another preset's saved dinner
    assert.equal(readDinnerRecovery('/#/dinner/weeknight-gob3', now, (id) => id === 'VD-009'), null);

    // Clearing removes both history.state and sessionStorage
    historyState = { vaDunuLiveDinnerV1: payload };
    assert.equal(keepDinnerRecovery(null), true);
    assert.equal(historyState.vaDunuLiveDinnerV1, undefined);
    assert.equal(sessionMap.has('vaDunuLiveDinnerV1'), false);

    // Blocked history.replaceState reports save failure without silently writing sessionStorage
    blockHistory = true;
    assert.equal(keepDinnerRecovery(payload), false);
    assert.equal(sessionMap.has('vaDunuLiveDinnerV1'), false);
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});
