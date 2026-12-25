import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as http } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false } });
after(() => vite.close());
const { actors, startPreparedOrder, advancePreparedOrder, reconcilePreparedSettlement } = await vite.ssrLoadModule('/qualification/shared-table/preparedOrder.ts');
const buttons = {
  host: [['accept-quote', 'Accept quote'], ['authorize-pay', 'Authorize test payment'], ['acknowledge', 'Acknowledge receipt']],
  cook: [['pack', 'Pack and label'], ['acknowledge-return', 'Acknowledge return']],
  courier: [['pickup', 'Record pickup'], ['receiver-absent', 'Receiver absent'], ['offer-receipt', 'Offer handoff to named receiver'], ['offer-return', 'Offer return to cook']],
  operator: [['retry-handoff', 'Approve another handoff attempt'], ['cancel-before-pickup', 'Cancel before pickup'], ['close-returned-order', 'Close returned order']],
  provider: [['decline-charge', 'Simulate decline'], ['confirm-charge', 'Confirm test capture'],
    ['repeat-charge', 'Replay capture event'], ['confirm-refund', 'Confirm test refund'], ['confirm-settlement', 'Reconcile test settlement']],
};
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const paymentCopy = {
  unpaid: 'Not paid', 'payment-pending': 'Awaiting test confirmation', declined: 'Declined', paid: 'Paid in sandbox', refunded: 'Refunded in sandbox',
};
const deliveryCopy = {
  'awaiting-pack': 'Not packed', packed: 'Packed', 'with-courier': 'With courier', 'awaiting-receipt': 'Awaiting receipt', received: 'Received', 'awaiting-return': 'Return awaiting acknowledgment', returned: 'Returned to cook', canceled: 'Canceled',
};

