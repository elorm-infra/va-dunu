export const MIN_GUESTS = 1;
export const MAX_GUESTS = 500;

export type GuestValidationResult =
  | { valid: true; value: number; error: '' }
  | { valid: false; value: null; error: string };

export const GUEST_RANGE_HINT = `${MIN_GUESTS} to ${MAX_GUESTS} guests`;
export const GUEST_EMPTY_ERROR = `Enter a number of guests from ${MIN_GUESTS} to ${MAX_GUESTS}.`;
export const GUEST_INTEGER_ERROR = `Enter a whole number from ${MIN_GUESTS} to ${MAX_GUESTS}.`;
export const GUEST_RANGE_ERROR = `Enter between ${MIN_GUESTS} and ${MAX_GUESTS} guests.`;

export function validateGuestInput(raw: string): GuestValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, value: null, error: GUEST_EMPTY_ERROR };
  }
  if (!/^-?\d+$/.test(trimmed)) {
    return { valid: false, value: null, error: GUEST_INTEGER_ERROR };
  }
  const value = Number(trimmed);
  if (!Number.isSafeInteger(value) || value < MIN_GUESTS || value > MAX_GUESTS) {
    return { valid: false, value: null, error: GUEST_RANGE_ERROR };
  }
  return { valid: true, value, error: '' };
}
