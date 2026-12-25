import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatCompactTimerSeconds,
  formatTimerRemainingForSpeech,
  makeWebTimer,
  nextWebTimerBoundaryMs,
  nextWebTimerDeadlineMs,
  readWebTimers,
  resetWebTimer,
  shouldPersistWebTimers,
  tickWebTimer,
  toggleWebTimer,
  webTimerDisplaySeconds,
} from '../packages/core/src/utils/cookTimers.ts';
import { subscribeToPageWake } from '../src/utils/useWebTimerClock.ts';

test('compact visual countdown formats 0:00, minutes, and hours cleanly', () => {
  assert.equal(formatCompactTimerSeconds(0), '0:00');
  assert.equal(formatCompactTimerSeconds(5), '0:05');
  assert.equal(formatCompactTimerSeconds(760), '12:40');
  assert.equal(formatCompactTimerSeconds(3662), '1:01:02');
});

test('countdown names speak units, while visual formatting remains separate', () => {
  assert.equal(formatTimerRemainingForSpeech(0), '0 seconds remaining');
  assert.equal(formatTimerRemainingForSpeech(1), '1 second remaining');
  assert.equal(formatTimerRemainingForSpeech(60), '1 minute remaining');
  assert.equal(formatTimerRemainingForSpeech(900), '15 minutes remaining');
  assert.equal(formatTimerRemainingForSpeech(3662), '1 hour, 1 minute, 2 seconds remaining');
});

const start = 1_800_000_000_000;
const make = (seconds = 20) => makeWebTimer('one', 'Simmer', 'Jollof', seconds, start);

test('a backgrounded timer catches up from its deadline and completes once', () => {
  const timer = make();
  const late = tickWebTimer(timer, start + 17_200);
  assert.equal(late.remainingSeconds, 3);
  assert.equal(late.remainingMs, 2800);
  assert.equal(late.deadlineAt, start + 20_000);
  const done = tickWebTimer(late, start + 45_000);
  assert.equal(done.running, false);
  assert.equal(done.completed, true);
  assert.equal(done.remainingSeconds, 0);
  assert.equal(done.deadlineAt, null);
  assert.strictEqual(tickWebTimer(done, start + 60_000), done);
  assert.strictEqual(toggleWebTimer(done, start + 60_000), done);
});

test('a backward wall clock correction does not increase remaining time', () => {
  const atSix = tickWebTimer(make(), start + 6000);
  const corrected = tickWebTimer(atSix, start + 1000);
  assert.equal(corrected.remainingMs, 14_000);
  assert.equal(corrected.deadlineAt, start + 15_000);
  assert.equal(tickWebTimer(corrected, start + 2000).remainingSeconds, 13);
  assert.equal(tickWebTimer(corrected, start + 15_000).completed, true);
});

test('pause, restore and resume do not round away elapsed subsecond time', () => {
  const paused = toggleWebTimer(make(10), start + 250);
  assert.equal(paused.deadlineAt, null);
  assert.equal(paused.running, false);
  assert.equal(paused.remainingMs, 9750);
  assert.equal(paused.remainingSeconds, 10);
  const pausedLater = readWebTimers(JSON.stringify([paused]), start + 90_000)[0];
  assert.deepEqual(pausedLater, paused);
  const resumed = toggleWebTimer(pausedLater, start + 90_000);
  assert.equal(resumed.deadlineAt, start + 99_750);
  const pausedAgain = toggleWebTimer(resumed, start + 90_375);
  assert.equal(pausedAgain.remainingMs, 9375);
  const resumedAgain = toggleWebTimer(pausedAgain, start + 100_000);
  assert.equal(tickWebTimer(resumedAgain, start + 109_374).remainingSeconds, 1);
  assert.equal(tickWebTimer(resumedAgain, start + 109_375).completed, true);
});

test('restoring a running timer recomputes its display and returns expired timers already complete', () => {
  const timer = make(10);
  const running = readWebTimers([timer], start + 4750)[0];
  assert.equal(running.remainingSeconds, 6);
  assert.equal(running.deadlineAt, start + 10_000);
  const expired = readWebTimers([timer], start + 20_000)[0];
  assert.equal(expired.completed, true);
  assert.equal(expired.running, false);
  assert.equal(expired.remainingSeconds, 0);
  assert.equal(expired.deadlineAt, null);
  assert.strictEqual(tickWebTimer(expired, start + 30_000), expired);
  const reset = resetWebTimer(expired);
  assert.deepEqual(reset, {
    ...timer, running: false, deadlineAt: null, completed: false,
  });
});