function page(state, role, feedback) {
  const quote = state.request.quotes[0];
  const money = cents => new Intl.NumberFormat('en-US', { style: 'currency', currency: quote.currency }).format(cents / 100);
  const total = quote.subtotalCents + quote.feesCents + quote.taxCents;
  const financial = ['host', 'operator', 'provider'].includes(role);
  const actions = buttons[role].filter(([command]) => {
    const p = state.payment.status;
    const d = state.delivery.status;
    if (command === 'accept-quote') return state.request.status !== 'accepted';
    if (command === 'authorize-pay') return state.request.status === 'accepted' && ['unpaid', 'declined'].includes(p) && d !== 'canceled';
    if (command === 'acknowledge') return d === 'awaiting-receipt' && !state.delivery.exception;
    if (command === 'pack') return p === 'paid' && d === 'awaiting-pack' && !state.delivery.exception;
    if (command === 'pickup') return p === 'paid' && d === 'packed' && !state.delivery.exception;
    if (['receiver-absent','offer-receipt'].includes(command)) return d === 'with-courier' && !state.delivery.exception;
    if (command === 'retry-handoff') return Boolean(state.delivery.exception) && ['with-courier','awaiting-receipt'].includes(d);
    if (command === 'offer-return') return Boolean(state.delivery.exception) && ['with-courier','awaiting-receipt'].includes(d);
    if (command === 'acknowledge-return') return d === 'awaiting-return';
    if (command === 'close-returned-order') return d === 'returned';
    if (command === 'cancel-before-pickup') return ['paid','payment-pending'].includes(p) && ['awaiting-pack','packed'].includes(d);
    if (['confirm-charge','decline-charge'].includes(command)) return p === 'payment-pending';
    if (command === 'repeat-charge') return state.lastCapture > 0;
    if (command === 'confirm-refund') return p === 'paid' && d === 'canceled';
    if (command === 'confirm-settlement') return p === 'paid' && d === 'received' && !state.payment.settled;
    return false;
  });
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Va Dunu sandbox order</title><style>
  body{background:#f8f3e8;color:#182b22;font:16px/1.55 system-ui;margin:auto;max-width:480px;padding:24px}
  h1{font:700 42px/1.04 Georgia;margin:18px 0} h2{font:700 25px/1.1 Georgia} p{margin:8px 0}
  section{background:#fffdf5;border:1px solid #d9cfb8;padding:16px;border-radius:12px;margin-bottom:14px}
  button{background:#244c3c;color:white;border:0;border-radius:8px;font:inherit;min-height:44px;padding:8px 16px;margin:4px 0;width:100%;cursor:pointer}
  :focus-visible{outline:3px solid #974221;outline-offset:2px} .note{font-weight:700;color:#733820} dd{margin:0 0 7px}
  </style><main><p class="note">Va Dunu · sandbox only · no money or food moves</p><h1>Sunday supper</h1>
  <p>Signed in as: ${escape(role)}</p><section><h2>${escape(state.binding.dish)}</h2>
  <p>${state.binding.portions} portions · by ${escape(state.binding.bringBy)}</p>
  ${financial ? `<p>Quote: ${state.request.status === 'accepted' ? 'Accepted' : 'Awaiting acceptance'}</p>
  <p>Dish ${money(quote.subtotalCents)} + delivery ${money(quote.feesCents)} + test tax ${money(quote.taxCents)}</p>
  <p><strong>Total: ${money(total)}</strong></p><p>${escape(quote.cancellationTerms)}</p>` : ''}</section>
  <section><h2>Order status</h2><dl>
  ${financial ? `<dt>Payment</dt><dd data-testid="payment">${escape(paymentCopy[state.payment.status])}</dd>
  <dt>Settlement</dt><dd data-testid="settlement">${state.payment.settled ? 'Reconciled' : 'Not settled'}</dd>
  ${state.settlement && role !== 'host' ? `<dt>Test payout split</dt><dd>Cook ${money(state.settlement.cookCents)} · courier ${money(state.settlement.courierCents)}</dd>` : ''}` : ''}
  <dt>Delivery</dt><dd data-testid="delivery">${escape(deliveryCopy[state.delivery.status])}</dd>
  <dt>Custody</dt><dd data-testid="custody">${escape(state.delivery.custody ?? 'No transfer recorded')}</dd></dl>
  ${financial && state.delivery.status === 'canceled' && ['payment-pending','paid'].includes(state.payment.status)
    ? `<p data-testid="cancel-payment">${state.payment.status === 'payment-pending' ? 'Cancellation recorded. Payment outcome pending.' : 'Cancellation recorded. Refund due.'}</p>` : ''}
  ${state.delivery.exception ? '<p class="note" data-testid="exception">Handoff on hold. Operator owns the next update.</p>' : ''}</section>
  ${feedback ? `<p role="status">${escape(feedback)}</p>` : ''}
  ${actions.length ? `<form action="/action" method="post"><input type="hidden" name="revision" value="${state.revision}">
  ${actions.map(([value, label]) => `<button name="command" value="${value}">${label}</button>`).join('')}</form>` : ''}
  </main></html>`;
}

async function serve(file) {
  try { readFileSync(file); } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    writeFileSync(file, JSON.stringify(startPreparedOrder()), { mode: 0o600, flag: 'wx' });
  }
  const load = () => JSON.parse(readFileSync(file, 'utf8'));
  const sessions = Object.fromEntries(Object.keys(actors).map(role => [role, randomBytes(32).toString('hex')]));
  const server = http(async (req, res) => {
    const reply = (status, body) => res.writeHead(status, {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      'X-Content-Type-Options': 'nosniff',
    }).end(body);
    const token = req.headers.cookie?.split('; ').find(c => c.startsWith('sandbox='))?.slice(8);
    const role = Object.keys(sessions).find(key => sessions[key] === token);
    if (!role) return reply(403, 'Sandbox role required');
    if (req.method === 'GET' && req.url === '/') return reply(200, page(load(), role, null));
    if (req.method !== 'POST' || req.url !== '/action') return reply(404, 'Not found');
    if (req.headers.origin !== origin || !req.headers['content-type']?.startsWith('application/x-www-form-urlencoded')) return reply(403, 'Form not admitted');
    try {
      let form = '';
      for await (const chunk of req) {
        form += chunk;
        if (form.length > 1024) return reply(400, 'Invalid form');
      }
      const params = new URLSearchParams(form);
      const revision = params.get('revision');
      const command = params.get('command');
      if (!revision || !/^(0|[1-9]\d{0,4})$/.test(revision) || !command) return reply(400, 'Invalid form');
      const prior = load();
      const next = advancePreparedOrder(prior, role, command, Number(revision));
      if (prior !== next) {
        writeFileSync(file + '.next', JSON.stringify(next), { mode: 0o600, flag: 'wx' });
        renameSync(file + '.next', file);
      }
      return reply(200, page(next, role, prior === next ? 'Duplicate event ignored.' : 'Sandbox action recorded.'));
    } catch (error) {
      return reply(409, page(load(), role, error.message));
    }
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  return { origin, sessions, load, close: () => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }) };
}

test('prepared order: independent browser roles, decline/retry, custody exception, receipt and settlement survive restart', { timeout: 45_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'va-dunu-prepared-order-'));
  const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
  const browser = await chromium.launch(process.env.VA_DUNU_CHROMIUM
    ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
    : { channel: 'chrome', headless: true });
  const open = async (server, role) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route('**/*', route => new URL(route.request().url()).origin === server.origin ? route.continue() : route.abort());
    if (role) await context.addCookies([{ name: 'sandbox', value: server.sessions[role], url: server.origin, httpOnly: true, sameSite: 'Strict' }]);
    const page = await context.newPage();
    page.setDefaultTimeout(4_000);
    await page.goto(server.origin);
    return page;
  };
  const act = async (page, name) => {
    await page.goto(new URL('/', page.url()).href);
    await page.getByRole('button', { name, exact: true }).click();
    await page.getByRole('status').waitFor();
  };
  const status = (page, field) => page.getByTestId(field).textContent();
  let one, two, three, late;
  try {
    const file = join(dir, 'settle.json');
    one = await serve(file);
    let host = await open(one, 'host');
    let cook = await open(one, 'cook');
    let courier = await open(one, 'courier');
    let provider = await open(one, 'provider');
    let operator = await open(one, 'operator');
    const outsider = await open(one);
    await outsider.getByText('Sandbox role required').waitFor();
    assert.equal(await cook.getByText('Total: $40.00').count(), 0);
    await host.getByText('Total: $40.00').waitFor();
    assert.equal(await cook.getByRole('button', { name: 'Pack and label' }).count(), 0);
    await act(host, 'Accept quote');
    assert.equal(await status(host, 'payment'), 'Not paid');
    await act(host, 'Authorize test payment');
    assert.equal(await status(host, 'payment'), 'Awaiting test confirmation');
    const refused = await host.request.post(one.origin + '/action', {
      headers: { origin: one.origin }, form: { command: 'confirm-charge', revision: '2' },
    });
    assert.equal(refused.status(), 409);
    assert.equal(one.load().payment.status, 'payment-pending');
    const stale = await host.request.post(one.origin + '/action', {
      headers: { origin: one.origin }, form: { command: 'authorize-pay', revision: '1' },
    });
    assert.equal(stale.status(), 409);
    assert.equal(one.load().payment.history.length, 1);
    await act(provider, 'Simulate decline');
    assert.equal(await status(provider, 'payment'), 'Declined');
    await act(host, 'Authorize test payment');
    await act(provider, 'Confirm test capture');
    const charged = one.load();
    assert.equal(charged.payment.status, 'paid');
    await act(provider, 'Replay capture event');
    assert.equal(await provider.getByRole('status').textContent(), 'Duplicate event ignored.');
    assert.deepEqual(one.load(), charged);
    await act(cook, 'Pack and label');
    await act(courier, 'Record pickup');
    assert.equal(await status(courier, 'custody'), 'courier');
    await act(courier, 'Receiver absent');
    await courier.getByTestId('exception').waitFor();
    assert.equal(await status(courier, 'delivery'), 'With courier');
    assert.equal(await status(courier, 'custody'), 'courier');
    await provider.goto(one.origin);
    assert.equal(await provider.getByRole('button', { name: 'Reconcile test settlement' }).count(), 0);

    await one.close();
    one = await serve(file);
    host = await open(one, 'host');
    courier = await open(one, 'courier');
    provider = await open(one, 'provider');
    operator = await open(one, 'operator');
    await operator.getByTestId('exception').waitFor();
    await act(operator, 'Approve another handoff attempt');
    await act(courier, 'Offer handoff to named receiver');
    assert.equal(await status(courier, 'delivery'), 'Awaiting receipt');
    assert.equal(await status(courier, 'custody'), 'courier');
    await act(host, 'Acknowledge receipt');
    assert.equal(await status(host, 'delivery'), 'Received');
    assert.equal(await status(host, 'custody'), 'receiver');
    const received = one.load();
    assert.throws(() => reconcilePreparedSettlement(received, {
      orderId: received.delivery.identity.orderId, attemptId: received.payment.attemptId, currency: 'USD',
      cookCents: 3400, courierCents: 600, platformCents: 0, taxCents: 0,
    }), /does not reconcile/);
    await act(provider, 'Reconcile test settlement');
    assert.equal(await status(provider, 'settlement'), 'Reconciled');
    await provider.getByText('Cook $35.00 · courier $5.00').waitFor();
    await provider.goto(one.origin);
    assert.equal(await status(provider, 'delivery'), 'Received');

    two = await serve(join(dir, 'refund.json'));
    const refundHost = await open(two, 'host');
    const refundProvider = await open(two, 'provider');
    const refundOperator = await open(two, 'operator');
    await act(refundHost, 'Accept quote');
    await act(refundHost, 'Authorize test payment');
    await act(refundProvider, 'Confirm test capture');
    await act(refundOperator, 'Cancel before pickup');
    assert.equal(await status(refundOperator, 'delivery'), 'Canceled');
    assert.equal(await status(refundOperator, 'payment'), 'Paid in sandbox');
    await act(refundProvider, 'Confirm test refund');
    assert.equal(await status(refundProvider, 'payment'), 'Refunded in sandbox');
    assert.equal(await status(refundProvider, 'settlement'), 'Not settled');
    assert.equal(two.load().payment.netCents, 0);
    await refundHost.goto(two.origin);
    assert.equal(await status(refundHost, 'payment'), 'Refunded in sandbox');
    assert.equal(await refundHost.getByRole('button', { name: 'Acknowledge receipt' }).count(), 0);

    three = await serve(join(dir, 'returned.json'));
    const returnHost = await open(three, 'host');
    const returnProvider = await open(three, 'provider');
    const returnCook = await open(three, 'cook');
    const returnCourier = await open(three, 'courier');
    const returnOperator = await open(three, 'operator');
    await act(returnHost, 'Accept quote');
    await act(returnHost, 'Authorize test payment');
    await act(returnProvider, 'Confirm test capture');
    await act(returnCook, 'Pack and label');
    await act(returnCourier, 'Record pickup');
    await act(returnCourier, 'Receiver absent');
    await act(returnCourier, 'Offer return to cook');
    assert.equal(await status(returnCourier, 'custody'), 'courier');
    await returnOperator.goto(three.origin);
    assert.equal(await returnOperator.getByRole('button', { name: 'Close returned order' }).count(), 0);
    await act(returnCook, 'Acknowledge return');
    assert.equal(await status(returnCook, 'custody'), 'cook');
    await act(returnOperator, 'Close returned order');
    await act(returnProvider, 'Confirm test refund');
    assert.equal(await status(returnProvider, 'payment'), 'Refunded in sandbox');
    assert.equal(await status(returnProvider, 'delivery'), 'Canceled');
    assert.equal(three.load().payment.netCents, 0);
    assert.equal(three.load().delivery.receiptEvidenceId, undefined);

    late = await serve(join(dir, 'late-capture.json'));
    const lateHost = await open(late, 'host');
    const lateProvider = await open(late, 'provider');
    const lateOperator = await open(late, 'operator');
    const lateCook = await open(late, 'cook');
    const lateCourier = await open(late, 'courier');
    await act(lateHost, 'Accept quote');
    await act(lateHost, 'Authorize test payment');
    await act(lateOperator, 'Cancel before pickup');
    assert.equal(await status(lateOperator, 'delivery'), 'Canceled');
    assert.equal(await status(lateOperator, 'cancel-payment'), 'Cancellation recorded. Payment outcome pending.');
    await act(lateProvider, 'Confirm test capture');
    assert.equal(await status(lateProvider, 'cancel-payment'), 'Cancellation recorded. Refund due.');
    await act(lateProvider, 'Replay capture event');
    assert.equal(await lateProvider.getByRole('status').textContent(), 'Duplicate event ignored.');
    for (const [page, command] of [[lateCook, 'pack'], [lateCourier, 'pickup'], [lateProvider, 'confirm-settlement']]) {
      const refused = await page.request.post(late.origin + '/action', { headers: { origin: late.origin },
        form: { command, revision: String(late.load().revision) } });
      assert.equal(refused.status(), 409, command);
    }
    await act(lateProvider, 'Confirm test refund');
    assert.equal(await status(lateProvider, 'payment'), 'Refunded in sandbox');
    assert.equal(await lateProvider.getByTestId('cancel-payment').count(), 0);
    const resolved = late.load();
    const repeated = await lateProvider.request.post(late.origin + '/action', { headers: { origin: late.origin },
      form: { command: 'confirm-refund', revision: String(resolved.revision) } });
    assert.equal(repeated.status(), 200);
    assert.match(await repeated.text(), /Duplicate event ignored/);
    assert.deepEqual(late.load(), resolved);
    assert.equal(resolved.payment.netCents, 0);
    assert.equal(resolved.payment.settled, false);
    assert.equal(resolved.settlement, null);
    assert.deepEqual(resolved.payment.history.map(event => event.type), ['authorize', 'capture', 'refund']);
    assert.equal(resolved.delivery.status, 'canceled');
    assert.equal(resolved.delivery.custody, null);
    assert.equal(resolved.delivery.receiptEvidenceId, undefined);
  } finally {
    await browser.close();
    await Promise.all([one?.close(), two?.close(), three?.close(), late?.close()]);
    rmSync(dir, { recursive: true, force: true });
  }
});
