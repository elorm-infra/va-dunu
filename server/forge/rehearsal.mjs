import { randomUUID } from 'node:crypto';
import { createMemoryForgeRepository, openSqliteForgeRepository } from './rehearsal-repository.mjs';

// Fixed synthetic values deliberately disconnected from the marketing catalog.
const FIXTURE = Object.freeze({
  sku: 'FORGE-01', finish: 'fixture-matte', currency: 'USD',
  unitCents: 12345, shippingCents: 1200, taxCents: 0, initialStock: 3,
});
const QUOTE_TTL_MS = 5 * 60 * 1000;
const HOLD_TTL_MS = 15 * 60 * 1000;

export class RehearsalError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}
const reject = (status, code) => { throw new RehearsalError(status, code); };
const exact = (body, keys) => {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).length !== keys.length || !keys.every(key => Object.hasOwn(body, key))) {
    reject(400, 'INVALID_FIELDS');
  }
};
const requireId = value => {
  if (typeof value !== 'string' || !/^[a-z0-9_-]{1,80}$/i.test(value)) reject(400, 'INVALID_ID');
  return value;
};

// No PII, network, provider SDK, or production repository.
export function createForgeRehearsal({ now = Date.now, id = randomUUID, databaseDirectory } = {}) {
  const repository = databaseDirectory === undefined ? createMemoryForgeRepository(FIXTURE.initialStock) :
    openSqliteForgeRepository(databaseDirectory, FIXTURE.initialStock);
  const ref = prefix => prefix + '_' + id();
  const publicOrder = row => ({
    id: row.id, sku: row.sku, finish: row.finish, quantity: row.quantity,
    quoteId: row.quoteId, amounts: { ...row.amounts }, status: row.status,
    holdExpiresAt: row.holdExpiresAt, synthetic: true, realPayment: false,
    history: row.history.map(entry => ({ ...entry })),
  });
  function advance(order, status, timestamp) {
    order.status = status;
    order.history.push({ status, at: timestamp });
  }
  const release = (tx, order) => {
    if (order.stockAllocated) { tx.stockSet(tx.stock() + order.quantity); order.stockAllocated = false; }
  };
  function expire(tx, timestamp) {
    for (const order of tx.held(timestamp)) {
      release(tx, order);
      advance(order, 'expired', timestamp);
      tx.orderSet(order);
    }
  }
  function orderFor(tx, orderId, customer) {
    const order = tx.order(requireId(orderId));
    if (!order || (customer !== undefined && customer !== order.customer)) reject(404, 'ORDER_NOT_FOUND');
    return order;
  }

  function quote(tx, body, customer) {
    exact(body, ['sku', 'finish', 'quantity']);
    if (body.sku !== FIXTURE.sku || body.finish !== FIXTURE.finish) reject(422, 'FIXTURE_UNAVAILABLE');
    if (!Number.isSafeInteger(body.quantity) || body.quantity < 1 || body.quantity > 2) reject(422, 'INVALID_QUANTITY');
    const timestamp = now();
    expire(tx, timestamp);
    if (body.quantity > tx.stock()) reject(409, 'FIXTURE_OUT_OF_STOCK');
    const subtotalCents = FIXTURE.unitCents * body.quantity;
    const amounts = {
      currency: FIXTURE.currency, subtotalCents, shippingCents: FIXTURE.shippingCents,
      taxCents: FIXTURE.taxCents, totalCents: subtotalCents + FIXTURE.shippingCents + FIXTURE.taxCents,
    };
    const view = { id: ref('quote'), sku: FIXTURE.sku, finish: FIXTURE.finish, quantity: body.quantity,
      expiresAt: timestamp + QUOTE_TTL_MS, amounts, synthetic: true };
    tx.quoteInsert(view.id, { view, customer, consumed: false });
    return { ...view, amounts: { ...amounts } };
  }

  function place(tx, body, customer, key) {
    exact(body, ['quoteId']);
    const quoteId = requireId(body.quoteId);
    const retryKey = customer + ':' + requireId(key);
    const timestamp = now();
    expire(tx, timestamp);
    const priorId = tx.retry(retryKey);
    const prior = priorId === undefined ? undefined : tx.order(priorId);
    if (prior) {
      if (prior.quoteId !== quoteId) reject(409, 'IDEMPOTENCY_CONFLICT');
      return { order: publicOrder(prior), replayed: true };
    }
    const q = tx.quote(quoteId);
    if (!q || q.customer !== customer) reject(404, 'QUOTE_NOT_FOUND');
    if (q.view.expiresAt <= timestamp) reject(409, 'QUOTE_EXPIRED');
    if (q.consumed) reject(409, 'QUOTE_USED');
    if (q.view.quantity > tx.stock()) reject(409, 'FIXTURE_OUT_OF_STOCK');
    const order = {
      id: ref('rehearsal'), customer, quoteId, sku: q.view.sku, finish: q.view.finish,
      quantity: q.view.quantity, amounts: { ...q.view.amounts }, holdExpiresAt: timestamp + HOLD_TTL_MS,
      stockAllocated: true, history: [],
    };
    // A rehearsal transaction commits the consumed quote, stock, order, and retry key together.
    q.consumed = true;
    tx.quoteSet(quoteId, q);
    tx.stockSet(tx.stock() - order.quantity);
    advance(order, 'awaiting_simulated_payment', timestamp);
    tx.orderInsert(order);
    tx.retrySet(retryKey, order.id);
    return { order: publicOrder(order), replayed: false };
  }

  function get(tx, orderId, customer) {
    expire(tx, now());
    return publicOrder(orderFor(tx, orderId, customer));
  }
  function cancel(tx, orderId, customer) {
    const timestamp = now();
    expire(tx, timestamp);
    const order = orderFor(tx, orderId, customer);
    if (order.status === 'cancelled') return publicOrder(order);
    if (order.status !== 'awaiting_simulated_payment') reject(409, 'CANCELLATION_UNAVAILABLE');
    release(tx, order);
    advance(order, 'cancelled', timestamp);
    tx.orderSet(order);
    return publicOrder(order);
  }

  function simulate(tx, body) {
    exact(body, ['eventId', 'orderId', 'type', 'totalCents', 'currency']);
    const eventId = requireId(body.eventId);
    if (!['capture', 'refund', 'fulfill'].includes(body.type) ||
        !Number.isSafeInteger(body.totalCents) || body.totalCents < 0 || typeof body.currency !== 'string') {
      reject(400, 'INVALID_EVENT');
    }
    const timestamp = now();
    expire(tx, timestamp);
    const order = orderFor(tx, body.orderId);
    const fingerprint = JSON.stringify([order.id, body.type, body.totalCents, body.currency]);
    const prior = tx.event(eventId);
    if (prior !== undefined) {
      if (prior !== fingerprint) reject(409, 'EVENT_CONFLICT');
      return { order: publicOrder(order), replayed: true };
    }
    if (body.totalCents !== order.amounts.totalCents || body.currency !== order.amounts.currency) reject(409, 'AMOUNT_MISMATCH');
    if (body.type === 'capture' && order.status === 'awaiting_simulated_payment') advance(order, 'simulated_paid', timestamp);
    else if (body.type === 'fulfill' && order.status === 'simulated_paid') advance(order, 'simulated_fulfilled', timestamp);
    else if (body.type === 'refund' && ['simulated_paid', 'simulated_fulfilled'].includes(order.status)) {
      if (order.status === 'simulated_paid') release(tx, order);
      advance(order, 'simulated_refunded', timestamp);
    } else reject(409, 'INVALID_TRANSITION');
    tx.orderSet(order);
    tx.eventSet(eventId, fingerprint);
    return { order: publicOrder(order), replayed: false };
  }

  const run = fn => (...args) => repository.transact(tx => fn(tx, ...args));
  return { quote: run(quote), place: run(place), get: run(get), cancel: run(cancel), simulate: run(simulate),
    close: () => repository.close?.() };
}
