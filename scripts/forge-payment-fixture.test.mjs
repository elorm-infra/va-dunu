import assert from 'node:assert/strict';
import test from 'node:test';
import { createForgePaymentFixture } from '../server/forge/payment-fixture.mjs';

const base = {
  eventId: 'fixture_evt_capture_01', orderId: '77777777-0000-4000-8000-000000000001',
  type: 'forge.fixture.payment.captured', totalCents: 25998, currency: 'USD',
};
test('offline Forge payment signature uses exact bytes and a bounded timestamp window', async () => {
  let now = Date.UTC(2026,11,4,12);
  const f = createForgePaymentFixture({ now: () => now });
  let calls = 0;
  const repo = { reconcile: record => {
    calls++;
    assert.deepEqual(record, { eventId: base.eventId, orderId: base.orderId, action: 'capture', totalCents: 25998, currency: 'USD' });
    return { replayed: calls > 1, order: { state: 'paid' } };
  }};
  const signed = f.sign(base);
  assert.equal((await f.apply(undefined,repo)).reason,'invalid_envelope');
  assert.equal((await f.apply({ ...signed, raw: Buffer.concat([signed.raw, Buffer.from(' ')]) },repo)).reason,'invalid_signature');
  assert.equal((await f.apply(createForgePaymentFixture({ now: () => now }).sign(base),repo)).reason,'invalid_signature');
  for (const input of [
    f.sign({ ...base, customer: 'synthetic-extra' }),
    f.sign({ ...base, type: 'payment_intent.succeeded' }),
    f.sign({ ...base, eventId: 'actual-event-name' }),
    f.sign({ ...base, currency: 'usd' }),
    f.sign({ ...base, totalCents: 0 }),
    f.sign(Buffer.from([0xff])),
  ]) assert.equal((await f.apply(input,repo)).reason,'invalid_payload');
  assert.equal((await f.apply(f.sign(Buffer.alloc(2049)),repo)).reason,'invalid_envelope');
  now -= 31_000;
  assert.equal((await f.apply(signed,repo)).reason,'outside_signature_window');
  now += 331_000;
  assert.equal((await f.apply(signed,repo)).status,'applied');
  assert.equal((await f.apply(signed,repo)).status,'duplicate');
  now += 1000;
  assert.equal((await f.apply(signed,repo)).reason,'outside_signature_window');
  assert.equal(calls,2);
});

test('fixture reconciliation routes known anomalies to payment operations without side effects', async () => {
  const f = createForgePaymentFixture();
  const signed = f.sign({ ...base, type: 'forge.fixture.payment.refunded' });
  for (const [code,reason] of [
    ['HOLD_EXPIRED','late_capture'],
    ['AMOUNT_MISMATCH','amount_or_currency_mismatch'],
    ['EVENT_CONFLICT','conflicting_event_id'],
    ['INVALID_TRANSITION','out_of_sequence'],
    ['ORDER_NOT_FOUND','unmatched_order'],
  ]) {
    let writes = 0;
    const result = await f.apply(signed,{ reconcile: event => {
      writes++;
      assert.equal(event.action,'refund');
      throw Object.assign(new Error('Vendor response must not leak'),{ code });
    }});
    assert.equal(writes,1);
    assert.equal(result.status,'needs_review');
    assert.equal(result.reason,reason);
    assert.equal(result.owner,'payment_operations');
    assert.equal(result.caseKey,'forge-payment-fixture:'+base.eventId);
    assert.equal(JSON.stringify(result).includes('Vendor response'),false);
    assert(result.nextStep.length > 20);
  }
  const uncertain = await f.apply(signed,{ reconcile() { throw new Error('raw temporary failure'); } });
  assert.deepEqual(uncertain,{ status:'retry',eventId:base.eventId,orderId:base.orderId,reason:'ledger_unavailable',synthetic:true });
});
