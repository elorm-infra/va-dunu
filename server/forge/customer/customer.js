const el = id => document.getElementById(id);
const sessionKey = 'va-dunu-forge-rehearsal-customer';
const api = '/forge-rehearsal/v1';
const tokenPattern = /^[a-f0-9]{64}$/;
const stateLabels = Object.freeze({
  awaiting_simulated_payment: 'Waiting for simulated payment',
  simulated_paid: 'Simulated payment recorded',
  simulated_fulfilled: 'Simulated fulfillment recorded',
  simulated_refunded: 'Simulated refund recorded',
  expired: 'Sample order expired',
  cancelled: 'Sample order cancelled',
});
const terminal = new Set(['simulated_fulfilled', 'simulated_refunded', 'expired', 'cancelled']);
const elements = ['choose', 'review', 'status', 'unavailable'];
let state = readSession();
let pending = false;
let stage = '';

function readSession() {
  try {
    const value = JSON.parse(sessionStorage.getItem(sessionKey) || '{}');
    return value && tokenPattern.test(value.token ?? '') ? value : {};
  } catch { return {}; }
}
function saveSession() {
  try { sessionStorage.setItem(sessionKey, JSON.stringify(state)); }
  catch { /* This browser can still rehearse within this page. */ }
}
function show(name, focus = true) {
  const changed = stage !== name;
  stage = name;
  for (const item of elements) el(item).hidden = item !== name;
  if (focus && changed) el(name + '-title').focus();
}
function announce(text) { el('feedback').textContent = text; }
function setPending(value) {
  pending = value;
  for (const control of document.querySelectorAll('button, select')) control.disabled = value;
}
async function request(path, { body, key } = {}) {
  const response = await fetch(api + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      Authorization: 'Bearer ' + state.token,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(key ? { 'Idempotency-Key': key } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    cache: 'no-store',
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.code || 'UNAVAILABLE');
  return payload;
}
function renderTotals(target, amounts) {
  const fmt = new Intl.NumberFormat('en-US', { currency: amounts.currency, style: 'currency' });
  const rows = [
    ['Sample subtotal', amounts.subtotalCents], ['Simulated shipping', amounts.shippingCents],
    ['Fixture tax', amounts.taxCents], ['Sample total (' + amounts.currency + ')', amounts.totalCents],
  ];
  el(target).replaceChildren(...rows.map(([name, cents]) => {
    const row = document.createElement('div'), label = document.createElement('dt'), value = document.createElement('dd');
    label.textContent = name; value.textContent = fmt.format(cents / 100);
    row.append(label, value);
    return row;
  }));
}
function renderQuote(quote, focus = true) {
  el('quote-item').textContent = quote.quantity + (quote.quantity === 1 ? ' sample pot' : ' sample pots') + ' · Fixture matte finish';
  renderTotals('quote-totals', quote.amounts);
  el('edit').hidden = Boolean(state.confirmationPending);
  show('review', focus);
}
function renderOrder(order, focus = true) {
  el('order-state').textContent = stateLabels[order.status] || 'Sample status unavailable';
  el('order-item').textContent = order.quantity + (order.quantity === 1 ? ' sample pot' : ' sample pots') + ' · Fixture matte finish';
  el('order-history').replaceChildren(...order.history.map(entry => {
    const item = document.createElement('li');
    item.textContent = stateLabels[entry.status] || 'Unknown sample status';
    return item;
  }));
  renderTotals('order-totals', order.amounts);
  el('cancel').hidden = order.status !== 'awaiting_simulated_payment';
  el('new').hidden = !terminal.has(order.status);
  show('status', focus);
}
function clearOrder() {
  state = { token: state.token };
  saveSession();
  announce('');
  show('choose');
}
const errors = {
  AUTH: 'Open the current rehearsal link again. The local session ended.',
  STOCK: 'Not enough sample units are available. Try a smaller quantity.',
  QUOTE: 'That quote has expired. Get a new sample quote to continue.',
  RETRY: 'The result could not be confirmed. Retry the same action. It will not create a second sample order.',
};
async function act(action) {
  if (pending) return;
  setPending(true);
  announce('');
  try { await action(); }
  catch (error) {
    if (error.message === 'REHEARSAL_TOKEN_REQUIRED') { show('unavailable'); announce(errors.AUTH); }
    else if (error.message === 'FIXTURE_OUT_OF_STOCK') announce(errors.STOCK);
    else if (error.message === 'QUOTE_EXPIRED') { clearOrder(); announce(errors.QUOTE); }
    else announce(errors.RETRY);
  } finally { setPending(false); }
}

el('quote-form').addEventListener('submit', event => {
  event.preventDefault();
  void act(async () => {
    const quantity = Number(el('quantity').value);
    const { quote } = await request('/quotes', { body: { sku: 'FORGE-01', finish: 'fixture-matte', quantity } });
    state.quote = quote;
    state.key = crypto.randomUUID();
    saveSession();
    renderQuote(quote);
  });
});
el('edit').addEventListener('click', () => { if (!pending && !state.confirmationPending) clearOrder(); });
el('confirm').addEventListener('click', () => void act(async () => {
  // Persist uncertainty before sending. After a lost response, only replay the
  // same quote/key until we know whether the order was recorded.
  state.confirmationPending = true;
  saveSession();
  el('edit').hidden = true;
  let order;
  try {
    ({ order } = await request('/orders', { body: { quoteId: state.quote.id }, key: state.key }));
  } catch (error) {
    if (error.message === 'FIXTURE_OUT_OF_STOCK') {
      state.confirmationPending = false;
      saveSession();
      el('edit').hidden = false;
    }
    throw error;
  }
  state = { token: state.token, order };
  saveSession();
  renderOrder(order);
  announce('Sample order recorded. No money was collected.');
}));
async function refresh() {
  const { order } = await request('/orders/' + state.order.id);
  const previous = state.order.status;
  state.order = order;
  saveSession();
  renderOrder(order);
  announce(previous === order.status ? 'Sample order status is unchanged.' : stateLabels[order.status]);
}
el('refresh').addEventListener('click', () => void act(refresh));
el('cancel').addEventListener('click', () => void act(async () => {
  try {
    const { order } = await request('/orders/' + state.order.id + '/cancel', { body: {} });
    state.order = order; saveSession(); renderOrder(order);
    el('status-title').focus();
    announce(stateLabels[order.status]);
  } catch (error) {
    if (error.message !== 'CANCELLATION_UNAVAILABLE') throw error;
    await refresh();
    el('status-title').focus();
    announce('This order is no longer awaiting simulated payment and cannot be cancelled here.');
  }
}));
el('new').addEventListener('click', () => { if (!pending) clearOrder(); });
function openSession() {
  const fragment = location.hash.slice(1);
  if (fragment) {
    history.replaceState(null, '', location.pathname);
    if (pending) return;
    if (tokenPattern.test(fragment) && state.token !== fragment) {
      state = { token: fragment };
      saveSession();
    }
  }
  if (!state.token) show('unavailable', false);
  else if (state.order) {
    renderOrder(state.order, false);
    void act(refresh);
  } else if (state.quote && state.key) renderQuote(state.quote, false);
  else show('choose', false);
}
window.addEventListener('hashchange', openSession);
openSession();
