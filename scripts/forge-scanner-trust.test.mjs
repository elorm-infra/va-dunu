import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handleApiRequest } from '../server/handler.mjs';
import {
  createLidScan, fetchLidVerification, lidCode, lidScanMessage,
} from '../packages/core/src/services/lidVerification.ts';
import { FORGE_HARDWARE } from '../packages/core/src/data/forge.ts';

const code = 'VD-ABC-1234';
const batch = {
  code, product_id: 'KIT-JOLLOF', recipe_id: 'VD-009', default_guests: 6,
  origin_trace: 'Fixture trace', packed_at_hub: 'Fixture hub', fresh_date: 'Fixture date', heat_profile: 'Fixture heat',
};
const verified = { status: 'verified', code, batch, demoMode: false, verifiedByServer: true };
const missing = { status: 'not_found', code, demoMode: false, verifiedByServer: false };
const json = (body, status = 200, cache = 'no-store') => Response.json(body, {
  status, headers: { 'Cache-Control': cache },
});

test('lookup only accepts fresh, explicitly non-demo registry results for exactly the submitted lid', async (t) => {
  const cases = [
    ['verified', () => json(verified)],
    ['not_found', () => json(missing, 404)],
    ['unavailable', () => json({ batch, verifiedByServer: true })],
    ['unavailable', () => json({ ...verified, demoMode: true })],
    ['unavailable', () => json({ ...verified, verifiedByServer: false })],
    ['unavailable', () => json({ ...verified, batch: { ...batch, code: 'VD-XYZ-8765' } })],
    ['unavailable', () => json({ ...verified, batch: { ...batch, default_guests: '6' } })],
    ['unavailable', () => json(verified, 200, 'public, max-age=3600')],
    ['unavailable', () => json({ ...missing, demoMode: true }, 404)],
    ['unavailable', () => new Response('<!doctype html>', { status: 404 })],
    ['unavailable', () => json({ status: 'unavailable' }, 503)],
    ['unavailable', () => { throw new TypeError('offline'); }],
  ];
  for (const [expected, reply] of cases) {
    const fetch = t.mock.method(globalThis, 'fetch', async (url, init) => {
      assert.equal(url, `/api/batches/${code}`);
      assert.equal(init.cache, 'no-store');
      assert.equal(init.redirect, 'error');
      return reply();
    });
    const result = await fetchLidVerification('/api', code.toLowerCase());
    assert.equal(result.status, expected);
    if (expected === 'verified') assert.deepEqual(result.batch, batch);
    assert.equal(fetch.mock.callCount(), 1);
    fetch.mock.restore();
  }
});

test('initial and invalid lid input has no result; a camera payload must name just one whole code', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('invalid input must not dispatch'));
  assert.equal(lidCode('https://www.example.test/?code=VD-ABC-1234', true), code);
  assert.equal(lidCode('VD-ABC-12345', true), null);
  assert.equal(lidCode('VD-ABC-1234 and VD-XYZ-8765', true), null);
  assert.deepEqual(await fetchLidVerification('/api', ''), { status: 'invalid' });
  assert.deepEqual(await fetchLidVerification('/api', 'prefix VD-ABC-1234'), { status: 'invalid' });
  assert.equal(fetch.mock.callCount(), 0);
  assert.match(lidScanMessage({ status: 'idle' }), /^Not yet verified/);
  assert.notEqual(lidScanMessage({ status: 'not_found' }), lidScanMessage({ status: 'unavailable' }));
});

test('scanner invalidates displayed results on editing and ignores late results after replacement/reset/close', async () => {
  const states = [];
  const pending = [];
  const scanner = createLidScan((_, signal) => new Promise((resolve) => pending.push({ signal, resolve })),
    (state) => states.push(state));
  assert.deepEqual(states, []);
  const a = scanner.submit(code);
  const b = scanner.submit('VD-XYZ-8765');
  assert.equal(pending[0].signal.aborted, true);
  pending[1].resolve({ status: 'not_found' });
  await b;
  pending[0].resolve({ status: 'verified', batch });
  await a;
  assert.deepEqual(states.map((s) => s.status), ['checking', 'checking', 'not_found']);

  const c = scanner.submit(code);
  pending[2].resolve({ status: 'verified', batch });
  await c;
  scanner.reset();
  assert.deepEqual(states.at(-1), { status: 'idle' });

  const d = scanner.submit(code);
  scanner.reset();
  pending[3].resolve({ status: 'verified', batch });
  await d;
  assert.deepEqual(states.at(-1), { status: 'idle' });

  const e = scanner.submit(code);
  scanner.cancel();
  pending[4].resolve({ status: 'verified', batch });
  await e;
  assert.deepEqual(states.at(-1), { status: 'checking' });
});

test('the actual API handler refuses production and never verifies seeded local-demo rows', async () => {
  let calls = 0;
  const store = { getQrBatch: async (requested) => { calls++; return requested === code ? batch : null; } };
  const request = async (requested, env) => {
    const response = { writeHead(status, headers) { this.status = status; this.headers = headers; },
      end(body) { this.body = JSON.parse(body); } };
    await handleApiRequest({ method: 'GET', url: `/api/batches/${requested}` }, response, { env, store });
    assert.equal(response.headers['Cache-Control'], 'no-store');
    return response;
  };
  const production = await request(code, { NODE_ENV: 'production', VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true' });
  assert.equal(production.status, 503);
  assert.deepEqual(production.body, { status: 'unavailable' });
  assert.equal(calls, 0);

  const env = { VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true' };
  const example = await request(code, env);
  assert.equal(example.status, 200);
  assert.deepEqual(example.body, { code, status: 'demo', demoMode: true, verifiedByServer: false });
  const unknown = await request('VD-XYZ-8765', env);
  assert.equal(unknown.status, 404);
  assert.equal(unknown.body.status, 'demo');
  assert.equal(unknown.body.verifiedByServer, false);
  assert.equal(calls, 2);
});

test('Forge catalog keeps each payment amount and window without fixture social proof or comparison fields', () => {
  assert.deepEqual(FORGE_HARDWARE.map(({ sku, fullPriceUsd, depositUsd, shipWindow, finishes }) =>
    [sku, fullPriceUsd, depositUsd, shipWindow, finishes.length]), [
    ['FORGE-01', 185, 45, 'Ships Q2 2027', 3],
    ['FORGE-02', 68, 20, 'Ships Q2 2027', 2],
    ['FORGE-03', 94, 25, 'Ships Q2 2027', 2],
    ['FORGE-04', 46, 15, 'Ships Q2 2027', 1],
    ['FORGE-05', 148, 35, 'Ships Q2 2027', 2],
    ['FORGE-06', 128, 30, 'Ships Q2 2027', 2],
    ['FORGE-SUITE', 569, 135, 'Priority Q2 2027', 3],
  ]);
  for (const sku of FORGE_HARDWARE) {
    for (const field of ['rating', 'reviewCount', 'reviews', 'compareAtUsd', 'badge']) {
      assert.equal(Object.hasOwn(sku, field), false, `${sku.sku} fixture field ${field}`);
    }
  }
});
