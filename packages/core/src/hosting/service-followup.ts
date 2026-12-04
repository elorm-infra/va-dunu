// Qualification-only follow-up. The production review/availability model is held.
import { HostingRuleError } from './request.js';
import type { QualifiedService, ServiceActor } from './service-lifecycle.js';
export type ServiceReview = {
  serviceId: string; hostId: string; rating: number; note: string;
  status: 'pending' | 'approved' | 'rejected'; revision: number;
  reviewReference?: string; moderatorSubject?: string;
};
function ensure(condition: unknown, code: HostingRuleError['code'], message: string): asserts condition {
  if (!condition) throw new HostingRuleError(code, message);
}
function ownedCompletion(service: QualifiedService, actor: ServiceActor) {
  ensure(actor.role === 'host' && actor.subject === service.hostId, 'FORBIDDEN', 'Only the owning host can follow up.');
  ensure(service.mode === 'synthetic' && service.status === 'completed', 'TRANSITION', 'Service completion is required.');
}
export function createSyntheticReview(service: QualifiedService, actor: ServiceActor, rating: number, note: string): ServiceReview {
  ownedCompletion(service, actor);
  ensure(Number.isInteger(rating) && rating >= 1 && rating <= 5, 'INVALID', 'Select a rating from 1 to 5.');
  ensure(/^Fixture [a-zA-Z0-9 .,!-]{3,112}$/.test(note), 'INVALID', 'Enter a short synthetic note starting with “Fixture”.');
  return { serviceId: service.requestId, hostId: service.hostId, rating, note, status: 'pending', revision: 0 };
}
export function moderateSyntheticReview(review: ServiceReview, operator: { kind: 'moderator'; subject: string }, decision: 'approved' | 'rejected', reference: string, expectedRevision: number): ServiceReview {
  ensure(operator.kind === 'moderator' && Boolean(operator.subject) && operator.subject !== review.hostId, 'FORBIDDEN', 'Independent moderation is required.');
  ensure(expectedRevision === review.revision, 'STALE', 'Review version changed.');
  ensure(review.status === 'pending', 'TRANSITION', 'Review moderation is already final.');
  ensure(['approved','rejected'].includes(decision) && /^fixture-[a-z0-9][a-z0-9-]{1,63}$/.test(reference), 'INVALID', 'Synthetic moderation evidence is required.');
  return { ...review, status: decision, revision: review.revision + 1, reviewReference: reference, moderatorSubject: operator.subject };
}
export function syntheticReviewView(review: ServiceReview | null, actor: ServiceActor) {
  if (!review) return { ownStatus: null, published: null };
  return {
    ownStatus: actor.role === 'host' && actor.subject === review.hostId ? review.status : null,
    published: review.status === 'approved' ? { rating: review.rating, note: review.note, mode: 'synthetic' as const } : null,
  };
}
export function repeatServiceDraftInput(service: QualifiedService, actor: ServiceActor, date: string, today: string, expectedRevision: number, city: string) {
  ownedCompletion(service, actor);
  ensure(expectedRevision === service.revision, 'STALE', 'Refresh the completed service.');
  ensure(/^\d{4}-\d{2}-\d{2}$/.test(date), 'INVALID', 'Choose a new event date.');
  const timestamp=Date.parse(date+'T00:00:00Z');
  ensure(Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0,10) === date &&
    date > service.eventDate && date > today, 'INVALID', 'Choose a new future event date after the original service.');
  // Only a fresh draft input, not a reservation, quote/acceptance, or price.
  return { cookId: service.cookBusinessId, guests: service.guests, city, service: service.service, eventDate: date };
}
