// Shared rules for the service lifecycle. Admission to a real paid booking is
// not provided here. The only entry point in this slice is an explicit fixture.
import { HostingRuleError, type HostingRequest } from './request.js';

export type ServiceMilestone = 'schedule_confirmed' | 'in_preparation' | 'handed_off' | 'completed' | 'cancelled';
export type ServiceActor = { role: 'host' | 'cook'; subject: string };
export type ServiceCommand = { type: 'prepare' | 'handoff' | 'complete' | 'cancel'; evidenceReference: string };
export interface QualifiedService {
  mode: 'synthetic';
  requestId: string;
  hostId: string;
  cookBusinessId: string;
  eventDate: string;
  service: HostingRequest['service'];
  guests: number;
  quoteRevision: number;
  status: ServiceMilestone;
  revision: number;
  history: ReadonlyArray<{ status: ServiceMilestone; actorRole: ServiceActor['role']; subject: string; occurredAt: number; evidenceReference: string }>;
}

function ensure(condition: unknown, code: HostingRuleError['code'], message: string): asserts condition {
  if (!condition) throw new HostingRuleError(code, message);
}
function event(status: ServiceMilestone, actor: ServiceActor, occurredAt: number, reference: string) {
  ensure(Number.isSafeInteger(occurredAt) && occurredAt >= 0, 'INVALID', 'Invalid trusted time.');
  ensure(/^fixture-[a-z0-9][a-z0-9-]{1,63}$/.test(reference), 'INVALID', 'Use a synthetic evidence reference, not personal details.');
  return { status, actorRole: actor.role, subject: actor.subject, occurredAt, evidenceReference: reference };
}

export function confirmSyntheticService(request: HostingRequest, actor: ServiceActor, quoteRevision: number, evidence: string, now: number): QualifiedService {
  ensure(actor.role === 'host' && actor.subject === request.hostId, 'FORBIDDEN', 'Only the owning host can confirm this fixture.');
  ensure(request.status === 'accepted' && Number.isSafeInteger(request.acceptedQuoteRevision), 'TRANSITION', 'No accepted quote.');
  const accepted = request.quotes.at(-1);
  ensure(accepted && accepted.revision === request.acceptedQuoteRevision && accepted.revision === quoteRevision, 'STALE', 'Accepted quote does not match.');
  ensure(accepted.expiresAt > now, 'EXPIRED', 'Accepted quote expired before fixture confirmation.');
  return {
    mode: 'synthetic', requestId: request.id, hostId: request.hostId, cookBusinessId: request.cookId,
    eventDate: request.eventDate, service: request.service, guests: request.guests,
    quoteRevision, status: 'schedule_confirmed', revision: 0, history: [event('schedule_confirmed', actor, now, evidence)],
  };
}

/**
 * The trusted caller supplies the cook's current membership for this exact
 * business. This module is not an authentication boundary by itself.
 */
export function advanceSyntheticService(state: QualifiedService, actor: ServiceActor, verifiedCookBusiness: string | null, command: ServiceCommand, expected: number, now: number): QualifiedService {
  ensure(state.mode === 'synthetic', 'FORBIDDEN', 'Synthetic qualification only.');
  ensure(Number.isSafeInteger(state.revision) && state.revision < Number.MAX_SAFE_INTEGER && state.revision === expected, 'STALE', 'Service status changed. Refresh and try again.');
  const host = actor.role === 'host' && actor.subject === state.hostId;
  const cook = actor.role === 'cook' && Boolean(actor.subject) && verifiedCookBusiness === state.cookBusinessId;
  ensure(command.type === 'prepare' || command.type === 'handoff' ? cook : host, 'FORBIDDEN', 'Only the assigned party can perform this action.');
  const latest = state.history.at(-1);
  ensure(latest && now >= latest.occurredAt, 'INVALID', 'Service evidence time cannot go backwards.');
  let status: ServiceMilestone;
  switch (command.type) {
    case 'prepare':
      ensure(state.status === 'schedule_confirmed', 'TRANSITION', 'The service is not ready to prepare.'); status = 'in_preparation'; break;
    case 'handoff':
      ensure(state.status === 'in_preparation', 'TRANSITION', 'Preparation must be recorded first.'); status = 'handed_off'; break;
    case 'complete':
      ensure(state.status === 'handed_off', 'TRANSITION', 'Confirm the completed handoff first.'); status = 'completed'; break;
    case 'cancel':
      ensure(state.status === 'schedule_confirmed' || state.status === 'in_preparation', 'TRANSITION', 'Cancellation is no longer available here.'); status = 'cancelled'; break;
    default: throw new HostingRuleError('INVALID', 'Unknown service action.');
  }
  return { ...state, status, revision: state.revision + 1, history: [...state.history, event(status, actor, now, command.evidenceReference)] };
}

export function serviceQualificationView(state: QualifiedService) {
  return {
    mode: state.mode, requestId: state.requestId, eventDate: state.eventDate, service: state.service, guests: state.guests,
    quoteRevision: state.quoteRevision, status: state.status, revision: state.revision,
    milestones: state.history.map(({ status, actorRole, occurredAt, evidenceReference }) => ({ status, actorRole, occurredAt, evidenceReference })),
    canPlanAgain: state.status === 'completed',
  };
}
