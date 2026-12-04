import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const MAX_BYTES = 2048;
const MAX_AGE = 300;
const MAX_FUTURE_SKEW = 30;
const CAPTURE = 'forge.fixture.payment.captured';
const REFUND = 'forge.fixture.payment.refunded';
const fields = ['eventId', 'orderId', 'type', 'totalCents', 'currency'];
const actions = Object.freeze({ [CAPTURE]: 'capture', [REFUND]: 'refund' });
const reviews = Object.freeze({
  HOLD_EXPIRED: ['late_capture', 'Verify the capture in an authorized provider ledger and send the case for a manual decision. Do not restore the hold.'],
  AMOUNT_MISMATCH: ['amount_or_currency_mismatch', 'Compare the provider record with the stored quote before any manual adjustment.'],
  EVENT_CONFLICT: ['conflicting_event_id', 'Escalate the event ID and conflicting order references to payment operations. Do not replay changed content.'],
  ORDER_NOT_FOUND: ['unmatched_order', 'Match the provider reference to an approved order before moving the case forward.'],
  INVALID_TRANSITION: ['out_of_sequence', 'Verify the event order and current order state. Replay this exact event only after the missing evidence is established.'],
  INVALID_REQUEST: ['invalid_reconciliation_request', 'Review the event mapping before attempting another application.'],
});
const fits = value => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === fields.length && fields.every(key => Object.hasOwn(value,key)) &&
  typeof value.eventId === 'string' && /^fixture_evt_[A-Za-z0-9_-]{8,72}$/.test(value.eventId) &&
  typeof value.orderId === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value.orderId) &&
  typeof value.type === 'string' && Object.hasOwn(actions,value.type) &&
  Number.isSafeInteger(value.totalCents) && value.totalCents > 0 && value.totalCents <= 900_000_000 &&
  typeof value.currency === 'string' && /^[A-Z]{3}$/.test(value.currency);

// In-process fixture only. The ephemeral key is never exported, configured,
// persisted, or reused across runs. This is NOT any payment provider protocol.
export function createForgePaymentFixture({ now = Date.now } = {}) {
  const key = randomBytes(32);
  const digest = (timestamp, raw) => createHmac('sha256',key)
    .update('va-dunu-forge-payment-fixture-v1.').update(timestamp).update('.').update(raw).digest();
  const failure = reason => ({ status: 'rejected', reason, synthetic: true });
  const verify = (raw, signature) => {
    if (!Buffer.isBuffer(raw) || raw.length === 0 || raw.length > MAX_BYTES || (typeof signature !== 'string' || signature.length > 77)) {
      return failure('invalid_envelope');
    }
    const match = signature.match(/^(\d{1,12})\.([0-9a-f]{64})$/);
    if (!match) return failure('invalid_signature');
    const [, timestamp, tag] = match;
    const signedAt = Number(timestamp), current = Math.floor(now() / 1000);
    if (!Number.isSafeInteger(current) || signedAt < current - MAX_AGE || signedAt > current + MAX_FUTURE_SKEW) {
      return failure('outside_signature_window');
    }
    if (!timingSafeEqual(digest(timestamp, raw), Buffer.from(tag,'hex'))) return failure('invalid_signature');
    let payload;
    try { payload = JSON.parse(new TextDecoder('utf-8',{ fatal:true }).decode(raw)); }
    catch { return failure('invalid_payload'); }
    if (!fits(payload)) return failure('invalid_payload');
    return { status: 'verified', payload, synthetic: true };
  };
  return {
    sign(event) {
      const raw = Buffer.isBuffer(event) ? event : Buffer.from(JSON.stringify(event));
      const timestamp = String(Math.floor(now() / 1000));
      return { raw, signature: timestamp + '.' + digest(timestamp, raw).toString('hex') };
    },
    async apply(envelope, repository) {
      const result = verify(envelope?.raw,envelope?.signature);
      if (result.status !== 'verified') return result;
      const event = result.payload;
      const reference = { eventId: event.eventId, orderId: event.orderId };
      try {
        const { replayed, order } = await repository.reconcile({
          ...reference, action: actions[event.type], totalCents: event.totalCents, currency: event.currency,
        });
        return { status: replayed ? 'duplicate' : 'applied', ...reference, orderState: order.state, synthetic: true };
      } catch (error) {
        if (typeof error?.code === 'string' && Object.hasOwn(reviews,error.code)) {
          const [reason, nextStep] = reviews[error.code];
          return { status: 'needs_review', ...reference, reason, owner: 'payment_operations',
            caseKey: 'forge-payment-fixture:' + event.eventId, nextStep, synthetic: true };
        }
        // Leave an uncertain commit ambiguous: retry the exact same event ID.
        // Never act on provider accounts or turn raw errors into customer text.
        return { status: 'retry', ...reference, reason: 'ledger_unavailable', synthetic: true };
      }
    },
  };
}
