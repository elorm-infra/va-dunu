import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyPreparedPayment as apply, initialPreparedPayment as initial } from '../qualification/shared-table/preparedDishPayment.ts';

const amount = { totalCents: 3500, currency: 'USD' };
const attempt = 'fixture-first-attempt';
const nextAttempt = 'fixture-second-attempt';
const authorize = (attemptId = attempt) => ({ type: 'authorize', attemptId, ...amount });
const evidence = (type, eventId = `fixture-${type}`, attemptId = attempt) => ({ type, eventId, attemptId, ...amount });
const fresh = () => initial(amount.totalCents, amount.currency);
const pending = () => apply(fresh(), authorize());
const paid = () => apply(pending(), evidence('capture'));

test('explicit consent does not capture; a lost result cannot open a second attempt', () => {
  const start = fresh(), waiting = apply(start, authorize());
  assert.equal(start.status, 'unpaid');
  assert.equal(waiting.status, 'payment-pending');
  assert.equal(waiting.netCents, 0);
  assert.strictEqual(apply(waiting, authorize()), waiting);
  assert.throws(() => apply(waiting, authorize(nextAttempt)), { code: 'TRANSITION' });
  assert.throws(() => apply(start, evidence('capture')), { code: 'STALE' });
  const captured = apply(waiting, evidence('capture'));
  assert.equal(captured.status, 'paid');
  assert.equal(captured.netCents, 3500);
  assert.throws(() => apply(captured, authorize(nextAttempt)), { code: 'TRANSITION' });
  assert.strictEqual(apply(captured, authorize()), captured);
});

test('a confirmed decline allows fresh consent but late evidence cannot affect a retry', () => {
  const refusal = evidence('decline');
  const declined = apply(pending(), refusal);
  assert.equal(declined.status, 'declined');
  assert.equal(declined.netCents, 0);
  assert.strictEqual(apply(declined, authorize()), declined);
  const retry = apply(declined, authorize(nextAttempt));
  assert.strictEqual(apply(retry, refusal), retry);
  assert.throws(() => apply(retry, evidence('capture')), { code: 'STALE' });
  assert.equal(apply(retry, evidence('capture', 'fixture-retry-capture', nextAttempt)).status, 'paid');
});

test('every evidence event must match the exact amount and currency and use fixture-only IDs', () => {
  for (const total of [0, -1, 1.2, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => initial(total, 'USD'), { code: 'INVALID' });
  }
  assert.throws(() => apply(fresh(), { ...authorize(), totalCents: 3499 }), { code: 'STALE' });
  assert.throws(() => apply(pending(), { ...evidence('capture'), totalCents: 3501 }), { code: 'STALE' });
  assert.throws(() => apply(pending(), { ...evidence('capture'), currency: 'CAD' }), { code: 'INVALID' });
  assert.throws(() => apply(pending(), evidence('capture', 'pi_live')), { code: 'INVALID' });
  assert.throws(() => apply(fresh(), authorize('pi_live')), { code: 'INVALID' });
});

test('identical callbacks are idempotent; reused event IDs, repeats with new IDs and stale attempts are refused', () => {
  const captured = paid();
  assert.strictEqual(apply(captured, evidence('capture')), captured);
  assert.throws(() => apply(captured, evidence('refund', 'fixture-capture')), { code: 'STALE' });
  assert.throws(() => apply(captured, evidence('capture', 'fixture-other-capture')), { code: 'TRANSITION' });
  assert.throws(() => apply(captured, evidence('refund', 'fixture-refund-other', nextAttempt)), { code: 'STALE' });
});

test('refund and settlement are exact, separate evidence; a refund preserves historical settlement', () => {
  assert.throws(() => apply(pending(), evidence('settle')), { code: 'TRANSITION' });
  assert.throws(() => apply(pending(), evidence('refund')), { code: 'TRANSITION' });
  const captured = paid();
  assert.throws(() => apply(captured, { ...evidence('settle'), totalCents: 3400 }), { code: 'STALE' });
  const settled = apply(captured, evidence('settle'));
  assert.equal(settled.settled, true);
  assert.equal(settled.netCents, 3500);
  assert.strictEqual(apply(settled, evidence('settle')), settled);
  assert.throws(() => apply(settled, evidence('settle', 'fixture-extra-settle')), { code: 'TRANSITION' });
  const refunded = apply(settled, evidence('refund'));
  assert.equal(refunded.status, 'refunded');
  assert.equal(refunded.netCents, 0);
  assert.equal(refunded.settled, true);
  assert.deepEqual(refunded.history.map(event => event.type), ['authorize', 'capture', 'settle', 'refund']);
  assert.strictEqual(apply(refunded, evidence('refund')), refunded);
  assert.throws(() => apply(refunded, evidence('refund', 'fixture-second-refund')), { code: 'TRANSITION' });
  assert.throws(() => apply(apply(captured, evidence('refund')), evidence('settle')), { code: 'TRANSITION' });
});

test('immutable event history keeps only allowlisted fields, not raw provider or card data', () => {
  const event = { ...evidence('capture'), raw: { card: 'do not retain' } };
  const captured = apply(pending(), event);
  event.eventId = 'fixture-rewritten';
  assert.deepEqual(captured.history.at(-1), evidence('capture'));
  assert.ok(Object.isFrozen(captured));
  assert.ok(Object.isFrozen(captured.history));
  assert.ok(Object.isFrozen(captured.history.at(-1)));
});
