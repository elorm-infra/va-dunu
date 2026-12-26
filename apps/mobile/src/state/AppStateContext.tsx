import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Speech from 'expo-speech';
import {
  appendFreshListItems,
  checkBackendHealth,
  configureVaDunuApi,
  configureVoiceEngine,
  createCookLogSyncController,
  createEmptyCookLogSyncState,
  deleteCookLogFromBackend,
  fetchCookLogs,
  HUB_BY_ID,
  makeWebTimer,
  normalizeCookingContextHandoff,
  normalizeForSpeech,
  pickBestWebVoice,
  playTimerChime,
  readCookLogSyncState,
  readThemePreference,
  readWebTimers,
  RECIPE_BY_ID,
  resetWebTimer,
  shouldPersistWebTimers,
  speakPronunciation,
  syncCookLogToBackend,
  tickWebTimer,
  toggleWebTimer,
  updateCartItemQuantity,
  type BasketOverrideState,
  type CartItem,
  type CookingContextHandoff,
  type CookLogEntry,
  type CookTimerMetadata,
  type GlobalHubId,
  type ShoppingItem,
  type ThemePreference,
  type WebKitchenTimer,
} from '@va-dunu/core';
import { triggerHaptic } from '../components/nativePrimitiveHelpers';
import {
  computeCookPlanSignature,
  makeCookSessionKey,
  makeCookStepTimerId,
  makeLegacyCookStorageKey,
  removeCookSession,
  resetCookSessionStep,
  serializeCookSessionRegistry,
  upsertCookSession,
  type CookSessionRecord,
  type CookTrackMode,
} from '../navigation/cookSessionRegistry';
import {
  hydrateMobileStorage,
  MOBILE_STORAGE_KEYS as STORAGE_KEYS,
  safeSetAsyncStorageItem,
} from './mobileStorage';
import {
  AppStateContext,
  CookSessionContext,
  KitchenTimerContext,
  type AppStateValue,
  type CookSessionValue,
  type KitchenTimerValue,
  type MobileGroceryRequest,
  type PendingDinnerClockHandoff,
} from './appState';
import {
  EMPTY_GROCERY_OVERRIDES,
  readPersistedGroceryState,
  serializePersistedGroceryState,
  type PersistedGroceryState,
} from './groceryPersistence';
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
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>('system');
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [marketItems, setMarketItems] = useState<ShoppingItem[]>([]);
  const marketItemsRef = useRef<ShoppingItem[]>(marketItems);
  useEffect(() => {
    marketItemsRef.current = marketItems;
  }, [marketItems]);
  const [timers, setTimers] = useState<WebKitchenTimer[]>([]);
  const [prepChecksByRecipe, setPrepChecksByRecipe] = useState<Record<string, string[]>>({});
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [cookSessions, setCookSessions] = useState<CookSessionRecord[]>([]);
  const [cookSessionsHydrated, setCookSessionsHydrated] = useState(false);
  const [timerSheetOpen, setTimerSheetOpen] = useState(false);
  const [timerVoiceCues, setTimerVoiceCuesState] = useState(true);
  const timersHydratedRef = useRef(false);
  const previousTimersRef = useRef<WebKitchenTimer[] | null>(null);
  const timersRef = useRef<WebKitchenTimer[]>([]);
  const bestNativeVoiceRef = useRef<string | undefined>(undefined);
  const [pendingGroceryState, setPendingGroceryState] = useState<PersistedGroceryState | null>(null);
  const [groceryHydrated, setGroceryHydrated] = useState(false);
  const [pendingDinnerClockHandoff, setPendingDinnerClockHandoff] = useState<PendingDinnerClockHandoff | null>(null);
  const dinnerHandoffNonceRef = useRef(0);

  const queueDinnerClockHandoff = useCallback((handoff: CookingContextHandoff) => {
    const normalized = normalizeCookingContextHandoff(
      handoff,
      (recipeId) => (Object.hasOwn(RECIPE_BY_ID, recipeId) ? RECIPE_BY_ID[recipeId] : undefined)
    );
    if (!normalized) return;
    dinnerHandoffNonceRef.current += 1;
    setPendingDinnerClockHandoff({
      dish: normalized,
      nonce: dinnerHandoffNonceRef.current,
    });
  }, []);

  const clearDinnerClockHandoff = useCallback((nonce?: number) => {
    setPendingDinnerClockHandoff((prev) => {
      if (!prev) return null;
      if (nonce !== undefined && prev.nonce !== nonce) return prev;
      return null;
    });
  }, []);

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

  const persistMobileStorage = useCallback((key: string, value: string) => {
    void safeSetAsyncStorageItem(key, value, AsyncStorage).then((ok) => {
      if (!ok) {
        setStorageWarning(
          'Device storage is full or unavailable. Your active timers and grocery list stay active in this session, but changes may not save after reload.'
        );
      }
    });
  }, []);

  const prepareGroceryRequest = useCallback(
    (req: MobileGroceryRequest) => {
      const requestId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const next: PersistedGroceryState = {
        request: { ...req, requestId },
        excludedOverrides: {},
        packOverrides: {},
      };
      setPendingGroceryState(next);
      persistMobileStorage(STORAGE_KEYS.pendingGrocery, serializePersistedGroceryState(next));
      return requestId;
    },
    [persistMobileStorage]
  );

  const updatePendingGroceryOverrides = useCallback(
    (updater: (prev: BasketOverrideState) => BasketOverrideState) => {
      setPendingGroceryState((prev) => {
        if (!prev) return prev;
        const nextOverrides = updater({
          excludedOverrides: prev.excludedOverrides,
          packOverrides: prev.packOverrides,
        });
        const next: PersistedGroceryState = {
          ...prev,
          excludedOverrides: nextOverrides.excludedOverrides,
          packOverrides: nextOverrides.packOverrides,
        };
        persistMobileStorage(STORAGE_KEYS.pendingGrocery, serializePersistedGroceryState(next));
        return next;
      });
    },
    [persistMobileStorage]
  );

  const setPendingGroceryProviderId = useCallback(
    (providerId: string | undefined) => {
      setPendingGroceryState((prev) => {
        if (!prev || prev.selectedProviderId === providerId) return prev;
        const next: PersistedGroceryState = {
          ...prev,
          ...(providerId ? { selectedProviderId: providerId } : { selectedProviderId: undefined }),
        };
        persistMobileStorage(STORAGE_KEYS.pendingGrocery, serializePersistedGroceryState(next));
        return next;
      });
    },
    [persistMobileStorage]
  );

  const dismissStorageWarning = useCallback(() => {
    setStorageWarning(null);
  }, []);

  const cookLogController = useMemo(
    () =>
      createCookLogSyncController({
        storage: {
          saveCookLogs: (nextLogs) => {
            persistMobileStorage(STORAGE_KEYS.cookLogs, JSON.stringify(nextLogs));
          },
          saveSyncState: (nextSyncState) => {
            persistMobileStorage(STORAGE_KEYS.cookLogsSync, JSON.stringify(nextSyncState));
          },
        },
        api: {
          checkBackendHealth,
          fetchCookLogs,
          syncCookLogToBackend,
          deleteCookLogFromBackend,
        },
      }),
    [persistMobileStorage]
  );

  const {
    cookLogs,
    syncStatus: cookLogSyncStatus,
    cookLogsEnabled,
  } = useSyncExternalStore(cookLogController.subscribe, cookLogController.getSnapshot);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let hydratedCookLogs: Record<string, CookLogEntry> = {};
      let hydratedSyncState = createEmptyCookLogSyncState();
      try {
        const [hydrated, rawPendingGrocery] = await Promise.all([
          hydrateMobileStorage(AsyncStorage, RECIPE_BY_ID, Date.now()),
          AsyncStorage.getItem(STORAGE_KEYS.pendingGrocery).catch(() => null),
        ]);
        if (cancelled) return;

        setHubIdState(hydrated.hubId);
        setThemePreferenceState(hydrated.themePreference);
        setCartItems(hydrated.cartItems);
        setMarketItems(hydrated.marketItems);
        setTimerVoiceCuesState(hydrated.timerVoiceCues);

        hydratedCookLogs = hydrated.cookLogs;
        hydratedSyncState = hydrated.cookLogSyncState;
        cookLogController.hydrate(hydratedCookLogs, hydratedSyncState);
        if (Object.keys(hydrated.prepChecksByRecipe).length > 0) {
          setPrepChecksByRecipe(hydrated.prepChecksByRecipe);
        }
        const restoredGrocery = readPersistedGroceryState(rawPendingGrocery);
        if (restoredGrocery) {
          setPendingGroceryState((prev) => prev ?? restoredGrocery);
        }

        if (hydrated.warning) {
          setStorageWarning(hydrated.warning);
        }

        if (hydrated.didMigrateSessions) {
          persistMobileStorage(
            STORAGE_KEYS.cookSessions,
            serializeCookSessionRegistry(hydrated.cookSessions),
          );
        }

        if (hydrated.cookSessions.length > 0) {
          setCookSessions((prev) => {
            const seen = new Set(prev.map((s) => s.sessionKey));
            const merged = [...prev, ...hydrated.cookSessions.filter((s) => !seen.has(s.sessionKey))];
            return merged.sort((a, b) => b.updatedAt - a.updatedAt);
          });
        }

        if (hydrated.timers.length > 0) {
          setTimers((prev) => {
            const seen = new Set(prev.map((timer) => timer.id));
            const merged = [...prev];
            for (const timer of hydrated.timers) {
              if (!seen.has(timer.id)) {
                seen.add(timer.id);
                merged.push(timer);
              }
            }
            previousTimersRef.current = merged;
            timersRef.current = merged;
            if (hydrated.migratedTimersCount > 0) {
              persistMobileStorage(STORAGE_KEYS.timers, JSON.stringify(merged));
            }
            return merged;
          });
        }
      } catch {
        // Ignore unexpected hydration failures so app startup proceeds cleanly
      } finally {
        timersHydratedRef.current = true;
        setCookSessionsHydrated(true);
        setGroceryHydrated(true);
      }

      if (cancelled) return;
      await cookLogController.reconcileWithBackend();
    })();
    return () => {
      cancelled = true;
      cookLogController.dispose();
    };
  }, [cookLogController]);

  const saveCookLog = useCallback(
    (entry: CookLogEntry) => {
      void cookLogController.saveCookLog(entry);
    },
    [cookLogController]
  );

  const removeCookLog = useCallback(
    (recipeId: string) => {
      void cookLogController.removeCookLog(recipeId);
    },
    [cookLogController]
  );

  const retryCookLogSync = useCallback(
    (recipeId: string) => {
      void cookLogController.retryCookLogSync(recipeId);
    },
    [cookLogController]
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
    persistMobileStorage(STORAGE_KEYS.timerVoiceCues, JSON.stringify(enabled));
  }, [persistMobileStorage]);

  const setHubId = useCallback((next: GlobalHubId) => {
    setHubIdState(next);
    persistMobileStorage(STORAGE_KEYS.hub, JSON.stringify(next));
  }, [persistMobileStorage]);

  const setThemePreference = useCallback((next: ThemePreference) => {
    setThemePreferenceState(next);
    persistMobileStorage(STORAGE_KEYS.theme, JSON.stringify(next));
  }, [persistMobileStorage]);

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
      persistMobileStorage(STORAGE_KEYS.cart, JSON.stringify(next));
      return next;
    });
  }, [persistMobileStorage]);

  const updateCartQty = useCallback((id: string, delta: number) => {
    setCartItems((prev) => {
      const next = updateCartItemQuantity(prev, id, delta);
      persistMobileStorage(STORAGE_KEYS.cart, JSON.stringify(next));
      return next;
    });
  }, [persistMobileStorage]);

  const removeCartItem = useCallback((id: string) => {
    setCartItems((prev) => {
      const next = prev.filter((x) => x.id !== id);
      persistMobileStorage(STORAGE_KEYS.cart, JSON.stringify(next));
      return next;
    });
  }, [persistMobileStorage]);

  const clearCart = useCallback(() => {
    setCartItems([]);
    persistMobileStorage(STORAGE_KEYS.cart, '[]');
  }, [persistMobileStorage]);

  const addMarketItems = useCallback((items: Omit<ShoppingItem, 'id' | 'checked'>[]) => {
    triggerHaptic('light');
    setMarketItems((prev) => {
      const next = appendFreshListItems(prev, items);
      persistMobileStorage(STORAGE_KEYS.market, JSON.stringify(next));
      return next;
    });
  }, [persistMobileStorage]);

  const toggleMarketItem = useCallback((id: string) => {
    triggerHaptic('light');
    setMarketItems((prev) => {
      const next = prev.map((x) => (x.id === id ? { ...x, checked: !x.checked } : x));
      persistMobileStorage(STORAGE_KEYS.market, JSON.stringify(next));
      return next;
    });
  }, [persistMobileStorage]);

  const removeMarketItem = useCallback((id: string) => {
    triggerHaptic('light');
    setMarketItems((prev) => {
      const next = prev.filter((x) => x.id !== id);
      persistMobileStorage(STORAGE_KEYS.market, JSON.stringify(next));
      return next;
    });
  }, [persistMobileStorage]);

  const clearCheckedMarket = useCallback(() => {
    triggerHaptic('light');
    setMarketItems((prev) => {
      const next = prev.filter((x) => !x.checked);
      persistMobileStorage(STORAGE_KEYS.market, JSON.stringify(next));
      return next;
    });
  }, [persistMobileStorage]);

  const clearMarket = useCallback((options?: { deferPersist?: boolean }) => {
    setMarketItems([]);
    if (!options?.deferPersist) {
      persistMobileStorage(STORAGE_KEYS.market, '[]');
    }
  }, [persistMobileStorage]);

  const restoreMarketItems = useCallback((items: ShoppingItem[]) => {
    setMarketItems(items);
    persistMobileStorage(STORAGE_KEYS.market, JSON.stringify(items));
  }, [persistMobileStorage]);

  const finalizeClearMarket = useCallback(() => {
    persistMobileStorage(STORAGE_KEYS.market, JSON.stringify(marketItemsRef.current));
  }, [persistMobileStorage]);

  const startTimer = useCallback(
    (label: string, recipeTitle: string, minutes: number, cookMeta?: CookTimerMetadata) => {
      triggerHaptic('medium');
      const totalSeconds = Math.max(60, Math.round(minutes * 60));
      const id = cookMeta
        ? makeCookStepTimerId(cookMeta.sessionKey, cookMeta.stepIndex)
        : `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const nextTimer = makeWebTimer(id, label, recipeTitle, totalSeconds, Date.now(), cookMeta);
      setTimers((prev) => {
        const next = cookMeta ? [...prev.filter((t) => t.id !== id), nextTimer] : [...prev, nextTimer];
        timersRef.current = next;
        return next;
      });
    },
    [],
  );

  const toggleTimer = useCallback((id: string) => {
    triggerHaptic('light');
    const now = Date.now();
    setTimers((prev) => {
      const next = prev.map((t) => (t.id === id ? toggleWebTimer(t, now) : t));
      timersRef.current = next;
      return next;
    });
  }, []);

  const resetTimer = useCallback((id: string) => {
    triggerHaptic('light');
    setTimers((prev) => {
      const next = prev.map((t) => (t.id === id ? resetWebTimer(t) : t));
      timersRef.current = next;
      return next;
    });
  }, []);

  const removeTimer = useCallback((id: string) => {
    triggerHaptic('light');
    setTimers((prev) => {
      const next = prev.filter((t) => t.id !== id);
      timersRef.current = next;
      return next;
    });
  }, []);

  const clearSessionTimers = useCallback((sessionKey: string) => {
    const count = timersRef.current.filter((t) => t.cookMeta?.sessionKey === sessionKey).length;
    if (count > 0) {
      setTimers((prev) => {
        const next = prev.filter((t) => t.cookMeta?.sessionKey !== sessionKey);
        timersRef.current = next;
        return next;
      });
    }
    return count;
  }, []);

  const getSession = useCallback(
    (sessionKey: string) => cookSessions.find((s) => s.sessionKey === sessionKey),
    [cookSessions],
  );

  const getSessionsForRecipe = useCallback(
    (recipeId: string) => cookSessions.filter((s) => s.recipeId === recipeId),
    [cookSessions],
  );

  const saveSessionStep = useCallback(
    (input: { recipeId: string; guests: number; mode: CookTrackMode; step: number }) => {
      const sig = computeCookPlanSignature(RECIPE_BY_ID, input.recipeId, input.mode);
      if (!sig) return;
      const clampedStep = Math.max(0, Math.min(sig.totalSteps - 1, input.step));
      const record: CookSessionRecord = {
        sessionKey: makeCookSessionKey(input.recipeId, input.guests, input.mode),
        recipeId: input.recipeId,
        recipeTitle: sig.recipeTitle,
        guests: input.guests,
        mode: input.mode,
        step: clampedStep,
        totalSteps: sig.totalSteps,
        plan: sig.plan,
        updatedAt: Date.now(),
      };
      setCookSessions((prev) => {
        const next = upsertCookSession(prev, record);
        persistMobileStorage(STORAGE_KEYS.cookSessions, serializeCookSessionRegistry(next));
        return next;
      });
    },
    [persistMobileStorage],
  );

  const restartSession = useCallback(
    (sessionKey: string) => {
      const cleared = clearSessionTimers(sessionKey);
      const now = Date.now();
      setCookSessions((prev) => {
        const next = resetCookSessionStep(prev, sessionKey, now);
        persistMobileStorage(STORAGE_KEYS.cookSessions, serializeCookSessionRegistry(next));
        return next;
      });
      return cleared;
    },
    [clearSessionTimers, persistMobileStorage],
  );

  const finishSession = useCallback(
    (sessionKey: string) => {
      const cleared = clearSessionTimers(sessionKey);
      setCookSessions((prev) => {
        const next = removeCookSession(prev, sessionKey);
        persistMobileStorage(STORAGE_KEYS.cookSessions, serializeCookSessionRegistry(next));
        return next;
      });
      const [recipeId, rawGuests, rawMode] = sessionKey.split(':');
      if (recipeId && rawGuests && (rawMode === 'kit' || rawMode === 'scratch')) {
        void AsyncStorage.removeItem(
          makeLegacyCookStorageKey(recipeId, Number(rawGuests), rawMode),
        ).catch(() => {});
      }
      return cleared;
    },
    [clearSessionTimers, persistMobileStorage],
  );

  const discardSession = finishSession;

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
    timersRef.current = timers;

    if (!timersHydratedRef.current) return;
    if (shouldPersistWebTimers(previous, timers)) {
      persistMobileStorage(STORAGE_KEYS.timers, JSON.stringify(timers));
    }
  }, [timers, timerVoiceCues, persistMobileStorage]);

  const hub = HUB_BY_ID[hubId] || HUB_BY_ID.us;
  const totalBagCount = useMemo(
    () =>
      cartItems.reduce((sum, i) => sum + i.quantity, 0) +
      marketItems.filter((i) => !i.checked).length,
    [cartItems, marketItems]
  );

  const pendingGroceryRequest = pendingGroceryState?.request ?? null;
  const pendingGroceryOverrides = useMemo<BasketOverrideState>(
    () =>
      pendingGroceryState
        ? {
            excludedOverrides: pendingGroceryState.excludedOverrides,
            packOverrides: pendingGroceryState.packOverrides,
          }
        : EMPTY_GROCERY_OVERRIDES,
    [pendingGroceryState]
  );
  const pendingGroceryProviderId = pendingGroceryState?.selectedProviderId;

  const appStateValue = useMemo<AppStateValue>(
    () => ({
      hubId,
      hub,
      setHubId,
      themePreference,
      setThemePreference,
      cartItems,
      addToCart,
      updateCartQty,
      removeCartItem,
      clearCart,
      marketItems,
      addMarketItems,
      toggleMarketItem,
      removeMarketItem,
      clearCheckedMarket,
      clearMarket,
      restoreMarketItems,
      finalizeClearMarket,
      startTimer,
      openTimerSheet,
      pendingGroceryRequest,
      pendingGroceryOverrides,
      pendingGroceryProviderId,
      groceryHydrated,
      prepareGroceryRequest,
      updatePendingGroceryOverrides,
      setPendingGroceryProviderId,
      pendingDinnerClockHandoff,
      queueDinnerClockHandoff,
      clearDinnerClockHandoff,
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
      themePreference,
      setThemePreference,
      cartItems,
      addToCart,
      updateCartQty,
      removeCartItem,
      clearCart,
      marketItems,
      addMarketItems,
      toggleMarketItem,
      removeMarketItem,
      clearCheckedMarket,
      clearMarket,
      restoreMarketItems,
      finalizeClearMarket,
      startTimer,
      openTimerSheet,
      pendingGroceryRequest,
      pendingGroceryOverrides,
      pendingGroceryProviderId,
      groceryHydrated,
      prepareGroceryRequest,
      updatePendingGroceryOverrides,
      setPendingGroceryProviderId,
      pendingDinnerClockHandoff,
      queueDinnerClockHandoff,
      clearDinnerClockHandoff,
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
      clearSessionTimers,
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
      clearSessionTimers,
      timerSheetOpen,
      setTimerSheetOpen,
      openTimerSheet,
      timerVoiceCues,
      setTimerVoiceCues,
    ]
  );

  const cookSessionValue = useMemo<CookSessionValue>(
    () => ({
      sessions: cookSessions,
      hydrated: cookSessionsHydrated,
      getSession,
      getSessionsForRecipe,
      saveSessionStep,
      restartSession,
      finishSession,
      discardSession,
    }),
    [
      cookSessions,
      cookSessionsHydrated,
      getSession,
      getSessionsForRecipe,
      saveSessionStep,
      restartSession,
      finishSession,
      discardSession,
    ]
  );

  return (
    <AppStateContext.Provider value={appStateValue}>
      <CookSessionContext.Provider value={cookSessionValue}>
        <KitchenTimerContext.Provider value={kitchenTimerValue}>
          {children}
        </KitchenTimerContext.Provider>
      </CookSessionContext.Provider>
    </AppStateContext.Provider>
  );
}
