import { lidVerificationEnabled, mealKitPreview } from '../utils/mealKitPreview';
import { useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  ArrowRight,
  Clock,
  QrCode,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { RECIPE_SUMMARIES, RECIPE_SUMMARY_BY_ID } from '../data/recipeSummaries';
import type {
  BookPart,
  GhanaRegionId,
  HeatLevel,
  RecipeFamily,
} from '@va-dunu/core';
import {
  countActiveRecipeFilters,
  formatMinutesReadable,
  QUICK_PANTRY_TOKENS,
  scoreRecipeSummariesByPantry,
  RECIPE_BOOK_PARTS,
  RECIPE_FAMILIES,
  RECIPE_HEAT_OPTIONS,
  RECIPE_REGION_OPTIONS,
  formatRecipeFamilyShortLabel,
  getRecipeHeatLabel,
  getRecipeRegionLabel,
} from '@va-dunu/core';
import type { AppSection } from './SiteHeader';
import { RollingNumber } from './MotionPrimitives';
import { QuantityStepper } from './QuantityStepper';
import { ToggleGroup } from './ToggleGroup';
import { FoodSteam } from './FoodSteam';
import { VoltaMagazine } from './VoltaMagazine';
import { DishImage } from './DishImage';
import './HomeEditorial.css';
import { designFoundations } from '../../packages/core/src/design/tokens';

export interface HomeCatalogState {
  query: string;
  selectedPart: 'All' | BookPart;
  selectedFamily: 'All' | RecipeFamily;
  selectedRegion: 'all' | GhanaRegionId;
  selectedHeat: 'all' | HeatLevel;
  kitOnly: boolean;
  expanded?: { key: string; limit: number };
  matcherOpen: boolean;
  selectedPantryIds: string[];
  pantryExpanded?: { key: string; limit: number };
}

interface HomeViewProps {
  catalogState: HomeCatalogState;
  onCatalogStateChange: Dispatch<SetStateAction<HomeCatalogState>>;
  onLaunchMeal: (recipeId: string, guests: number, mode: 'scratch' | 'kit') => void;
  onSelectRecipe: (recipeId: string) => void;
  onNavigate: (section: AppSection) => void;
  onOpenScanner: () => void;
  onStartSharedMenu?: () => void;
}

const PICK_IDS = ['VD-012', 'VD-010', 'VD-032', 'VD-029'] as const;
const RECIPE_PAGE_SIZE = 8;
const PANTRY_PAGE_SIZE = 4;

export function HomeView({
  catalogState,
  onCatalogStateChange,
  onLaunchMeal,
  onSelectRecipe,
  onNavigate,
  onOpenScanner,
  onStartSharedMenu,
}: HomeViewProps) {
  // Interactive Hero Meal Launcher state
  const [launcherDishId, setLauncherDishId] = useState('VD-009');
  const [launcherGuests, setLauncherGuests] = useState(6);
  const [launcherMode, setLauncherMode] = useState<'scratch' | 'kit'>('scratch');
  const [launcherExpanded, setLauncherExpanded] = useState(false);
  const launcherChange = useRef<HTMLButtonElement>(null);

  // Full Cook Engine filter state (lifted into App to persist across recipe views)
  const {
    query,
    selectedPart,
    selectedFamily,
    selectedRegion,
    selectedHeat,
    kitOnly,
    expanded,
    matcherOpen,
    selectedPantryIds,
    pantryExpanded,
  } = catalogState;
  const searchInputRef = useRef<HTMLInputElement>(null);
  const chipButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const updateCatalog = (patch: Partial<HomeCatalogState>) => {
    onCatalogStateChange((prev) => ({ ...prev, ...patch }));
  };

  const setQuery = (next: string) => updateCatalog({ query: next });
  const setSelectedPart = (next: 'All' | BookPart) => updateCatalog({ selectedPart: next });
  const setSelectedFamily = (next: 'All' | RecipeFamily) => updateCatalog({ selectedFamily: next });
  const setSelectedRegion = (next: 'all' | GhanaRegionId) => updateCatalog({ selectedRegion: next });
  const setSelectedHeat = (next: 'all' | HeatLevel) => updateCatalog({ selectedHeat: next });
  const setKitOnly = (next: boolean) => updateCatalog({ kitOnly: next });
  const setExpanded = (next: { key: string; limit: number } | undefined) => updateCatalog({ expanded: next });
  const setMatcherOpen = (updater: (open: boolean) => boolean) => {
    onCatalogStateChange((prev) => ({ ...prev, matcherOpen: updater(prev.matcherOpen) }));
  };
  const setSelectedPantryIds = (next: string[] | ((prev: string[]) => string[])) => {
    onCatalogStateChange((prev) => ({
      ...prev,
      selectedPantryIds: typeof next === 'function' ? next(prev.selectedPantryIds) : next,
    }));
  };
  const setPantryExpanded = (next: { key: string; limit: number } | undefined) => {
    updateCatalog({ pantryExpanded: next });
  };

  const filterKey = JSON.stringify([query, selectedPart, selectedFamily, selectedRegion, selectedHeat, kitOnly]);
  const limit = expanded?.key === filterKey ? expanded.limit : RECIPE_PAGE_SIZE;

  // Pantry choices are explicit, never a guess about what someone has.
  const firstPantryToken = useRef<HTMLButtonElement>(null);
  const pantryKey = JSON.stringify(selectedPantryIds);
  const pantryLimit = pantryExpanded?.key === pantryKey ? pantryExpanded.limit : PANTRY_PAGE_SIZE;

  const activeSecondaryFilterCount = countActiveRecipeFilters({
    family: selectedFamily,
    region: selectedRegion,
    heat: selectedHeat,
    kitOnly: mealKitPreview ? kitOnly : false,
  });

  const handleClearAllFilters = () => {
    updateCatalog({
      query: '',
      selectedPart: 'All',
      selectedFamily: 'All',
      selectedRegion: 'all',
      selectedHeat: 'all',
      kitOnly: false,
      expanded: undefined,
    });
    searchInputRef.current?.focus();
  };

  const activeFilterChips: Array<{ id: string; label: string; onRemove: () => void }> = [];
  const trimmedQuery = query.trim();
  if (trimmedQuery) {
    activeFilterChips.push({
      id: 'query',
      label: `Search: ${trimmedQuery}`,
      onRemove: () => updateCatalog({ query: '', expanded: undefined }),
    });
  }
  if (selectedPart !== 'All') {
    activeFilterChips.push({
      id: 'part',
      label: `Category: ${selectedPart}`,
      onRemove: () => updateCatalog({ selectedPart: 'All', expanded: undefined }),
    });
  }
  if (selectedFamily !== 'All') {
    activeFilterChips.push({
      id: 'family',
      label: `Collection: ${formatRecipeFamilyShortLabel(selectedFamily)}`,
      onRemove: () => updateCatalog({ selectedFamily: 'All', expanded: undefined }),
    });
  }
  if (selectedRegion !== 'all') {
    activeFilterChips.push({
      id: 'region',
      label: `Region: ${getRecipeRegionLabel(selectedRegion)}`,
      onRemove: () => updateCatalog({ selectedRegion: 'all', expanded: undefined }),
    });
  }
  if (selectedHeat !== 'all') {
    activeFilterChips.push({
      id: 'heat',
      label: `Heat: ${getRecipeHeatLabel(selectedHeat)}`,
      onRemove: () => updateCatalog({ selectedHeat: 'all', expanded: undefined }),
    });
  }
  if (mealKitPreview && kitOnly) {
    activeFilterChips.push({
      id: 'kitOnly',
      label: 'Box kit express only',
      onRemove: () => updateCatalog({ kitOnly: false, expanded: undefined }),
    });
  }
  const hasActiveFilters = activeFilterChips.length > 0;

  const handleRemoveFilterChip = (index: number) => {
    const chip = activeFilterChips[index];
    if (!chip) return;
    const nextChip = activeFilterChips[index + 1] ?? activeFilterChips[index - 1];
    chip.onRemove();
    if (nextChip) {
      chipButtonRefs.current[nextChip.id]?.focus();
    } else {
      searchInputRef.current?.focus();
    }
  };

  const selectedLauncherRecipe = RECIPE_SUMMARY_BY_ID[launcherDishId] || RECIPE_SUMMARIES[0];
  const kitAvailableForLauncher = Boolean(selectedLauncherRecipe?.hasKitMode);

  const allPantryMatches = useMemo(
    () => (matcherOpen ? scoreRecipeSummariesByPantry(selectedPantryIds, RECIPE_SUMMARIES) : []),
    [matcherOpen, selectedPantryIds]
  );
  const visiblePantryMatches = useMemo(
    () => allPantryMatches.slice(0, pantryLimit),
    [allPantryMatches, pantryLimit]
  );
  const nextPantryPageCount = Math.min(PANTRY_PAGE_SIZE, allPantryMatches.length - visiblePantryMatches.length);

  const togglePantryToken = (tokenId: string) => {
    setSelectedPantryIds((prev) =>
      prev.includes(tokenId) ? prev.filter((id) => id !== tokenId) : [...prev, tokenId]
    );
  };

  const filteredRecipes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return RECIPE_SUMMARIES.filter((r) => {
      if (selectedPart !== 'All' && r.part !== selectedPart) return false;
      if (selectedFamily !== 'All' && r.family !== selectedFamily) return false;
      if (selectedRegion !== 'all' && r.region !== selectedRegion) return false;
      if (selectedHeat !== 'all' && r.heat !== selectedHeat) return false;
      if (kitOnly && !r.hasKitMode) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        (r.localName && r.localName.toLowerCase().includes(q)) ||
        r.descriptor.toLowerCase().includes(q) ||
        r.ingredientNames.some((name) => name.toLowerCase().includes(q))
      );
    });
  }, [query, selectedPart, selectedFamily, selectedRegion, selectedHeat, kitOnly]);

  const handleLauncherSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const resolvedMode = launcherMode === 'kit' && kitAvailableForLauncher ? 'kit' : 'scratch';
    onLaunchMeal(launcherDishId, launcherGuests, resolvedMode);
  };

  return (
    <main id="main-content" tabIndex={-1}>
      {/* Monumental Volta Forest + Full-Bleed Culinary OS Hero with Wide Interactive Meal Launcher */}
      <section className="hero-os" aria-label="Va Dunu Ghanaian home kitchen">
        <div className="hero-os-backdrop">
          <DishImage
            src="./images/hero-ghana-table.jpg"
            alt="Ghanaian feast featuring Party Jollof, charred chichinga skewers, kelewele, black and green shito, and chilled ruby sobolo"
            variant="hero"
            loading="eager"
            fetchPriority="high"
            sizes="100vw"
          />
          <div className="hero-os-scrim" />
          <FoodSteam scene="home" />
        </div>

        <div className="container hero-os-inner">
          <div className="hero-copy-block">
            <h1 className="hero-title">Cook Ghana anywhere</h1>
            <p className="hero-lead">
              Pick a dish, set your table size, and cook step-by-step{mealKitPreview ? ' from scratch or with a Va Dunu meal kit' : ''}, from smoky Party Jollof to Sunday palm-nut soup.
            </p>
            <p className="hero-mobile-lead">Ghanaian recipes for wherever you cook.</p>
          </div>

          <div>
            <form className="cook-launcher-bar" data-meal-kits={mealKitPreview ? "on" : "off"} onSubmit={handleLauncherSubmit} onKeyDown={(event) => {
              if (event.key !== 'Escape' || !launcherExpanded) return;
              event.stopPropagation();
              setLauncherExpanded(false);
              launcherChange.current?.focus({ preventScroll: true });
            }}>
              <div className="mobile-launcher-summary">
                <div>
                  <span>Tonight’s table</span>
                  <strong>{selectedLauncherRecipe.title}</strong>
                  <span><span className="measure-inline-subtle">{launcherGuests} {launcherGuests === 1 ? 'person' : 'people'}</span> · {launcherMode === 'kit' ? 'Meal kit' : 'From scratch'}</span>
                </div>
                <button ref={launcherChange} type="button" className="btn-secondary"
                  aria-controls="launcher-fields" aria-expanded={launcherExpanded}
                  onClick={() => setLauncherExpanded((value) => !value)}>
                  {launcherExpanded ? 'Done' : 'Change'}
                </button>
              </div>
              <div id="launcher-fields" className="launcher-fields" data-expanded={launcherExpanded}>
                <div className="launcher-field">
                  <label htmlFor="launcher-dish" className="launcher-label">
                    Choose a Ghanaian meal
                  </label>
                  <select
                    id="launcher-dish"
                    className="launcher-select"
                    value={launcherDishId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setLauncherDishId(nextId);
                      if (!RECIPE_SUMMARY_BY_ID[nextId]?.hasKitMode) {
                        setLauncherMode('scratch');
                      }
                    }}
                  >
                    {RECIPE_SUMMARIES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title} {r.hasKitMode ? '(Kit available)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="launcher-field">
                  <span className="launcher-label">People eating</span>
                  <QuantityStepper
                    className="launcher-stepper"
                    ariaLabel="Number of people"
                    value={launcherGuests}
                    min={1}
                    max={40}
                    onChange={setLauncherGuests}
                    decrementLabel="Decrease guests"
                    incrementLabel="Increase guests"
                    renderValue={(val) => (
                      <>
                        <RollingNumber value={val} /> {val === 1 ? 'person' : 'people'}
                      </>
                    )}
                    formatAnnouncement={(nextValue) =>
                      `${nextValue} ${nextValue === 1 ? 'person' : 'people'}`
                    }
                  />
                </div>

                {mealKitPreview && (
                  <div className="launcher-field">
                    <span className="launcher-label">How you’re cooking</span>
                    <ToggleGroup<'kit' | 'scratch'>
                      className="launcher-mode-toggle"
                      ariaLabel="Cooking mode"
                      value={kitAvailableForLauncher ? launcherMode : 'scratch'}
                      onChange={setLauncherMode}
                      options={[
                        {
                          value: 'kit',
                          label: 'Meal kit',
                          disabled: !kitAvailableForLauncher,
                          style: { opacity: kitAvailableForLauncher ? 1 : 0.45 },
                        },
                        {
                          value: 'scratch',
                          label: 'From scratch',
                        },
                      ]}
                    />
                  </div>
                )}

              </div>
              <button type="submit" className="btn-primary">
                Start cooking
                <ArrowRight size={designFoundations.icon.size.md} />
              </button>
            </form>

            {import.meta.env.DEV && onStartSharedMenu && (
              <button type="button" className="hero-utility-link home-shared-menu-entry" onClick={onStartSharedMenu}>
                Hosting? Build a shared menu <ArrowRight size={designFoundations.icon.size.md} aria-hidden="true" />
              </button>
            )}
            <div className="hero-os-quicklinks">
              {mealKitPreview && lidVerificationEnabled && (
                <button
                  type="button"
                  className="hero-utility-link"
                  data-scanner-trigger
                  aria-haspopup="dialog"
                  onClick={(event) => {
                    event.currentTarget.focus({ preventScroll: true });
                    onOpenScanner();
                  }}
                >
                  <QrCode size={designFoundations.icon.size.md} />
                  Preview the kit lid scanner
                </button>
              )}
              <button type="button" className="hero-utility-link" onClick={() => onNavigate('dinner')}>
                <Clock size={designFoundations.icon.size.md} />
                Cooking a full spread? Open the Dinner Clock
              </button>
            </div>
          </div>
        </div>
      </section>

      <VoltaMagazine />

      <section className="section home-picks" aria-labelledby="home-picks-title">
        <div className="container">
          <p className="home-editorial-kicker">From the recipe collection</p>
          <div className="home-picks-heading">
            <h2 id="home-picks-title">Tonight’s picks</h2>
            <p>Start with a dish. Build the rest of the table around it.</p>
          </div>
          <div className="home-picks-grid">
            {PICK_IDS.map((id) => {
              const recipe = RECIPE_SUMMARY_BY_ID[id];
              return (
                <article key={id}>
                  <DishImage
                    src={recipe.featuredImage ?? './images/hero-ghana-table.jpg'}
                    alt=""
                    variant="card"
                    loading="lazy"
                    sizes="(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 300px"
                  />
                  <div>
                    <p className="home-editorial-kicker">{recipe.part}</p>
                    <h3><a href={`#/recipe/${id}`}>{recipe.title} <ArrowRight size={designFoundations.icon.size.md} aria-hidden="true" /></a></h3>
                    <p>{formatMinutesReadable(recipe.totalMinutes)}</p>
                  </div>
                </article>
              );
            })}
          </div>
          {mealKitPreview && lidVerificationEnabled && (
            <button type="button" className="btn-secondary mobile-scanner-link" data-scanner-trigger
              aria-haspopup="dialog" onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                onOpenScanner();
              }}>
              <QrCode size={designFoundations.icon.size.md} aria-hidden="true" /> Preview the kit lid scanner
            </button>
          )}
        </div>
      </section>

      {/* Complete 54-Dish Interactive Recipe Collection */}
      <section id="cook-catalog" className="section section-surface" aria-labelledby="engine-heading">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 id="engine-heading" className="section-heading">
                Browse the recipes
              </h2>
              <p className="section-intro">
                Search by dish or ingredient. Narrow by category, or see what you can make with what’s on hand.
              </p>
            </div>

          </div>

          <div className="home-catalog-controls">
            <div className="search-field">
              <Search size={designFoundations.icon.size.md} />
              <label htmlFor="meal-search" className="sr-only">
                Search Ghanaian meals or ingredients
              </label>
              <input
                ref={searchInputRef}
                id="meal-search"
                type="search"
                className="search-input"
                placeholder="Try jollof, banku, or smoked fish"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <label className="home-category">
              Category
              <select className="select-control" value={selectedPart} onChange={(event) => setSelectedPart(event.target.value as typeof selectedPart)}>
                {RECIPE_BOOK_PARTS.map((part) => <option key={part} value={part}>{part === 'All' ? 'All categories' : part}</option>)}
              </select>
            </label>
          </div>
          <details className="home-catalog-details">
            <summary>
              More recipe filters
              {activeSecondaryFilterCount > 0 && (
                <span className="home-catalog-filter-badge">
                  {activeSecondaryFilterCount} active
                </span>
              )}
            </summary>
            <div className="filter-bar">
            <ToggleGroup
              className="segmented-control"
              optionClassName="segmented-option"
              ariaLabel="Culinary classification"
              value={selectedFamily}
              onChange={setSelectedFamily}
              options={RECIPE_FAMILIES.map((fam) => ({
                value: fam,
                label: formatRecipeFamilyShortLabel(fam),
              }))}
            />

            <select
              aria-label="Filter by region"
              className="select-control"
              value={selectedRegion}
              onChange={(e) => setSelectedRegion(e.target.value as 'all' | GhanaRegionId)}
            >
              {RECIPE_REGION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by heat level"
              className="select-control"
              value={selectedHeat}
              onChange={(e) => setSelectedHeat(e.target.value as 'all' | HeatLevel)}
            >
              {RECIPE_HEAT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.value === 'all' ? 'Any heat' : opt.label}
                </option>
              ))}
            </select>

            {mealKitPreview && (
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  fontSize: 'var(--text-sm)',
                  fontWeight: 500,
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={kitOnly}
                  onChange={(e) => setKitOnly(e.target.checked)}
                  style={{ accentColor: 'var(--accent)' }}
                />
                Box kit express only
              </label>
            )}
            </div>
          </details>
          {hasActiveFilters && (
            <ul className="home-active-filters" aria-label="Active filters">
              {activeFilterChips.map((chip, index) => (
                <li key={chip.id}>
                  <button
                    ref={(node) => {
                      chipButtonRefs.current[chip.id] = node;
                    }}
                    type="button"
                    className="home-filter-chip"
                    aria-label={`Remove ${chip.label} filter`}
                    onClick={() => handleRemoveFilterChip(index)}
                  >
                    <span>{chip.label}</span>
                    <X size={designFoundations.icon.size.xs} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="home-catalog-tools">
            <p role="status">Showing {Math.min(limit, filteredRecipes.length)} of {filteredRecipes.length} {filteredRecipes.length === 1 ? 'matching recipe' : 'matching recipes'}</p>
            <div className="home-catalog-actions">
              {hasActiveFilters && (
                <button
                  type="button"
                  className="home-catalog-clear"
                  onClick={handleClearAllFilters}
                >
                  Clear filters
                </button>
              )}
              <button
                type="button"
                className="btn-secondary"
                style={{
                  backgroundColor: matcherOpen ? 'var(--bg-forest)' : 'transparent',
                  color: matcherOpen ? 'var(--text-on-forest)' : 'var(--text-primary)',
                  borderColor: matcherOpen ? 'var(--bg-forest)' : 'var(--border-strong)',
                }}
                aria-expanded={matcherOpen}
                aria-controls={matcherOpen ? "home-pantry-matcher" : undefined}
                onClick={() => setMatcherOpen((open) => !open)}
              >
                <SlidersHorizontal size={designFoundations.icon.size.sm} />
                {matcherOpen ? 'Close fridge matcher' : 'Cook with what you have'}
              </button>
            </div>
          </div>

          {matcherOpen && (
            <section className="pantry-matcher-panel" id="home-pantry-matcher" aria-labelledby="home-pantry-matcher-title">
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.75rem' }}>
                <div>
                  <h3 id="home-pantry-matcher-title" className="subheading" style={{ fontSize: '1.15rem' }}>
                    What is in your kitchen right now?
                  </h3>
                  <p className="meta-line" style={{ margin: '0.2rem 0 0' }}>
                    Pick what you have. These ideas may still need other ingredients.
                  </p>
                </div>
                {selectedPantryIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => { setSelectedPantryIds([]); firstPantryToken.current?.focus(); }}
                    className="pantry-matcher-clear"
                  >
                    Clear selection
                  </button>
                )}
              </div>

              <div className="pantry-token-grid">
                {QUICK_PANTRY_TOKENS.map((tok, index) => {
                  const active = selectedPantryIds.includes(tok.id);
                  return (
                    <button
                      key={tok.id}
                      ref={index === 0 ? firstPantryToken : undefined}
                      type="button"
                      className={`pantry-token-btn ${active ? 'active' : ''}`}
                      aria-pressed={active}
                      onClick={() => togglePantryToken(tok.id)}
                    >
                      {tok.label}
                    </button>
                  );
                })}
              </div>

              <p className="meta-line pantry-matcher-status" role="status">
                {!selectedPantryIds.length
                  ? 'Choose an ingredient to see recipe ideas.'
                  : allPantryMatches.length > PANTRY_PAGE_SIZE
                    ? `Showing ${visiblePantryMatches.length} of ${allPantryMatches.length} recipe ideas. Check full ingredient lists for pantry staples.`
                    : allPantryMatches.length
                      ? `${allPantryMatches.length} ${allPantryMatches.length === 1 ? 'recipe idea' : 'recipe ideas'}. Check full ingredient lists for pantry staples.`
                      : 'No recipe ideas for that selection. Try another ingredient.'}
              </p>
              {visiblePantryMatches.length > 0 && (
                <div className="pantry-match-grid">
                  {visiblePantryMatches.map(({ recipe, matchedLabels, missingCount }) => (
                    <article key={recipe.id} className="pantry-match-card">
                      <h4><a className="home-recipe-link" href={`#/recipe/${recipe.id}`}>{recipe.title}</a></h4>
                      <p className="meta-line">
                        {matchedLabels.length
                          ? `Uses ${matchedLabels.join(', ')} · ${missingCount} other ${missingCount === 1 ? 'ingredient' : 'ingredients'}`
                          : 'See the recipe for the full ingredient list.'}
                      </p>
                    </article>
                  ))}
                </div>
              )}
              {nextPantryPageCount > 0 && (
                <div className="pantry-matcher-actions">
                  <button
                    type="button"
                    className="btn-secondary pantry-more-recipes"
                    onClick={() => {
                      const lastVisible = visiblePantryMatches[visiblePantryMatches.length - 1];
                      setPantryExpanded({ key: pantryKey, limit: pantryLimit + PANTRY_PAGE_SIZE });
                      if (lastVisible) {
                        document
                          .querySelector<HTMLAnchorElement>(
                            `#home-pantry-matcher a[href="#/recipe/${lastVisible.recipe.id}"].home-recipe-link`
                          )
                          ?.focus();
                      }
                    }}
                  >
                    Show {nextPantryPageCount} more {nextPantryPageCount === 1 ? 'recipe idea' : 'recipe ideas'}
                  </button>
                </div>
              )}
            </section>
          )}

          <div className="home-recipe-index">
            {filteredRecipes.slice(0, limit).map((recipe) => (
              <article key={recipe.id}>
                <h3><a className="home-recipe-link" href={`#/recipe/${recipe.id}`} onClick={(event) => {
                  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  onSelectRecipe(recipe.id);
                }}>{recipe.title}</a></h3>
                <p>{recipe.descriptor}</p>
                <div className="home-recipe-meta">
                  <span>{recipe.part}</span>
                  <span>{formatMinutesReadable(recipe.totalMinutes)}</span>
                  {recipe.liveFire && <span>Live fire</span>}
                </div>
              </article>
            ))}
          </div>
          {!filteredRecipes.length && (
            <div className="home-catalog-empty">
              <h3>No recipes match</h3>
              <p>Try a shorter search or clear your filters.</p>
              <button type="button" className="btn-secondary" onClick={handleClearAllFilters}>Clear search and filters</button>
            </div>
          )}
          {limit < filteredRecipes.length && (
            <button type="button" className="btn-secondary home-more-recipes" onClick={() => {
              const lastVisible = filteredRecipes[limit - 1];
              setExpanded({ key: filterKey, limit: limit + RECIPE_PAGE_SIZE });
              document.querySelector<HTMLAnchorElement>(`a[href="#/recipe/${lastVisible.id}"].home-recipe-link`)?.focus();
            }}>Show {Math.min(RECIPE_PAGE_SIZE, filteredRecipes.length - limit)} more recipes</button>
          )}
        </div>
      </section>

      <section className="section home-outro" aria-label="Shop and hosting previews">
        <div className="container">
          <article>
            <p className="home-editorial-kicker">For the kitchen</p>
            <h2>Shop the previews</h2>
            <p>{mealKitPreview ? 'Browse meal kits and pantry bases.' : 'Explore Ghanaian pantry bases.'} Ordering isn’t open.</p>
            <a href="#/shop">Explore Shop <ArrowRight size={designFoundations.icon.size.md} aria-hidden="true" /></a>
          </article>
          <article>
            <p className="home-editorial-kicker">Around the table</p>
            <h2>Plan a Ghanaian gathering</h2>
            <p>Explore example menus and make a plan for your guests. Bookings aren’t open.</p>
            <a href="#/partners">Explore Hosting <ArrowRight size={designFoundations.icon.size.md} aria-hidden="true" /></a>
          </article>
        </div>
      </section>
    </main>
  );
}