test('persisted invalid, repeated and oversized states cannot start extra timers', () => {
  const timer = make();
  const bad = [
    null, 'timer', [], { ...timer, id: '' }, { ...timer, totalSeconds: Infinity },
    { ...timer, totalSeconds: 100_000_000 },
    { ...timer, remainingSeconds: 21 },
    { ...timer, deadlineAt: null }, { ...timer, deadlineAt: 9e15 },
    { ...timer, id: 'bad\nkey' }, { ...timer, label: { name: 'Invalid label' } },
  ];
  assert.deepEqual(readWebTimers([...bad, timer, timer], start), [timer]);
  assert.deepEqual(readWebTimers('not-json', start), []);
  assert.deepEqual(readWebTimers({ timers: [timer] }, start), []);
  assert.deepEqual(readWebTimers(' '.repeat(129 * 1024), start), []);
  const many = Array.from({ length: 80 }, (_, index) => ({ ...timer, id: String(index) }));
  assert.equal(readWebTimers(many, start).length, 64);
});

test('timer ID validation rejects ASCII control characters but allows space and C1 range', () => {
  const timer = make();
  const rejected = [
    { ...timer, id: 'bad\u0000id' },
    { ...timer, id: 'bad\u001fid' },
    { ...timer, id: 'bad\u007fid' },
  ];
  assert.deepEqual(readWebTimers(rejected, start), []);

  const spaceTimer = { ...timer, id: 'timer\u0020one' };
  const c1LowTimer = { ...timer, id: 'timer\u0080id' };
  const c1HighTimer = { ...timer, id: 'timer\u009fid' };
  assert.deepEqual(
    readWebTimers([spaceTimer, c1LowTimer, c1HighTimer], start).map((t) => t.id),
    [spaceTimer.id, c1LowTimer.id, c1HighTimer.id],
  );
});

test('steady-state ticks on running timers do not mark storage dirty, while transitions do', () => {
  const initial = make(10);
  assert.equal(shouldPersistWebTimers(null, [initial]), true);
  assert.equal(shouldPersistWebTimers([initial], [initial]), false);

  // Ticking a running timer forward changes remainingMs/remainingSeconds but keeps deadlineAt intact.
  const ticked = tickWebTimer(initial, start + 3400);
  assert.equal(ticked.remainingSeconds, 7);
  assert.equal(shouldPersistWebTimers([initial], [ticked]), false);

  // Backward clock correction updates deadlineAt and must persist.
  const corrected = tickWebTimer(ticked, start + 1000);
  assert.notEqual(corrected.deadlineAt, ticked.deadlineAt);
  assert.equal(shouldPersistWebTimers([ticked], [corrected]), true);

  // Pausing, resuming, resetting, completing, and adding/removing timers must persist.
  const paused = toggleWebTimer(initial, start + 250);
  assert.equal(shouldPersistWebTimers([initial], [paused]), true);
  assert.equal(shouldPersistWebTimers([paused], [paused]), false);
  const reset = resetWebTimer(paused);
  assert.equal(shouldPersistWebTimers([paused], [reset]), true);
  const resumed = toggleWebTimer(paused, start + 5000);
  assert.equal(shouldPersistWebTimers([paused], [resumed]), true);
  const completed = tickWebTimer(resumed, start + 20_000);
  assert.equal(shouldPersistWebTimers([resumed], [completed]), true);
  assert.equal(shouldPersistWebTimers([initial], []), true);
});

