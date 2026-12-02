import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  configureVaDunuApi,
  configureVoiceEngine,
  HUB_BY_ID,
  type CartItem,
  type GlobalHub,
  type GlobalHubId,
  type KitchenTimer,
  type MarketSection,
  type ShoppingItem,
} from '@va-dunu/core';
import { triggerHaptic } from '../components/NativePrimitives';

export interface MobileGroceryRequest {
  mode: 'recipe' | 'shopping_list';
  title: string;
  servings: number;
  cookTimeMinutes: number;
  instructions?: string[];
  defaultKitProductId?: string;
  items: {
    name: string;
    quantity: number | null;
    unit: string;
    displayAmount: string;
    marketSection: MarketSection;
    sourceLabel: string;
    weightGrams?: number;
    volumeMl?: number;
    countAmount?: number;
    countUnit?: string;
  }[];
}

interface AppStateValue {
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
  pendingGroceryRequest: MobileGroceryRequest | null;
  setPendingGroceryRequest: (req: MobileGroceryRequest | null) => void;
  totalBagCount: number;
}

const AppStateContext = createContext<AppStateValue | null>(null);

const STORAGE_KEYS = {
  hub: 'va-dunu-mobile-hub',
  cart: 'va-dunu-mobile-cart',
  market: 'va-dunu-mobile-market',
};

// Configure shared @va-dunu/core API client for native/Expo and Vercel web runtimes
const isHostedWithApi =
  typeof window !== 'undefined' &&
  Boolean(window.location?.hostname) &&
  window.location.hostname !== 'localhost' &&
  window.location.hostname !== '127.0.0.1' &&
  !window.location.hostname.endsWith('github.io');

const apiBase =
  (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_API_URL) ||
  (isHostedWithApi ? '/api' : 'http://localhost:8787/api');
const mobileAudioBase = (() => {
  if (typeof window === 'undefined' || !window.location?.pathname) return '../audio';
  const match = window.location.pathname.match(/^(.*?)\/mobile(?:\/|$)/);
  if (match) {
    const prefix = match[1].replace(/\/$/, '');
    return `${prefix}/audio`;
  }
  return '/audio';
})();

configureVaDunuApi({ baseUrl: apiBase });
configureVoiceEngine({ audioBaseUrl: mobileAudioBase, apiBaseUrl: apiBase });

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [hubId, setHubIdState] = useState<GlobalHubId>('us');
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [marketItems, setMarketItems] = useState<ShoppingItem[]>([]);
  const [timers, setTimers] = useState<KitchenTimer[]>([]);
  const [pendingGroceryRequest, setPendingGroceryRequest] =
    useState<MobileGroceryRequest | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [h, c, m] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.hub),
          AsyncStorage.getItem(STORAGE_KEYS.cart),
          AsyncStorage.getItem(STORAGE_KEYS.market),
        ]);
        if (h) setHubIdState(JSON.parse(h) as GlobalHubId);
        if (c) setCartItems(JSON.parse(c) as CartItem[]);
        if (m) setMarketItems(JSON.parse(m) as ShoppingItem[]);
      } catch {
        // Ignore storage hydrate failures
      }
    })();
  }, []);

  const setHubId = useCallback((next: GlobalHubId) => {
    setHubIdState(next);
    void AsyncStorage.setItem(STORAGE_KEYS.hub, JSON.stringify(next));
  }, []);

  const addToCart = useCallback((item: Omit<CartItem, 'id'>) => {
    triggerHaptic('success');
    setCartItems((prev) => {
      const existing = prev.find(
        (x) => x.productId === item.productId && x.variantLabel === item.variantLabel
      );
      const next = existing
        ? prev.map((x) =>
            x.id === existing.id ? { ...x, quantity: x.quantity + item.quantity } : x
          )
        : [...prev, { ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }];
      void AsyncStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(next));
      return next;
    });
  }, []);

  const updateCartQty = useCallback((id: string, delta: number) => {
    setCartItems((prev) => {
      const next = prev
        .map((x) => (x.id === id ? { ...x, quantity: x.quantity + delta } : x))
        .filter((x) => x.quantity > 0);
      void AsyncStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(next));
      return next;
    });
  }, []);

  const removeCartItem = useCallback((id: string) => {
    setCartItems((prev) => {
      const next = prev.filter((x) => x.id !== id);
      void AsyncStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(next));
      return next;
    });
  }, []);

  const clearCart = useCallback(() => {
    setCartItems([]);
    void AsyncStorage.setItem(STORAGE_KEYS.cart, '[]');
  }, []);

  const addMarketItems = useCallback((items: Omit<ShoppingItem, 'id' | 'checked'>[]) => {
    triggerHaptic('light');
    setMarketItems((prev) => {
      const next = [
        ...prev,
        ...items.map((item, idx) => ({
          ...item,
          id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
          checked: false,
        })),
      ];
      void AsyncStorage.setItem(STORAGE_KEYS.market, JSON.stringify(next));
      return next;
    });
  }, []);

  const toggleMarketItem = useCallback((id: string) => {
    triggerHaptic('light');
    setMarketItems((prev) => {
      const next = prev.map((x) => (x.id === id ? { ...x, checked: !x.checked } : x));
      void AsyncStorage.setItem(STORAGE_KEYS.market, JSON.stringify(next));
      return next;
    });
  }, []);

  const clearMarket = useCallback(() => {
    setMarketItems([]);
    void AsyncStorage.setItem(STORAGE_KEYS.market, '[]');
  }, []);

  const startTimer = useCallback((label: string, recipeTitle: string, minutes: number) => {
    triggerHaptic('medium');
    const totalSeconds = Math.max(60, Math.round(minutes * 60));
    setTimers((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        label,
        recipeTitle,
        totalSeconds,
        remainingSeconds: totalSeconds,
        running: true,
        completed: false,
      },
    ]);
  }, []);

  const toggleTimer = useCallback((id: string) => {
    setTimers((prev) => prev.map((t) => (t.id === id ? { ...t, running: !t.running } : t)));
  }, []);

  const removeTimer = useCallback((id: string) => {
    setTimers((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    if (!timers.some((t) => t.running && !t.completed)) return;
    const id = setInterval(() => {
      setTimers((prev) =>
        prev.map((timer) => {
          if (!timer.running || timer.completed) return timer;
          if (timer.remainingSeconds <= 1) {
            triggerHaptic('success');
            return { ...timer, remainingSeconds: 0, running: false, completed: true };
          }
          return { ...timer, remainingSeconds: timer.remainingSeconds - 1 };
        })
      );
    }, 1000);
    return () => clearInterval(id);
  }, [timers]);

  const hub = HUB_BY_ID[hubId] || HUB_BY_ID.us;
  const totalBagCount =
    cartItems.reduce((sum, i) => sum + i.quantity, 0) +
    marketItems.filter((i) => !i.checked).length;

  return (
    <AppStateContext.Provider
      value={{
        hubId,
        hub,
        setHubId,
        cartItems,
        addToCart,
        updateCartQty,
        removeCartItem,
        clearCart,
        marketItems,
        addMarketItems,
        toggleMarketItem,
        clearMarket,
        timers,
        startTimer,
        toggleTimer,
        removeTimer,
        pendingGroceryRequest,
        setPendingGroceryRequest,
        totalBagCount,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState(): AppStateValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used inside AppStateProvider');
  return ctx;
}
