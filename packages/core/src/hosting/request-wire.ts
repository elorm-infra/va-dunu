import type { HostingRequest, HostingRequestStatus, HostingQuote } from './request.ts';

const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
const cents = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const statuses = {
  draft:true,submitted:true,quoted:true,accepted:true,declined:true,cancelled:true,expired:true,
} satisfies Record<HostingRequestStatus,true>;
const isStatus = (value: unknown): value is HostingRequestStatus =>
  typeof value === 'string' && Object.hasOwn(statuses,value);

// This is a wire check, not authorization, booking confirmation or settlement.
// Both the server and the web/Expo client use it before surfacing a request.
export function readHostingRequestEnvelope(payload: unknown): HostingRequest | null {
  const request = record(record(payload)?.request);
  if (!request || typeof request.id !== 'string' || typeof request.hostId !== 'string'
    || typeof request.cookId !== 'string' || typeof request.city !== 'string'
    || typeof request.guests !== 'number' || !Number.isInteger(request.guests) || typeof request.eventDate !== 'string'
    || (request.service !== 'dropoff' && request.service !== 'livefire')
    || !isStatus(request.status)
    || !cents(request.version) || !Array.isArray(request.quotes)) return null;

  const quotes: HostingQuote[] = [];
  for (const value of request.quotes as unknown[]) {
    const quote = record(value);
    if (!quote || quote.revision !== quotes.length + 1
      || !cents(quote.subtotalCents) || quote.subtotalCents === 0
      || !cents(quote.feesCents) || !cents(quote.taxCents) || !cents(quote.totalCents)
      || quote.totalCents !== quote.subtotalCents + quote.feesCents + quote.taxCents
      || quote.currency !== 'USD' || typeof quote.inclusions !== 'string'
      || typeof quote.cancellationTerms !== 'string' || !cents(quote.expiresAt)) return null;
    quotes.push({
      revision:quote.revision, subtotalCents:quote.subtotalCents, feesCents:quote.feesCents,
      taxCents:quote.taxCents, totalCents:quote.totalCents, currency:quote.currency,
      inclusions:quote.inclusions, cancellationTerms:quote.cancellationTerms, expiresAt:quote.expiresAt,
    });
  }
  const latest = quotes.at(-1);
  if ((request.status === 'quoted' || request.status === 'accepted' || request.status === 'expired') && !latest) return null;
  const accepted = request.status === 'accepted' && latest;
  if (accepted ? request.acceptedQuoteRevision !== accepted.revision
    : request.acceptedQuoteRevision !== undefined) return null;
  return {
    id:request.id, hostId:request.hostId, cookId:request.cookId, city:request.city,
    guests:request.guests, eventDate:request.eventDate, service:request.service,
    status:request.status, version:request.version, quotes,
    ...(accepted ? {acceptedQuoteRevision:accepted.revision} : {}),
  };
}
