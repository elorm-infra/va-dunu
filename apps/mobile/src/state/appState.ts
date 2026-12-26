import { createContext, useContext } from 'react';
import type {
  BasketOverrideState,
  CartItem,
  CookingContextHandoff,
  CookingUnitSystem,
  CookLogEntry,
  CookLogRecipeSyncStatus,
  CookTimerMetadata,
  GlobalHub,
  GlobalHubId,
  GroceryListLine,
  ShoppingItem,
  ThemePreference,
  WebKitchenTimer,
} from '@va-dunu/core';
import type { CookSessionRecord, CookTrackMode } from '../navigation/cookSessionRegistry';

export interface MobileGroceryRequest {
  mode: 'recipe' | 'shopping_list';
  title: string;
  servings: number;
  cookTimeMinutes: number;
  instructions?: string[];
  defaultKitProductId?: string;
  unitSystem?: CookingUnitSystem;
  items: GroceryListLine[];
}

export interface PendingDinnerClockHandoff {
  dish: CookingContextHandoff;
  nonce: number;
}

export interface AppStateValue {
  hubId: GlobalHubId;
  hub: GlobalHub;
  setHubId: (id: GlobalHubId) => void;
  themePreference: ThemePreference;
  setThemePreference: (pref: ThemePreference) => void;
  cartItems: CartItem[];
  addToCart: (item: Omit<CartItem, 'id'>) => void;
  updateCartQty: (id: string, delta: number) => void;
  removeCartItem: (id: string) => void;
  clearCart: () => void;
  marketItems: ShoppingItem[];
  addMarketItems: (items: Omit<ShoppingItem, 'id' | 'checked'>[]) => void;
  toggleMarketItem: (id: string) => void;
  removeMarketItem: (id: string) => void;
  clearCheckedMarket: () => void;
  clearMarket: (options?: { deferPersist?: boolean }) => void;
  restoreMarketItems: (items: ShoppingItem[]) => void;
  finalizeClearMarket: () => void;
  startTimer: (label: string, recipeTitle: string, minutes: number, cookMeta?: CookTimerMetadata) => void;
  openTimerSheet: () => void;
  pendingGroceryRequest: (MobileGroceryRequest & { requestId: string }) | null;
  pendingGroceryOverrides: BasketOverrideState;
  pendingGroceryProviderId: string | undefined;
  groceryHydrated: boolean;
  prepareGroceryRequest: (req: MobileGroceryRequest) => string;
  updatePendingGroceryOverrides: (updater: (prev: BasketOverrideState) => BasketOverrideState) => void;
  setPendingGroceryProviderId: (providerId: string | undefined) => void;
  pendingDinnerClockHandoff: PendingDinnerClockHandoff | null;
  queueDinnerClockHandoff: (handoff: CookingContextHandoff) => void;
  clearDinnerClockHandoff: (nonce?: number) => void;
  totalBagCount: number;
  cookLogs: Record<string, CookLogEntry>;
  cookLogsEnabled: boolean;
  cookLogSyncStatus: Record<string, CookLogRecipeSyncStatus>;
  saveCookLog: (entry: CookLogEntry) => void;
  removeCookLog: (recipeId: string) => void;
  retryCookLogSync: (recipeId: string) => void;
  prepChecksByRecipe: Record<string, string[]>;
  togglePrepCheck: (recipeId: string, ingredientName: string) => void;
  clearPrepChecks: (recipeId: string) => void;
  storageWarning: string | null;
  dismissStorageWarning: () => void;
}

export interface KitchenTimerValue {
  timers: WebKitchenTimer[];
  startTimer: (label: string, recipeTitle: string, minutes: number, cookMeta?: CookTimerMetadata) => void;
  toggleTimer: (id: string) => void;
  resetTimer: (id: string) => void;
  removeTimer: (id: string) => void;
  clearSessionTimers: (sessionKey: string) => number;
  timerSheetOpen: boolean;
  setTimerSheetOpen: (open: boolean) => void;
  openTimerSheet: () => void;
  timerVoiceCues: boolean;
  setTimerVoiceCues: (enabled: boolean) => void;
}

export interface CookSessionValue {
  sessions: CookSessionRecord[];
  hydrated: boolean;
  getSession: (sessionKey: string) => CookSessionRecord | undefined;
  getSessionsForRecipe: (recipeId: string) => CookSessionRecord[];
  saveSessionStep: (input: {
    recipeId: string;
    guests: number;
    mode: CookTrackMode;
    step: number;
  }) => void;
  restartSession: (sessionKey: string) => number;
  finishSession: (sessionKey: string) => number;
  discardSession: (sessionKey: string) => number;
}

export const AppStateContext = createContext<AppStateValue | null>(null);
export const KitchenTimerContext = createContext<KitchenTimerValue | null>(null);
export const CookSessionContext = createContext<CookSessionValue | null>(null);

export function useAppState(): AppStateValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used inside AppStateProvider');
  return ctx;
}

export function useKitchenTimers(): KitchenTimerValue {
  const ctx = useContext(KitchenTimerContext);
  if (!ctx) throw new Error('useKitchenTimers must be used inside AppStateProvider');
  return ctx;
}

export function useCookSessions(): CookSessionValue {
  const ctx = useContext(CookSessionContext);
  if (!ctx) throw new Error('useCookSessions must be used inside AppStateProvider');
  return ctx;
}
