/** Synthetic, direct cook-to-host dropoff. Not a public API, order, or payment. */
import { guestMenu, type SharedTable } from '../../packages/core/src/gathering/sharedTable.ts';
import { HostingRuleError, type HostingRequest } from '../../packages/core/src/hosting/request.ts';
import {
  advanceSyntheticService, confirmSyntheticService, type QualifiedService, type ServiceActor,
} from '../../packages/core/src/hosting/service-lifecycle.ts';

type RequestScope = Readonly<{
  tableId: string;
  slotId: string;
  member: string;
  // The fixture caller must derive this identifier from its current
  // commitment, not from guest input. Releasing it retires the identifier.
  preparedRequestId: string;
}>;
type DishBinding = RequestScope & Readonly<{
  dishRevision: number;
  dish: string;
  portions: number;
  bringBy: string;
}>;
type Offer = Readonly<{ requestId: string; quoteRevision: number; binding: DishBinding }>;
type State = Readonly<{
  offer: Offer;
  service: QualifiedService;
  handoff?: Readonly<{ cook: string; receiver: string; packageLabel: string; evidence: string }>;
}>;
type Action =
  | { type: 'prepare'; evidence: string }
  | { type: 'offer-handoff'; evidence: string; packageLabel: { id: string; preparedRequestId: string } | null; verifiedPresentReceiver: string | null }
  | { type: 'confirm-received'; evidence: string; handoffEvidence: string };

function requireRule(condition: unknown, code: HostingRuleError['code'], message: string): asserts condition {
  if (!condition) throw new HostingRuleError(code, message);
}

export function bindPreparedRequest(table: SharedTable, scope: RequestScope): DishBinding {
  requireRule([scope.tableId, scope.slotId, scope.member, scope.preparedRequestId].every(
    key => /^fixture-[a-z0-9-]{1,56}$/.test(key)), 'INVALID', 'Use only synthetic fixture identifiers.');
  const slot = guestMenu(table, scope.member).slots.find(row => row.id === scope.slotId);
  requireRule(slot?.mine && slot.coverage === 'cook-not-confirmed', 'STALE', 'No matching current prepared-dish request.');
  return { ...scope, dishRevision: slot.revision, dish: slot.dish, portions: slot.portions, bringBy: slot.bringBy };
}

function requireCurrent(offer: Offer, table: SharedTable, currentScope: RequestScope) {
  const current = bindPreparedRequest(table, currentScope);
  const expected = offer.binding;
  requireRule(current.tableId === expected.tableId && current.slotId === expected.slotId && current.member === expected.member
    && current.preparedRequestId === expected.preparedRequestId && current.dishRevision === expected.dishRevision
    && current.portions === expected.portions && current.bringBy === expected.bringBy && current.dish === expected.dish,
    'STALE', 'The request changed. Do not use the old quote or handoff.');
}

export function confirmPreparedDish(
  offer: Offer, table: SharedTable, currentScope: RequestScope, request: HostingRequest,
  actor: ServiceActor, evidence: string, now: number,
): State {
  requireCurrent(offer, table, currentScope);
  requireRule(offer.requestId === request.id && request.service === 'dropoff', 'STALE', 'Offer belongs to a different service.');
  return { offer, service: confirmSyntheticService(request, actor, offer.quoteRevision, evidence, now) };
}

export function progressPreparedDish(
  state: State, table: SharedTable, scope: RequestScope, actor: ServiceActor, activeCookBusiness: string | null,
  action: Action, expectedRevision: number, now: number,
): State {
  // Menus gate new work, not acknowledgment of custody that already changed.
  if (action.type !== 'confirm-received') requireCurrent(state.offer, table, scope);
  const advance = (type: 'prepare' | 'handoff' | 'complete') =>
    advanceSyntheticService(state.service, actor, activeCookBusiness,
      { type, evidenceReference: action.evidence }, expectedRevision, now);
  if (action.type === 'prepare') return { ...state, service: advance('prepare') };
  if (action.type === 'offer-handoff') {
    requireRule(actor.role === 'cook' && Boolean(actor.subject) && activeCookBusiness === state.service.cookBusinessId, 'FORBIDDEN', 'The assigned cook must hand off.');
    requireRule(action.packageLabel && /^fixture-label-[a-z0-9-]{1,56}$/.test(action.packageLabel.id), 'INVALID', 'Package label evidence is required.');
    requireRule(action.packageLabel.preparedRequestId === state.offer.binding.preparedRequestId, 'STALE', 'Label belongs to a different package.');
    requireRule(action.verifiedPresentReceiver === state.service.hostId, 'TRANSITION', 'Receiver unavailable. The cook retains custody.');
    return { ...state, service: advance('handoff'),
      handoff: { cook: actor.subject, receiver: action.verifiedPresentReceiver, packageLabel: action.packageLabel.id, evidence: action.evidence } };
  }
  requireRule(state.handoff?.receiver === actor.subject && actor.role === 'host', 'FORBIDDEN', 'Only the named receiver can acknowledge receipt.');
  requireRule(action.handoffEvidence === state.handoff.evidence && action.evidence !== state.handoff.evidence,
    'STALE', 'Receipt must reference this handoff and carry its own evidence.');
  return { ...state, service: advance('complete') };
}

export function preparedDishView(state: State) {
  return {
    dish: state.offer.binding.dish,
    portions: state.offer.binding.portions,
    bringBy: state.offer.binding.bringBy,
    revision: state.service.revision,
    status: state.service.status === 'completed' ? 'received' : state.service.status,
    custody: state.service.status === 'completed' ? 'receiver'
      : state.service.status === 'handed_off' ? 'awaiting-receiver-acknowledgment'
        : state.service.status === 'in_preparation' ? 'cook' : 'not-yet-recorded',
  };
}
