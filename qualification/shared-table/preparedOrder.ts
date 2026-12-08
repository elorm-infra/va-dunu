/** A qualification-only checkout and custody workflow. Never imported by the app or a provider endpoint. */
import { applyGuestCommand, createSharedTable } from '../../packages/core/src/gathering/sharedTable.ts';
import { createHostingRequest, transitionHostingRequest } from '../../packages/core/src/hosting/request.ts';
import { bindPreparedRequest, confirmPreparedDish } from './preparedDishFixture.ts';
import { applyPreparedPayment, initialPreparedPayment } from './preparedDishPayment.ts';
import { applyPreparedDelivery, initialPreparedDelivery } from './preparedDishDelivery.ts';

const fixture = {
  tableId: 'fixture-sunday', slotId: 'fixture-kelewele', member: 'fixture-contributor',
  preparedRequestId: 'fixture-prepared-1', orderId: 'fixture-paid-1',
  cookId: 'fixture-cook', courierId: 'fixture-courier', receiverId: 'fixture-host', operatorId: 'fixture-operator',
};
const host = { role: 'host', id: fixture.receiverId } as const;
const kitchen = { role: 'cook', id: 'fixture-kitchen' } as const;
const label = { id: 'fixture-label-1', orderId: fixture.orderId, preparedRequestId: fixture.preparedRequestId };
const fixtureNow = Date.UTC(2026, 11, 8, 12);
const currency = 'USD' as const;
type SettlementEvidence = Readonly<{
  orderId: string; attemptId: string; currency: 'USD';
  cookCents: number; courierCents: number; platformCents: number; taxCents: number;
}>;

export function startPreparedOrder() {
  const menu = applyGuestCommand(createSharedTable('Sunday supper', [
    { id: 'fixture-jollof', dish: 'Party Jollof', recipeRef: 'VD-009', portions: 12, bringBy: '18:30', hostOwned: true },
    { id: fixture.slotId, dish: 'Kelewele', recipeRef: 'VD-029', portions: 6, bringBy: '18:10', hostOwned: false },
  ]), fixture.member, { kind: 'claim', slotId: fixture.slotId, revision: 1, method: 'request-prepared' }).table;
  const request = createHostingRequest({ id: 'fixture-quote', hostId: host.id, cookId: kitchen.id,
    city: 'Fixture City', guests: 12, eventDate: '2027-01-10', service: 'dropoff' }, host);
  const submitted = transitionHostingRequest(request, host, { type: 'submit' }, 0, fixtureNow);
  const quoted = transitionHostingRequest(submitted, kitchen, { type: 'quote', quote: {
    subtotalCents: 3500, feesCents: 500, taxCents: 0, currency, inclusions: 'Kelewele for six; delivery included in the total.',
    cancellationTerms: 'Rehearsal: cancellation before pickup allows a full test refund.',
    expiresAt: fixtureNow + 60 * 60_000,
  } }, 1, fixtureNow);
  const quote = quoted.quotes[0]!;
  return { revision: 0, menu, request: quoted, binding: bindPreparedRequest(menu, fixture),
    payment: initialPreparedPayment(quote.subtotalCents + quote.feesCents + quote.taxCents, currency),
    delivery: initialPreparedDelivery(fixture), attempt: 0, lastCapture: 0, settlement: null as SettlementEvidence | null };
}
export type PreparedOrder = ReturnType<typeof startPreparedOrder>;
export const actors = {
  host: fixture.receiverId, cook: fixture.cookId, courier: fixture.courierId,
  operator: fixture.operatorId, provider: 'fixture-provider',
} as const;
export type OrderRole = keyof typeof actors;
const commandRole = {
  'accept-quote': 'host', 'authorize-pay': 'host', 'confirm-charge': 'provider',
  'decline-charge': 'provider', 'repeat-charge': 'provider', 'confirm-refund': 'provider', 'confirm-settlement': 'provider',
  'pack': 'cook', 'pickup': 'courier', 'offer-receipt': 'courier', 'acknowledge': 'host',
  'offer-return': 'courier', 'acknowledge-return': 'cook', 'close-returned-order': 'operator',
  'receiver-absent': 'courier', 'retry-handoff': 'operator', 'cancel-before-pickup': 'operator',
} as const;
type Command = keyof typeof commandRole;

