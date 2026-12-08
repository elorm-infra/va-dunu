/** Loopback fixture only. No carrier calls, actual custody, or food-safety approval. */
import { HostingRuleError } from '../../packages/core/src/hosting/request.ts';

export type PreparedDeliveryIdentity = Readonly<{
  orderId: string;
  preparedRequestId: string;
  cookId: string;
  courierId: string;
  receiverId: string;
  operatorId: string;
}>;
type Label = Readonly<{ id: string; orderId: string; preparedRequestId: string }>;
type Base = { actorId: string; evidenceId: string; at: number };
export type PreparedDeliveryExceptionReason =
  | 'late-prep' | 'missing-label' | 'wrong-package' | 'no-receiver' | 'refused-package' | 'connection-lost';
export type PreparedDeliveryAction = Readonly<Base & (
  | { type: 'pack'; label: Label }
  | { type: 'pickup'; labelId: string }
  | { type: 'offer-receipt'; labelId: string; receiverId: string }
  | { type: 'acknowledge-receipt'; labelId: string; handoffEvidenceId: string }
  | { type: 'offer-return'; labelId: string; cookId: string }
  | { type: 'acknowledge-return'; labelId: string; returnEvidenceId: string }
  | { type: 'report-exception'; reason: PreparedDeliveryExceptionReason }
  | { type: 'resolve-exception'; exceptionEvidenceId: string; resolution: 'retry' | 'cancel' }
)>;
type Event = Readonly<{ evidenceId: string; fingerprint: string; actorId: string; at: number; type: PreparedDeliveryAction['type'] }>;
export type PreparedDelivery = Readonly<{
  identity: PreparedDeliveryIdentity;
  status: 'awaiting-pack' | 'packed' | 'with-courier' | 'awaiting-receipt' | 'received' | 'awaiting-return' | 'returned' | 'canceled';
  custody: null | 'cook' | 'courier' | 'receiver';
  label?: Label;
  handoffEvidenceId?: string;
  receiptEvidenceId?: string;
  returnEvidenceId?: string;
  returnReceiptEvidenceId?: string;
  exception?: Readonly<{ evidenceId: string; reason: PreparedDeliveryExceptionReason; ownerId: string; custody: PreparedDelivery['custody'] }>;
  events: readonly Event[];
}>;
const reasons = new Set<PreparedDeliveryExceptionReason>([
  'late-prep', 'missing-label', 'wrong-package', 'no-receiver', 'refused-package', 'connection-lost',
]);
const fixtureId = (value: unknown): value is string =>
  typeof value === 'string' && /^fixture-[a-z0-9-]{1,80}$/.test(value);
function rule(condition: unknown, code: HostingRuleError['code'], message: string): asserts condition {
  if (!condition) throw new HostingRuleError(code, message);
}

export function initialPreparedDelivery(identity: PreparedDeliveryIdentity): PreparedDelivery {
  const { orderId, preparedRequestId, cookId, courierId, receiverId, operatorId } = identity;
  const actors = [cookId, courierId, receiverId, operatorId];
  rule([orderId, preparedRequestId, ...actors].every(fixtureId), 'INVALID', 'Use synthetic fixture identifiers.');
  rule(new Set(actors).size === 4, 'INVALID', 'Each delivery role needs a distinct identity.');
  return {
    identity: { orderId, preparedRequestId, cookId, courierId, receiverId, operatorId },
    status: 'awaiting-pack', custody: null, events: [],
  };
}

function payload(action: PreparedDeliveryAction): unknown[] {
  switch (action.type) {
    case 'pack': {
      const label = action.label;
      rule(label && [label.id, label.orderId, label.preparedRequestId].every(fixtureId), 'INVALID', 'Use a valid fixture package label.');
      return [label.id, label.orderId, label.preparedRequestId];
    }
    case 'pickup':
      rule(fixtureId(action.labelId), 'INVALID', 'A valid package label is required.');
      return [action.labelId];
    case 'offer-receipt':
      rule(fixtureId(action.labelId) && fixtureId(action.receiverId), 'INVALID', 'A package label and receiver are required.');
      return [action.labelId, action.receiverId];
    case 'acknowledge-receipt':
      rule(fixtureId(action.labelId) && fixtureId(action.handoffEvidenceId), 'INVALID', 'A package label and handoff reference are required.');
      return [action.labelId, action.handoffEvidenceId];
    case 'offer-return':
      rule(fixtureId(action.labelId) && fixtureId(action.cookId), 'INVALID', 'A package label and cook are required.');
      return [action.labelId, action.cookId];
    case 'acknowledge-return':
      rule(fixtureId(action.labelId) && fixtureId(action.returnEvidenceId), 'INVALID', 'A package label and return reference are required.');
      return [action.labelId, action.returnEvidenceId];
    case 'report-exception':
      rule(reasons.has(action.reason), 'INVALID', 'Unknown delivery exception.');
      return [action.reason];
    case 'resolve-exception':
      rule(fixtureId(action.exceptionEvidenceId) && (action.resolution === 'retry' || action.resolution === 'cancel'),
        'INVALID', 'An exception reference and valid resolution are required.');
      return [action.exceptionEvidenceId, action.resolution];
    default: throw new HostingRuleError('INVALID', 'Unknown delivery action.');
  }
}

