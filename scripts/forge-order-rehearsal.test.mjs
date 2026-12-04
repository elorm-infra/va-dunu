import assert from 'node:assert/strict';
import test from 'node:test';
import { startForgeRehearsal } from '../server/forge/rehearsal-http.mjs';
import { handleApiRequest } from '../server/handler.mjs';

const env = { VA_DUNU_FORGE_REHEARSAL: 'true' };
const fixture = { sku: 'FORGE-01', finish: 'fixture-matte', quantity: 1 };
async function setup(t) {
  let now = Date.UTC(2026, 11, 4, 12);
  const runtime = await startForgeRehearsal({ env, now: () => now });
  t.after(runtime.close);
  return {
    tick: delta => { now += delta; },
    async request(path, { method = 'GET', body, actor = 'shopperA', key, headers: extra } = {}) {
      const response = await fetch(runtime.url + path, {
        method,
        headers: {
          ...(actor ? { Authorization: 'Bearer ' + runtime.tokens[actor] } : {}),
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(key !== undefined ? { 'Idempotency-Key': key } : {}),
          ...extra,
        },
        ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
      });
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.equal(response.headers.get('access-control-allow-origin'), null);
      return { status: response.status, ...await response.json() };
    },
  };
}
const quote = (request, extra = {}, actor) => request('/quotes', { method: 'POST', body: { ...fixture, ...extra }, actor });
const order = (request, quoteId, key = 'attempt-a', actor) => request('/orders', { method: 'POST', body: { quoteId }, key, actor });
const cancel = (request, orderId, actor) => request('/orders/' + orderId + '/cancel', { method: 'POST', body: {}, actor });
const simulate = (request, order, type, eventId, extra = {}, actor = 'operator') =>
  request('/events', { method: 'POST', actor, body: {
    eventId, orderId: order.id, type, totalCents: order.amounts.totalCents, currency: order.amounts.currency, ...extra,
  } });

test('local HTTP rehearsal permits no hosted runtime, configured credentials or public route', async () => {
  for (const inputs of [{}, ...Object.entries({
    NODE_ENV: 'production', VERCEL: '1', VERCEL_ENV: 'preview', VERCEL_URL: 'example.invalid',
    DATABASE_URL: 'placeholder', SUPABASE_URL: 'placeholder', SUPABASE_SERVICE_ROLE_KEY: 'placeholder',
    STRIPE_SECRET_KEY: 'placeholder', STRIPE_WEBHOOK_SECRET: 'placeholder',
  }).map(([k, v]) => ({ ...env, [k]: v }))]) {
    await assert.rejects(startForgeRehearsal({ env: inputs }), /isolated local configuration/);
  }
  for (const url of ['/api/preorders', '/api/forge-rehearsal/v1/orders']) {
    let status, payload;
    await handleApiRequest({ url, method: 'POST', body: fixture }, {
      writeHead(code) { status = code; },
      end(raw) { payload = JSON.parse(raw); },
    }, { env: { ...env, NODE_ENV: 'production' }, store: new Proxy({}, { get() { assert.fail('store touched'); } }) });
    assert.equal(status, 503);
    assert.equal(payload.code, 'COMMERCE_DISABLED');
  }
});

