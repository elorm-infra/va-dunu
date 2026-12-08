import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());
const { initialPreparedDelivery, applyPreparedDelivery: advance } =
  await vite.ssrLoadModule('/qualification/shared-table/preparedDishDelivery.ts');
const identity = {
  orderId: 'fixture-order', preparedRequestId: 'fixture-request',
  cookId: 'fixture-cook', courierId: 'fixture-courier', receiverId: 'fixture-receiver', operatorId: 'fixture-operator',
};
const fresh = () => initialPreparedDelivery(identity);
const label = { id: 'fixture-label', orderId: identity.orderId, preparedRequestId: identity.preparedRequestId };
const command = (type, actorId, ref, at, extra = {}) =>
  ({ type, actorId, evidenceId: 'fixture-' + ref, at, ...extra });
const pack = command('pack', identity.cookId, 'pack', 1, { label });
const pickup = command('pickup', identity.courierId, 'pickup', 2, { labelId: label.id });
const handoff = command('offer-receipt', identity.courierId, 'handoff', 3, { labelId: label.id, receiverId: identity.receiverId });
const receipt = command('acknowledge-receipt', identity.receiverId, 'receipt', 4, { labelId: label.id, handoffEvidenceId: handoff.evidenceId });
const packed = () => advance(fresh(), pack);
const enRoute = () => advance(packed(), pickup);
const offered = () => advance(enRoute(), handoff);

test('named cook, courier and independent receiver record distinct evidence', () => {
  assert.deepEqual([packed().status, packed().custody], ['packed', 'cook']);
  assert.deepEqual([enRoute().status, enRoute().custody], ['with-courier', 'courier']);
  const pending = offered();
  assert.deepEqual([pending.status, pending.custody], ['awaiting-receipt', 'courier']);
  assert.equal(pending.receiptEvidenceId, undefined);
  const delivered = advance(pending, receipt);
  assert.deepEqual([delivered.status, delivered.custody], ['received', 'receiver']);
  assert.equal(delivered.receiptEvidenceId, receipt.evidenceId);
  assert.deepEqual(delivered.events.map(event => event.evidenceId),
    [pack.evidenceId, pickup.evidenceId, handoff.evidenceId, receipt.evidenceId]);
  assert.equal(advance(delivered, receipt), delivered);
  assert.equal(advance(delivered, pickup), delivered);
  assert.throws(() => advance(delivered, { ...receipt, evidenceId: 'fixture-fresh-receipt' }), { code: 'TRANSITION' });
  assert.equal(pending.custody, 'courier');
});

test('proof is bound to the assigned actors, order, request, package and handoff', () => {
  assert.throws(() => initialPreparedDelivery({ ...identity, receiverId: identity.courierId }), { code: 'INVALID' });
  assert.throws(() => initialPreparedDelivery({ ...identity, orderId: 'real-order' }), { code: 'INVALID' });
  assert.throws(() => advance(fresh(), { ...pack, actorId: 'fixture-outsider' }), { code: 'FORBIDDEN' });
  assert.throws(() => advance(fresh(), { ...pack, actorId: identity.courierId }), { code: 'FORBIDDEN' });
  assert.throws(() => advance(fresh(), { ...pack, label: null }), { code: 'INVALID' });
  for (const field of ['orderId', 'preparedRequestId']) {
    assert.throws(() => advance(fresh(), { ...pack, label: { ...label, [field]: 'fixture-unrelated' } }), { code: 'STALE' });
  }
  assert.throws(() => advance(fresh(), pickup), { code: 'TRANSITION' });
  assert.throws(() => advance(packed(), { ...pickup, labelId: 'fixture-wrong-label' }), { code: 'STALE' });
  assert.throws(() => advance(packed(), { ...pickup, actorId: identity.receiverId }), { code: 'FORBIDDEN' });
  assert.throws(() => advance(enRoute(), { ...handoff, receiverId: identity.operatorId }), { code: 'FORBIDDEN' });
  assert.throws(() => advance(enRoute(), receipt), { code: 'STALE' });
  assert.throws(() => advance(offered(), { ...receipt, actorId: identity.courierId }), { code: 'FORBIDDEN' });
  assert.throws(() => advance(offered(), { ...receipt, handoffEvidenceId: 'fixture-unrelated' }), { code: 'STALE' });
});

test('exception retains custody, blocks advancement, and receipt from the old offer cannot be replayed', () => {
  const absent = command('report-exception', identity.courierId, 'absent', 4, { reason: 'no-receiver' });
  const held = advance(offered(), absent);
  assert.equal(advance(held, absent), held);
  assert.equal(held.exception.ownerId, identity.operatorId);
  assert.equal(held.exception.custody, 'courier');
  assert.equal(held.custody, 'courier');
  assert.throws(() => advance(held, receipt), { code: 'TRANSITION' });
  const resolve = command('resolve-exception', identity.operatorId, 'resolution', 5,
    { exceptionEvidenceId: absent.evidenceId, resolution: 'retry' });
  assert.throws(() => advance(held, { ...resolve, actorId: identity.courierId }), { code: 'FORBIDDEN' });
  assert.throws(() => advance(held, { ...resolve, resolution: 'cancel' }), { code: 'TRANSITION' });
  const retry = advance(held, resolve);
  assert.equal(retry.status, 'with-courier');
  assert.equal(retry.handoffEvidenceId, undefined);
  const newHandoff = { ...handoff, evidenceId: 'fixture-retry-handoff', at: 6 };
  const current = advance(retry, newHandoff);
  assert.throws(() => advance(current, { ...receipt, at: 7 }), { code: 'STALE' });
  assert.equal(advance(current, { ...receipt, at: 7, handoffEvidenceId: newHandoff.evidenceId }).status, 'received');
  assert.equal(held.status, 'awaiting-receipt');
});

