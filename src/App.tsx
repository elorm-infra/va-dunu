import { useCallback, useEffect, useRef, useState } from 'react';
import { AtlasView } from './components/AtlasView';
import { BoxScannerModal } from './components/BoxScannerModal';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { CookModeOverlay } from './components/CookModeOverlay';
import { DinnerClockView } from './components/DinnerClockView';
import { GroceryOrderModal, type GroceryOrderRequest } from './components/GroceryOrderModal';
import { HomeView } from './components/HomeView';
import { KitchenDock } from './components/KitchenDock';
import { KitDetailView } from './components/KitDetailView';
import { PantryView } from './components/PantryView';
import { PartnersView, type PartnerStudioTab } from './components/PartnersView';
import { RecipeDetailView } from './components/RecipeDetailView';
import { SiteHeader, type AppSection } from './components/SiteHeader';
import { ShopView, type StoreTab } from './components/ShopView';
import { VaDunuMark } from './components/VaDunuMark';
import { HUB_BY_ID, PRODUCT_BY_ID } from './data/commerce';
import { appendFreshListItems } from './data/freshList';
import { RECIPE_BY_ID } from './data/recipes';
import {
  fetchCookLogs,
  syncCookLogToBackend,
} from './services/api';
import type {
  CartItem,
  CookLogEntry,
  GlobalHubId,
  KitchenTimer,
  Recipe,
  ShoppingItem,
} from './types/cookbook';
import { configureVoiceEngine, loadVoiceManifest, playTimerChime } from './utils/formatters';
import { launchFlyToBag, runViewTransition } from './utils/motion';
import { parseWebRoute, webAppRoot, type WebRoute } from './utils/routes';

