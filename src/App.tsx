import { lazy, Suspense, useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import type { AtlasTarget } from './components/AtlasView';
import { ErrorBoundary } from './components/ErrorBoundary';
import type { GroceryOrderRequest } from './components/GroceryOrderModal';
import { HomeView, type HomeCatalogState } from './components/HomeView';
import { KitchenDock } from './components/KitchenDock';
import { LiveStatusRegion } from './components/LiveStatusRegion';
import { MainLandmark } from './components/MainLandmark';
import { MobileBottomDock } from './components/MobileBottomDock';
import type { PantryTarget } from './components/PantryView';
import { RouteFocusAnnouncer } from './components/RouteFocusAnnouncer';
import { SiteHeader, type AppSection } from './components/SiteHeader';
import './components/FirstScreens.css';
import type { StoreTab } from './components/ShopView';
import { VaDunuMark } from './components/VaDunuMark';
import { WebRecoveryStatus } from './components/WebRecoveryStatus';
import {
  appendFreshListItems,
  clearPendingCookLogOp,
  configureVoiceEngine,
  createEmptyCookLogSyncState,
  designPalettes,
  HUB_BY_ID,
  isMealKitProductId,
  makeWebTimer,
  MEAL_KIT_ROUTE_META,
  nextWebTimerDeadlineMs,
  playTimerChime,
  readCookLogSyncState,
  readWebTimers,
  reconcileCookLogsWithServer,
  recordPendingCookLogDelete,
  recordPendingCookLogSave,
  resetWebTimer,
  resolveThemePreference,
  shouldPersistWebTimers,
  tickWebTimer,
  toggleWebTimer,
  updateCartItemQuantity,
  type CartItem,
  type CookLogEntry,
  type CookLogRecipeSyncStatus,
  type CookLogSyncState,
  type GlobalHubId,
  type Recipe,
  type ResolvedTheme,
  type ShoppingItem,
  type ThemePreference,
} from '@va-dunu/core';
import { RECIPE_SUMMARY_BY_ID } from './data/recipeSummaries';
import {
  checkBackendHealth,
  deleteCookLogFromBackend,
  fetchCookLogs,
  syncCookLogToBackend,
} from './services/api';
import { launchFlyToBag, runViewTransition } from './utils/motion';
import { COOK_PROGRESS_KEY, COOK_TIMERS_KEY, cookSessionKey, readCookProgress, type CookProgress } from './utils/cookSessions';
import { availablePrepMode, lidVerificationEnabled, mealKitPreview } from './utils/mealKitPreview';
import { parseWebRoute, webAppRoot, type WebRoute } from './utils/routes';
import { subscribeToPageWake } from './utils/useWebTimerClock';
import {
  CART_STORAGE_KEY,
  COOKLOGS_STORAGE_KEY,
  COOKLOGS_SYNC_STORAGE_KEY,
  HUB_STORAGE_KEY,
  loadValidatedJSON,
  MARKET_STORAGE_KEY,
  readCartItems,
  readCookLogs,
  readHubId,
  readMarketItems,
  readTheme,
  safeSetStorageItem,
  THEME_STORAGE_KEY,
} from './utils/storageGuards';

const AtlasView = lazy(() => import('./components/AtlasView').then((m) => ({ default: m.AtlasView })));
const DinnerClockView = lazy(() => import('./components/DinnerClockView').then((m) => ({ default: m.DinnerClockView })));
const KitDetailView = lazy(() => import('./components/KitDetailView').then((m) => ({ default: m.KitDetailView })));
const PantryView = lazy(() => import('./components/PantryView').then((m) => ({ default: m.PantryView })));
const PartnersView = lazy(() => import('./components/PartnersView').then((m) => ({ default: m.PartnersView })));
const RecipeDetailView = lazy(() => import('./components/RecipeDetailView').then((m) => ({ default: m.RecipeDetailView })));
const ShopView = lazy(() => import('./components/ShopView').then((m) => ({ default: m.ShopView })));

const BoxScannerModal = lazy(() => import('./components/BoxScannerModal').then((m) => ({ default: m.BoxScannerModal })));
const CommandPaletteModal = lazy(() => import('./components/CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal })));
const CookModeOverlay = lazy(() => import('./components/CookModeOverlay').then((m) => ({ default: m.CookModeOverlay })));
const GroceryOrderModal = lazy(() => import('./components/GroceryOrderModal').then((m) => ({ default: m.GroceryOrderModal })));

function RouteLoadingFallback({ label }: { label: string }) {
  return (
    <MainLandmark
      data-route-fallback="true"
      className="page-top-offset"
      style={{ minHeight: '60vh' }}
    >
      <div className="container">
        <p className="meta-line" role="status" aria-live="polite">
          {label}
        </p>
      </div>
    </MainLandmark>
  );
}

const TableRehearsal = import.meta.env.DEV
  ? lazy(() => import('./components/hosting/TableRehearsal'))
  : null;
const localTableRehearsal = () => import.meta.env.DEV
  && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
  && new URLSearchParams(window.location.search).get('table-rehearsal') === '1';

const webAudioBase = `${(import.meta.env.BASE_URL || './').replace(/\/$/, '')}/audio`;
configureVoiceEngine({ audioBaseUrl: webAudioBase });

const INITIAL_HOME_CATALOG_STATE: HomeCatalogState = {
  query: '',
  selectedPart: 'All',
  selectedFamily: 'All',
  selectedRegion: 'all',
  selectedHeat: 'all',
  kitOnly: false,
  expanded: undefined,
  matcherOpen: false,
  selectedPantryIds: [],
  pantryExpanded: undefined,
};

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type LaunchDish = { recipeId: string; guests: number; mode: 'kit' | 'scratch' };
type RouteLaunch = { recipe?: LaunchDish; dinner?: LaunchDish };
type BrowserPage = { route: WebRoute; urlKey: string; launch: RouteLaunch; kitUnavailable?: boolean };

function validLaunch(value: unknown): value is LaunchDish {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<LaunchDish>;
  return typeof item.recipeId === 'string' && Object.hasOwn(RECIPE_SUMMARY_BY_ID, item.recipeId)
    && typeof item.guests === 'number' && Number.isInteger(item.guests)
    && item.guests >= 1 && item.guests <= 500
    && (item.mode === 'kit' || item.mode === 'scratch');
}

function readBrowserPage(): BrowserPage {
  if (typeof window === 'undefined') return { route: { section: 'home' }, urlKey: '/', launch: {} };
  const { pathname, hash } = window.location;
  const parsed = parseWebRoute(pathname, hash, import.meta.env.BASE_URL);
  let route = parsed;
  const kitUnavailable = !mealKitPreview && parsed.section === 'kit';
  if (!mealKitPreview) {
    if (parsed.section === 'shop') route = { section: 'shop', tab: 'pantry' };
    if (parsed.section === 'kit') {
      const recipeId = MEAL_KIT_ROUTE_META[parsed.kitId]?.linkedRecipeIds.find(id => Object.hasOwn(RECIPE_SUMMARY_BY_ID, id));
      route = recipeId ? { section: 'recipe', recipeId } : { section: 'shop', tab: 'pantry' };
    }
  }
  const state = window.history.state?.vaDunuLaunch;
  const launch: RouteLaunch = {};
  if (route.section === 'recipe' && validLaunch(state?.recipe) && state.recipe.recipeId === route.recipeId) {
    launch.recipe = { ...state.recipe, mode: availablePrepMode(state.recipe.mode) };
  }
  if (route.section === 'dinner' && !route.presetId && validLaunch(state?.dinner)) {
    launch.dinner = { ...state.dinner, mode: availablePrepMode(state.dinner.mode) };
  }
  return { route, launch, kitUnavailable, urlKey: pathname + hash + JSON.stringify(launch) };
}

function dinnerForPage(page: BrowserPage) {
  const presetId = page.route.section === 'dinner' ? page.route.presetId : undefined;
  const initialDish = page.launch.dinner;
  return { presetId, initialDish, key: JSON.stringify([presetId, initialDish]) };
}

export function App() {
  const [page, setPage] = useState(readBrowserPage);
  const pageKey = useRef(page.urlKey);
  const { route } = page;
  const { section } = route;
  const rehearsalEnabled = localTableRehearsal();
  const rehearsalActive = rehearsalEnabled && route.section === 'partners' && route.mode === 'host' && !route.chefId;
  const [dinnerMounted, setDinnerMounted] = useState(() => page.route.section === 'dinner');
  const [dinnerLaunch, setDinnerLaunch] = useState(() => dinnerForPage(page));
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [pwaInstalled, setPwaInstalled] = useState(false);

  const [hubId, setHubId] = useState<GlobalHubId>(() =>
    loadValidatedJSON(HUB_STORAGE_KEY, 'us', readHubId)
  );
  const [themePreference, setThemePreference] = useState<ThemePreference>(() =>
    loadValidatedJSON(THEME_STORAGE_KEY, 'system', readTheme)
  );
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light'
  );
  const resolvedTheme: ResolvedTheme = resolveThemePreference(themePreference, systemTheme);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'cart' | 'market'>('cart');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [groceryRequest, setGroceryRequest] = useState<GroceryOrderRequest | null>(null);
  const [pantryTarget, setPantryTarget] = useState<PantryTarget | null>(null);
  const [atlasTarget, setAtlasTarget] = useState<AtlasTarget | null>(null);
  const targetNonceRef = useRef(0);

  const [cartItems, setCartItems] = useState<CartItem[]>(() =>
    loadValidatedJSON(CART_STORAGE_KEY, [], readCartItems)
  );
  const cartItemsRef = useRef(cartItems);
  useEffect(() => {
    cartItemsRef.current = cartItems;
  }, [cartItems]);
  const [marketItems, setMarketItems] = useState<ShoppingItem[]>(() =>
    loadValidatedJSON(MARKET_STORAGE_KEY, [], readMarketItems)
  );
  const marketItemsRef = useRef(marketItems);
  useEffect(() => {
    marketItemsRef.current = marketItems;
  }, [marketItems]);
  const deferMarketStorageRef = useRef(false);
  const persistMarketItems = useCallback((items: ShoppingItem[]) => {
    try {
      localStorage.setItem(MARKET_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage failures
    }
  }, []);
  const [cookLogs, setCookLogs] = useState<Record<string, CookLogEntry>>(() =>
    loadValidatedJSON(COOKLOGS_STORAGE_KEY, {}, readCookLogs)
  );
  const [cookLogSyncState, setCookLogSyncState] = useState<CookLogSyncState>(() =>
    loadValidatedJSON(COOKLOGS_SYNC_STORAGE_KEY, createEmptyCookLogSyncState(), readCookLogSyncState)
  );
  const [cookLogSyncStatus, setCookLogSyncStatus] = useState<Record<string, CookLogRecipeSyncStatus>>({});
  const [cookLogsEnabled, setCookLogsEnabled] = useState(false);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const cookLogsRef = useRef(cookLogs);
  useEffect(() => {
    cookLogsRef.current = cookLogs;
  }, [cookLogs]);
  const cookLogSyncStateRef = useRef(cookLogSyncState);
  useEffect(() => {
    cookLogSyncStateRef.current = cookLogSyncState;
  }, [cookLogSyncState]);

  const persistStorage = useCallback((key: string, value: string) => {
    const ok = safeSetStorageItem(key, value);
    if (!ok) {
      setStorageWarning(
        'Browser storage is full or unavailable. Changes stay active in this session, but may not persist after reload.'
      );
    }
    return ok;
  }, []);

  const handleChangeTheme = useCallback(
    (next: ThemePreference) => {
      setThemePreference(next);
      persistStorage(THEME_STORAGE_KEY, JSON.stringify(next));
    },
    [persistStorage]
  );

  const handleChangeHub = useCallback(
    (next: GlobalHubId) => {
      setHubId(next);
      persistStorage(HUB_STORAGE_KEY, JSON.stringify(next));
    },
    [persistStorage]
  );

  const updateCartItems = useCallback(
    (updater: (prev: CartItem[]) => CartItem[]) => {
      const next = updater(cartItemsRef.current);
      if (next === cartItemsRef.current) return;
      cartItemsRef.current = next;
      setCartItems(next);
      persistStorage(CART_STORAGE_KEY, JSON.stringify(next));
    },
    [persistStorage]
  );

  const updateCookLogs = useCallback(
    (updater: (prev: Record<string, CookLogEntry>) => Record<string, CookLogEntry>) => {
      const next = updater(cookLogsRef.current);
      if (next === cookLogsRef.current) return;
      cookLogsRef.current = next;
      setCookLogs(next);
      persistStorage(COOKLOGS_STORAGE_KEY, JSON.stringify(next));
    },
    [persistStorage]
  );

  const updateCookLogSyncState = useCallback(
    (updater: (prev: CookLogSyncState) => CookLogSyncState) => {
      const next = updater(cookLogSyncStateRef.current);
      if (next === cookLogSyncStateRef.current) return;
      cookLogSyncStateRef.current = next;
      setCookLogSyncState(next);
      persistStorage(COOKLOGS_SYNC_STORAGE_KEY, JSON.stringify(next));
    },
    [persistStorage]
  );

  const syncEntryToServer = useCallback(async (entry: CookLogEntry) => {
    setCookLogSyncStatus((prev) => ({
      ...prev,
      [entry.recipeId]: { state: 'syncing', pendingOp: 'save' },
    }));
    const ok = await syncCookLogToBackend(entry);
    if (ok) {
      updateCookLogSyncState((prev) => clearPendingCookLogOp(prev, entry.recipeId, 'save'));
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
          error: 'Could not sync your kitchen journal to the server. Your changes are kept on this device.',
        },
      }));
    }
    return ok;
  }, [updateCookLogSyncState]);

  const deleteEntryFromServer = useCallback(async (recipeId: string) => {
    setCookLogSyncStatus((prev) => ({
      ...prev,
      [recipeId]: { state: 'syncing', pendingOp: 'delete' },
    }));
    const ok = await deleteCookLogFromBackend(recipeId);
    if (ok) {
      updateCookLogSyncState((prev) => clearPendingCookLogOp(prev, recipeId, 'delete'));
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
  }, [updateCookLogSyncState]);

  const handleSaveCookLog = useCallback(
    (entry: CookLogEntry) => {
      const updatedAt = entry.updatedAt || new Date().toISOString();
      const stamped: CookLogEntry = { ...entry, updatedAt };
      updateCookLogs((prev) => ({ ...prev, [stamped.recipeId]: stamped }));
      updateCookLogSyncState((prev) => recordPendingCookLogSave(prev, stamped.recipeId, updatedAt));
      if (cookLogsEnabled) {
        void syncEntryToServer(stamped);
      }
    },
    [cookLogsEnabled, syncEntryToServer, updateCookLogs, updateCookLogSyncState]
  );

  const handleRemoveCookLog = useCallback(
    (recipeId: string) => {
      const deletedAt = new Date().toISOString();
      updateCookLogs((prev) => {
        if (!(recipeId in prev)) return prev;
        const next = { ...prev };
        delete next[recipeId];
        return next;
      });
      updateCookLogSyncState((prev) => recordPendingCookLogDelete(prev, recipeId, deletedAt));
      if (cookLogsEnabled) {
        void deleteEntryFromServer(recipeId);
      }
    },
    [cookLogsEnabled, deleteEntryFromServer, updateCookLogs, updateCookLogSyncState]
  );

  const handleRetryCookLogSync = useCallback(
    (recipeId: string) => {
      const syncState = cookLogSyncStateRef.current;
      if (syncState.pendingDeletes[recipeId]) {
        void deleteEntryFromServer(recipeId);
        return;
      }
      const entry = cookLogsRef.current[recipeId];
      if (entry) {
        void syncEntryToServer(entry);
      }
    },
    [deleteEntryFromServer, syncEntryToServer]
  );
  const [timers, setTimers] = useState(() =>
    loadValidatedJSON(COOK_TIMERS_KEY, [], (raw) => readWebTimers(raw, Date.now()))
  );
  const [savedCooks, setSavedCooks] = useState(() =>
    loadValidatedJSON(COOK_PROGRESS_KEY, [], readCookProgress)
  );
  const [completedRecipe, setCompletedRecipe] = useState<string | null>(null);
  const [homeCatalogState, setHomeCatalogState] = useState<HomeCatalogState>(INITIAL_HOME_CATALOG_STATE);
  const previousTimers = useRef<typeof timers | null>(null);
  const [cookModeState, setCookModeState] = useState<{
    recipe: Recipe;
    guests: number;
    unitSystem: 'us' | 'metric';
    prepMode: 'scratch' | 'kit';
  } | null>(null);

  const activeHub = HUB_BY_ID[hubId] || HUB_BY_ID.us;

  useEffect(() => {
    let cancelled = false;
    void checkBackendHealth().then((health) => {
      if (cancelled) return;
      const enabled = Boolean(health.connected && health.cookLogsEnabled);
      setCookLogsEnabled(enabled);
      if (!enabled) return;
      void fetchCookLogs().then((serverLogs) => {
        if (cancelled || !serverLogs) return;
        const { merged, toPush, toDelete } = reconcileCookLogsWithServer(
          cookLogsRef.current,
          serverLogs,
          cookLogSyncStateRef.current
        );
        updateCookLogs(() => merged);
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
          void deleteEntryFromServer(recipeId);
        }
        for (const entry of toPush) {
          void syncEntryToServer(entry);
        }
      });
    });
    const onInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setPwaInstalled(true);
      setInstallPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      cancelled = true;
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [deleteEntryFromServer, syncEntryToServer, updateCookLogs]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = (matches: boolean) => setSystemTheme(matches ? 'dark' : 'light');
    sync(media.matches);
    const onChange = (event: MediaQueryListEvent) => sync(event.matches);
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    }
    media.addListener(onChange);
    return () => media.removeListener(onChange);
  }, []);

  useEffect(() => {
    if (resolvedTheme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute(
        'content',
        resolvedTheme === 'dark' ? designPalettes.dark.bgPage : designPalettes.light.bgForest
      );
    }
  }, [resolvedTheme]);

  useEffect(() => {
    if (deferMarketStorageRef.current) return;
    persistMarketItems(marketItems);
  }, [marketItems, persistMarketItems]);

  // Prevent persistent floating timer bar from covering page footers & bottom-row CTAs
  useEffect(() => {
    document.body.classList.toggle('has-active-timer', timers.length > 0);
    return () => {
      document.body.classList.remove('has-active-timer');
    };
  }, [timers.length]);

  // Global Cmd+K / Ctrl+K command palette shortcut
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  const applyBrowserPage = useCallback((next: BrowserPage) => {
    if (pageKey.current === next.urlKey) return;
    pageKey.current = next.urlKey;
    setPage(next);
    if (next.route.section === 'dinner') {
      setDinnerMounted(true);
      const dinner = dinnerForPage(next);
      setDinnerLaunch((previous) => previous.key === dinner.key ? previous : dinner);
    }
    // Each changed location starts with its page, not an overlay from the prior route.
    setCookModeState(null);
    setDrawerOpen(false);
    setScannerOpen(false);
    setPaletteOpen(false);
    setGroceryRequest(null);
  }, []);

  useEffect(() => {
    const onLocation = () => applyBrowserPage(readBrowserPage());
    window.addEventListener('popstate', onLocation);
    window.addEventListener('hashchange', onLocation);
    onLocation();
    return () => {
      window.removeEventListener('popstate', onLocation);
      window.removeEventListener('hashchange', onLocation);
    };
  }, [applyBrowserPage]);

  const routeTitles: Record<WebRoute['section'], string> = {
    home: 'Va Dunu | Cook Ghana Anywhere',
    dinner: 'Synchronized Dinner Clock | Va Dunu',
    recipe: route.section === 'recipe' ? `${RECIPE_SUMMARY_BY_ID[route.recipeId].title} | Va Dunu` : 'Recipe | Va Dunu',
    shop: mealKitPreview ? 'Meal Kits & Pantry Bases | Va Dunu' : 'Pantry Bases | Va Dunu',
    kit: route.section === 'kit' ? `${MEAL_KIT_ROUTE_META[route.kitId]?.name ?? 'Meal Kit'} | Va Dunu` : 'Meal Kit | Va Dunu',
    partners: route.section === 'partners' && route.mode === 'studio' ? 'Chef Studio | Va Dunu' : 'Host a Gathering | Va Dunu',
    atlas: 'Culinary Atlas of Ghana | Va Dunu',
    pantry: 'Ghanaian Pantry & Techniques | Va Dunu',
    'not-found': 'Page not found | Va Dunu',
  };
  const documentTitle = routeTitles[route.section];

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    document.title = documentTitle;
  }, [page, documentTitle]);

  useEffect(() => {
    const delay = nextWebTimerDeadlineMs(timers, Date.now());
    if (delay === null) return;
    const sync = () => {
      const now = Date.now();
      setTimers((previous) => {
        const next = previous.map((timer) => tickWebTimer(timer, now));
        return next.every((timer, index) => timer === previous[index]) ? previous : next;
      });
    };
    const timeout = window.setTimeout(sync, delay > 0 ? Math.min(delay + 1, 2_147_483_647) : 0);
    const unsubscribeWake = subscribeToPageWake(sync);
    return () => {
      window.clearTimeout(timeout);
      unsubscribeWake();
    };
  }, [timers]);

  useEffect(() => {
    if (timers.some(timer => timer.completed && previousTimers.current?.some(prior => prior.id === timer.id && !prior.completed))) {
      playTimerChime();
    }
    const old = previousTimers.current;
    previousTimers.current = timers;
    if (shouldPersistWebTimers(old, timers)) {
      try { localStorage.setItem(COOK_TIMERS_KEY, JSON.stringify(timers)); } catch { /* Local storage may be unavailable. */ }
    }
  }, [timers]);

  useEffect(() => {
    try { localStorage.setItem(COOK_PROGRESS_KEY, JSON.stringify(savedCooks)); } catch { /* Local storage may be unavailable. */ }
  }, [savedCooks]);

  const pushPage = useCallback((hash: string, launch: RouteLaunch = {}) => {
    const { pathname, search } = window.location;
    const root = webAppRoot(pathname, import.meta.env.BASE_URL);
    // Keep the existing base path for recognized index aliases; recover bad paths at the app root.
    const base = parseWebRoute(pathname, '', import.meta.env.BASE_URL).section === 'home' ? pathname : root;
    const key = base + hash + JSON.stringify(launch);
    if (pageKey.current === key) return;
    window.history.pushState({ vaDunuLaunch: launch }, '', base + search + hash);
    applyBrowserPage(readBrowserPage());
  }, [applyBrowserPage]);

  const navigate = useCallback((target: AppSection) => {
    runViewTransition(() => pushPage(`#/${target}`));
  }, [pushPage]);

  const openShopTarget = useCallback((tab: StoreTab) => {
    runViewTransition(() => pushPage(tab === 'kits' ? '#/shop' : `#/shop/${tab}`));
  }, [pushPage]);

  const openKit = useCallback((kitId: string) => {
    runViewTransition(() => pushPage(`#/kit/${encodeURIComponent(kitId)}`));
  }, [pushPage]);

  const openRecipe = useCallback((recipeId: string) => {
    runViewTransition(() => pushPage(`#/recipe/${encodeURIComponent(recipeId)}`));
  }, [pushPage]);

  const launchMeal = useCallback((recipeId: string, guests: number, mode: 'scratch' | 'kit') => {
    runViewTransition(() => pushPage(`#/recipe/${encodeURIComponent(recipeId)}`, { recipe: { recipeId, guests, mode } }));
  }, [pushPage]);

  const loadDinnerPreset = useCallback((presetId: string) => {
    runViewTransition(() => pushPage(`#/dinner/${encodeURIComponent(presetId)}`));
  }, [pushPage]);

  const addRecipeToDinnerClock = useCallback((recipeId: string, guests: number, mode: 'kit' | 'scratch') => {
    runViewTransition(() => pushPage('#/dinner', { dinner: { recipeId, guests, mode } }));
  }, [pushPage]);

  const handleStartTimer = useCallback((label: string, recipeTitle: string, minutes: number, timerId?: string) => {
    if (!Number.isFinite(minutes) || minutes <= 0) return;
    const totalSeconds = Math.max(1, Math.round(minutes * 60));
    const now = Date.now();
    const id = timerId ?? `${now}-${Math.random().toString(36).slice(2, 9)}`;
    const timer = makeWebTimer(id, label, recipeTitle, totalSeconds, now);
    setTimers((previous) => {
      const existing = previous.find(entry => entry.id === id);
      if (existing?.running) return previous;
      if (existing) return previous.map(entry => entry.id === id ? timer : entry);
      // Reclaim finished entries only; never silently evict a running timer.
      const retained = previous.length < 64 ? previous : previous.filter(entry => !entry.completed);
      return retained.length < 64 ? [...retained, timer] : previous;
    });
  }, []);

  const toggleTimer = useCallback((id: string) => {
    const now = Date.now();
    setTimers(previous => previous.map(timer => timer.id === id ? toggleWebTimer(timer, now) : timer));
  }, []);

  const resetTimer = useCallback((id: string) => {
    setTimers(previous => previous.map(timer => timer.id === id ? resetWebTimer(timer) : timer));
  }, []);

  const currentSession = cookModeState && { ...cookModeState, recipeId: cookModeState.recipe.id };
  const currentCookKey = currentSession ? cookSessionKey(currentSession) : null;
  const currentProgress = currentCookKey ? savedCooks.find(cook => cookSessionKey(cook) === currentCookKey) : null;
  const saveCookProgress = (stepIndex: number, checkedIndices: number[]) => {
    if (!currentSession || !currentCookKey) return;
    const { recipeId, guests, prepMode, unitSystem } = currentSession;
    const entry: CookProgress = { recipeId, guests, prepMode, unitSystem, stepIndex, checkedIndices, savedAt: Date.now() };
    setSavedCooks((previous) => [entry, ...previous.filter(cook => cookSessionKey(cook) !== currentCookKey)].slice(0, 12));
  };
  const completeCook = () => {
    if (!currentSession || !currentCookKey) return;
    setSavedCooks(previous => previous.filter(cook => cookSessionKey(cook) !== currentCookKey));
    setTimers(previous => previous.filter(timer => !timer.id.startsWith(currentCookKey + ':step:')));
    setCompletedRecipe(currentSession.recipeId);
    setCookModeState(null);
  };

  const handleAddManyToCart = useCallback(
    (items: Omit<CartItem, 'id'>[], options?: { openDrawer?: boolean; animate?: boolean }) => {
      const allowed = items.filter(
        (item) =>
          mealKitPreview ||
          (item.category !== 'Meal Kits' && !isMealKitProductId(item.productId))
      );
      if (allowed.length === 0) return;

      const openDrawer = options?.openDrawer ?? true;
      const animate = options?.animate ?? true;

      if (animate) {
        const activeTrigger =
          typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
        const first = allowed[0];
        launchFlyToBag(activeTrigger, first.image);
      }

      updateCartItems((prev) => {
        const next = [...prev];
        for (const item of allowed) {
          const existingIndex = next.findIndex(
            (x) => x.productId === item.productId && x.variantLabel === item.variantLabel
          );
          if (existingIndex >= 0) {
            next[existingIndex] = {
              ...next[existingIndex],
              quantity: next[existingIndex].quantity + item.quantity,
            };
          } else {
            next.push({
              ...item,
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            });
          }
        }
        return next;
      });

      if (openDrawer) {
        setDrawerTab('cart');
        setDrawerOpen(true);
      }
    },
    [updateCartItems]
  );

  const handleAddToCart = useCallback(
    (item: Omit<CartItem, 'id'>, options?: { openDrawer?: boolean; animate?: boolean }) => {
      handleAddManyToCart([item], options);
    },
    [handleAddManyToCart]
  );

  const handleAddItemsToMarket = useCallback((items: Omit<ShoppingItem, 'id' | 'checked'>[]) => {
    deferMarketStorageRef.current = false;
    setMarketItems((prev) => appendFreshListItems(prev, items));
  }, []);

  const handleClearAllMarket = useCallback(() => {
    deferMarketStorageRef.current = true;
    setMarketItems([]);
  }, []);

  const handleRestoreMarketItems = useCallback((items: ShoppingItem[]) => {
    deferMarketStorageRef.current = false;
    setMarketItems(items);
    persistMarketItems(items);
  }, [persistMarketItems]);

  const handleFinalizeClearMarket = useCallback(() => {
    deferMarketStorageRef.current = false;
    persistMarketItems(marketItemsRef.current);
  }, [persistMarketItems]);

  const handleReviewRecipeGroceries = useCallback((items: Omit<ShoppingItem, 'id' | 'checked'>[]) => {
    if (items.length > 0) handleAddItemsToMarket(items);
    setDrawerTab('market');
    setDrawerOpen(true);
  }, [handleAddItemsToMarket]);

  const activeRecipeSummary = route.section === 'recipe' ? RECIPE_SUMMARY_BY_ID[route.recipeId] : undefined;
  const resumableCook = activeRecipeSummary && savedCooks.find(cook => cook.recipeId === activeRecipeSummary.id && (mealKitPreview || cook.prepMode === 'scratch'));
  const activeKitId = route.section === 'kit' && isMealKitProductId(route.kitId) ? route.kitId : undefined;
  const launchedGuests = page.launch.recipe?.guests;
  const launchedPrepMode = page.launch.recipe?.mode;
  const appRoot = webAppRoot(window.location.pathname, import.meta.env.BASE_URL);
  const recoveryLink = (hash: string) => appRoot + hash;
  const helpHref = appRoot + 'about-preview.html';
  const activeCartItems = cartItems.filter(item => item.category !== 'Cookware' && (mealKitPreview ||
    (item.category !== 'Meal Kits' && !isMealKitProductId(item.productId))));
  const totalBagCount =
    activeCartItems.reduce((s, i) => s + i.quantity, 0) +
    marketItems.filter((i) => !i.checked).length;

  const handleSkipToMain = useCallback((event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    const main = document.getElementById('main-content');
    if (!main) return;
    main.focus({ preventScroll: true });
    main.scrollIntoView({ block: 'start', behavior: 'auto' });
  }, []);

  return (
    <LiveStatusRegion>
      <RouteFocusAnnouncer
        urlKey={page.urlKey}
        documentTitle={documentTitle}
        skipFocus={route.section === 'recipe' && Boolean(route.focusStep)}
      />
      <a href="#main-content" className="skip-link" onClick={handleSkipToMain}>
        Skip to main content
      </a>

      <SiteHeader
        activeSection={section === 'not-found' ? undefined : section}
        onNavigate={navigate}
        themePreference={themePreference}
        systemTheme={systemTheme}
        onChangeTheme={handleChangeTheme}
        hubId={hubId}
        onChangeHub={handleChangeHub}
        bagCount={totalBagCount}
        onOpenBag={() => {
          if (activeCartItems.length === 0 && marketItems.length > 0) {
            setDrawerTab('market');
          } else {
            setDrawerTab('cart');
          }
          setDrawerOpen(true);
        }}
        onOpenCommandPalette={() => setPaletteOpen(true)}
      />

      {TableRehearsal && rehearsalEnabled && (
        <div hidden={!rehearsalActive}>
          <ErrorBoundary scope="section" resetKey={page.urlKey} onGoHome={() => navigate('home')}>
            <Suspense fallback={null}>
              <TableRehearsal active={rehearsalActive} units={activeHub.defaultUnit} onOpenRecipe={launchMeal} />
            </Suspense>
          </ErrorBoundary>
        </div>
      )}

      {section === 'home' && (
        <ErrorBoundary scope="section" resetKey={page.urlKey} onGoHome={() => navigate('home')}>
          <HomeView
            catalogState={homeCatalogState}
            onCatalogStateChange={setHomeCatalogState}
            onLaunchMeal={launchMeal}
            onSelectRecipe={openRecipe}
            onNavigate={navigate}
            onOpenScanner={() => setScannerOpen(true)}
            onStartSharedMenu={rehearsalEnabled ? () => navigate('partners') : undefined}
          />
        </ErrorBoundary>
      )}

      {dinnerMounted && (
        <div hidden={section !== 'dinner'} aria-hidden={section !== 'dinner'}>
          <ErrorBoundary scope="section" resetKey={page.urlKey} onGoHome={() => navigate('home')}>
            <Suspense fallback={section === 'dinner' ? <RouteLoadingFallback label="Loading Dinner Clock…" /> : null}>
              <DinnerClockView
                key={dinnerLaunch.key}
                hub={activeHub}
                isActive={section === 'dinner'}
                initialPresetId={dinnerLaunch.presetId}
                initialDish={dinnerLaunch.initialDish}
                onSelectRecipe={launchMeal}
                onSelectKit={openKit}
                onStartTimer={handleStartTimer}
                onAddToCart={handleAddToCart}
                onAddItemsToMarket={handleAddItemsToMarket}
                onOrderGroceries={setGroceryRequest}
              />
            </Suspense>
          </ErrorBoundary>
        </div>
      )}

      {section === 'recipe' && activeRecipeSummary && (
        <ErrorBoundary scope="section" resetKey={page.urlKey} onGoHome={() => navigate('home')}>
          <Suspense fallback={<RouteLoadingFallback label="Loading recipe…" />}>
            <RecipeDetailView
              key={`${activeRecipeSummary.id}-${launchedGuests ?? 'base'}-${launchedPrepMode ?? 'def'}-${hubId}`}
              recipeId={activeRecipeSummary.id}
              hub={activeHub}
              initialGuests={launchedGuests}
              initialPrepMode={launchedPrepMode}
              kitUnavailable={page.kitUnavailable}
              focusStep={route.section === 'recipe' ? route.focusStep : undefined}
              onBack={() => navigate('home')}
              onSelectRecipe={openRecipe}
              onSelectKit={openKit}
              onAddToDinnerClock={addRecipeToDinnerClock}
              onLaunchCookMode={(recipe, guests, unitSystem, prepMode) => {
                setCompletedRecipe(null);
                setCookModeState({ recipe, guests, unitSystem, prepMode });
              }}
              resumeCook={resumableCook && {
                step: resumableCook.stepIndex + 1, guests: resumableCook.guests,
                onResume: (recipe) => {
                  setCompletedRecipe(null);
                  setCookModeState({ recipe, guests: resumableCook.guests,
                    prepMode: resumableCook.prepMode, unitSystem: resumableCook.unitSystem });
                },
              }}
              dishComplete={completedRecipe === activeRecipeSummary.id}
              onStartTimer={handleStartTimer}
              marketItems={marketItems}
              onReviewRecipeGroceries={handleReviewRecipeGroceries}
              onAddToCart={handleAddToCart}
              onOrderGroceries={setGroceryRequest}
              savedCookLog={cookLogs[activeRecipeSummary.id]}
              cookLogsEnabled={cookLogsEnabled}
              cookLogSyncStatus={cookLogSyncStatus[activeRecipeSummary.id]}
              onSaveCookLog={handleSaveCookLog}
              onRemoveCookLog={handleRemoveCookLog}
              onRetryCookLogSync={handleRetryCookLogSync}
              storageWarning={storageWarning}
              onDismissStorageWarning={() => setStorageWarning(null)}
              onStorageFailure={(msg) => setStorageWarning(msg)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {route.section === 'shop' && (
        <ErrorBoundary scope="section" resetKey={page.urlKey} onGoHome={() => navigate('home')}>
          <Suspense fallback={<RouteLoadingFallback label="Loading shop…" />}>
            <ShopView
              hub={activeHub}
              activeTab={route.tab}
              onChangeTab={openShopTarget}
              onAddToCart={handleAddToCart}
              onSelectKit={openKit}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {section === 'kit' && activeKitId && (
        <ErrorBoundary scope="section" resetKey={page.urlKey} onGoHome={() => navigate('home')}>
          <Suspense fallback={<RouteLoadingFallback label="Loading meal kit…" />}>
            <KitDetailView
              key={`${activeKitId}-${hubId}`}
              kitId={activeKitId}
              hub={activeHub}
              onBack={() => navigate('shop')}
              onAddToCart={handleAddToCart}
              onAddItemsToMarket={handleAddItemsToMarket}
              onOrderGroceries={setGroceryRequest}
              onLaunchMeal={launchMeal}
              onOpenBundle={() => openShopTarget('bundle')}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {route.section === 'partners' && (
        <ErrorBoundary scope="section" resetKey={page.urlKey} onGoHome={() => navigate('home')}>
          <Suspense fallback={<RouteLoadingFallback label="Loading host and chef directory…" />}>
            <PartnersView
              key={page.urlKey}
              hub={activeHub}
              initialAudienceMode={route.mode}
              initialChefId={route.mode === 'host' ? route.chefId : undefined}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {section === 'atlas' && (
        <ErrorBoundary scope="section" resetKey={page.urlKey} onGoHome={() => navigate('home')}>
          <Suspense fallback={<RouteLoadingFallback label="Loading Culinary Atlas…" />}>
            <AtlasView
              key={atlasTarget ? `atlas-${atlasTarget.nonce}` : 'atlas-default'}
              onSelectRecipe={openRecipe}
              target={atlasTarget}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {section === 'pantry' && (
        <ErrorBoundary scope="section" resetKey={page.urlKey} onGoHome={() => navigate('home')}>
          <Suspense fallback={<RouteLoadingFallback label="Loading Pantry & Techniques…" />}>
            <PantryView
              key={pantryTarget ? `pantry-${pantryTarget.nonce}` : 'pantry-default'}
              target={pantryTarget}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {section === 'not-found' && (
        <main id="main-content" tabIndex={-1} className="page-top-offset recovery-page">
          <div className="container">
            <section className="recovery-card">
              <span className="recovery-kicker">Va Dunu kitchen</span>
              <h1 className="section-heading">Page not found</h1>
              <p className="section-intro">This page may have moved, or the link may be incomplete. Your saved lists and notes have not changed.</p>
              <nav aria-label="Page recovery" className="recovery-actions">
                <a className="btn-primary" href={recoveryLink('#/home')}>Go to Va Dunu home</a>
                <a className="btn-secondary" href={recoveryLink('#/home')} onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                  event.preventDefault();
                  pushPage('#/home');
                  window.requestAnimationFrame(() => document.getElementById('cook-catalog')?.scrollIntoView());
                }}>Browse recipes</a>
                <a className="btn-secondary" href={helpHref}>Preview help</a>
              </nav>
            </section>
          </div>
        </main>
      )}

      {!cookModeState && (
        <MobileBottomDock
          activeSection={section === 'not-found' ? undefined : section}
          hubId={hubId}
          onNavigate={navigate}
          onChangeHub={handleChangeHub}
        />
      )}

      <footer className="site-footer">
        <div className="container"><WebRecoveryStatus helpHref={helpHref} /></div>
        <div className="container footer-grid">
          <div style={{ maxWidth: '480px' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.65rem' }}>
              <VaDunuMark size={24} />
              <span className="brand-wordmark">Va Dunu</span>
            </div>
            <p className="meta-line" style={{ margin: 0 }}>
              Come and eat. Ghanaian recipes and tools for planning and cooking together. {mealKitPreview ? 'Kits and Hosting are previews.' : 'Hosting is a preview.'}
            </p>
            <div className="meta-line" style={{ marginTop: '0.75rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
              <span>Preview · Current cooking market: {activeHub.name}</span>
              <a href={helpHref}>Preview help &amp; privacy</a>
              {installPrompt && !pwaInstalled && (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ padding: '0 0.7rem' }}
                  onClick={async () => {
                    await installPrompt.prompt();
                    await installPrompt.userChoice;
                    setInstallPrompt(null);
                  }}
                >
                  Install Va Dunu app
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.4rem' }}>
            <button type="button" className="nav-link" onClick={() => navigate('home')}>
              Recipes
            </button>
            <button type="button" className="nav-link" onClick={() => navigate('dinner')}>
              Dinner clock
            </button>
            <button type="button" className="nav-link" onClick={() => navigate('shop')}>
              Shop
            </button>
            <button type="button" className="nav-link" onClick={() => navigate('partners')}>
              Host &amp; chefs
            </button>
            <button type="button" className="nav-link" onClick={() => navigate('atlas')}>
              Culinary atlas
            </button>
            <button type="button" className="nav-link" onClick={() => navigate('pantry')}>
              Pantry &amp; techniques
            </button>
          </div>
        </div>
      </footer>

      <KitchenDock
        hub={activeHub}
        timers={timers}
        onToggleTimer={toggleTimer}
        onResetTimer={resetTimer}
        onRemoveTimer={(id) => setTimers((prev) => prev.filter((t) => t.id !== id))}
        drawerOpen={drawerOpen}
        activeDrawerTab={drawerTab}
        onChangeDrawerTab={setDrawerTab}
        onCloseDrawer={() => setDrawerOpen(false)}
        cartItems={activeCartItems}
        onUpdateCartQty={(id, delta) =>
          updateCartItems((prev) => updateCartItemQuantity(prev, id, delta))
        }
        onRemoveCartItem={(id) => updateCartItems((prev) => prev.filter((item) => item.id !== id))}
        marketItems={marketItems}
        onToggleMarketItem={(id) =>
          setMarketItems((prev) =>
            prev.map((i) => (i.id === id ? { ...i, checked: !i.checked } : i))
          )
        }
        onRemoveMarketItem={(id) =>
          setMarketItems((prev) => prev.filter((i) => i.id !== id))
        }
        onClearCheckedMarket={() =>
          setMarketItems((prev) => prev.filter((i) => !i.checked))
        }
        onClearAllMarket={handleClearAllMarket}
        onRestoreMarketItems={handleRestoreMarketItems}
        onFinalizeClearMarket={handleFinalizeClearMarket}
        onOrderGroceries={setGroceryRequest}
        onBrowseShop={() => navigate('shop')}
        onBrowseRecipes={() => navigate('home')}
      />

      {cookModeState && currentCookKey && (
        <ErrorBoundary
          scope="modal"
          resetKey={`${page.urlKey}:${currentCookKey}`}
          onClose={() => setCookModeState(null)}
          onGoHome={() => {
            setCookModeState(null);
            navigate('home');
          }}
        >
          <Suspense fallback={null}>
            <CookModeOverlay
              key={currentCookKey}
              sessionKey={currentCookKey}
              stepIndex={currentProgress?.stepIndex ?? 0}
              checkedIndices={currentProgress?.checkedIndices ?? []}
              onProgressChange={saveCookProgress}
              timers={timers}
              onToggleTimer={toggleTimer}
              onResetTimer={resetTimer}
              onComplete={completeCook}
              recipe={cookModeState.recipe}
              guests={cookModeState.guests}
              unitSystem={cookModeState.unitSystem}
              prepMode={cookModeState.prepMode}
              onStartTimer={(timerId, label, minutes) => {
                saveCookProgress(currentProgress?.stepIndex ?? 0, currentProgress?.checkedIndices ?? []);
                handleStartTimer(label, cookModeState.recipe.title, minutes, timerId);
              }}
              onClose={() => setCookModeState(null)}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {mealKitPreview && lidVerificationEnabled && scannerOpen && (
        <ErrorBoundary
          scope="modal"
          resetKey={page.urlKey}
          onClose={() => setScannerOpen(false)}
          onGoHome={() => {
            setScannerOpen(false);
            navigate('home');
          }}
        >
          <Suspense fallback={null}>
            <BoxScannerModal
              helpHref={helpHref}
              onClose={() => setScannerOpen(false)}
              onBrowseKits={() => openShopTarget('kits')}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {paletteOpen && (
        <ErrorBoundary
          scope="modal"
          resetKey={page.urlKey}
          onClose={() => setPaletteOpen(false)}
          onGoHome={() => {
            setPaletteOpen(false);
            navigate('home');
          }}
        >
          <Suspense fallback={null}>
            <CommandPaletteModal
              hub={activeHub}
              onClose={() => setPaletteOpen(false)}
              onNavigate={navigate}
              onSelectRecipe={openRecipe}
              onSelectKit={openKit}
              onOpenShopTarget={openShopTarget}
              onChangeHub={handleChangeHub}
              onOpenScanner={() => setScannerOpen(true)}
              onLoadDinnerPreset={loadDinnerPreset}
              onSelectPantryIngredient={(ingredientName) => {
                targetNonceRef.current += 1;
                setPantryTarget({ section: 'encyclopedia', query: ingredientName, nonce: targetNonceRef.current });
              }}
              onSelectTechnique={(techniqueTitle) => {
                targetNonceRef.current += 1;
                setPantryTarget({ section: 'techniques', query: techniqueTitle, nonce: targetNonceRef.current });
              }}
              onSelectRegion={(regionId) => {
                targetNonceRef.current += 1;
                setAtlasTarget({ kind: 'region', regionId, nonce: targetNonceRef.current });
              }}
              onSelectGlossaryTerm={(term) => {
                targetNonceRef.current += 1;
                setAtlasTarget({ kind: 'glossary', query: term, nonce: targetNonceRef.current });
              }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {groceryRequest && (
        <ErrorBoundary
          scope="modal"
          resetKey={page.urlKey}
          onClose={() => setGroceryRequest(null)}
          onGoHome={() => {
            setGroceryRequest(null);
            navigate('home');
          }}
        >
          <Suspense fallback={null}>
            <GroceryOrderModal
              hub={activeHub}
              request={groceryRequest}
              onAddToCart={(item) => handleAddToCart(item, { openDrawer: false, animate: false })}
              onAddManyToCart={(items) => handleAddManyToCart(items, { openDrawer: false, animate: false })}
              onViewPreviewBag={() => {
                setGroceryRequest(null);
                setDrawerTab('cart');
                setDrawerOpen(true);
              }}
              onSelectKit={openKit}
              onClose={() => setGroceryRequest(null)}
            />
          </Suspense>
        </ErrorBoundary>
      )}
    </LiveStatusRegion>
  );
}

export default App;