test('missing label can be resolved by operator cancellation before pickup without faking delivery', () => {
  const fault = command('report-exception', identity.cookId, 'missing', 1, { reason: 'missing-label' });
  const held = advance(fresh(), fault);
  assert.equal(held.status, 'awaiting-pack');
  assert.equal(held.custody, null);
  assert.throws(() => advance(held, pack), { code: 'TRANSITION' });
  const cancel = command('resolve-exception', identity.operatorId, 'close', 2,
    { exceptionEvidenceId: fault.evidenceId, resolution: 'cancel' });
  const canceled = advance(held, cancel);
  assert.equal(canceled.status, 'canceled');
  assert.equal(canceled.receiptEvidenceId, undefined);
  assert.equal(canceled.events.length, 2);
  assert.equal(advance(canceled, cancel), canceled);
});

test('conflicting evidence IDs, reversed time, invalid exceptions, and unrelated actors fail closed', () => {
  const state = enRoute();
  assert.throws(() => advance(state, { ...pickup, at: 3 }), { code: 'STALE' });
  assert.throws(() => advance(state, { ...handoff, at: 1 }), { code: 'STALE' });
  assert.throws(() => advance(state, command('report-exception', identity.cookId, 'unexpected', 3, { reason: 'connection-lost' })),
    { code: 'FORBIDDEN' });
  assert.throws(() => advance(state, command('report-exception', identity.courierId, 'bogus', 3, { reason: 'magic' })),
    { code: 'INVALID' });
  assert.equal(state.events.length, 2);
});

test('captures the accepted label facts without retaining mutable caller input', () => {
  const incoming = { ...label };
  const state = advance(fresh(), { ...pack, label: incoming });
  incoming.id = 'fixture-altered-label';
  assert.equal(state.label.id, label.id);
  assert.equal(advance(state, pickup).custody, 'courier');
});

test('failed delivery closes only after the courier offers return and the original cook independently receives it', () => {
  const fault = command('report-exception', identity.courierId, 'absent-return', 4, { reason: 'no-receiver' });
  const sendBack = command('offer-return', identity.courierId, 'return', 5, { labelId: label.id, cookId: identity.cookId });
  const confirmBack = command('acknowledge-return', identity.cookId, 'return-receipt', 6,
    { labelId: label.id, returnEvidenceId: sendBack.evidenceId });
  const close = command('resolve-exception', identity.operatorId, 'closed-return', 7,
    { exceptionEvidenceId: fault.evidenceId, resolution: 'cancel' });

  assert.throws(() => advance(offered(), sendBack), { code: 'TRANSITION' });
  const held = advance(offered(), fault);
  assert.throws(() => advance(held, close), { code: 'TRANSITION' });
  assert.throws(() => advance(held, { ...sendBack, labelId: 'fixture-other-package' }), { code: 'STALE' });
  assert.throws(() => advance(held, { ...sendBack, cookId: identity.receiverId }), { code: 'FORBIDDEN' });
  const returning = advance(held, sendBack);
  assert.equal(advance(returning, sendBack), returning);
  assert.equal(returning.status, 'awaiting-return');
  assert.equal(returning.custody, 'courier');
  assert.equal(returning.handoffEvidenceId, undefined);
  assert.throws(() => advance(returning, { ...receipt, at: 6 }), { code: 'TRANSITION' });
  assert.throws(() => advance(returning, close), { code: 'TRANSITION' });
  assert.throws(() => advance(returning, { ...close, resolution: 'retry' }), { code: 'TRANSITION' });
  assert.throws(() => advance(returning, { ...confirmBack, actorId: identity.courierId }), { code: 'FORBIDDEN' });
  assert.throws(() => advance(returning, { ...confirmBack, returnEvidenceId: 'fixture-unrelated' }), { code: 'STALE' });
  const returned = advance(returning, confirmBack);
  assert.equal(advance(returned, confirmBack), returned);
  assert.equal(returned.status, 'returned');
  assert.equal(returned.custody, 'cook');
  assert.equal(returned.exception.custody, 'cook');
  assert.equal(returned.returnReceiptEvidenceId, confirmBack.evidenceId);
  assert.throws(() => advance(returned, { ...close, resolution: 'retry' }), { code: 'TRANSITION' });
  const canceled = advance(returned, close);
  assert.equal(canceled.status, 'canceled');
  assert.equal(canceled.custody, 'cook');
  assert.equal(canceled.receiptEvidenceId, undefined);
  assert.equal(canceled.returnReceiptEvidenceId, confirmBack.evidenceId);
  assert.equal(canceled.events.length, 7);
});
