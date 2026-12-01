import { useCallback, useEffect, useState } from 'react';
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
import { PartnersView } from './components/PartnersView';
import { RecipeDetailView } from './components/RecipeDetailView';
import { SiteHeader, type AppSection } from './components/SiteHeader';
import { ShopView } from './components/ShopView';
import { VaDunuMark } from './components/VaDunuMark';
import { HUB_BY_ID, PRODUCT_BY_ID } from './data/commerce';
import { RECIPE_BY_ID } from './data/recipes';
import {
  checkBackendHealth,
  syncCookLogToBackend,
  type BackendHealth,
} from './services/api';
import type {
  CartItem,
  CookLogEntry,
  GlobalHubId,
  KitchenTimer,
  Recipe,
  ShoppingItem,
} from './types/cookbook';
import { playTimerChime } from './utils/formatters';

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

export function App() {
  const [section, setSection] = useState<AppSection>('home');
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>('VD-009');
  const [selectedKitId, setSelectedKitId] = useState<string>('KIT-JOLLOF');
  const [selectedForgeSku, setSelectedForgeSku] = useState<string | undefined>(undefined);
  const [launchedGuests, setLaunchedGuests] = useState<number | undefined>(undefined);
  const [launchedPrepMode, setLaunchedPrepMode] = useState<'scratch' | 'kit' | undefined>(undefined);
  const [dinnerPresetId, setDinnerPresetId] = useState<string | undefined>(undefined);
  const [backendHealth, setBackendHealth] = useState<BackendHealth>({
    connected: false,
    engine: 'checking',
    stripeConnectMode: 'checking',
  });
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
    void checkBackendHealth().then(setBackendHealth);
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

  // URL hash navigation + guaranteed scroll-to-top reset on every route transition
  useEffect(() => {
    const applyHash = () => {
      const hash = window.location.hash.replace(/^#\/?/, '');
      if (!hash) {
        setSection('home');
        window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
        return;
      }
      const [route, param] = hash.split('/');
      if (route === 'recipe' && param && RECIPE_BY_ID[param]) {
        setSelectedRecipeId(param);
        setSection('recipe');
      } else if (route === 'kit' && param && PRODUCT_BY_ID[param]) {
        setSelectedKitId(param);
        setSection('kit');
      } else if (route === 'shop') {
        setSelectedForgeSku(param || undefined);
        setSection('shop');
      } else if (
        route === 'dinner' ||
        route === 'partners' ||
        route === 'atlas' ||
        route === 'pantry' ||
        route === 'home'
      ) {
        setSection(route);
      }
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    };
    applyHash();
    window.addEventListener('hashchange', applyHash);
    return () => window.removeEventListener('hashchange', applyHash);
  }, []);

  // Ensure every programmatic or hash-driven view change begins cleanly at the top + update SEO title
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    const titleMap: Record<AppSection, string> = {
      home: 'Va Dunu | Cook Ghana Anywhere',
      dinner: 'Synchronized Dinner Clock | Va Dunu',
      recipe: `${RECIPE_BY_ID[selectedRecipeId]?.title || 'Recipe'} | Va Dunu`,
      shop: 'Meal Kits, Pantry Bases & Va Dunu Forge | Va Dunu',
      kit: `${PRODUCT_BY_ID[selectedKitId]?.name || 'Meal Kit'} | Va Dunu`,
      partners: 'Host a Gathering & Chef Studio | Va Dunu',
      atlas: 'Culinary Atlas of Ghana | Va Dunu',
      pantry: 'Ghanaian Pantry & Techniques | Va Dunu',
    };
    document.title = titleMap[section] || 'Va Dunu | Cook Ghana Anywhere';
  }, [section, selectedRecipeId, selectedKitId]);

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

  const navigate = useCallback((target: AppSection) => {
    setSection(target);
    if (target !== 'shop') setSelectedForgeSku(undefined);
    window.location.hash = target === 'home' ? '' : `#/${target}`;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, []);

  const openForgeInShop = useCallback((forgeSku?: string) => {
    setSelectedForgeSku(forgeSku);
    setSection('shop');
    window.location.hash = forgeSku ? `#/shop/${forgeSku}` : '#/shop';
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, []);

  const openKit = useCallback((kitId: string) => {
    if (!PRODUCT_BY_ID[kitId]) return;
    setSelectedKitId(kitId);
    setSection('kit');
    window.location.hash = `#/kit/${kitId}`;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, []);

  const openRecipe = useCallback((recipeId: string) => {
    if (!RECIPE_BY_ID[recipeId]) return;
    setSelectedRecipeId(recipeId);
    setLaunchedGuests(undefined);
    setLaunchedPrepMode(undefined);
    setSection('recipe');
    window.location.hash = `#/recipe/${recipeId}`;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, []);

  const launchMeal = useCallback((recipeId: string, guests: number, mode: 'scratch' | 'kit') => {
    if (!RECIPE_BY_ID[recipeId]) return;
    setSelectedRecipeId(recipeId);
    setLaunchedGuests(guests);
    setLaunchedPrepMode(mode);
    setSection('recipe');
    window.location.hash = `#/recipe/${recipeId}`;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, []);

  const launchScannedBoxCook = useCallback(
    (recipeId: string, guests: number) => {
      const recipe = RECIPE_BY_ID[recipeId];
      if (!recipe) return;
      setSelectedRecipeId(recipeId);
      setLaunchedGuests(guests);
      setLaunchedPrepMode('kit');
      setSection('recipe');
      setCookModeState({
        recipe,
        guests,
        unitSystem: activeHub.defaultUnit,
        prepMode: recipe.kitMode ? 'kit' : 'scratch',
      });
    },
    [activeHub.defaultUnit]
  );

  const loadDinnerPreset = useCallback((presetId: string) => {
    setDinnerPresetId(presetId);
    setSection('dinner');
    window.location.hash = '#/dinner';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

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
    setMarketItems((prev) => [
      ...prev,
      ...items.map((item, idx) => ({
        ...item,
        id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        checked: false,
      })),
    ]);
  }, []);

  const activeRecipe = RECIPE_BY_ID[selectedRecipeId] || RECIPE_BY_ID['VD-009'];
  const activeKitProduct = PRODUCT_BY_ID[selectedKitId] || PRODUCT_BY_ID['KIT-JOLLOF'];
  const totalBagCount =
    cartItems.reduce((s, i) => s + i.quantity, 0) +
    marketItems.filter((i) => !i.checked).length;

  return (
    <>
      <SiteHeader
        activeSection={section}
        onNavigate={navigate}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        hubId={hubId}
        onChangeHub={setHubId}
        bagCount={totalBagCount}
        onOpenBag={() => setDrawerOpen(true)}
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

      <div hidden={section !== 'dinner'}>
        <DinnerClockView
          key={dinnerPresetId || 'default-dinner'}
          hub={activeHub}
          initialPresetId={dinnerPresetId}
          onSelectRecipe={launchMeal}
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

      {section === 'shop' && (
        <ShopView
          hub={activeHub}
          initialForgeSku={selectedForgeSku}
          onAddToCart={handleAddToCart}
          onSelectKit={openKit}
          onLaunchMeal={launchMeal}
          onOpenChefStudio={() => navigate('partners')}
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
        />
      )}

      {section === 'partners' && (
        <PartnersView
          hub={activeHub}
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

      <footer className="site-footer">
        <div className="container footer-grid">
          <div style={{ maxWidth: '480px' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.65rem' }}>
              <VaDunuMark size={24} />
              <span className="brand-wordmark">Va Dunu</span>
            </div>
            <p className="meta-line" style={{ margin: 0 }}>
              The software-defined Ghanaian culinary operating platform. Synchronized home cooking,
              Va Dunu Forge architectural cookware, meal kits in a box, pantry foundations, and
              certified local partner fulfillment worldwide.
            </p>
            <div className="meta-line" style={{ marginTop: '0.75rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
              <span className={backendHealth.connected ? 'text-fresh' : ''}>
                {backendHealth.connected
                  ? `API connected (${backendHealth.engine} · Stripe ${backendHealth.stripeConnectMode} · Instacart IDP ready)`
                  : 'Offline-capable PWA mode (local persistence active)'}
              </span>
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
              Cook engine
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
        initialDrawerTab={drawerTab}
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
        onClearCart={() => setCartItems([])}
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
        />
      )}

      {paletteOpen && (
        <CommandPaletteModal
          hub={activeHub}
          onClose={() => setPaletteOpen(false)}
          onNavigate={navigate}
          onSelectRecipe={openRecipe}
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
          onClose={() => setGroceryRequest(null)}
        />
      )}
    </>
  );
}

export default App;
