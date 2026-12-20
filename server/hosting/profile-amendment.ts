// Server-side lifecycle contract. Authenticated actors come from trusted adapters.
// Persistence must lock the currently published listing and commit the update,
// request revision and audit in one transaction. This module registers no route.
import type { HostingBusinessCard } from '../../packages/core/src/hosting/directory.ts';
import { HostingRuleError } from '../../packages/core/src/hosting/request.ts';

type PublicDetails = Omit<HostingBusinessCard, 'id'>;
type ReviewCheck = 'business' | 'foodSafety' | 'insurance' | 'serviceArea';
type Review = { operatorId: string; reference: string };
interface Amendment {
  proposed: PublicDetails;
  baseListingRevision: number;
  status: 'submitted' | 'approved' | 'rejected' | 'withdrawn' | 'published';
  reviewed?: Review;
  published?: Review;
}
export interface ProfileAmendmentState {
  /** Immutable identity for existing enquiries; never copy from proposal input. */
  businessId: string;
  ownerId: string;
  /** Authoritative current status, not a client-set value. */
  visibility: 'published' | 'withdrawn';
  current: Omit<HostingBusinessCard, 'id'>;
  listingRevision: number;
  revision: number;
  amendment: Amendment | null;
}
export type ProfileAmendmentActor =
  | { kind: 'applicant'; id: string }
  | { kind: 'operator'; id: string }
  | { kind: 'other'; id: string };
export type ProfileAmendmentAction =
  | { type: 'submit'; fields: unknown }
  | { type: 'withdraw' }
  | { type: 'approve'; reference: string; checks: Record<ReviewCheck, true> }
  | { type: 'reject'; reference: string }
  | { type: 'publish'; reference: string };

function ensure(condition: unknown, code: HostingRuleError['code'], message: string): asserts condition {
  if (!condition) throw new HostingRuleError(code, message);
}
const FIELDS = ['capacity','city','displayName','livefire'];
const CHECKS = ['business','foodSafety','insurance','serviceArea'];
function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}
function text(value: unknown, limit: number): string {
  ensure(typeof value === 'string' && value.trim().length > 0 && value.trim().length <= limit && !hasControlChar(value), 'INVALID', 'Invalid profile field.');
  return value.trim();
}
function fields(value: unknown): PublicDetails {
  ensure(value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).sort().join(',') === FIELDS.join(','), 'INVALID', 'Only public listing fields can be proposed.');
  const p = value as Record<string, unknown>;
  ensure(typeof p.capacity === 'number' && Number.isInteger(p.capacity) && p.capacity >= 1 && p.capacity <= 500 && typeof p.livefire === 'boolean', 'INVALID', 'Check capacity and service.');
  return { displayName: text(p.displayName, 100), city: text(p.city, 128), capacity: p.capacity, livefire: p.livefire };
}

/** Allowlisted projection only. Never spread stored or proposed objects into a directory result. */
export function amendmentDirectoryCard(state: ProfileAmendmentState): HostingBusinessCard | null {
  if (state.visibility !== 'published') return null;
  const { displayName, city, capacity, livefire } = state.current;
  return { id: state.businessId, displayName, city, capacity, livefire };
}

export function transitionProfileAmendment(state: ProfileAmendmentState, actor: ProfileAmendmentActor, action: ProfileAmendmentAction, expectedRevision: number): ProfileAmendmentState {
  const owned = actor.kind === 'applicant' && actor.id === state.ownerId;
  const independent = actor.kind === 'operator' && Boolean(actor.id) && actor.id.toLowerCase() !== state.ownerId.toLowerCase();
  ensure(action.type === 'submit' || action.type === 'withdraw' ? owned : independent, 'FORBIDDEN', 'Profile action unavailable.');
  ensure(Number.isSafeInteger(state.revision) && Number.isSafeInteger(state.listingRevision) &&
    state.revision >= 0 && state.revision < Number.MAX_SAFE_INTEGER && state.listingRevision >= 0 && state.listingRevision < Number.MAX_SAFE_INTEGER,
    'INVALID', 'Invalid revision.');
  ensure(state.revision === expectedRevision, 'STALE', 'The profile changed; refresh before continuing.');
  ensure(state.visibility === 'published', 'TRANSITION', 'An amendment cannot publish or revive a withdrawn listing.');
  const previous = state.amendment;
  const next = (amendment: Amendment, publicFields?: PublicDetails): ProfileAmendmentState => ({
    ...state,
    revision: state.revision + 1,
    ...(publicFields ? { current: publicFields, listingRevision: state.listingRevision + 1 } : {}),
    amendment,
  });
  switch (action.type) {
    case 'submit': {
      ensure(!previous || previous.status === 'withdrawn' || previous.status === 'rejected' || previous.status === 'published', 'TRANSITION', 'A change is already under review.');
      const proposed = fields(action.fields);
      ensure(FIELDS.some(key => proposed[key as keyof PublicDetails] !== state.current[key as keyof PublicDetails]), 'INVALID', 'At least one listing field must change.');
      return next({ status: 'submitted', proposed, baseListingRevision: state.listingRevision });
    }
    case 'withdraw':
      ensure(previous && (previous.status === 'submitted' || previous.status === 'approved'), 'TRANSITION', 'No active amendment to withdraw.');
      return next({ ...previous, status: 'withdrawn' });
    case 'approve':
    case 'reject':
    case 'publish': {
      ensure(previous && (action.type === 'publish' ? previous.status === 'approved' : previous.status === 'submitted'), 'TRANSITION', 'Invalid review transition.');
      ensure(previous.baseListingRevision === state.listingRevision, 'STALE', 'The published listing changed; a fresh review is required.');
      const record = { operatorId: actor.id, reference: text(action.reference, 200) };
      if (action.type === 'approve') {
        ensure(action.checks && Object.keys(action.checks).sort().join(',') === CHECKS.join(',') &&
          CHECKS.every(key => action.checks[key as ReviewCheck] === true), 'INVALID', 'Record the required review checks.');
        return next({ ...previous, status: 'approved', reviewed: record });
      }
      if (action.type === 'reject') return next({ ...previous, status: 'rejected', reviewed: record });
      ensure(previous.reviewed, 'TRANSITION', 'An explicit approval is required.');
      return next({ ...previous, status: 'published', published: record }, fields(previous.proposed));
    }
    default:
      throw new HostingRuleError('INVALID', 'Unknown amendment action.');
  }
}
