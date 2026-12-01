import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdinkraMark } from './components/AdinkraMark';
import { AtlasView } from './components/AtlasView';
import { CookModeOverlay } from './components/CookModeOverlay';
import { HeritageView } from './components/HeritageView';
import { HomeView } from './components/HomeView';
import { KitchenDock } from './components/KitchenDock';
import { PantryView } from './components/PantryView';
import { PlaybooksView } from './components/PlaybooksView';
import { RecipeDetailView } from './components/RecipeDetailView';
import { SiteHeader, type AppSection } from './components/SiteHeader';
import { RECIPE_BY_ID } from './data/recipes';
import type { KitchenTimer, Recipe, ShoppingItem, TestKitchenEntry } from './types/cookbook';
import { playTimerChime } from './utils/formatters';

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
  const [selectedPlaybookId, setSelectedPlaybookId] = useState<string>('HP-01');
  const [theme, setTheme] = useState<'dark' | 'daylight'>(() =>
    loadJSON<'dark' | 'daylight'>('va-dunu-theme', 'dark')
  );
  const [marketOpen, setMarketOpen] = useState(false);
  const [marketItems, setMarketItems] = useState<ShoppingItem[]>(() =>
    loadJSON<ShoppingItem[]>('va-dunu-market', [])
  );
  const [testRecords, setTestRecords] = useState<Record<string, TestKitchenEntry>>(() =>
    loadJSON<Record<string, TestKitchenEntry>>('va-dunu-test-records', {})
  );
  const [timers, setTimers] = useState<KitchenTimer[]>([]);
  const [cookModeState, setCookModeState] = useState<{
    recipe: Recipe;
    scale: number;
    unitSystem: 'us' | 'metric';
  } | null>(null);

  // Sync theme token attribute to document
  useEffect(() => {
    if (theme === 'daylight') {
      document.documentElement.setAttribute('data-theme', 'daylight');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    try {
      localStorage.setItem('va-dunu-theme', JSON.stringify(theme));
    } catch {
      // Ignore storage failures
    }
  }, [theme]);

  // Persist market list
  useEffect(() => {
    try {
      localStorage.setItem('va-dunu-market', JSON.stringify(marketItems));
    } catch {
      // Ignore storage failures
    }
  }, [marketItems]);

  // Persist personal test kitchen records
  useEffect(() => {
    try {
      localStorage.setItem('va-dunu-test-records', JSON.stringify(testRecords));
    } catch {
      // Ignore storage failures
    }
  }, [testRecords]);

  // Sync URL hash for shareable links
  useEffect(() => {
    const applyHash = () => {
      const hash = window.location.hash.replace(/^#\/?/, '');
      if (!hash) return;
      const [route, param] = hash.split('/');
      if (route === 'recipe' && param && RECIPE_BY_ID[param]) {
        setSelectedRecipeId(param);
        setSection('recipe');
      } else if (route === 'playbooks') {
        if (param) setSelectedPlaybookId(param);
        setSection('playbooks');
      } else if (route === 'atlas' || route === 'pantry' || route === 'heritage' || route === 'home') {
        setSection(route);
      }
    };
    applyHash();
    window.addEventListener('hashchange', applyHash);
    return () => window.removeEventListener('hashchange', applyHash);
  }, []);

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
    window.location.hash = target === 'home' ? '' : `#/${target}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openRecipe = useCallback((recipeId: string) => {
    if (!RECIPE_BY_ID[recipeId]) return;
    setSelectedRecipeId(recipeId);
    setSection('recipe');
    window.location.hash = `#/recipe/${recipeId}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openPlaybook = useCallback((playbookId: string) => {
    setSelectedPlaybookId(playbookId);
    setSection('playbooks');
    window.location.hash = `#/playbooks/${playbookId}`;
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

  const handleSaveTestRecord = useCallback((entry: TestKitchenEntry) => {
    setTestRecords((prev) => ({ ...prev, [entry.recipeId]: entry }));
  }, []);

  const testVerdicts = useMemo(() => {
    const map: Record<string, string> = {};
    for (const [id, rec] of Object.entries(testRecords)) {
      map[id] = rec.verdict;
    }
    return map;
  }, [testRecords]);

  const activeRecipe = RECIPE_BY_ID[selectedRecipeId] || RECIPE_BY_ID['VD-009'];
  const remainingMarketCount = marketItems.filter((i) => !i.checked).length;

  return (
    <>
      <SiteHeader
        activeSection={section}
        onNavigate={navigate}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'daylight' : 'dark'))}
        marketCount={remainingMarketCount}
        onOpenMarket={() => setMarketOpen(true)}
      />

      {section === 'home' && (
        <HomeView
          onSelectRecipe={openRecipe}
          onNavigate={navigate}
          onOpenPlaybook={openPlaybook}
          testVerdicts={testVerdicts}
        />
      )}

      {section === 'recipe' && activeRecipe && (
        <RecipeDetailView
          recipe={activeRecipe}
          onBack={() => navigate('home')}
          onSelectRecipe={openRecipe}
          onLaunchCookMode={(recipe, scale, unitSystem) =>
            setCookModeState({ recipe, scale, unitSystem })
          }
          onStartTimer={handleStartTimer}
          onAddItemsToMarket={handleAddItemsToMarket}
          savedTestRecord={testRecords[activeRecipe.id]}
          onSaveTestRecord={handleSaveTestRecord}
        />
      )}

      {section === 'playbooks' && (
        <PlaybooksView
          initialPlaybookId={selectedPlaybookId}
          onSelectRecipe={openRecipe}
          onAddItemsToMarket={handleAddItemsToMarket}
        />
      )}

      {section === 'atlas' && <AtlasView onSelectRecipe={openRecipe} />}

      {section === 'pantry' && <PantryView onSelectRecipe={openRecipe} />}

      {section === 'heritage' && <HeritageView onExploreRecipes={() => navigate('home')} />}

      {/* Unified Footer */}
      <footer className="site-footer">
        <div className="container footer-grid">
          <div style={{ maxWidth: '460px' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.75rem' }}>
              <AdinkraMark size={24} className="text-accent" />
              <span className="brand-wordmark">Va Dunu: The Ghana Table</span>
            </div>
            <p className="meta-line" style={{ margin: 0 }}>
              Cook with intention. Serve with generosity. Gather often. Adapted from Edition One
              Working Manuscript v5.1 by the Addae-Nuku Family and expanded with regional Ghanaian
              culinary research for kitchens everywhere.
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.5rem' }}>
            <button type="button" className="nav-link" onClick={() => navigate('home')}>
              Recipes
            </button>
            <button type="button" className="nav-link" onClick={() => navigate('playbooks')}>
              Hosting playbooks
            </button>
            <button type="button" className="nav-link" onClick={() => navigate('atlas')}>
              Culinary atlas
            </button>
            <button type="button" className="nav-link" onClick={() => navigate('pantry')}>
              Pantry &amp; techniques
            </button>
            <button type="button" className="nav-link" onClick={() => navigate('heritage')}>
              Family heritage
            </button>
          </div>
        </div>
      </footer>

      <KitchenDock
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
        marketOpen={marketOpen}
        onCloseMarket={() => setMarketOpen(false)}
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
      />

      {cookModeState && (
        <CookModeOverlay
          recipe={cookModeState.recipe}
          scale={cookModeState.scale}
          unitSystem={cookModeState.unitSystem}
          onStartTimer={handleStartTimer}
          onClose={() => setCookModeState(null)}
        />
      )}
    </>
  );
}

export default App;
