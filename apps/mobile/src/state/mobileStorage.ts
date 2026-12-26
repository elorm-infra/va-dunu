import type {
  CartItem,
  CookLogEntry,
  GlobalHubId,
  Recipe,
  ShoppingItem,
} from '../../../../packages/core/src/types/cookbook.ts';
import type { ThemePreference } from '../../../../packages/core/src/design/tokens.ts';
import {
  createEmptyCookLogSyncState,
  readCookLogSyncState,
  type CookLogSyncState,
} from '../../../../packages/core/src/utils/cookLogSync.ts';
import {
  readWebTimers,
  type WebKitchenTimer,
} from '../../../../packages/core/src/utils/cookTimers.ts';
import {
  readCartItems,
  readCookLogs,
  readHubId,
  readMarketItems,
  readPrepChecks,
  readTheme,
  readTimerVoiceCues,
} from '../../../../packages/core/src/utils/storageGuards.ts';
import {
  COOK_SESSIONS_STORAGE_KEY,
  LEGACY_COOK_KEY_PREFIX,
  migrateLegacyCookEntry,
  readCookSessionRegistry,
  upsertCookSession,
  type CookSessionRecord,
} from '../navigation/cookSessionRegistry.ts';
import {
  readPersistedGroceryState,
  type PersistedGroceryState,
} from './groceryPersistence.ts';

export const MOBILE_STORAGE_KEYS = {
  hub: 'va-dunu-mobile-hub',
  theme: 'va-dunu-mobile-theme',
  cart: 'va-dunu-mobile-cart',
  market: 'va-dunu-mobile-market',
  timers: 'va-dunu-mobile-timers',
  timerVoiceCues: 'va-dunu-mobile-timer-voice-cues',
  cookLogs: 'va-dunu-mobile-cooklogs',
  cookLogsSync: 'va-dunu-mobile-cooklogs-sync',
  prepChecks: 'va-dunu-mobile-prep-checks',
  cookSessions: COOK_SESSIONS_STORAGE_KEY,
  pendingGrocery: 'va-dunu-mobile-pending-grocery',
} as const;

export const ALL_MOBILE_STORAGE_KEYS = Object.values(MOBILE_STORAGE_KEYS);

export interface AsyncStorageLike {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  getAllKeys?: () => Promise<readonly string[]>;
}

export interface ValidatedAsyncResult<T> {
  value: T;
  corrupted: boolean;
}

export interface MobileHydrationResult {
  hubId: GlobalHubId;
  themePreference: ThemePreference;
  cartItems: CartItem[];
  marketItems: ShoppingItem[];
  timers: WebKitchenTimer[];
  timerVoiceCues: boolean;
  cookLogs: Record<string, CookLogEntry>;
  cookLogSyncState: CookLogSyncState;
  prepChecksByRecipe: Record<string, string[]>;
  cookSessions: CookSessionRecord[];
  pendingGrocery: PersistedGroceryState | null;
  didMigrateSessions: boolean;
  migratedTimersCount: number;
  corruptedKeys: string[];
  warning: string | null;
}

export async function loadValidatedAsyncJSON<T>(
  key: string,
  fallback: T,
  validator: (raw: unknown) => T,
  storage: Pick<AsyncStorageLike, 'getItem' | 'removeItem'>,
): Promise<ValidatedAsyncResult<T>> {
  let raw: string | null = null;
  try {
    raw = await storage.getItem(key);
  } catch {
    return { value: fallback, corrupted: true };
  }
  if (raw === null || raw === '') {
    return { value: fallback, corrupted: false };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return { value: validator(parsed), corrupted: false };
  } catch {
    try {
      await storage.removeItem(key);
    } catch {
      // Ignore cleanup failures while recovering from a corrupt entry.
    }
    return { value: fallback, corrupted: true };
  }
}

