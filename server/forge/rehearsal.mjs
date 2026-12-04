import { randomUUID } from 'node:crypto';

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

// Not a production repository. No PII, network, provider SDKs, or persistence.
export function createForgeRehearsal({ now = Date.now, id = randomUUID } = {}) {
  let available = FIXTURE.initialStock;
  const quotes = new Map(), orders = new Map(), retries = new Map(), events = new Map();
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
  const release = order => {
    if (order.stockAllocated) { available += order.quantity; order.stockAllocated = false; }
  };
  function expire(timestamp) {
    for (const order of orders.values()) {
      if (order.status === 'awaiting_simulated_payment' && order.holdExpiresAt <= timestamp) {
        release(order);
        advance(order, 'expired', timestamp);
      }
    }
  }
  function orderFor(orderId, customer) {
    const order = orders.get(requireId(orderId));
    if (!order || (customer !== undefined && customer !== order.customer)) reject(404, 'ORDER_NOT_FOUND');
    return order;
  }

  function quote(body, customer) {
    exact(body, ['sku', 'finish', 'quantity']);
    if (body.sku !== FIXTURE.sku || body.finish !== FIXTURE.finish) reject(422, 'FIXTURE_UNAVAILABLE');
    if (!Number.isSafeInteger(body.quantity) || body.quantity < 1 || body.quantity > 2) reject(422, 'INVALID_QUANTITY');
    const timestamp = now();
    expire(timestamp);
    if (body.quantity > available) reject(409, 'FIXTURE_OUT_OF_STOCK');
    const subtotalCents = FIXTURE.unitCents * body.quantity;
    const amounts = {
      currency: FIXTURE.currency, subtotalCents, shippingCents: FIXTURE.shippingCents,
      taxCents: FIXTURE.taxCents, totalCents: subtotalCents + FIXTURE.shippingCents + FIXTURE.taxCents,
    };
    const view = { id: ref('quote'), sku: FIXTURE.sku, finish: FIXTURE.finish, quantity: body.quantity,
      expiresAt: timestamp + QUOTE_TTL_MS, amounts, synthetic: true };
    quotes.set(view.id, { view, customer, consumed: false });
    return { ...view, amounts: { ...amounts } };
  }

  function place(body, customer, key) {
    exact(body, ['quoteId']);
    const quoteId = requireId(body.quoteId);
    const retryKey = customer + ':' + requireId(key);
    const timestamp = now();
    expire(timestamp);
    const prior = retries.get(retryKey);
    if (prior) {
      if (prior.quoteId !== quoteId) reject(409, 'IDEMPOTENCY_CONFLICT');
      return { order: publicOrder(prior), replayed: true };
    }
    const q = quotes.get(quoteId);
    if (!q || q.customer !== customer) reject(404, 'QUOTE_NOT_FOUND');
    if (q.view.expiresAt <= timestamp) reject(409, 'QUOTE_EXPIRED');
    if (q.consumed) reject(409, 'QUOTE_USED');
    if (q.view.quantity > available) reject(409, 'FIXTURE_OUT_OF_STOCK');
    const order = {
      id: ref('rehearsal'), customer, quoteId, sku: q.view.sku, finish: q.view.finish,
      quantity: q.view.quantity, amounts: { ...q.view.amounts }, holdExpiresAt: timestamp + HOLD_TTL_MS,
      stockAllocated: true, history: [],
    };
    // Synchronous in this isolated runtime only; production needs a DB transaction.
    q.consumed = true;
    available -= order.quantity;
    advance(order, 'awaiting_simulated_payment', timestamp);
    orders.set(order.id, order);
    retries.set(retryKey, order);
    return { order: publicOrder(order), replayed: false };
  }

  function get(orderId, customer) {
    expire(now());
    return publicOrder(orderFor(orderId, customer));
  }
  function cancel(orderId, customer) {
    const timestamp = now();
    expire(timestamp);
    const order = orderFor(orderId, customer);
    if (order.status === 'cancelled') return publicOrder(order);
    if (order.status !== 'awaiting_simulated_payment') reject(409, 'CANCELLATION_UNAVAILABLE');
    release(order);
    advance(order, 'cancelled', timestamp);
    return publicOrder(order);
  }

  function simulate(body) {
    exact(body, ['eventId', 'orderId', 'type', 'totalCents', 'currency']);
    const eventId = requireId(body.eventId);
    if (!['capture', 'refund', 'fulfill'].includes(body.type) ||
        !Number.isSafeInteger(body.totalCents) || body.totalCents < 0 || typeof body.currency !== 'string') {
      reject(400, 'INVALID_EVENT');
    }
    const timestamp = now();
    expire(timestamp);
    const order = orderFor(body.orderId);
    const fingerprint = JSON.stringify([order.id, body.type, body.totalCents, body.currency]);
    const prior = events.get(eventId);
    if (prior !== undefined) {
      if (prior !== fingerprint) reject(409, 'EVENT_CONFLICT');
      return { order: publicOrder(order), replayed: true };
    }
    if (body.totalCents !== order.amounts.totalCents || body.currency !== order.amounts.currency) reject(409, 'AMOUNT_MISMATCH');
    if (body.type === 'capture' && order.status === 'awaiting_simulated_payment') advance(order, 'simulated_paid', timestamp);
    else if (body.type === 'fulfill' && order.status === 'simulated_paid') advance(order, 'simulated_fulfilled', timestamp);
    else if (body.type === 'refund' && ['simulated_paid', 'simulated_fulfilled'].includes(order.status)) {
      if (order.status === 'simulated_paid') release(order);
      advance(order, 'simulated_refunded', timestamp);
    } else reject(409, 'INVALID_TRANSITION');
    events.set(eventId, fingerprint);
    return { order: publicOrder(order), replayed: false };
  }

  return { quote, place, get, cancel, simulate };
}