test('leaf display seconds, boundary alignment, and deadline scheduling stay accurate', () => {
  const a = makeWebTimer('a', 'Stew', 'Jollof', 10, start);
  const b = makeWebTimer('b', 'Rice', 'Jollof', 3, start + 250);

  // Display seconds round up and clamp backward clock jumps.
  assert.equal(webTimerDisplaySeconds(a, start), 10);
  assert.equal(webTimerDisplaySeconds(a, start + 1), 10);
  assert.equal(webTimerDisplaySeconds(a, start + 999), 10);
  assert.equal(webTimerDisplaySeconds(a, start + 1000), 9);
  assert.equal(webTimerDisplaySeconds(a, start - 5000), 10);
  assert.equal(webTimerDisplaySeconds(a, start + 10_000), 0);

  // Whole-second boundary scheduling picks the soonest display transition across running timers.
  assert.equal(nextWebTimerBoundaryMs([a], start), 1001);
  assert.equal(nextWebTimerBoundaryMs([a], start + 250), 751);
  assert.equal(nextWebTimerBoundaryMs([a, b], start + 500), 501);
  assert.equal(nextWebTimerBoundaryMs([a, b], start + 1000), 251);

  // Earliest deadline scheduling targets the first running timer to expire.
  assert.equal(nextWebTimerDeadlineMs([a, b], start + 500), 2750);
  assert.equal(nextWebTimerDeadlineMs([a, b], start + 3500), 0);

  // Paused and completed timers schedule no leaf ticks or deadline wakes.
  const paused = toggleWebTimer(a, start + 250);
  const done = tickWebTimer(b, start + 5000);
  assert.equal(nextWebTimerBoundaryMs([paused, done], start + 5000), null);
  assert.equal(nextWebTimerDeadlineMs([paused, done], start + 5000), null);
});

test('cookMeta metadata on step timers survives serialization and ignores malformed metadata', () => {
  const cookMeta = {
    recipeId: 'VD-009',
    stepIndex: 1,
    guests: 8,
    mode: 'kit',
    sessionKey: 'VD-009:8:kit',
  };
  const tagged = makeWebTimer('cook:VD-009:8:kit:1', 'Simmer covered', 'Party Jollof Rice', 900, start, cookMeta);
  assert.deepEqual(tagged.cookMeta, cookMeta);

  const restored = readWebTimers(JSON.stringify([tagged]), start + 5_000);
  assert.equal(restored.length, 1);
  assert.deepEqual(restored[0].cookMeta, cookMeta);
  assert.equal(restored[0].remainingSeconds, 895);

  const badMeta = { ...tagged, cookMeta: { recipeId: 'VD-009', stepIndex: -1, guests: 99, mode: 'invalid', sessionKey: '' } };
  const cleaned = readWebTimers(JSON.stringify([badMeta]), start);
  assert.equal(cleaned.length, 1);
  assert.equal('cookMeta' in cleaned[0], false);
});

test('subscribeToPageWake registers pageshow, focus, and visibilitychange listeners and cleans up completely', () => {
  const win = new EventTarget();
  const doc = new EventTarget();
  let wakes = 0;

  const unsubscribe = subscribeToPageWake(() => {
    wakes += 1;
  }, { window: win, document: doc });

  win.dispatchEvent(new Event('pageshow'));
  assert.equal(wakes, 1);
  win.dispatchEvent(new Event('focus'));
  assert.equal(wakes, 2);
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(wakes, 3);

  // Unrelated events or events on the wrong target do not trigger wake.
  win.dispatchEvent(new Event('visibilitychange'));
  doc.dispatchEvent(new Event('pageshow'));
  doc.dispatchEvent(new Event('focus'));
  assert.equal(wakes, 3);

  unsubscribe();
  win.dispatchEvent(new Event('pageshow'));
  win.dispatchEvent(new Event('focus'));
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(wakes, 3);
});

test('subscribeToPageWake uses global window and document by default and safely no-ops when absent', () => {
  // Without browser globals in Node, subscribing and cleaning up should not throw.
  const noopCleanup = subscribeToPageWake(() => {});
  assert.equal(typeof noopCleanup, 'function');
  noopCleanup();

  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const fakeWindow = new EventTarget();
  const fakeDocument = new EventTarget();
  let wakes = 0;

  try {
    Object.defineProperty(globalThis, 'window', { value: fakeWindow, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'document', { value: fakeDocument, configurable: true, writable: true });

    const unsubscribe = subscribeToPageWake(() => {
      wakes += 1;
    });

    fakeWindow.dispatchEvent(new Event('pageshow'));
    fakeWindow.dispatchEvent(new Event('focus'));
    fakeDocument.dispatchEvent(new Event('visibilitychange'));
    assert.equal(wakes, 3);

    unsubscribe();
    fakeWindow.dispatchEvent(new Event('pageshow'));
    fakeWindow.dispatchEvent(new Event('focus'));
    fakeDocument.dispatchEvent(new Event('visibilitychange'));
    assert.equal(wakes, 3);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else Object.defineProperty(globalThis, 'window', { value: previousWindow, configurable: true, writable: true });
    if (previousDocument === undefined) delete globalThis.document;
    else Object.defineProperty(globalThis, 'document', { value: previousDocument, configurable: true, writable: true });
  }
});
