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
  type CartItem,
  type CookLogEntry,
  type CookTimerMetadata,
  type GlobalHubId,
  type ShoppingItem,
  type ThemePreference,
  type WebKitchenTimer,
} from '@va-dunu/core';
import { triggerHaptic } from '../components/nativePrimitiveHelpers';
import {
  COOK_SESSIONS_STORAGE_KEY,
  computeCookPlanSignature,
  LEGACY_COOK_KEY_PREFIX,
  makeCookSessionKey,
  makeCookStepTimerId,
  makeLegacyCookStorageKey,
  migrateLegacyCookEntry,
  readCookSessionRegistry,
  removeCookSession,
  resetCookSessionStep,
  serializeCookSessionRegistry,
  upsertCookSession,
  type CookSessionRecord,
  type CookTrackMode,
} from '../navigation/cookSessionRegistry';
import {
  AppStateContext,
  CookSessionContext,
  KitchenTimerContext,
  type AppStateValue,
  type CookSessionValue,
  type KitchenTimerValue,
  type MobileGroceryRequest,
} from './appState';

const STORAGE_KEYS = {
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
        const [h, th, c, m, rawTimers, rawVoice, rawCookLogs, rawCookLogsSync, rawPrepChecks, rawSessions] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.hub),
          AsyncStorage.getItem(STORAGE_KEYS.theme),
          AsyncStorage.getItem(STORAGE_KEYS.cart),
          AsyncStorage.getItem(STORAGE_KEYS.market),
          AsyncStorage.getItem(STORAGE_KEYS.timers),
          AsyncStorage.getItem(STORAGE_KEYS.timerVoiceCues),
          AsyncStorage.getItem(STORAGE_KEYS.cookLogs),
          AsyncStorage.getItem(STORAGE_KEYS.cookLogsSync),
          AsyncStorage.getItem(STORAGE_KEYS.prepChecks),
          AsyncStorage.getItem(STORAGE_KEYS.cookSessions),
        ]);
        if (cancelled) return;
        if (h) setHubIdState(JSON.parse(h) as GlobalHubId);
        if (th) setThemePreferenceState(readThemePreference(JSON.parse(th)));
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
          }
        }
        if (rawCookLogsSync) {
          hydratedSyncState = readCookLogSyncState(JSON.parse(rawCookLogsSync));
        }
        if (rawCookLogs || rawCookLogsSync) {
          cookLogController.hydrate(hydratedCookLogs, hydratedSyncState);
        }
        if (rawPrepChecks) {
          const parsedChecks = JSON.parse(rawPrepChecks);
          if (parsedChecks && typeof parsedChecks === 'object' && !Array.isArray(parsedChecks)) {
            setPrepChecksByRecipe(parsedChecks as Record<string, string[]>);
          }
        }

        const now = Date.now();
        let restoredSessions = readCookSessionRegistry(rawSessions, RECIPE_BY_ID);
        const migratedTimers: WebKitchenTimer[] = [];
        let didMigrate = false;

        try {
          const allKeys = await AsyncStorage.getAllKeys();
          const legacyKeys = allKeys.filter((k) => k.startsWith(LEGACY_COOK_KEY_PREFIX));
          if (legacyKeys.length > 0) {
            const legacyValues = await Promise.all(
              legacyKeys.map((k) => AsyncStorage.getItem(k).catch(() => null))
            );
            const existingSessionKeys = new Set(restoredSessions.map((s) => s.sessionKey));
            for (let i = 0; i < legacyKeys.length; i++) {
              const { session, timers: legacyStepTimers } = migrateLegacyCookEntry(
                legacyKeys[i],
                legacyValues[i],
                now,
                RECIPE_BY_ID,
              );
              if (session && !existingSessionKeys.has(session.sessionKey)) {
                restoredSessions = upsertCookSession(restoredSessions, session);
                existingSessionKeys.add(session.sessionKey);
                didMigrate = true;
              }
              if (legacyStepTimers.length > 0) {
                migratedTimers.push(...legacyStepTimers);
                didMigrate = true;
              }
            }
            if (didMigrate) {
              void AsyncStorage.setItem(
                STORAGE_KEYS.cookSessions,
                serializeCookSessionRegistry(restoredSessions),
              );
            }
            await Promise.all(legacyKeys.map((k) => AsyncStorage.removeItem(k).catch(() => {})));
          }
        } catch {
          // Ignore legacy migration errors so app startup proceeds cleanly
        }

        if (restoredSessions.length > 0) {
          setCookSessions((prev) => {
            const seen = new Set(prev.map((s) => s.sessionKey));
            const merged = [...prev, ...restoredSessions.filter((s) => !seen.has(s.sessionKey))];
            return merged.sort((a, b) => b.updatedAt - a.updatedAt);
          });
        }

        const restored = readWebTimers(rawTimers, now);
        const combinedTimers = [...restored, ...migratedTimers];
        if (combinedTimers.length > 0) {
          setTimers((prev) => {
            const seen = new Set(prev.map((timer) => timer.id));
            const merged = [...prev];
            for (const timer of combinedTimers) {
              if (!seen.has(timer.id)) {
                seen.add(timer.id);
                merged.push(timer);
              }
            }
            previousTimersRef.current = merged;
            timersRef.current = merged;
            if (migratedTimers.length > 0) {
              void AsyncStorage.setItem(STORAGE_KEYS.timers, JSON.stringify(merged));
            }
            return merged;
          });
        }
      } catch {
        // Ignore storage hydrate failures
      } finally {
        timersHydratedRef.current = true;
        setCookSessionsHydrated(true);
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
    void AsyncStorage.setItem(STORAGE_KEYS.timerVoiceCues, JSON.stringify(enabled));
  }, []);

  const setHubId = useCallback((next: GlobalHubId) => {
    setHubIdState(next);
    void AsyncStorage.setItem(STORAGE_KEYS.hub, JSON.stringify(next));
  }, []);

  const setThemePreference = useCallback((next: ThemePreference) => {
    setThemePreferenceState(next);
    void AsyncStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(next));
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
      const next = updateCartItemQuantity(prev, id, delta);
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

  const removeMarketItem = useCallback((id: string) => {
    triggerHaptic('light');
    setMarketItems((prev) => {
      const next = prev.filter((x) => x.id !== id);
      void AsyncStorage.setItem(STORAGE_KEYS.market, JSON.stringify(next));
      return next;
    });
  }, []);

  const clearCheckedMarket = useCallback(() => {
    triggerHaptic('light');
    setMarketItems((prev) => {
      const next = prev.filter((x) => !x.checked);
      void AsyncStorage.setItem(STORAGE_KEYS.market, JSON.stringify(next));
      return next;
    });
  }, []);

  const clearMarket = useCallback((options?: { deferPersist?: boolean }) => {
    setMarketItems([]);
    if (!options?.deferPersist) {
      void AsyncStorage.setItem(STORAGE_KEYS.market, '[]');
    }
  }, []);

  const restoreMarketItems = useCallback((items: ShoppingItem[]) => {
    setMarketItems(items);
    void AsyncStorage.setItem(STORAGE_KEYS.market, JSON.stringify(items));
  }, []);

  const finalizeClearMarket = useCallback(() => {
    void AsyncStorage.setItem(STORAGE_KEYS.market, JSON.stringify(marketItemsRef.current));
  }, []);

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
        void AsyncStorage.setItem(STORAGE_KEYS.cookSessions, serializeCookSessionRegistry(next));
        return next;
      });
    },
    [],
  );

  const restartSession = useCallback(
    (sessionKey: string) => {
      const cleared = clearSessionTimers(sessionKey);
      const now = Date.now();
      setCookSessions((prev) => {
        const next = resetCookSessionStep(prev, sessionKey, now);
        void AsyncStorage.setItem(STORAGE_KEYS.cookSessions, serializeCookSessionRegistry(next));
        return next;
      });
      return cleared;
    },
    [clearSessionTimers],
  );

  const finishSession = useCallback(
    (sessionKey: string) => {
      const cleared = clearSessionTimers(sessionKey);
      setCookSessions((prev) => {
        const next = removeCookSession(prev, sessionKey);
        void AsyncStorage.setItem(STORAGE_KEYS.cookSessions, serializeCookSessionRegistry(next));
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
    [clearSessionTimers],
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
