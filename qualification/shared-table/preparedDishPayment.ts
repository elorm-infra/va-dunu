// No provider I/O. Only the sandbox adapter may originate evidence actions.
// Persist the reducer result atomically with the current order, using compare-and-swap.
type Currency = 'USD';
type Money = Readonly<{ totalCents: number; currency: Currency }>;
type Attempt = Money & Readonly<{ attemptId: string }>;
type Authorization = Attempt & Readonly<{ type: 'authorize' }>;
type EvidenceKind = 'capture' | 'decline' | 'refund' | 'settle';
type Evidence = Attempt & Readonly<{ type: EvidenceKind; eventId: string }>;

export type PreparedPaymentAction = Authorization | Evidence;
export type PreparedPayment = Money & Readonly<{
  status: 'unpaid' | 'payment-pending' | 'declined' | 'paid' | 'refunded';
  attemptId: string | null;
  settled: boolean;
  netCents: number;
  history: readonly PreparedPaymentAction[];
}>;

type PaymentErrorCode = 'INVALID' | 'STALE' | 'TRANSITION';
export class PreparedPaymentError extends Error {
  readonly code: PaymentErrorCode;
  constructor(code: PaymentErrorCode, message: string) {
    super(message);
    this.name = 'PreparedPaymentError';
    this.code = code;
  }
}

function requireRule(condition: unknown, code: PaymentErrorCode, message: string): asserts condition {
  if (!condition) throw new PreparedPaymentError(code, message);
}

function validMoney(totalCents: number, currency: Currency) {
  return Number.isSafeInteger(totalCents) && totalCents > 0 && currency === 'USD';
}

function sandboxId(value: string) {
  return typeof value === 'string' && /^fixture-[a-z0-9-]{1,64}$/.test(value);
}

export function initialPreparedPayment(totalCents: number, currency: Currency): PreparedPayment {
  requireRule(validMoney(totalCents, currency), 'INVALID', 'A positive, exact USD total is required.');
  return Object.freeze({ totalCents, currency, status: 'unpaid', attemptId: null, settled: false,
    netCents: 0, history: Object.freeze([]) });
}

export function applyPreparedPayment(state: PreparedPayment, action: PreparedPaymentAction): PreparedPayment {
  const { type, attemptId, totalCents, currency } = action;
  requireRule(sandboxId(attemptId) && validMoney(totalCents, currency), 'INVALID', 'Use a synthetic attempt and an exact USD total.');
  requireRule(totalCents === state.totalCents && currency === state.currency, 'STALE', 'Amount does not match the accepted quote.');

  const append = (entry: PreparedPaymentAction, patch: Partial<PreparedPayment>): PreparedPayment =>
    Object.freeze({ ...state, ...patch, history: Object.freeze([...state.history, Object.freeze(entry)]) });
  const basis = { attemptId, totalCents, currency };

  if (type === 'authorize') {
    // A replay of a consent button never starts another attempt, even after a decline.
    if (state.history.some(row => row.type === 'authorize' && row.attemptId === attemptId)) return state;
    requireRule(state.status === 'unpaid' || state.status === 'declined', 'TRANSITION',
      'Resolve the current payment before authorizing a retry.');
    return append({ ...basis, type }, { status: 'payment-pending', attemptId });
  }

  requireRule(type === 'capture' || type === 'decline' || type === 'refund' || type === 'settle',
    'INVALID', 'Unknown payment evidence.');
  const { eventId } = action;
  requireRule(sandboxId(eventId), 'INVALID', 'A synthetic evidence identifier is required.');
  const seen = state.history.find((row): row is Evidence => row.type !== 'authorize' && row.eventId === eventId);
  if (seen) {
    requireRule(seen.type === type && seen.attemptId === attemptId && seen.totalCents === totalCents
      && seen.currency === currency, 'STALE', 'Evidence reference was reused with different details.');
    return state;
  }

  requireRule(state.attemptId === attemptId, 'STALE', 'Evidence does not belong to the current authorized attempt.');
  const entry = { ...basis, type, eventId };

  if (type === 'capture' || type === 'decline') {
    requireRule(state.status === 'payment-pending', 'TRANSITION', 'The payment attempt is not awaiting a result.');
    return type === 'capture'
      ? append(entry, { status: 'paid', netCents: totalCents })
      : append(entry, { status: 'declined' });
  }

  requireRule(state.status === 'paid', 'TRANSITION', 'A captured payment is required before refund or settlement.');
  if (type === 'refund') {
    // A later full refund is distinct from the historical payout evidence.
    return append(entry, { status: 'refunded', netCents: 0 });
  }

  requireRule(!state.settled, 'TRANSITION', 'Settlement has already been recorded.');
  return append(entry, { settled: true });
}
