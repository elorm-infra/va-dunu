import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Speech from 'expo-speech';
import {
  appendFreshListItems,
  checkBackendHealth,
  clearPendingCookLogOp,
  configureVaDunuApi,
  configureVoiceEngine,
  createEmptyCookLogSyncState,
  deleteCookLogFromBackend,
  fetchCookLogs,
  HUB_BY_ID,
  makeWebTimer,
  normalizeForSpeech,
  pickBestWebVoice,
  playTimerChime,
  readCookLogSyncState,
  readWebTimers,
  reconcileCookLogsWithServer,
  recordPendingCookLogDelete,
  recordPendingCookLogSave,
  resetWebTimer,
  shouldPersistWebTimers,
  speakPronunciation,
  syncCookLogToBackend,
  tickWebTimer,
  toggleWebTimer,
  type CartItem,
  type CookLogEntry,
  type CookLogRecipeSyncStatus,
  type CookLogSyncState,
  type GlobalHub,
  type GlobalHubId,
  type GroceryListLine,
  type ShoppingItem,
  type WebKitchenTimer,
} from '@va-dunu/core';
import { triggerHaptic } from '../components/NativePrimitives';

export interface MobileGroceryRequest {
  mode: 'recipe' | 'shopping_list';
  title: string;
  servings: number;
  cookTimeMinutes: number;
  instructions?: string[];
  defaultKitProductId?: string;
  items: GroceryListLine[];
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

const AppStateContext = createContext<AppStateValue | null>(null);
const KitchenTimerContext = createContext<KitchenTimerValue | null>(null);

const STORAGE_KEYS = {
  hub: 'va-dunu-mobile-hub',
  cart: 'va-dunu-mobile-cart',
  market: 'va-dunu-mobile-market',
  timers: 'va-dunu-mobile-timers',
  timerVoiceCues: 'va-dunu-mobile-timer-voice-cues',
  cookLogs: 'va-dunu-mobile-cooklogs',
  cookLogsSync: 'va-dunu-mobile-cooklogs-sync',
  prepChecks: 'va-dunu-mobile-prep-checks',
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
  const [timers, setTimers] = useState<WebKitchenTimer[]>([]);
  const [cookLogs, setCookLogs] = useState<Record<string, CookLogEntry>>({});
  const [cookLogSyncState, setCookLogSyncState] = useState<CookLogSyncState>(createEmptyCookLogSyncState);
  const [cookLogSyncStatus, setCookLogSyncStatus] = useState<Record<string, CookLogRecipeSyncStatus>>({});
  const [cookLogsEnabled, setCookLogsEnabled] = useState(false);
  const [prepChecksByRecipe, setPrepChecksByRecipe] = useState<Record<string, string[]>>({});
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const cookLogsRef = useRef(cookLogs);
  cookLogsRef.current = cookLogs;
  const cookLogSyncStateRef = useRef(cookLogSyncState);
  cookLogSyncStateRef.current = cookLogSyncState;
  const [timerSheetOpen, setTimerSheetOpen] = useState(false);
  const [timerVoiceCues, setTimerVoiceCuesState] = useState(true);
  const timersHydratedRef = useRef(false);
  const previousTimersRef = useRef<WebKitchenTimer[] | null>(null);
  const bestNativeVoiceRef = useRef<string | undefined>(undefined);
  const [pendingGroceryRequest, setPendingGroceryRequest] =
    useState<(MobileGroceryRequest & { requestId: string }) | null>(null);

  const openTimerSheet = useCallback(() => {
    setTimerSheetOpen(true);
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    void Speech.getAvailableVoicesAsync()
      .then((voices) => {
        const rankedInput = voices.map((v) => ({
          name: `${v.name || ''} ${v.quality === Speech.VoiceQuality.Enhanced ? 'Enhanced' : ''}`.trim(),
          lang: v.language || 'en-US',
          voiceURI: v.identifier,
        }));
        const chosen = pickBestWebVoice(rankedInput);
        if (chosen) bestNativeVoiceRef.current = chosen.voiceURI;
      })
      .catch(() => {});
  }, []);

  const prepareGroceryRequest = useCallback((req: MobileGroceryRequest) => {
    const requestId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setPendingGroceryRequest({ ...req, requestId });
    return requestId;
  }, []);

  const persistMobileStorage = useCallback((key: string, value: string) => {
    void AsyncStorage.setItem(key, value).catch(() => {
      setStorageWarning('Device storage is full or unavailable. Changes stay active in this session.');
    });
  }, []);

  const dismissStorageWarning = useCallback(() => {
    setStorageWarning(null);
  }, []);

  const syncCookLogEntry = useCallback(
    async (entry: CookLogEntry) => {
      setCookLogSyncStatus((prev) => ({
        ...prev,
        [entry.recipeId]: { state: 'syncing', pendingOp: 'save' },
      }));
      const ok = await syncCookLogToBackend(entry);
      if (ok) {
        setCookLogSyncState((prev) => {
          const next = clearPendingCookLogOp(prev, entry.recipeId, 'save');
          persistMobileStorage(STORAGE_KEYS.cookLogsSync, JSON.stringify(next));
          return next;
        });
        setCookLogSyncStatus((prev) => ({
          ...prev,
          [entry.recipeId]: { state: 'synced' },
        }));
      } else {
        setCookLogSyncStatus((prev) => ({
          ...prev,
          [entry.recipeId]: {
            state: 'error',
            pendingOp: 'save',
            error: 'Could not sync your kitchen journal. Your changes stay saved on this device.',
          },
        }));
      }
      return ok;
    },
    [persistMobileStorage]
  );

  const deleteCookLogEntry = useCallback(
    async (recipeId: string) => {
      setCookLogSyncStatus((prev) => ({
        ...prev,
        [recipeId]: { state: 'syncing', pendingOp: 'delete' },
      }));
      const ok = await deleteCookLogFromBackend(recipeId);
      if (ok) {
        setCookLogSyncState((prev) => {
          const next = clearPendingCookLogOp(prev, recipeId, 'delete');
          persistMobileStorage(STORAGE_KEYS.cookLogsSync, JSON.stringify(next));
          return next;
        });
        setCookLogSyncStatus((prev) => ({
          ...prev,
          [recipeId]: { state: 'idle' },
        }));
      } else {
        setCookLogSyncStatus((prev) => ({
          ...prev,
          [recipeId]: {
            state: 'error',
            pendingOp: 'delete',
            error: 'Could not remove this cook log from the server. It stays cleared here until sync succeeds.',
          },
        }));
      }
      return ok;
    },
    [persistMobileStorage]
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let hydratedCookLogs: Record<string, CookLogEntry> = {};
      let hydratedSyncState = createEmptyCookLogSyncState();
      try {
        const [h, c, m, rawTimers, rawVoice, rawCookLogs, rawCookLogsSync, rawPrepChecks] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.hub),
          AsyncStorage.getItem(STORAGE_KEYS.cart),
          AsyncStorage.getItem(STORAGE_KEYS.market),
          AsyncStorage.getItem(STORAGE_KEYS.timers),
          AsyncStorage.getItem(STORAGE_KEYS.timerVoiceCues),
          AsyncStorage.getItem(STORAGE_KEYS.cookLogs),
          AsyncStorage.getItem(STORAGE_KEYS.cookLogsSync),
          AsyncStorage.getItem(STORAGE_KEYS.prepChecks),
        ]);
        if (cancelled) return;
        if (h) setHubIdState(JSON.parse(h) as GlobalHubId);
        if (c) setCartItems(JSON.parse(c) as CartItem[]);
        if (m) setMarketItems(JSON.parse(m) as ShoppingItem[]);
        if (rawVoice !== null) {
          const parsedVoice = JSON.parse(rawVoice);
          if (typeof parsedVoice === 'boolean') setTimerVoiceCuesState(parsedVoice);
        }
        if (rawCookLogs) {
          const parsedLogs = JSON.parse(rawCookLogs);
          if (parsedLogs && typeof parsedLogs === 'object' && !Array.isArray(parsedLogs)) {
            hydratedCookLogs = parsedLogs as Record<string, CookLogEntry>;
            setCookLogs(hydratedCookLogs);
          }
        }
        if (rawCookLogsSync) {
          hydratedSyncState = readCookLogSyncState(JSON.parse(rawCookLogsSync));
          setCookLogSyncState(hydratedSyncState);
        }
        if (rawPrepChecks) {
          const parsedChecks = JSON.parse(rawPrepChecks);
          if (parsedChecks && typeof parsedChecks === 'object' && !Array.isArray(parsedChecks)) {
            setPrepChecksByRecipe(parsedChecks as Record<string, string[]>);
          }
        }
        const restored = readWebTimers(rawTimers, Date.now());
        if (restored.length > 0) {
          setTimers((prev) => {
            const seen = new Set(prev.map((timer) => timer.id));
            const merged = [...prev, ...restored.filter((timer) => !seen.has(timer.id))];
            previousTimersRef.current = merged;
            return merged;
          });
        }
      } catch {
        // Ignore storage hydrate failures
      } finally {
        timersHydratedRef.current = true;
      }

      const health = await checkBackendHealth();
      if (cancelled) return;
      const enabled = Boolean(health.connected && health.cookLogsEnabled);
      setCookLogsEnabled(enabled);
      if (!enabled) return;

      const serverLogs = await fetchCookLogs();
      if (cancelled || !serverLogs) return;
      const { merged, toPush, toDelete } = reconcileCookLogsWithServer(
        { ...hydratedCookLogs, ...cookLogsRef.current },
        serverLogs,
        {
          pendingSaves: { ...hydratedSyncState.pendingSaves, ...cookLogSyncStateRef.current.pendingSaves },
          pendingDeletes: { ...hydratedSyncState.pendingDeletes, ...cookLogSyncStateRef.current.pendingDeletes },
          lastWriteAt: { ...hydratedSyncState.lastWriteAt, ...cookLogSyncStateRef.current.lastWriteAt },
        }
      );
      setCookLogs(merged);
      persistMobileStorage(STORAGE_KEYS.cookLogs, JSON.stringify(merged));
      setCookLogSyncStatus((prev) => {
        const next = { ...prev };
        for (const id of Object.keys(merged)) {
          if (!next[id] || next[id].state === 'idle') {
            next[id] = { state: 'synced' };
          }
        }
        return next;
      });
      for (const recipeId of toDelete) {
        void deleteCookLogEntry(recipeId);
      }
      for (const entry of toPush) {
        void syncCookLogEntry(entry);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [deleteCookLogEntry, persistMobileStorage, syncCookLogEntry]);

  const saveCookLog = useCallback(
    (entry: CookLogEntry) => {
      const updatedAt = entry.updatedAt || new Date().toISOString();
      const stamped: CookLogEntry = { ...entry, updatedAt };
      setCookLogs((prev) => {
        const next = { ...prev, [stamped.recipeId]: stamped };
        persistMobileStorage(STORAGE_KEYS.cookLogs, JSON.stringify(next));
        return next;
      });
      setCookLogSyncState((prev) => {
        const next = recordPendingCookLogSave(prev, stamped.recipeId, updatedAt);
        persistMobileStorage(STORAGE_KEYS.cookLogsSync, JSON.stringify(next));
        return next;
      });
      if (cookLogsEnabled) {
        void syncCookLogEntry(stamped);
      }
    },
    [cookLogsEnabled, persistMobileStorage, syncCookLogEntry]
  );

  const removeCookLog = useCallback(
    (recipeId: string) => {
      const deletedAt = new Date().toISOString();
      setCookLogs((prev) => {
        if (!(recipeId in prev)) return prev;
        const next = { ...prev };
        delete next[recipeId];
        persistMobileStorage(STORAGE_KEYS.cookLogs, JSON.stringify(next));
        return next;
      });
      setCookLogSyncState((prev) => {
        const next = recordPendingCookLogDelete(prev, recipeId, deletedAt);
        persistMobileStorage(STORAGE_KEYS.cookLogsSync, JSON.stringify(next));
        return next;
      });
      if (cookLogsEnabled) {
        void deleteCookLogEntry(recipeId);
      }
    },
    [cookLogsEnabled, deleteCookLogEntry, persistMobileStorage]
  );

  const retryCookLogSync = useCallback(
    (recipeId: string) => {
      const syncState = cookLogSyncStateRef.current;
      if (syncState.pendingDeletes[recipeId]) {
        void deleteCookLogEntry(recipeId);
        return;
      }
      const entry = cookLogsRef.current[recipeId];
      if (entry) {
        void syncCookLogEntry(entry);
      }
    },
    [deleteCookLogEntry, syncCookLogEntry]
  );

  const togglePrepCheck = useCallback(
    (recipeId: string, ingredientName: string) => {
      triggerHaptic('light');
      setPrepChecksByRecipe((prev) => {
        const current = prev[recipeId] || [];
        const nextList = current.includes(ingredientName)
          ? current.filter((item) => item !== ingredientName)
          : [...current, ingredientName];
        const next = { ...prev };
        if (nextList.length === 0) {
          delete next[recipeId];
        } else {
          next[recipeId] = nextList;
        }
        persistMobileStorage(STORAGE_KEYS.prepChecks, JSON.stringify(next));
        return next;
      });
    },
    [persistMobileStorage]
  );

  const clearPrepChecks = useCallback(
    (recipeId: string) => {
      triggerHaptic('light');
      setPrepChecksByRecipe((prev) => {
        if (!(recipeId in prev)) return prev;
        const next = { ...prev };
        delete next[recipeId];
        persistMobileStorage(STORAGE_KEYS.prepChecks, JSON.stringify(next));
        return next;
      });
    },
    [persistMobileStorage]
  );

  const setTimerVoiceCues = useCallback((enabled: boolean) => {
    setTimerVoiceCuesState(enabled);
    void AsyncStorage.setItem(STORAGE_KEYS.timerVoiceCues, JSON.stringify(enabled));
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
      const next = appendFreshListItems(prev, items);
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
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const nextTimer = makeWebTimer(id, label, recipeTitle, totalSeconds, Date.now());
    setTimers((prev) => [...prev, nextTimer]);
  }, []);

  const toggleTimer = useCallback((id: string) => {
    triggerHaptic('light');
    const now = Date.now();
    setTimers((prev) => prev.map((t) => (t.id === id ? toggleWebTimer(t, now) : t)));
  }, []);

  const resetTimer = useCallback((id: string) => {
    triggerHaptic('light');
    setTimers((prev) => prev.map((t) => (t.id === id ? resetWebTimer(t) : t)));
  }, []);

  const removeTimer = useCallback((id: string) => {
    triggerHaptic('light');
    setTimers((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const hasRunningTimers = timers.some((t) => t.running && !t.completed);

  useEffect(() => {
    if (!hasRunningTimers) return;
    const sync = () => {
      const now = Date.now();
      setTimers((prev) => {
        const next = prev.map((timer) => tickWebTimer(timer, now));
        return next.every((timer, index) => timer === prev[index]) ? prev : next;
      });
    };
    sync();
    const interval = setInterval(sync, 250);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });

    const handleWebResume = () => sync();
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('pageshow', handleWebResume);
      window.addEventListener('focus', handleWebResume);
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', handleWebResume);
      }
    }

    return () => {
      clearInterval(interval);
      subscription.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('pageshow', handleWebResume);
        window.removeEventListener('focus', handleWebResume);
        if (typeof document !== 'undefined') {
          document.removeEventListener('visibilitychange', handleWebResume);
        }
      }
    };
  }, [hasRunningTimers]);

  useEffect(() => {
    const previous = previousTimersRef.current;
    const newlyCompleted = previous
      ? timers.filter(
          (timer) =>
            timer.completed &&
            previous.some((prior) => prior.id === timer.id && !prior.completed)
        )
      : [];

    if (
      newlyCompleted.length > 0 &&
      (AppState.currentState === 'active' || Platform.OS === 'web')
    ) {
      triggerHaptic('success');
      if (Platform.OS === 'web') {
        playTimerChime();
      }
      if (timerVoiceCues) {
        const message =
          newlyCompleted.length === 1
            ? `${newlyCompleted[0].label} timer is done. Check the food before moving on.`
            : `${newlyCompleted.length} kitchen timers are done. Check the food before moving on.`;
        if (Platform.OS === 'web') {
          speakPronunciation(message);
        } else {
          try {
            Speech.speak(normalizeForSpeech(message), {
              rate: 0.98,
              pitch: 1.0,
              voice: bestNativeVoiceRef.current,
            });
          } catch {
            // Ignore speech synthesis failures on restricted devices
          }
        }
      }
    }

    previousTimersRef.current = timers;

    if (!timersHydratedRef.current) return;
    if (shouldPersistWebTimers(previous, timers)) {
      void AsyncStorage.setItem(STORAGE_KEYS.timers, JSON.stringify(timers));
    }
  }, [timers, timerVoiceCues]);

  const hub = HUB_BY_ID[hubId] || HUB_BY_ID.us;
  const totalBagCount = useMemo(
    () =>
      cartItems.reduce((sum, i) => sum + i.quantity, 0) +
      marketItems.filter((i) => !i.checked).length,
    [cartItems, marketItems]
  );

  const appStateValue = useMemo<AppStateValue>(
    () => ({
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
      startTimer,
      openTimerSheet,
      pendingGroceryRequest,
      prepareGroceryRequest,
      totalBagCount,
      cookLogs,
      cookLogsEnabled,
      cookLogSyncStatus,
      saveCookLog,
      removeCookLog,
      retryCookLogSync,
      prepChecksByRecipe,
      togglePrepCheck,
      clearPrepChecks,
      storageWarning,
      dismissStorageWarning,
    }),
    [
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
      startTimer,
      openTimerSheet,
      pendingGroceryRequest,
      prepareGroceryRequest,
      totalBagCount,
      cookLogs,
      cookLogsEnabled,
      cookLogSyncStatus,
      saveCookLog,
      removeCookLog,
      retryCookLogSync,
      prepChecksByRecipe,
      togglePrepCheck,
      clearPrepChecks,
      storageWarning,
      dismissStorageWarning,
    ]
  );

  const kitchenTimerValue = useMemo<KitchenTimerValue>(
    () => ({
      timers,
      startTimer,
      toggleTimer,
      resetTimer,
      removeTimer,
      timerSheetOpen,
      setTimerSheetOpen,
      openTimerSheet,
      timerVoiceCues,
      setTimerVoiceCues,
    }),
    [
      timers,
      startTimer,
      toggleTimer,
      resetTimer,
      removeTimer,
      timerSheetOpen,
      setTimerSheetOpen,
      openTimerSheet,
      timerVoiceCues,
      setTimerVoiceCues,
    ]
  );

  return (
    <AppStateContext.Provider value={appStateValue}>
      <KitchenTimerContext.Provider value={kitchenTimerValue}>
        {children}
      </KitchenTimerContext.Provider>
    </AppStateContext.Provider>
  );
}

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