export async function safeSetAsyncStorageItem(
  key: string,
  value: string,
  storage: Pick<AsyncStorageLike, 'setItem'>,
): Promise<boolean> {
  try {
    await storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export async function clearSavedMobileStorage(
  storage: Pick<AsyncStorageLike, 'removeItem' | 'getAllKeys'>,
): Promise<void> {
  const keysToRemove = new Set<string>(ALL_MOBILE_STORAGE_KEYS);
  if (typeof storage.getAllKeys === 'function') {
    try {
      const allKeys = await storage.getAllKeys();
      for (const key of allKeys) {
        if (key.startsWith(LEGACY_COOK_KEY_PREFIX)) {
          keysToRemove.add(key);
        }
      }
    } catch {
      // Proceed with clearing known STORAGE_KEYS even if getAllKeys fails.
    }
  }
  await Promise.all(
    Array.from(keysToRemove).map(async (key) => {
      try {
        await storage.removeItem(key);
      } catch {
        // Ignore individual remove failures during recovery reset.
      }
    }),
  );
}

export async function hydrateMobileStorage(
  storage: AsyncStorageLike,
  recipeById: Record<string, Recipe>,
  now: number = Date.now(),
): Promise<MobileHydrationResult> {
  const [
    hubResult,
    themeResult,
    cartResult,
    marketResult,
    timersResult,
    voiceResult,
    cookLogsResult,
    cookLogsSyncResult,
    prepChecksResult,
    cookSessionsResult,
    pendingGroceryResult,
  ] = await Promise.all([
    loadValidatedAsyncJSON(MOBILE_STORAGE_KEYS.hub, 'us' as GlobalHubId, readHubId, storage),
    loadValidatedAsyncJSON(MOBILE_STORAGE_KEYS.theme, 'system' as ThemePreference, readTheme, storage),
    loadValidatedAsyncJSON(MOBILE_STORAGE_KEYS.cart, [] as CartItem[], readCartItems, storage),
    loadValidatedAsyncJSON(MOBILE_STORAGE_KEYS.market, [] as ShoppingItem[], readMarketItems, storage),
    loadValidatedAsyncJSON(
      MOBILE_STORAGE_KEYS.timers,
      [] as WebKitchenTimer[],
      (raw) => readWebTimers(raw, now),
      storage,
    ),
    loadValidatedAsyncJSON(MOBILE_STORAGE_KEYS.timerVoiceCues, true, readTimerVoiceCues, storage),
    loadValidatedAsyncJSON(MOBILE_STORAGE_KEYS.cookLogs, {} as Record<string, CookLogEntry>, readCookLogs, storage),
    loadValidatedAsyncJSON(
      MOBILE_STORAGE_KEYS.cookLogsSync,
      createEmptyCookLogSyncState(),
      readCookLogSyncState,
      storage,
    ),
    loadValidatedAsyncJSON(
      MOBILE_STORAGE_KEYS.prepChecks,
      {} as Record<string, string[]>,
      readPrepChecks,
      storage,
    ),
    loadValidatedAsyncJSON(
      MOBILE_STORAGE_KEYS.cookSessions,
      [] as CookSessionRecord[],
      (raw) => readCookSessionRegistry(JSON.stringify(raw), recipeById),
      storage,
    ),
    loadValidatedAsyncJSON(
      MOBILE_STORAGE_KEYS.pendingGrocery,
      null as PersistedGroceryState | null,
      (raw) => readPersistedGroceryState(JSON.stringify(raw)),
      storage,
    ),
  ]);

  const corruptedKeys: string[] = [];
  const resultsWithKeys: readonly [string, ValidatedAsyncResult<unknown>][] = [
    [MOBILE_STORAGE_KEYS.hub, hubResult],
    [MOBILE_STORAGE_KEYS.theme, themeResult],
    [MOBILE_STORAGE_KEYS.cart, cartResult],
    [MOBILE_STORAGE_KEYS.market, marketResult],
    [MOBILE_STORAGE_KEYS.timers, timersResult],
    [MOBILE_STORAGE_KEYS.timerVoiceCues, voiceResult],
    [MOBILE_STORAGE_KEYS.cookLogs, cookLogsResult],
    [MOBILE_STORAGE_KEYS.cookLogsSync, cookLogsSyncResult],
    [MOBILE_STORAGE_KEYS.prepChecks, prepChecksResult],
    [MOBILE_STORAGE_KEYS.cookSessions, cookSessionsResult],
    [MOBILE_STORAGE_KEYS.pendingGrocery, pendingGroceryResult],
  ];
  for (const [key, res] of resultsWithKeys) {
    if (res.corrupted) corruptedKeys.push(key);
  }

  let restoredSessions = cookSessionsResult.value;
  const migratedTimers: WebKitchenTimer[] = [];
  let didMigrateSessions = false;

  if (typeof storage.getAllKeys === 'function') {
    try {
      const allKeys = await storage.getAllKeys();
      const legacyKeys = allKeys.filter((k) => k.startsWith(LEGACY_COOK_KEY_PREFIX));
      if (legacyKeys.length > 0) {
        const legacyValues = await Promise.all(
          legacyKeys.map((k) => storage.getItem(k).catch(() => null)),
        );
        const existingSessionKeys = new Set(restoredSessions.map((s) => s.sessionKey));
        for (let i = 0; i < legacyKeys.length; i++) {
          const { session, timers: legacyStepTimers } = migrateLegacyCookEntry(
            legacyKeys[i],
            legacyValues[i],
            now,
            recipeById,
          );
          if (session && !existingSessionKeys.has(session.sessionKey)) {
            restoredSessions = upsertCookSession(restoredSessions, session);
            existingSessionKeys.add(session.sessionKey);
            didMigrateSessions = true;
          }
          if (legacyStepTimers.length > 0) {
            migratedTimers.push(...legacyStepTimers);
          }
        }
        await Promise.all(legacyKeys.map((k) => storage.removeItem(k).catch(() => {})));
      }
    } catch {
      // Ignore legacy migration errors so app startup proceeds cleanly.
    }
  }

  const seenTimerIds = new Set<string>();
  const combinedTimers: WebKitchenTimer[] = [];
  for (const timer of [...timersResult.value, ...migratedTimers]) {
    if (!seenTimerIds.has(timer.id)) {
      seenTimerIds.add(timer.id);
      combinedTimers.push(timer);
    }
  }

  const warning =
    corruptedKeys.length === 0
      ? null
      : corruptedKeys.length === 1
        ? 'One saved setting could not be read and was reset to its default. Your other saved kitchen data was kept.'
        : 'Some saved settings could not be read and were reset to defaults. Your other saved kitchen data was kept.';

  return {
    hubId: hubResult.value,
    themePreference: themeResult.value,
    cartItems: cartResult.value,
    marketItems: marketResult.value,
    timers: combinedTimers,
    timerVoiceCues: voiceResult.value,
    cookLogs: cookLogsResult.value,
    cookLogSyncState: cookLogsSyncResult.value,
    prepChecksByRecipe: prepChecksResult.value,
    cookSessions: restoredSessions,
    pendingGrocery: pendingGroceryResult.value,
    didMigrateSessions,
    migratedTimersCount: migratedTimers.length,
    corruptedKeys,
    warning,
  };
}
