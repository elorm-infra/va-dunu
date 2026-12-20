import { HostingRuleError } from '../../packages/core/src/hosting/request.ts';
import type { HostingAction, HostingRequest } from '../../packages/core/src/hosting/request.ts';
import { requireRule, obj, str, int, digest } from './service.ts';
import type { HostingBoundary } from './service.ts';

export type PublicHostingAction = Exclude<HostingAction, { type: 'expire' }>;
export type PublicHostingActionType = PublicHostingAction['type'];

export interface ActCommandBounds {
  maxVersion: number;
  maxRevision: number;
  maxExpiresAt: number;
}

export const SAFE_ACT_BOUNDS: ActCommandBounds = {
  maxVersion: Number.MAX_SAFE_INTEGER,
  maxRevision: Number.MAX_SAFE_INTEGER,
  maxExpiresAt: Number.MAX_SAFE_INTEGER,
};

export const POSTGRES_ACT_BOUNDS: ActCommandBounds = {
  maxVersion: 2147483646,
  maxRevision: 2147483647,
  maxExpiresAt: 8640000000000000,
};

export interface ParsedCreateCommand {
  cookId: string;
  city: string;
  guests: number;
  eventDate: string;
  service: HostingRequest['service'];
  key: string;
  fingerprint: string;
}

export interface QuoteProposal {
  subtotalCents: number;
  inclusions: string;
  cancellationTerms: string;
  expiresAt: number;
}

export interface ParsedActCommand {
  type: PublicHostingActionType;
  version: number;
  key: string;
  proposal: QuoteProposal | undefined;
  revision: number | undefined;
  fingerprint: string;
  isCook: boolean;
}

export function parseCreateCommand(input: unknown, idempotencyKey: unknown): ParsedCreateCommand {
  const p = obj(input, ['cookId', 'city', 'guests', 'eventDate', 'service']);
  const cookId = str(p.cookId, 128);
  const city = str(p.city, 128);
  const guests = int(p.guests, 1, 500);
  const eventDate = str(p.eventDate, 10);
  requireRule(p.service === 'dropoff' || p.service === 'livefire', 'INVALID', 'Unsupported service.');
  const service = p.service as HostingRequest['service'];
  const key = str(idempotencyKey, 128);
  const fingerprint = digest(['create', cookId, city, guests, eventDate, service]);
  return { cookId, city, guests, eventDate, service, key, fingerprint };
}

export function parseActCommand(
  id: string,
  raw: unknown,
  expected: unknown,
  idempotencyKey: unknown,
  bounds: ActCommandBounds = SAFE_ACT_BOUNDS,
): ParsedActCommand {
  const version = int(expected, 0, bounds.maxVersion);
  const key = str(idempotencyKey, 128);
  const type = obj(raw, ['type', 'quote', 'quoteRevision']).type;
  requireRule(
    type === 'submit' || type === 'quote' || type === 'accept' || type === 'decline' || type === 'cancel',
    'INVALID',
    'Unsupported action.',
  );
  const fields = type === 'quote' ? ['type', 'quote'] : type === 'accept' ? ['type', 'quoteRevision'] : ['type'];
  const command = obj(raw, fields);
  const quoteInput = type === 'quote'
    ? obj(command.quote, ['subtotalCents', 'inclusions', 'cancellationTerms', 'expiresAt'])
    : undefined;
  const proposal = quoteInput
    ? {
        subtotalCents: int(quoteInput.subtotalCents, 1, 100000000),
        inclusions: str(quoteInput.inclusions, 4000),
        cancellationTerms: str(quoteInput.cancellationTerms, 4000),
        expiresAt: int(quoteInput.expiresAt, 1, bounds.maxExpiresAt),
      }
    : undefined;
  const revision = type === 'accept' ? int(command.quoteRevision, 1, bounds.maxRevision) : undefined;
  const fingerprint = digest(['act', id, version, type, proposal, revision]);
  const isCook = type === 'quote' || type === 'decline';
  return { type, version, key, proposal, revision, fingerprint, isCook };
}

export function buildHostingAction(
  command: Pick<ParsedActCommand, 'type' | 'proposal' | 'revision'>,
  current: Pick<HostingRequest, 'city' | 'guests'>,
  priceQuote: HostingBoundary['priceQuote'],
): PublicHostingAction {
  if (command.type === 'quote' && command.proposal) {
    const price = priceQuote({
      subtotalCents: command.proposal.subtotalCents,
      city: current.city,
      guests: current.guests,
    });
    return {
      type: 'quote',
      quote: {
        ...command.proposal,
        feesCents: price.feesCents,
        taxCents: price.taxCents,
        currency: 'USD',
      },
    };
  }
  if (command.type === 'accept' && command.revision !== undefined) {
    return { type: 'accept', quoteRevision: command.revision };
  }
  if (command.type === 'submit' || command.type === 'decline' || command.type === 'cancel') {
    return { type: command.type };
  }
  throw new HostingRuleError('INVALID', 'Invalid action.');
}
