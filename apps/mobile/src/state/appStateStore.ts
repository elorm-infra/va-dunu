import { createContext, useContext } from 'react';
import type {
  CartItem,
  GlobalHub,
  GlobalHubId,
  GroceryListLine,
  KitchenTimer,
  ShoppingItem,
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
  cartItems: CartItem[];
  addToCart: (item: Omit<CartItem, 'id'>) => void;
  updateCartQty: (id: string, delta: number) => void;
  removeCartItem: (id: string) => void;
  clearCart: () => void;
  marketItems: ShoppingItem[];
  addMarketItems: (items: Omit<ShoppingItem, 'id' | 'checked'>[]) => void;
  toggleMarketItem: (id: string) => void;
  clearMarket: () => void;
  timers: KitchenTimer[];
  startTimer: (label: string, recipeTitle: string, minutes: number) => void;
  toggleTimer: (id: string) => void;
  removeTimer: (id: string) => void;
  pendingGroceryRequest: (MobileGroceryRequest & { requestId: string }) | null;
  prepareGroceryRequest: (req: MobileGroceryRequest) => string;
  totalBagCount: number;
}

export const AppStateContext = createContext<AppStateValue | null>(null);

export function useAppState(): AppStateValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used inside AppStateProvider');
  return ctx;
}
