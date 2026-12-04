// Pure domain rules. Server adapters must supply authenticated actors and a trusted clock,
// enforce verified business membership, and atomically persist with compare-and-swap.
export type HostingRequestStatus = 'draft' | 'submitted' | 'quoted' | 'accepted' | 'declined' | 'cancelled' | 'expired';
export type HostingActor = { role: 'host' | 'cook'; id: string } | { role: 'system' };
export interface HostingQuote {
  revision: number;
  subtotalCents: number;
  feesCents: number;
  taxCents: number;
  totalCents: number;
  currency: 'USD';
  inclusions: string;
  cancellationTerms: string;
  expiresAt: number;
}
export interface HostingRequest {
  id: string;
  hostId: string;
  cookId: string;
  city: string;
  guests: number;
  eventDate: string;
  service: 'dropoff' | 'livefire';
  menuId?: string;
  status: HostingRequestStatus;
  version: number;
  quotes: readonly HostingQuote[];
  acceptedQuoteRevision?: number;
}
export type HostingRequestInput = Pick<HostingRequest, 'id' | 'hostId' | 'cookId' | 'city' | 'guests' | 'eventDate' | 'service' | 'menuId'>;
export type HostingAction =
  | { type: 'submit' }
  | { type: 'quote'; quote: Omit<HostingQuote, 'revision' | 'totalCents'> }
  | { type: 'accept'; quoteRevision: number }
  | { type: 'decline' }
  | { type: 'cancel' }
  | { type: 'expire' };
export class HostingRuleError extends Error {
  readonly code: 'INVALID' | 'FORBIDDEN' | 'STALE' | 'TRANSITION' | 'EXPIRED';
  constructor(code: HostingRuleError['code'], message: string) {
    super(message);
    this.code = code;
    this.name = 'HostingRuleError';
  }
}
function ensure(condition: unknown, code: HostingRuleError['code'], message: string): asserts condition {
  if (!condition) throw new HostingRuleError(code, message);
}
function validDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date + 'T00:00:00Z');
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date;
}
// Request-side allowlist kept aligned with the published playbook IDs and held SQL check.
export const HOSTING_REQUEST_MENU_IDS = ['HP-01','HP-02','HP-03','HP-04','HP-05','HP-06'] as const;
export function isHostingMenuId(value: unknown): value is string {
  return typeof value === 'string' && HOSTING_REQUEST_MENU_IDS.some(id => id === value);
}
export function createHostingRequest(input: HostingRequestInput, actor: HostingActor): HostingRequest {
  ensure(actor.role === 'host' && actor.id === input.hostId, 'FORBIDDEN', 'Only the owning host may create a request.');
  ensure([input.id, input.hostId, input.cookId, input.city].every(x => typeof x === 'string' && x.trim().length > 0), 'INVALID', 'Missing request details.');
  ensure(Number.isInteger(input.guests) && input.guests >= 1 && input.guests <= 500, 'INVALID', 'Invalid guest count.');
  ensure(validDate(input.eventDate), 'INVALID', 'Invalid event date.');
  ensure(input.service === 'dropoff' || input.service === 'livefire', 'INVALID', 'Unsupported service.');
  ensure(input.menuId === undefined || isHostingMenuId(input.menuId), 'INVALID', 'Choose a known menu.');
  const { id, hostId, cookId, city, guests, eventDate, service, menuId } = input;
  return { id, hostId, cookId, city: city.trim(), guests, eventDate, service, ...(menuId ? { menuId } : {}), status: 'draft', version: 0, quotes: [] };
}
export function transitionHostingRequest(
  request: HostingRequest,
  actor: HostingActor,
  action: HostingAction,
  expectedVersion: number,
  now: number,
): HostingRequest {
  const isHost = actor.role === 'host' && actor.id === request.hostId;
  const isCook = actor.role === 'cook' && actor.id === request.cookId;
  ensure(
    action.type === 'quote' || action.type === 'decline' ? isCook :
    action.type === 'expire' ? actor.role === 'system' : isHost,
    'FORBIDDEN', 'Actor cannot perform this action.'
  );
  ensure(Number.isSafeInteger(now) && now >= 0, 'INVALID', 'Invalid trusted clock.');
  ensure(expectedVersion === request.version, 'STALE', 'Request changed; reload before continuing.');
  const next = (status: HostingRequestStatus, extra: Partial<HostingRequest> = {}): HostingRequest =>
    ({ ...request, ...extra, status, version: request.version + 1 });
  const latest = request.quotes[request.quotes.length - 1];
  switch (action.type) {
    case 'submit':
      ensure(request.status === 'draft', 'TRANSITION', 'Only draft requests can be submitted.');
      return next('submitted');
    case 'quote': {
      ensure(request.status === 'submitted' || request.status === 'quoted', 'TRANSITION', 'Request cannot be quoted.');
      const q = action.quote;
      const parts = [q.subtotalCents, q.feesCents, q.taxCents];
      ensure(parts.every(n => Number.isSafeInteger(n) && n >= 0) && q.subtotalCents > 0, 'INVALID', 'Invalid price components.');
      const totalCents = parts.reduce((a, b) => a + b, 0);
      ensure(Number.isSafeInteger(totalCents) && q.currency === 'USD', 'INVALID', 'Invalid total or currency.');
      ensure(typeof q.inclusions === 'string' && q.inclusions.trim() && typeof q.cancellationTerms === 'string' && q.cancellationTerms.trim(), 'INVALID', 'Quote terms required.');
      ensure(Number.isSafeInteger(q.expiresAt) && q.expiresAt > now, 'INVALID', 'Quote must expire in the future.');
      const quote: HostingQuote = { revision: (latest?.revision ?? 0) + 1, subtotalCents: q.subtotalCents, feesCents: q.feesCents, taxCents: q.taxCents, totalCents, currency: q.currency, inclusions: q.inclusions.trim(), cancellationTerms: q.cancellationTerms.trim(), expiresAt: q.expiresAt };
      return next('quoted', { quotes: [...request.quotes, quote] });
    }
    case 'accept':
      ensure(request.status === 'quoted' && latest, 'TRANSITION', 'No active quote.');
      ensure(action.quoteRevision === latest.revision, 'STALE', 'Quote has been superseded.');
      ensure(now < latest.expiresAt, 'EXPIRED', 'Quote has expired.');
      // Acceptance is an agreement to the quote, never a paid or confirmed booking.
      return next('accepted', { acceptedQuoteRevision: latest.revision });
    case 'decline':
      ensure(request.status === 'submitted' || request.status === 'quoted', 'TRANSITION', 'Request cannot be declined.');
      return next('declined');
    case 'cancel':
      ensure(['draft', 'submitted', 'quoted'].includes(request.status), 'TRANSITION', 'Request cannot be cancelled here.');
      return next('cancelled');
    case 'expire':
      ensure(request.status === 'quoted' && latest && now >= latest.expiresAt, 'TRANSITION', 'No expired active quote.');
      return next('expired');
  }
}