const webAudioBase = `${(import.meta.env.BASE_URL || './').replace(/\/$/, '')}/audio`;
configureVoiceEngine({ audioBaseUrl: webAudioBase });
if (typeof window !== 'undefined') {
  void loadVoiceManifest();
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

type LaunchDish = { recipeId: string; guests: number; mode: 'kit' | 'scratch' };
type RouteLaunch = { recipe?: LaunchDish; dinner?: LaunchDish };
type BrowserPage = { route: WebRoute; urlKey: string; launch: RouteLaunch };

function validLaunch(value: unknown): value is LaunchDish {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<LaunchDish>;
  return typeof item.recipeId === 'string' && Object.hasOwn(RECIPE_BY_ID, item.recipeId)
    && typeof item.guests === 'number' && Number.isInteger(item.guests)
    && item.guests >= 1 && item.guests <= 500
    && (item.mode === 'kit' || item.mode === 'scratch');
}

function readBrowserPage(): BrowserPage {
  if (typeof window === 'undefined') return { route: { section: 'home' }, urlKey: '/', launch: {} };
  const { pathname, hash } = window.location;
  const route = parseWebRoute(pathname, hash, import.meta.env.BASE_URL);
  const state = window.history.state?.vaDunuLaunch;
  const launch: RouteLaunch = {};
  if (route.section === 'recipe' && validLaunch(state?.recipe) && state.recipe.recipeId === route.recipeId) {
    launch.recipe = state.recipe;
  }
  if (route.section === 'dinner' && !route.presetId && validLaunch(state?.dinner)) {
    launch.dinner = state.dinner;
  }
  return { route, launch, urlKey: pathname + hash + JSON.stringify(launch) };
}

function dinnerForPage(page: BrowserPage) {
  const presetId = page.route.section === 'dinner' ? page.route.presetId : undefined;
  const initialDish = page.launch.dinner;
  return { presetId, initialDish, key: JSON.stringify([presetId, initialDish]) };
}

export function App() {
  const [page, setPage] = useState(readBrowserPage);
  const pageKey = useRef(page.urlKey);
  const notFoundHeading = useRef<HTMLHeadingElement>(null);
  const { route } = page;
  const { section } = route;
  const [dinnerLaunch, setDinnerLaunch] = useState(() => dinnerForPage(page));
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [pwaInstalled, setPwaInstalled] = useState(false);

  const [hubId, setHubId] = useState<GlobalHubId>(() =>
    loadJSON<GlobalHubId>('va-dunu-v2-hub', 'us')
  );
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    loadJSON<'light' | 'dark'>('va-dunu-v2-theme', 'light')
  );

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'cart' | 'market'>('cart');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [groceryRequest, setGroceryRequest] = useState<GroceryOrderRequest | null>(null);

  const [cartItems, setCartItems] = useState<CartItem[]>(() =>
    loadJSON<CartItem[]>('va-dunu-v2-cart', [])
  );
  const [marketItems, setMarketItems] = useState<ShoppingItem[]>(() =>
    loadJSON<ShoppingItem[]>('va-dunu-v2-market', [])
  );
  const [cookLogs, setCookLogs] = useState<Record<string, CookLogEntry>>(() =>
    loadJSON<Record<string, CookLogEntry>>('va-dunu-v2-cooklogs', {})
  );
  const [timers, setTimers] = useState<KitchenTimer[]>([]);
  const [cookModeState, setCookModeState] = useState<{
    recipe: Recipe;
    guests: number;
    unitSystem: 'us' | 'metric';
    prepMode: 'scratch' | 'kit';
  } | null>(null);

  const activeHub = HUB_BY_ID[hubId] || HUB_BY_ID.us;

  useEffect(() => {
    void fetchCookLogs().then((serverLogs) => {
      if (serverLogs && Object.keys(serverLogs).length > 0) {
        setCookLogs((prev) => ({ ...serverLogs, ...prev }));
      }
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
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    try {
      localStorage.setItem('va-dunu-v2-theme', JSON.stringify(theme));
    } catch {
      // Ignore storage failures
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem('va-dunu-v2-hub', JSON.stringify(hubId));
    } catch {
      // Ignore storage failures
    }
  }, [hubId]);

  useEffect(() => {
    try {
      localStorage.setItem('va-dunu-v2-cart', JSON.stringify(cartItems));
    } catch {
      // Ignore storage failures
    }
  }, [cartItems]);

  useEffect(() => {
    try {
      localStorage.setItem('va-dunu-v2-market', JSON.stringify(marketItems));
    } catch {
      // Ignore storage failures
    }
  }, [marketItems]);

  useEffect(() => {
    try {
      localStorage.setItem('va-dunu-v2-cooklogs', JSON.stringify(cookLogs));
    } catch {
      // Ignore storage failures
    }
  }, [cookLogs]);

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

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    const titles: Record<WebRoute['section'], string> = {
      home: 'Va Dunu | Cook Ghana Anywhere',
      dinner: 'Synchronized Dinner Clock | Va Dunu',
      recipe: route.section === 'recipe' ? `${RECIPE_BY_ID[route.recipeId].title} | Va Dunu` : 'Recipe | Va Dunu',
      shop: 'Meal Kits, Pantry Bases & Va Dunu Forge | Va Dunu',
      kit: route.section === 'kit' ? `${PRODUCT_BY_ID[route.kitId].name} | Va Dunu` : 'Meal Kit | Va Dunu',
      partners: route.section === 'partners' && route.mode === 'studio' ? 'Chef Studio | Va Dunu' : 'Host a Gathering | Va Dunu',
      atlas: 'Culinary Atlas of Ghana | Va Dunu',
      pantry: 'Ghanaian Pantry & Techniques | Va Dunu',
      'not-found': 'Page not found | Va Dunu',
    };
    document.title = titles[route.section];
    if (route.section === 'not-found') notFoundHeading.current?.focus({ preventScroll: true });
  }, [page, route]);

  // Multi-timer countdown ticker
  useEffect(() => {
    if (!timers.some((t) => t.running && !t.completed)) return;
    const interval = window.setInterval(() => {
      setTimers((prev) =>
        prev.map((timer) => {
          if (!timer.running || timer.completed) return timer;
          if (timer.remainingSeconds <= 1) {
            playTimerChime();
            return { ...timer, remainingSeconds: 0, running: false, completed: true };
          }
          return { ...timer, remainingSeconds: timer.remainingSeconds - 1 };
        })
      );
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timers]);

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

  const openShopTarget = useCallback((tab: StoreTab, forgeSku?: string) => {
    runViewTransition(() => pushPage(forgeSku
      ? `#/shop/${encodeURIComponent(forgeSku)}`
      : tab === 'kits' ? '#/shop' : `#/shop/${tab}`));
  }, [pushPage]);

  const openForgeInShop = useCallback(
    (forgeSku?: string) => openShopTarget('forge', forgeSku),
    [openShopTarget],
  );

  const openPartnersTarget = useCallback((
    mode: 'host' | 'studio',
    options?: { studioTab?: PartnerStudioTab; chefId?: string },
  ) => {
    const hash = mode === 'studio'
      ? options?.studioTab ? `#/partners/studio/${options.studioTab}` : '#/partners/studio'
      : options?.chefId ? `#/partners/chef/${encodeURIComponent(options.chefId)}` : '#/partners';
    runViewTransition(() => pushPage(hash));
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

  const launchScannedBoxCook = useCallback((recipeId: string, guests: number) => {
    const recipe = Object.hasOwn(RECIPE_BY_ID, recipeId) ? RECIPE_BY_ID[recipeId] : undefined;
    if (!recipe) return;
    const prepMode = recipe.kitMode ? 'kit' : 'scratch';
    pushPage(`#/recipe/${encodeURIComponent(recipeId)}`, { recipe: { recipeId, guests, mode: prepMode } });
    setCookModeState({ recipe, guests, unitSystem: activeHub.defaultUnit, prepMode });
  }, [activeHub.defaultUnit, pushPage]);

  const loadDinnerPreset = useCallback((presetId: string) => {
    runViewTransition(() => pushPage(`#/dinner/${encodeURIComponent(presetId)}`));
  }, [pushPage]);

  const addRecipeToDinnerClock = useCallback((recipeId: string, guests: number, mode: 'kit' | 'scratch') => {
    runViewTransition(() => pushPage('#/dinner', { dinner: { recipeId, guests, mode } }));
  }, [pushPage]);

  const handleStartTimer = useCallback((label: string, recipeTitle: string, minutes: number) => {
    const totalSeconds = Math.max(60, Math.round(minutes * 60));
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setTimers((prev) => [
      ...prev,
      {
        id,
        label,
        recipeTitle,
        totalSeconds,
        remainingSeconds: totalSeconds,
        running: true,
        completed: false,
      },
    ]);
  }, []);

  const handleAddToCart = useCallback((item: Omit<CartItem, 'id'>) => {
    const activeTrigger =
      typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    launchFlyToBag(activeTrigger, item.image || PRODUCT_BY_ID[item.productId]?.image);

    setCartItems((prev) => {
      const existing = prev.find(
        (x) => x.productId === item.productId && x.variantLabel === item.variantLabel
      );
      if (existing) {
        return prev.map((x) =>
          x.id === existing.id ? { ...x, quantity: x.quantity + item.quantity } : x
        );
      }
      return [...prev, { ...item, id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }];
    });
    setDrawerTab('cart');
    setDrawerOpen(true);
  }, []);

  const handleAddItemsToMarket = useCallback((items: Omit<ShoppingItem, 'id' | 'checked'>[]) => {
    setMarketItems((prev) => appendFreshListItems(prev, items));
  }, []);

  const activeRecipe = route.section === 'recipe' ? RECIPE_BY_ID[route.recipeId] : undefined;
  const activeKitProduct = route.section === 'kit' ? PRODUCT_BY_ID[route.kitId] : undefined;
  const launchedGuests = page.launch.recipe?.guests;
  const launchedPrepMode = page.launch.recipe?.mode;
  const recoveryRoot = section === 'not-found' ? webAppRoot(window.location.pathname, import.meta.env.BASE_URL) : '';
  const recoveryLink = (hash: string) => recoveryRoot + hash;
  const totalBagCount =
    cartItems.reduce((s, i) => s + i.quantity, 0) +
    marketItems.filter((i) => !i.checked).length;

  return (
    <>
      <SiteHeader
        activeSection={section === 'not-found' ? undefined : section}
        onNavigate={navigate}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        hubId={hubId}
        onChangeHub={setHubId}
        bagCount={totalBagCount}
        onOpenBag={() => {
          if (cartItems.length === 0 && marketItems.some((i) => !i.checked)) {
            setDrawerTab('market');
          } else {
            setDrawerTab('cart');
          }
          setDrawerOpen(true);
        }}
        onOpenCommandPalette={() => setPaletteOpen(true)}
      />

      {section === 'home' && (
        <HomeView
          hub={activeHub}
          onLaunchMeal={launchMeal}
          onSelectRecipe={openRecipe}
          onSelectKit={openKit}
          onNavigate={navigate}
          onAddToCart={handleAddToCart}
          onOpenScanner={() => setScannerOpen(true)}
        />
      )}

      <div hidden={section !== 'dinner'} aria-hidden={section !== 'dinner'}>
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
      </div>

      {section === 'recipe' && activeRecipe && (
        <RecipeDetailView
          key={`${activeRecipe.id}-${launchedGuests ?? 'base'}-${launchedPrepMode ?? 'def'}-${hubId}`}
          recipe={activeRecipe}
          hub={activeHub}
          initialGuests={launchedGuests}
          initialPrepMode={launchedPrepMode}
          onBack={() => navigate('home')}
          onSelectRecipe={openRecipe}
          onSelectKit={openKit}
          onOpenForgeShop={openForgeInShop}
          onAddToDinnerClock={addRecipeToDinnerClock}
          onLaunchCookMode={(recipe, guests, unitSystem, prepMode) =>
            setCookModeState({ recipe, guests, unitSystem, prepMode })
          }
          onStartTimer={handleStartTimer}
          onAddItemsToMarket={handleAddItemsToMarket}
          onAddToCart={handleAddToCart}
          onOrderGroceries={setGroceryRequest}
          savedCookLog={cookLogs[activeRecipe.id]}
          onSaveCookLog={(entry) => {
            setCookLogs((prev) => ({ ...prev, [entry.recipeId]: entry }));
            void syncCookLogToBackend(entry);
          }}
        />
      )}

      {route.section === 'shop' && (
        <ShopView
          hub={activeHub}
          activeTab={route.tab}
          initialForgeSku={route.forgeSku}
          onChangeTab={openShopTarget}
          onAddToCart={handleAddToCart}
          onSelectKit={openKit}
          onLaunchMeal={launchMeal}
          onOpenChefStudio={() => openPartnersTarget('studio', { studioTab: 'wholesale' })}
        />
      )}

      {section === 'kit' && activeKitProduct && (
        <KitDetailView
          key={`${activeKitProduct.id}-${hubId}`}
          product={activeKitProduct}
          hub={activeHub}
          onBack={() => navigate('shop')}
          onAddToCart={handleAddToCart}
          onAddItemsToMarket={handleAddItemsToMarket}
          onOrderGroceries={setGroceryRequest}
          onLaunchMeal={launchMeal}
          onOpenBundle={() => openShopTarget('bundle')}
        />
      )}

      {route.section === 'partners' && (
        <PartnersView
          key={page.urlKey}
          hub={activeHub}
          initialAudienceMode={route.mode}
          initialStudioTab={route.mode === 'studio' ? route.studioTab : undefined}
          initialChefId={route.mode === 'host' ? route.chefId : undefined}
          onChangeHub={setHubId}
          onSelectRecipe={openRecipe}
          onAddToCart={handleAddToCart}
          onAddItemsToMarket={handleAddItemsToMarket}
        />
      )}

      {section === 'atlas' && (
        <AtlasView onSelectRecipe={openRecipe} onOpenForgeShop={openForgeInShop} />
      )}

      {section === 'pantry' && (
        <PantryView onSelectRecipe={openRecipe} onOpenForgeShop={openForgeInShop} />
      )}

      {section === 'not-found' && (
        <main className="page-top-offset">
          <div className="container" style={{ paddingBottom: '4rem' }}>
            <h1 ref={notFoundHeading} tabIndex={-1} className="section-heading">Page not found</h1>
            <p className="section-intro">This page may have moved, or the link may be incomplete. Your saved lists and notes have not changed.</p>
            <nav aria-label="Page recovery" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginTop: '1.5rem' }}>
              <a className="btn-primary" href={recoveryLink('#/home')}>Go to Va Dunu home</a>
              <a className="btn-secondary" href={recoveryLink('#/home')} onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                event.preventDefault();
                pushPage('#/home');
                window.requestAnimationFrame(() => document.getElementById('cook-catalog')?.scrollIntoView());
              }}>Browse recipes</a>
              <a className="btn-secondary" href={recoveryLink('#/dinner')}>Open Dinner Clock</a>
            </nav>
          </div>
        </main>
      )}

      <footer className="site-footer">
        <div className="container footer-grid">
          <div style={{ maxWidth: '480px' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.65rem' }}>
              <VaDunuMark size={24} />
              <span className="brand-wordmark">Va Dunu</span>
            </div>
            <p className="meta-line" style={{ margin: 0 }}>
              Come and eat. Ghanaian recipes and tools for planning and cooking together. Kits, cookware, and Hosting are previews.
            </p>
            <div className="meta-line" style={{ marginTop: '0.75rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
              <span>Preview · Current cooking market: {activeHub.name}</span>
              <a href={`${import.meta.env.BASE_URL}about-preview.html`}>Preview help &amp; privacy</a>
              {installPrompt && !pwaInstalled && (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ height: '30px', padding: '0 0.7rem' }}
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
              Forge &amp; kits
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
        onToggleTimer={(id) =>
          setTimers((prev) => prev.map((t) => (t.id === id ? { ...t, running: !t.running } : t)))
        }
        onResetTimer={(id) =>
          setTimers((prev) =>
            prev.map((t) =>
              t.id === id
                ? { ...t, remainingSeconds: t.totalSeconds, running: false, completed: false }
                : t
            )
          )
        }
        onRemoveTimer={(id) => setTimers((prev) => prev.filter((t) => t.id !== id))}
        drawerOpen={drawerOpen}
        activeDrawerTab={drawerTab}
        onChangeDrawerTab={setDrawerTab}
        onCloseDrawer={() => setDrawerOpen(false)}
        cartItems={cartItems}
        onUpdateCartQty={(id, delta) =>
          setCartItems((prev) =>
            prev
              .map((item) =>
                item.id === id ? { ...item, quantity: item.quantity + delta } : item
              )
              .filter((item) => item.quantity > 0)
          )
        }
        onRemoveCartItem={(id) => setCartItems((prev) => prev.filter((item) => item.id !== id))}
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
        onClearAllMarket={() => setMarketItems([])}
        onOrderGroceries={setGroceryRequest}
      />

      {cookModeState && (
        <CookModeOverlay
          recipe={cookModeState.recipe}
          guests={cookModeState.guests}
          unitSystem={cookModeState.unitSystem}
          prepMode={cookModeState.prepMode}
          onStartTimer={handleStartTimer}
          onClose={() => setCookModeState(null)}
        />
      )}

      {scannerOpen && (
        <BoxScannerModal
          hub={activeHub}
          onClose={() => setScannerOpen(false)}
          onLaunchBoxCook={launchScannedBoxCook}
          onSelectKit={openKit}
        />
      )}

      {paletteOpen && (
        <CommandPaletteModal
          hub={activeHub}
          onClose={() => setPaletteOpen(false)}
          onNavigate={navigate}
          onSelectRecipe={openRecipe}
          onSelectKit={openKit}
          onOpenShopTarget={openShopTarget}
          onOpenPartnersTarget={openPartnersTarget}
          onChangeHub={setHubId}
          onOpenScanner={() => setScannerOpen(true)}
          onLoadDinnerPreset={loadDinnerPreset}
        />
      )}

      {groceryRequest && (
        <GroceryOrderModal
          hub={activeHub}
          request={groceryRequest}
          onAddToCart={handleAddToCart}
          onSelectKit={openKit}
          onClose={() => setGroceryRequest(null)}
        />
      )}
    </>
  );
}

export default App;
