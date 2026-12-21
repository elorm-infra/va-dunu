import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatCompactTimerSeconds,
  formatTimerRemainingForSpeech,
  makeWebTimer,
  readWebTimers,
  resetWebTimer,
  tickWebTimer,
  toggleWebTimer,
} from '../packages/core/src/utils/cookTimers.ts';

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
