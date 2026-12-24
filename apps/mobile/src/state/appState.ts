import { createContext, useContext } from 'react';
import type {
  CartItem,
  CookLogEntry,
  CookLogRecipeSyncStatus,
  GlobalHub,
  GlobalHubId,
  GroceryListLine,
  ShoppingItem,
  ThemePreference,
  WebKitchenTimer,
} from '@va-dunu/core';

export interface MobileGroceryRequest {
  mode: 'recipe' | 'shopping_list';
  title: string;
  servings: number;
  cookTimeMinutes: number;
  instructions?: string[];
  defaultKitProductId?: string;
  items: GroceryListLine[];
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
  startTimer: (label: string, recipeTitle: string, minutes: number) => void;
  openTimerSheet: () => void;
  pendingGroceryRequest: (MobileGroceryRequest & { requestId: string }) | null;
  prepareGroceryRequest: (req: MobileGroceryRequest) => string;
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
  startTimer: (label: string, recipeTitle: string, minutes: number) => void;
  toggleTimer: (id: string) => void;
  resetTimer: (id: string) => void;
  removeTimer: (id: string) => void;
  timerSheetOpen: boolean;
  setTimerSheetOpen: (open: boolean) => void;
  openTimerSheet: () => void;
  timerVoiceCues: boolean;
  setTimerVoiceCues: (enabled: boolean) => void;
}

export const AppStateContext = createContext<AppStateValue | null>(null);
export const KitchenTimerContext = createContext<KitchenTimerValue | null>(null);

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
