import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { startForgeRehearsal } from '../server/forge/rehearsal-http.mjs';
import { createForgeRehearsal } from '../server/forge/rehearsal.mjs';
import { handleApiRequest } from '../server/handler.mjs';

const env = { VA_DUNU_FORGE_REHEARSAL: 'true' };
const fixture = { sku: 'FORGE-01', finish: 'fixture-matte', quantity: 1 };
const referenceTime = Date.UTC(2026, 11, 4, 12);
async function setup(t, { databaseDirectory, clock = { now: referenceTime } } = {}) {
  const runtime = await startForgeRehearsal({ env, now: () => clock.now, databaseDirectory });
  let stop;
  const close = () => { stop ??= runtime.close(); return stop; };
  t.after(close);
  return {
    close,
    tick: delta => { clock.now += delta; },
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
    assert.equal(status, url === '/api/preorders' ? 410 : 503);
    assert.equal(payload.code, url === '/api/preorders' ? 'PREORDERS_RETIRED' : 'COMMERCE_DISABLED');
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

async function disposableDirectory(t) {
  const directory = await mkdtemp(join(tmpdir(), 'va-dunu-forge-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

test('durable HTTP rehearsal preserves quote, stock, event deduplication and ownership across restarts', async t => {
  const databaseDirectory = await disposableDirectory(t);
  const clock = { now: referenceTime };
  const first = await setup(t, { databaseDirectory, clock });
  const q = await quote(first.request, { quantity: 2 });
  const stale = await quote(first.request);
  const placed = await order(first.request, q.quote.id, 'same-across-restart');
  await simulate(first.request, placed.order, 'capture', 'persistent-capture');
  await first.close();

  const second = await setup(t, { databaseDirectory, clock });
  assert.equal((await requestById(second)).order.status, 'simulated_paid');
  assert.equal((await requestById(second, 'shopperB')).code, 'ORDER_NOT_FOUND');
  const repeat = await order(second.request, q.quote.id, 'same-across-restart');
  assert.equal(repeat.status, 200);
  assert.equal(repeat.order.id, placed.order.id);
  assert.equal((await simulate(second.request, placed.order, 'capture', 'persistent-capture')).replayed, true);
  assert.equal((await quote(second.request, { quantity: 2 })).code, 'FIXTURE_OUT_OF_STOCK');
  assert.equal((await simulate(second.request, placed.order, 'refund', 'persistent-refund')).order.status, 'simulated_refunded');
  clock.now += 6 * 60_000;
  assert.equal((await order(second.request, stale.quote.id, 'expired-across-restart')).code, 'QUOTE_EXPIRED');
  await second.close();

  const third = await setup(t, { databaseDirectory, clock });
  assert.equal((await quote(third.request, { quantity: 2 })).status, 201);
  assert.equal((await simulate(third.request, placed.order, 'refund', 'persistent-refund')).replayed, true);
  assert.deepEqual((await requestById(third)).order.history.map(x => x.status), [
    'awaiting_simulated_payment', 'simulated_paid', 'simulated_refunded',
  ]);
  await third.close();

  async function requestById(runtime, actor) {
    return runtime.request('/orders/' + placed.order.id, { actor });
  }
});

test('SQLite rolls back the quote consumption and stock reservation if order insert fails', async t => {
  const databaseDirectory = await disposableDirectory(t);
  const live = createForgeRehearsal({ databaseDirectory, now: () => referenceTime, id: () => 'same' });
  const q = live.quote({ ...fixture, quantity: 2 }, 'shopper-a');
  const first = live.place({ quoteId: q.id }, 'shopper-a', 'first');
  // Inject the order ID collision after the next quote and stock updates.
  assert.equal(first.order.status, 'awaiting_simulated_payment');
  live.close();

  let i = 0;
  const duplicate = createForgeRehearsal({
    databaseDirectory, now: () => referenceTime, id: () => ++i === 1 ? 'second-quote' : 'same',
  });
  const secondQuote = duplicate.quote(fixture, 'shopper-b');
  assert.throws(() => duplicate.place({ quoteId: secondQuote.id }, 'shopper-b', 'unexpected'), /constraint/i);
  duplicate.close();

  const healthy = createForgeRehearsal({ databaseDirectory, now: () => referenceTime });
  try {
    const second = healthy.place({ quoteId: secondQuote.id }, 'shopper-b', 'after-rollback');
    assert.equal(second.order.status, 'awaiting_simulated_payment');
    assert.notEqual(second.order.id, first.order.id);
    assert.throws(() => healthy.quote(fixture, 'shopper-a'), error => error.code === 'FIXTURE_OUT_OF_STOCK');
  } finally { healthy.close(); }
});

test('two independent SQLite writers race for the last unit across separate connections', async t => {
  const databaseDirectory = await disposableDirectory(t);
  const setupRuntime = createForgeRehearsal({ databaseDirectory, now: () => referenceTime });
  const reserved = setupRuntime.quote({ ...fixture, quantity: 2 }, 'shopper-a');
  setupRuntime.place({ quoteId: reserved.id }, 'shopper-a', 'first');
  const ids = ['shopper-a', 'shopper-b'].map(customer => setupRuntime.quote(fixture, customer).id);
  setupRuntime.close();

  const moduleHref = new URL('../server/forge/rehearsal.mjs', import.meta.url).href;
  const gate = new Int32Array(new SharedArrayBuffer(4));
  let started = 0;
  const connection = (quoteId, customer) => new Promise((resolve, reject) => {
    const worker = new Worker(`
      const { workerData, parentPort } = require('node:worker_threads');
      (async () => {
        const { createForgeRehearsal } = await import(workerData.moduleHref);
        const runtime = createForgeRehearsal({ databaseDirectory: workerData.databaseDirectory, now: () => workerData.now });
        const gate = new Int32Array(workerData.gate);
        parentPort.postMessage({ ready: true });
        Atomics.wait(gate, 0, 0, 10000);
        let result;
        try {
          result = runtime.place({ quoteId: workerData.quoteId }, workerData.customer, 'last');
          result = { code: 'PLACED', orderId: result.order.id };
        } catch (error) { result = { code: error.code || 'UNEXPECTED' }; }
        finally { runtime.close(); }
        parentPort.postMessage(result);
      })().catch(error => { throw error; });
    `, { eval: true, workerData: { moduleHref, databaseDirectory, quoteId, customer, gate: gate.buffer, now: referenceTime } });
    worker.on('message', message => {
      if (!message.ready) return resolve(message);
      if (++started === 2) { Atomics.store(gate, 0, 1); Atomics.notify(gate, 0, 2); }
    });
    worker.once('error', reject);
    worker.once('exit', code => { if (code !== 0) reject(new Error('Fixture writer exited ' + code)); });
  });
  const results = await Promise.all(ids.map((quoteId, i) => connection(quoteId, 'shopper-' + (i ? 'b' : 'a'))));
  assert.deepEqual(results.map(result => result.code).sort(), ['FIXTURE_OUT_OF_STOCK', 'PLACED']);
});

test('durable rehearsal refuses non-fixture SQLite inputs and ignores provider configuration', async t => {
  const databaseDirectory = await disposableDirectory(t);
  await assert.rejects(startForgeRehearsal({ env, databaseDirectory: tmpdir() }), /dedicated rehearsal/);
  await assert.rejects(startForgeRehearsal({
    env: { ...env, DATABASE_URL: 'unused-placeholder' }, databaseDirectory,
  }), /isolated local configuration/);
  const fake = join(databaseDirectory, 'forge-rehearsal.sqlite');
  await writeFile(fake, '');
  await assert.rejects(startForgeRehearsal({ env, databaseDirectory }), /unrelated or unsupported/);
  await rm(fake);
  await symlink(join(databaseDirectory, 'missing-target'), fake);
  await assert.rejects(startForgeRehearsal({ env, databaseDirectory }), /Invalid Forge fixture database file/);
});