function ensure(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
/** One sandbox payout split: all dish proceeds to cook, all delivery fees to courier, zero platform take. */
export function reconcilePreparedSettlement(order: PreparedOrder, proof: SettlementEvidence) {
  const quote = order.request.quotes[0]!;
  ensure(order.payment.status === 'paid' && order.delivery.status === 'received', 'Only a paid and received order can settle.');
  ensure(proof.orderId === order.delivery.identity.orderId && proof.attemptId === order.payment.attemptId
    && proof.currency === order.payment.currency, 'Settlement belongs to another order or attempt.');
  ensure(proof.cookCents === quote.subtotalCents && proof.courierCents === quote.feesCents
    && proof.taxCents === quote.taxCents && proof.platformCents === 0
    && proof.cookCents + proof.courierCents + proof.taxCents + proof.platformCents === order.payment.netCents,
  'Payout evidence does not reconcile with the accepted quote.');
  const { orderId, attemptId, currency, cookCents, courierCents, platformCents, taxCents } = proof;
  return { orderId, attemptId, currency, cookCents, courierCents, platformCents, taxCents };
}

export function advancePreparedOrder(order: PreparedOrder, role: OrderRole, command: string, expectedRevision: number): PreparedOrder {
  ensure(Object.hasOwn(commandRole, command) && commandRole[command as Command] === role, 'That role cannot take this action.');
  ensure(order.revision === expectedRevision, 'The order changed. Review its current status and try again.');
  const revision = order.revision + 1;
  const now = fixtureNow + revision * 1_000;
  const quote = order.request.quotes[0]!;
  const totalCents = quote.subtotalCents + quote.feesCents + quote.taxCents;
  const attemptId = (attempt: number) => `fixture-attempt-${attempt}`;
  const providerEvent = (type: 'capture' | 'decline' | 'refund' | 'settle', attempt: number) =>
    ({ type, eventId: `fixture-${type}-${attempt}`, attemptId: attemptId(attempt), totalCents, currency });
  const current = () => confirmPreparedDish({ requestId: order.request.id, quoteRevision: quote.revision,
    binding: order.binding }, order.menu, fixture, order.request, { role: 'host', subject: host.id }, 'fixture-order-proof', now);
  const deliveryEvent = { evidenceId: `fixture-delivery-${revision}`, actorId: actors[role], at: now };
  const paid = () => ensure(order.payment.status === 'paid', 'A confirmed test payment is required before food moves.');
  const mayFulfill = () => {
    paid();
    ensure(order.delivery.status !== 'canceled', 'The canceled order cannot enter fulfillment.');
  };
  const next = { ...order, revision };
  switch (command as Command) {
    case 'accept-quote':
      next.request = transitionHostingRequest(order.request, host, { type: 'accept', quoteRevision: quote.revision }, order.request.version, now);
      break;
    case 'authorize-pay':
      current();
      ensure(order.delivery.status !== 'canceled', 'This order was canceled.');
      next.attempt++;
      next.payment = applyPreparedPayment(order.payment, { type: 'authorize', attemptId: attemptId(next.attempt), totalCents, currency });
      break;
    case 'confirm-charge':
      next.payment = applyPreparedPayment(order.payment, providerEvent('capture', order.attempt));
      next.lastCapture = order.attempt;
      break;
    case 'repeat-charge':
      ensure(order.lastCapture > 0, 'There is no confirmed charge to replay.');
      next.payment = applyPreparedPayment(order.payment, providerEvent('capture', order.lastCapture));
      ensure(next.payment === order.payment, 'Replay must not write a second charge.');
      return order;
    case 'decline-charge':
      next.payment = applyPreparedPayment(order.payment, providerEvent('decline', order.attempt));
      break;
    case 'confirm-refund':
      ensure(order.delivery.status === 'canceled', 'Cancel the uncollected delivery before recording a refund.');
      next.payment = applyPreparedPayment(order.payment, providerEvent('refund', order.attempt));
      if (next.payment === order.payment) return order;
      break;
    case 'confirm-settlement':
      ensure(order.delivery.status === 'received', 'Settle only after the named receiver acknowledges delivery.');
      next.settlement = reconcilePreparedSettlement(order, {
        orderId: fixture.orderId, attemptId: attemptId(order.attempt), currency,
        cookCents: quote.subtotalCents, courierCents: quote.feesCents, platformCents: 0, taxCents: quote.taxCents,
      });
      next.payment = applyPreparedPayment(order.payment, providerEvent('settle', order.attempt));
      break;
    case 'pack':
      mayFulfill();
      next.delivery = applyPreparedDelivery(order.delivery, { ...deliveryEvent, type: 'pack', label });
      break;
    case 'pickup':
      mayFulfill();
      next.delivery = applyPreparedDelivery(order.delivery, { ...deliveryEvent, type: 'pickup', labelId: label.id });
      break;
    case 'offer-receipt':
      paid();
      next.delivery = applyPreparedDelivery(order.delivery, { ...deliveryEvent, type: 'offer-receipt', labelId: label.id, receiverId: host.id });
      break;
    case 'acknowledge': {
      paid();
      const handoff = order.delivery.events.findLast(event => event.type === 'offer-receipt');
      ensure(handoff, 'Wait for the named courier to record the handoff.');
      next.delivery = applyPreparedDelivery(order.delivery, { ...deliveryEvent, type: 'acknowledge-receipt', labelId: label.id, handoffEvidenceId: handoff.evidenceId });
      break;
    }
    case 'receiver-absent':
      paid();
      next.delivery = applyPreparedDelivery(order.delivery, { ...deliveryEvent, type: 'report-exception', reason: 'no-receiver' });
      break;
    case 'retry-handoff':
      paid();
      ensure(order.delivery.exception, 'There is no open handoff exception.');
      next.delivery = applyPreparedDelivery(order.delivery, { ...deliveryEvent, type: 'resolve-exception',
        exceptionEvidenceId: order.delivery.exception.evidenceId, resolution: 'retry' });
      break;
    case 'offer-return':
      paid();
      next.delivery = applyPreparedDelivery(order.delivery, { ...deliveryEvent, type: 'offer-return', labelId: label.id, cookId: fixture.cookId });
      break;
    case 'acknowledge-return':
      paid();
      ensure(order.delivery.returnEvidenceId, 'Wait for the courier to submit this return.');
      next.delivery = applyPreparedDelivery(order.delivery, { ...deliveryEvent, type: 'acknowledge-return', labelId: label.id, returnEvidenceId: order.delivery.returnEvidenceId });
      break;
    case 'close-returned-order':
      paid();
      ensure(order.delivery.status === 'returned' && order.delivery.exception, 'An acknowledged return is required.');
      next.delivery = applyPreparedDelivery(order.delivery, { ...deliveryEvent, type: 'resolve-exception',
        exceptionEvidenceId: order.delivery.exception.evidenceId, resolution: 'cancel' });
      break;
    case 'cancel-before-pickup': {
      ensure(order.payment.status === 'paid' || order.payment.status === 'payment-pending',
        'No active payment attempt or confirmed charge to cancel.');
      // Cancel the delivery immediately. Do not invent a provider outcome:
      // a late capture stays financial evidence to refund, never permission to fulfill.
      ensure(order.delivery.status === 'awaiting-pack' || order.delivery.status === 'packed', 'The food has left the kitchen; a return must be resolved first.');
      const hold = applyPreparedDelivery(order.delivery, { ...deliveryEvent, type: 'report-exception', reason: 'late-prep' });
      next.delivery = applyPreparedDelivery(hold, { ...deliveryEvent, evidenceId: `fixture-cancel-${revision}`,
        type: 'resolve-exception', exceptionEvidenceId: deliveryEvent.evidenceId, resolution: 'cancel' });
      break;
    }
  }
  return next;
}
