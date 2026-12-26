export {
  readCartItems,
  readCookLogs,
  readHubId,
  readMarketItems,
  readPrepChecks,
  readTheme,
  readTimerVoiceCues,
} from '@va-dunu/core';
import { COOK_PROGRESS_KEY, COOK_TIMERS_KEY } from './cookSessions';

export const HUB_STORAGE_KEY = 'va-dunu-v2-hub';
export const THEME_STORAGE_KEY = 'va-dunu-v2-theme';
export const CART_STORAGE_KEY = 'va-dunu-v2-cart';
export const MARKET_STORAGE_KEY = 'va-dunu-v2-market';
export const COOKLOGS_STORAGE_KEY = 'va-dunu-v2-cooklogs';
export const COOKLOGS_SYNC_STORAGE_KEY = 'va-dunu-v2-cooklogs-sync';
export const PREP_CHECKS_STORAGE_KEY = 'va-dunu-v2-prep-checks';

export const APP_STORAGE_KEYS = [
  HUB_STORAGE_KEY,
  THEME_STORAGE_KEY,
  CART_STORAGE_KEY,
  MARKET_STORAGE_KEY,
  COOKLOGS_STORAGE_KEY,
  COOKLOGS_SYNC_STORAGE_KEY,
  PREP_CHECKS_STORAGE_KEY,
  COOK_PROGRESS_KEY,
  COOK_TIMERS_KEY,
] as const;

export function loadValidatedJSON<T>(
  key: string,
  fallback: T,
  validator: (raw: unknown) => T,
  storage: Pick<Storage, 'getItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null,
): T {
  try {
    if (!storage) return fallback;
    const raw = storage.getItem(key);
    if (raw === null || raw === '') return fallback;
    return validator(JSON.parse(raw));
  } catch {
    return fallback;
  }
}

export function safeSetStorageItem(
  key: string,
  value: string,
  storage: Pick<Storage, 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null,
): boolean {
  try {
    if (!storage) return false;
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function clearSavedAppStorage(
  storage: Pick<Storage, 'removeItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null,
): void {
  if (!storage) return;
  for (const key of APP_STORAGE_KEYS) {
    try {
      storage.removeItem(key);
    } catch {
      // Ignore storage failures during recovery reset
    }
  }
}