test('authorized synthetic quote, pay, fulfill and refund; no browser cross-origin or shopper event', async t => {
  const { request } = await setup(t);
  assert.equal((await request('/quotes', { method: 'POST', body: fixture, actor: null })).code, 'REHEARSAL_TOKEN_REQUIRED');
  assert.equal((await request('/quotes', { method: 'POST', body: fixture, headers: { Origin: 'https://example.invalid' } })).code, 'LOOPBACK_ONLY');
  assert.equal((await quote(request, { customerEmail: 'fixture@example.invalid' })).code, 'INVALID_FIELDS');
  assert.equal((await quote(request, { quantity: 0 })).code, 'INVALID_QUANTITY');
  assert.equal((await quote(request, { finish: 'unverified-production-finish' })).code, 'FIXTURE_UNAVAILABLE');
  assert.equal((await request('/quotes', { method: 'POST', body: 'x'.repeat(2200) })).code, 'PAYLOAD_TOO_LARGE');
  assert.equal((await request('/quotes', { method: 'POST', body: '{' })).code, 'INVALID_JSON');
  const q = await quote(request, { quantity: 2 });
  assert.equal(q.status, 201);
  assert.deepEqual(q.quote.amounts, { currency: 'USD', subtotalCents: 24690, shippingCents: 1200, taxCents: 0, totalCents: 25890 });
  assert.equal((await order(request, q.quote.id, 'outsider-order', 'shopperB')).code, 'QUOTE_NOT_FOUND');
  assert.equal((await request('/orders', { method: 'POST', key: 'bad-price', body: { quoteId: q.quote.id, totalCents: 1 } })).code, 'INVALID_FIELDS');
  const [a, b] = await Promise.all([order(request, q.quote.id), order(request, q.quote.id)]);
  assert.deepEqual([a.status, b.status].sort(), [200, 201]);
  assert.equal(a.order.id, b.order.id);
  assert.equal(a.order.synthetic, true);
  assert.equal(a.order.realPayment, false);
  assert.deepEqual(a.order.amounts, q.quote.amounts);
  const { order: placed } = a;
  const path = '/orders/' + placed.id;
  assert.equal((await request(path, { actor: 'shopperB' })).code, 'ORDER_NOT_FOUND');
  assert.equal((await request(path, { actor: 'operator' })).code, 'SHOPPER_ONLY');
  assert.equal((await cancel(request, placed.id, 'shopperB')).code, 'ORDER_NOT_FOUND');
  assert.equal((await order(request, q.quote.id, 'different-key')).code, 'QUOTE_USED');
  const q2 = await quote(request);
  assert.equal((await order(request, q2.quote.id)).code, 'IDEMPOTENCY_CONFLICT');
  assert.equal((await simulate(request, placed, 'capture', 'event-a', {}, 'shopperA')).code, 'OPERATOR_ONLY');
  assert.equal((await simulate(request, placed, 'capture', 'event-a', { totalCents: 1 })).code, 'AMOUNT_MISMATCH');
  assert.equal((await simulate(request, placed, 'capture', 'event-a', { currency: 'EUR' })).code, 'AMOUNT_MISMATCH');
  assert.equal((await simulate(request, placed, 'fulfill', 'event-f')).code, 'INVALID_TRANSITION');
  assert.equal((await simulate(request, placed, 'capture', 'event-a')).order.status, 'simulated_paid');
  assert.equal((await simulate(request, placed, 'capture', 'event-a')).replayed, true);
  assert.equal((await simulate(request, placed, 'capture', 'event-a', { totalCents: 1 })).code, 'EVENT_CONFLICT');
  assert.equal((await cancel(request, placed.id)).code, 'CANCELLATION_UNAVAILABLE');
  assert.equal((await simulate(request, placed, 'fulfill', 'event-f')).order.status, 'simulated_fulfilled');
  const refund = await simulate(request, placed, 'refund', 'event-r');
  assert.equal(refund.order.status, 'simulated_refunded');
  assert.equal((await simulate(request, placed, 'refund', 'event-r')).replayed, true);
  assert.equal((await simulate(request, placed, 'refund', 'event-r-new')).code, 'INVALID_TRANSITION');
  assert.equal((await quote(request, { quantity: 2 })).code, 'FIXTURE_OUT_OF_STOCK', 'fulfilled units are not automatically restocked');
  assert.deepEqual((await request(path)).order.history.map(entry => entry.status), [
    'awaiting_simulated_payment', 'simulated_paid', 'simulated_fulfilled', 'simulated_refunded',
  ]);
});

test('concurrent last-stock attempts cannot oversell; unpaid cancel, hold expiry and pre-ship refund release units exactly once', async t => {
  const { request, tick } = await setup(t);
  const q1 = await quote(request, { quantity: 2 });
  const q2 = await quote(request, { quantity: 2 }, 'shopperB');
  const firstPlaced = await order(request, q1.quote.id, 'first');
  const q3 = await quote(request, {}, 'shopperA');
  const q4 = await quote(request, {}, 'shopperB');
  const finalUnit = await Promise.all([order(request, q3.quote.id, 'last-a'), order(request, q4.quote.id, 'last-b', 'shopperB')]);
  assert.deepEqual(finalUnit.map(x => x.status).sort(), [201, 409]);
  assert.equal(finalUnit.find(x => x.status === 409).code, 'FIXTURE_OUT_OF_STOCK');
  assert.equal((await order(request, q2.quote.id, 'too-many', 'shopperB')).code, 'FIXTURE_OUT_OF_STOCK');
  const first = firstPlaced.order;
  assert.equal((await cancel(request, first.id)).order.status, 'cancelled');
  assert.equal((await cancel(request, first.id)).order.status, 'cancelled');
  assert.equal((await simulate(request, first, 'capture', 'cancelled-capture')).code, 'INVALID_TRANSITION');
  const second = await order(request, q2.quote.id, 'after-cancel', 'shopperB');
  assert.equal(second.status, 201);
  tick(5 * 60_000 + 1);
  const expiredQuote = await order(request, q4.quote.id, 'late-q', 'shopperB');
  assert.equal(expiredQuote.code, 'QUOTE_EXPIRED');
  tick(10 * 60_000);
  assert.equal((await request('/orders/' + second.order.id, { actor: 'shopperB' })).order.status, 'expired');
  assert.equal((await simulate(request, second.order, 'capture', 'expired-capture')).code, 'INVALID_TRANSITION');
  const newQuote = await quote(request, { quantity: 2 });
  const third = (await order(request, newQuote.quote.id, 'new-after-expiry')).order;
  await simulate(request, third, 'capture', 'pre-ship-capture');
  assert.equal((await simulate(request, third, 'refund', 'pre-ship-refund')).order.status, 'simulated_refunded');
  assert.equal((await quote(request, { quantity: 2 })).status, 201);
});