export function applyPreparedDelivery(state: PreparedDelivery, action: PreparedDeliveryAction): PreparedDelivery {
  rule(fixtureId(action.actorId) && fixtureId(action.evidenceId) && Number.isSafeInteger(action.at) && action.at >= 0,
    'INVALID', 'Use a valid actor, evidence ID and timestamp.');
  const { identity } = state;
  rule([identity.cookId, identity.courierId, identity.receiverId, identity.operatorId].includes(action.actorId),
    'FORBIDDEN', 'This actor is not assigned to this delivery.');
  const fingerprint = JSON.stringify([action.type, action.actorId, action.at, ...payload(action)]);
  const previous = state.events.find(event => event.evidenceId === action.evidenceId);
  if (previous) {
    rule(previous.fingerprint === fingerprint, 'STALE', 'This evidence ID was already recorded with different facts.');
    return state;
  }
  rule(state.status !== 'received' && state.status !== 'canceled', 'TRANSITION', 'This delivery has closed.');
  rule(action.at >= (state.events.at(-1)?.at ?? 0), 'STALE', 'Delivery evidence cannot reverse the timeline.');
  rule(!state.exception || action.type === 'resolve-exception' || action.type === 'offer-return' || action.type === 'acknowledge-return',
    'TRANSITION', 'Resolve the open exception before continuing.');
  const evidenceId = action.evidenceId;
  const event = { evidenceId, fingerprint, actorId: action.actorId, at: action.at, type: action.type };
  const next = (updates: Partial<PreparedDelivery>): PreparedDelivery =>
    ({ ...state, ...updates, events: [...state.events, event] });
  const requireLabel = (id: string) =>
    rule(state.label?.id === id, 'STALE', 'Package does not match this order.');
  switch (action.type) {
    case 'pack': {
      rule(action.actorId === identity.cookId, 'FORBIDDEN', 'Only the assigned cook can pack.');
      rule(state.status === 'awaiting-pack', 'TRANSITION', 'Package already packed or transferred.');
      const { id, orderId, preparedRequestId } = action.label;
      rule(orderId === identity.orderId && preparedRequestId === identity.preparedRequestId,
        'STALE', 'Package label belongs to another order or request.');
      return next({ status: 'packed', custody: 'cook', label: { id, orderId, preparedRequestId } });
    }
    case 'pickup':
      rule(action.actorId === identity.courierId, 'FORBIDDEN', 'Only the assigned courier can record pickup.');
      rule(state.status === 'packed', 'TRANSITION', 'Pickup requires a packed and labeled order.');
      requireLabel(action.labelId);
      return next({ status: 'with-courier', custody: 'courier' });
    case 'offer-receipt':
      rule(action.actorId === identity.courierId && action.receiverId === identity.receiverId,
        'FORBIDDEN', 'Only the assigned courier and named receiver may make this handoff.');
      rule(state.status === 'with-courier', 'TRANSITION', 'Receipt review requires courier custody.');
      requireLabel(action.labelId);
      // The courier's report does not prove the package changed hands.
      return next({ status: 'awaiting-receipt', handoffEvidenceId: evidenceId });
    case 'acknowledge-receipt':
      rule(action.actorId === identity.receiverId, 'FORBIDDEN', 'Only the named receiver may acknowledge receipt.');
      rule(state.status === 'awaiting-receipt' && state.handoffEvidenceId === action.handoffEvidenceId,
        'STALE', 'Acknowledge the current handoff, not a prior offer.');
      requireLabel(action.labelId);
      return next({ status: 'received', custody: 'receiver', receiptEvidenceId: evidenceId });
    case 'offer-return':
      rule(action.actorId === identity.courierId && action.cookId === identity.cookId,
        'FORBIDDEN', 'Only the assigned courier may offer return to the original cook.');
      rule(state.exception && state.custody === 'courier'
        && (state.status === 'with-courier' || state.status === 'awaiting-receipt'),
      'TRANSITION', 'Return requires a held package in courier custody.');
      requireLabel(action.labelId);
      return next({ status: 'awaiting-return', handoffEvidenceId: undefined, returnEvidenceId: evidenceId });
    case 'acknowledge-return':
      rule(action.actorId === identity.cookId, 'FORBIDDEN', 'Only the original cook may acknowledge the return.');
      rule(state.exception && state.status === 'awaiting-return' && state.returnEvidenceId === action.returnEvidenceId,
        'STALE', 'Acknowledge the current return offer.');
      requireLabel(action.labelId);
      return next({
        status: 'returned', custody: 'cook', returnReceiptEvidenceId: evidenceId,
        exception: { ...state.exception, custody: 'cook' },
      });
    case 'report-exception': {
      const assignedCustodian = state.custody === 'courier' ? identity.courierId : identity.cookId;
      const receiverReporting = state.status === 'awaiting-receipt'
        && action.actorId === identity.receiverId && action.reason === 'refused-package';
      rule(action.actorId === identity.operatorId || action.actorId === assignedCustodian || receiverReporting,
        'FORBIDDEN', 'Only the custodian or operator can report this exception.');
      rule(!['no-receiver', 'refused-package'].includes(action.reason) || state.custody === 'courier',
        'TRANSITION', 'A receiver exception requires courier custody.');
      return next({ exception: { evidenceId, reason: action.reason, ownerId: identity.operatorId, custody: state.custody } });
    }
    case 'resolve-exception':
      rule(action.actorId === identity.operatorId, 'FORBIDDEN', 'Only the assigned operator can resolve an exception.');
      rule(state.exception?.evidenceId === action.exceptionEvidenceId, 'STALE', 'Exception is no longer current.');
      if (action.resolution === 'cancel') {
        rule(state.custody !== 'courier', 'TRANSITION', 'Cannot close until courier custody has been resolved.');
        return next({ status: 'canceled', exception: undefined });
      }
      rule(state.status !== 'awaiting-return' && state.status !== 'returned',
        'TRANSITION', 'A return in progress or received cannot be redirected to the host.');
      return state.status === 'awaiting-receipt'
        ? next({ status: 'with-courier', exception: undefined, handoffEvidenceId: undefined })
        : next({ exception: undefined });
  }
}
