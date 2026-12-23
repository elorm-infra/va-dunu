import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  changeCookTimer,
  cookRemaining,
  nextCookTimerBoundaryMs,
  nextCookTimerDeadlineMs,
  readCookRecovery,
} from '../apps/mobile/src/navigation/cookRecovery.ts';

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
