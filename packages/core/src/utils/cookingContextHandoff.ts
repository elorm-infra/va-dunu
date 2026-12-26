export type CookingPrepMode = 'kit' | 'scratch';
export type CookingUnitSystem = 'us' | 'metric';

export interface CookingContextHandoff {
  recipeId: string;
  guests: number;
  mode: CookingPrepMode;
  unitSystem?: CookingUnitSystem;
  /** Whether the guest count was explicitly chosen by the user or upstream handoff (defaults to true when omitted). */
  guestsExplicit?: boolean;
}

export interface CookingContextRecipeMeta {
  id?: string;
  baseServings?: number;
  hasKitMode?: boolean;
  kitMode?: {
    baseBoxServings: number;
  };
}

export type OutOfRangeGuestStrategy = 'clamp' | 'fallback';

export interface NormalizeCookingContextOptions {
  /** Whether box-kit mode is enabled in the current environment (e.g. mealKitPreview on web). Defaults to true. */
  allowKitMode?: boolean;
  /** Minimum valid guest count (inclusive). Defaults to 1. */
  minGuests?: number;
  /** Maximum valid guest count (inclusive). Defaults to Math.max(40, baseBoxServings * 6) in kit mode, or 40 otherwise. */
  maxGuests?: number;
  /** Fallback guest count when raw guests is missing or malformed. Defaults to recipe.baseServings ?? 4. */
  fallbackGuests?: number;
  /** How out-of-range numeric guest values are handled: 'clamp' (default) or 'fallback' to fallbackGuests. */
  outOfRangeStrategy?: OutOfRangeGuestStrategy;
  /** Default unit system when omitted from payload. When omitted, unitSystem remains undefined if not provided. */
  defaultUnitSystem?: CookingUnitSystem;
}

export type CookingContextRecipeLookup = (
  recipeId: string,
) => CookingContextRecipeMeta | null | undefined;

export const DEFAULT_MIN_COOKING_GUESTS = 1;
export const DEFAULT_MAX_COOKING_GUESTS = 40;
export const DEFAULT_FALLBACK_COOKING_GUESTS = 4;

const NUMERIC_STRING_PATTERN = /^[+-]?\d+(?:\.\d+)?$/;

function supportsKitMode(recipeMeta?: CookingContextRecipeMeta | null): boolean {
  if (!recipeMeta) return false;
  if (typeof recipeMeta.hasKitMode === 'boolean') return recipeMeta.hasKitMode;
  return Boolean(recipeMeta.kitMode);
}

function clampInteger(value: number, min: number, max: number): number {
  const rounded = Math.round(value);
  if (rounded < min) return min;
  if (rounded > max) return max;
  return rounded;
}

export function normalizeCookingPrepMode(
  mode: unknown,
  recipeMeta?: CookingContextRecipeMeta | null,
  allowKitMode = true,
): CookingPrepMode {
  if (mode === 'kit' && allowKitMode && supportsKitMode(recipeMeta)) {
    return 'kit';
  }
  return 'scratch';
}

export function normalizeCookingUnitSystem(
  unitSystem: unknown,
  fallback?: CookingUnitSystem,
): CookingUnitSystem | undefined {
  if (unitSystem === 'us' || unitSystem === 'metric') {
    return unitSystem;
  }
  return fallback;
}

export function resolveCookingUnitSystem(
  override: CookingUnitSystem | undefined,
  hubDefaultUnit: CookingUnitSystem,
): CookingUnitSystem {
  return override === 'us' || override === 'metric' ? override : hubDefaultUnit;
}

