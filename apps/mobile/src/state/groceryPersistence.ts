import type { BasketOverrideState, GroceryListLine } from '@va-dunu/core';
import type { MobileGroceryRequest } from './appState';

export interface PersistedGroceryState {
  request: MobileGroceryRequest & { requestId: string };
  excludedOverrides: Record<string, boolean>;
  packOverrides: Record<string, number>;
  selectedProviderId?: string;
}

export const EMPTY_GROCERY_OVERRIDES: BasketOverrideState = {
  excludedOverrides: {},
  packOverrides: {},
};

const MAX_PERSISTED_GROCERY_BYTES = 128_000;

function isValidGroceryLine(value: unknown): value is GroceryListLine {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const line = value as Record<string, unknown>;
  return typeof line.name === 'string' && line.name.trim().length > 0;
}

function sanitizeExcludedOverrides(value: unknown): Record<string, boolean> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const result: Record<string, boolean> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (key.length > 0 && typeof entry === 'boolean') {
      result[key] = entry;
    }
  }
  return result;
}

function sanitizePackOverrides(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const result: Record<string, number> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (
      key.length > 0 &&
      typeof entry === 'number' &&
      Number.isInteger(entry) &&
      entry >= 1 &&
      entry <= Number.MAX_SAFE_INTEGER
    ) {
      result[key] = entry;
    }
  }
  return result;
}

export function readPersistedGroceryState(raw: string | null): PersistedGroceryState | null {
  if (!raw || raw.length > MAX_PERSISTED_GROCERY_BYTES) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const record = parsed as Record<string, unknown>;
    const rawRequest = record.request;
    if (!rawRequest || typeof rawRequest !== 'object' || Array.isArray(rawRequest)) return null;

    const req = rawRequest as Record<string, unknown>;
    const requestId = typeof req.requestId === 'string' ? req.requestId.trim() : '';
    const title = typeof req.title === 'string' ? req.title.trim() : '';
    const mode = req.mode === 'recipe' || req.mode === 'shopping_list' ? req.mode : null;
    const rawItems = Array.isArray(req.items) ? req.items.filter(isValidGroceryLine) : [];

    if (!requestId || !title || !mode || rawItems.length === 0) return null;

    const servings = typeof req.servings === 'number' && Number.isFinite(req.servings) ? req.servings : 0;
    const cookTimeMinutes =
      typeof req.cookTimeMinutes === 'number' && Number.isFinite(req.cookTimeMinutes)
        ? req.cookTimeMinutes
        : 0;
    const instructions = Array.isArray(req.instructions)
      ? req.instructions.filter((step): step is string => typeof step === 'string')
      : undefined;
    const defaultKitProductId =
      typeof req.defaultKitProductId === 'string' && req.defaultKitProductId.trim().length > 0
        ? req.defaultKitProductId
        : undefined;
    const unitSystem =
      req.unitSystem === 'us' || req.unitSystem === 'metric' ? req.unitSystem : undefined;
    const selectedProviderId =
      typeof record.selectedProviderId === 'string' && record.selectedProviderId.trim().length > 0
        ? record.selectedProviderId
        : undefined;

    return {
      request: {
        requestId,
        mode,
        title,
        servings,
        cookTimeMinutes,
        ...(instructions ? { instructions } : {}),
        ...(defaultKitProductId ? { defaultKitProductId } : {}),
        ...(unitSystem ? { unitSystem } : {}),
        items: rawItems,
      },
      excludedOverrides: sanitizeExcludedOverrides(record.excludedOverrides),
      packOverrides: sanitizePackOverrides(record.packOverrides),
      ...(selectedProviderId ? { selectedProviderId } : {}),
    };
  } catch {
    return null;
  }
}

export function serializePersistedGroceryState(state: PersistedGroceryState): string {
  return JSON.stringify(state);
}