export function normalizeCookingGuests(
  guests: unknown,
  options?: {
    minGuests?: number;
    maxGuests?: number;
    fallbackGuests?: number;
    outOfRangeStrategy?: OutOfRangeGuestStrategy;
  },
): number {
  const minGuests =
    typeof options?.minGuests === 'number' && Number.isFinite(options.minGuests) && options.minGuests >= 1
      ? Math.floor(options.minGuests)
      : DEFAULT_MIN_COOKING_GUESTS;
  const maxGuests =
    typeof options?.maxGuests === 'number' && Number.isFinite(options.maxGuests) && options.maxGuests >= minGuests
      ? Math.floor(options.maxGuests)
      : Math.max(minGuests, DEFAULT_MAX_COOKING_GUESTS);
  const rawFallback =
    typeof options?.fallbackGuests === 'number' && Number.isFinite(options.fallbackGuests)
      ? options.fallbackGuests
      : DEFAULT_FALLBACK_COOKING_GUESTS;
  const fallback = clampInteger(rawFallback, minGuests, maxGuests);
  const outOfRangeStrategy: OutOfRangeGuestStrategy = options?.outOfRangeStrategy ?? 'clamp';

  const applyBounds = (value: number): number => {
    const rounded = Math.round(value);
    if (rounded < minGuests || rounded > maxGuests) {
      return outOfRangeStrategy === 'fallback' ? fallback : clampInteger(rounded, minGuests, maxGuests);
    }
    return rounded;
  };

  if (typeof guests === 'number') {
    if (!Number.isFinite(guests)) return fallback;
    return applyBounds(guests);
  }

  if (typeof guests === 'string') {
    const trimmed = guests.trim();
    if (!trimmed || !NUMERIC_STRING_PATTERN.test(trimmed)) return fallback;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return fallback;
    return applyBounds(parsed);
  }

  return fallback;
}

export function normalizeCookingContextHandoff(
  raw: unknown,
  recipeLookup: CookingContextRecipeLookup,
  options?: NormalizeCookingContextOptions,
): CookingContextHandoff | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;
  const recipeId = typeof input.recipeId === 'string' ? input.recipeId.trim() : '';
  if (!recipeId) return null;

  const recipeMeta = recipeLookup(recipeId);
  if (!recipeMeta) return null;

  const allowKitMode = options?.allowKitMode ?? true;
  const mode = normalizeCookingPrepMode(input.mode, recipeMeta, allowKitMode);

  const kitMaxGuests =
    mode === 'kit' && recipeMeta.kitMode && Number.isFinite(recipeMeta.kitMode.baseBoxServings)
      ? Math.max(DEFAULT_MAX_COOKING_GUESTS, Math.round(recipeMeta.kitMode.baseBoxServings * 6))
      : DEFAULT_MAX_COOKING_GUESTS;

  const maxGuests = options?.maxGuests ?? kitMaxGuests;
  const fallbackGuests = options?.fallbackGuests ?? recipeMeta.baseServings ?? DEFAULT_FALLBACK_COOKING_GUESTS;
  const guests = normalizeCookingGuests(input.guests, {
    minGuests: options?.minGuests,
    maxGuests,
    fallbackGuests,
    outOfRangeStrategy: options?.outOfRangeStrategy,
  });

  const unitSystem = normalizeCookingUnitSystem(input.unitSystem, options?.defaultUnitSystem);
  const guestsExplicit = typeof input.guestsExplicit === 'boolean' ? input.guestsExplicit : undefined;

  return {
    recipeId,
    guests,
    mode,
    ...(unitSystem ? { unitSystem } : {}),
    ...(guestsExplicit !== undefined ? { guestsExplicit } : {}),
  };
}

export function createCookingContextHandoff(
  input: {
    recipeId: string;
    guests?: unknown;
    mode?: unknown;
    unitSystem?: unknown;
    guestsExplicit?: boolean;
  },
  recipeLookup: CookingContextRecipeLookup,
  options?: NormalizeCookingContextOptions,
): CookingContextHandoff | null {
  return normalizeCookingContextHandoff(input, recipeLookup, options);
}

export function serializeCookingContextParams(handoff: CookingContextHandoff): {
  id: string;
  guests: string;
  mode: CookingPrepMode;
  unitSystem?: CookingUnitSystem;
} {
  return {
    id: handoff.recipeId,
    guests: String(handoff.guests),
    mode: handoff.mode,
    ...(handoff.unitSystem ? { unitSystem: handoff.unitSystem } : {}),
  };
}
