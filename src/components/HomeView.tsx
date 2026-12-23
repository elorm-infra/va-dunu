import { lidVerificationEnabled, mealKitPreview } from '../utils/mealKitPreview';
import { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Clock,
  QrCode,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { ALL_RECIPES, RECIPE_BY_ID } from '../data/recipes';
import type {
  BookPart,
  GhanaRegionId,
  HeatLevel,
  RecipeFamily,
} from '../types/cookbook';
import { formatMinutesReadable } from '../utils/formatters';
import { QUICK_PANTRY_TOKENS, scoreRecipesByPantry } from '../utils/pantryMatcher';
import type { AppSection } from './SiteHeader';
import { RollingNumber } from './MotionPrimitives';
import { ToggleGroup } from './ToggleGroup';
import { FoodSteam } from './FoodSteam';
import { VoltaMagazine } from './VoltaMagazine';
import { DishImage } from './DishImage';
import './HomeEditorial.css';

interface HomeViewProps {
  onLaunchMeal: (recipeId: string, guests: number, mode: 'scratch' | 'kit') => void;
  onSelectRecipe: (recipeId: string) => void;
  onNavigate: (section: AppSection) => void;
  onOpenScanner: () => void;
  onStartSharedMenu?: () => void;
}

const BOOK_PARTS: ('All' | BookPart)[] = [
  'All',
  'Foundations',
  'Rice & Beans',
  'Starches & Sides',
  'Soups & Stews',
  'Fish & Meat',
  'Street Food & Sweets',
  'Fire Table',
  'The Bar',
];

const FAMILIES: ('All' | RecipeFamily)[] = [
  'All',
  'Ghana Canon',
  'Va Dunu Standard',
  'Va Dunu Signature',
];

const PICK_IDS = ['VD-012', 'VD-010', 'VD-032', 'VD-029'] as const;
const RECIPE_PAGE_SIZE = 8;
const PANTRY_PAGE_SIZE = 4;

export function HomeView({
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

  // Full Cook Engine filter state
  const [query, setQuery] = useState('');
  const [selectedPart, setSelectedPart] = useState<'All' | BookPart>('All');
  const [selectedFamily, setSelectedFamily] = useState<'All' | RecipeFamily>('All');
  const [selectedRegion, setSelectedRegion] = useState<'all' | GhanaRegionId>('all');
  const [selectedHeat, setSelectedHeat] = useState<'all' | HeatLevel>('all');
  const [kitOnly, setKitOnly] = useState(false);
  const [expanded, setExpanded] = useState<{ key: string; limit: number }>();
  const filterKey = JSON.stringify([query, selectedPart, selectedFamily, selectedRegion, selectedHeat, kitOnly]);
  const limit = expanded?.key === filterKey ? expanded.limit : RECIPE_PAGE_SIZE;

  // Pantry choices are explicit, never a guess about what someone has.
  const [matcherOpen, setMatcherOpen] = useState(false);
  const [selectedPantryIds, setSelectedPantryIds] = useState<string[]>([]);
  const [pantryExpanded, setPantryExpanded] = useState<{ key: string; limit: number }>();
  const firstPantryToken = useRef<HTMLButtonElement>(null);
  const pantryKey = JSON.stringify(selectedPantryIds);
  const pantryLimit = pantryExpanded?.key === pantryKey ? pantryExpanded.limit : PANTRY_PAGE_SIZE;

  const selectedLauncherRecipe = RECIPE_BY_ID[launcherDishId] || ALL_RECIPES[0];
  const kitAvailableForLauncher = Boolean(selectedLauncherRecipe?.kitMode);

  const allPantryMatches = useMemo(
    () => (matcherOpen ? scoreRecipesByPantry(selectedPantryIds) : []),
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
    return ALL_RECIPES.filter((r) => {
      if (selectedPart !== 'All' && r.part !== selectedPart) return false;
      if (selectedFamily !== 'All' && r.family !== selectedFamily) return false;
      if (selectedRegion !== 'all' && r.region !== selectedRegion) return false;
      if (selectedHeat !== 'all' && r.heat !== selectedHeat) return false;
      if (kitOnly && !r.kitMode) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        (r.localName && r.localName.toLowerCase().includes(q)) ||
        r.descriptor.toLowerCase().includes(q) ||
        r.ingredients.some((i) => i.name.toLowerCase().includes(q))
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
                      if (!RECIPE_BY_ID[nextId]?.kitMode) {
                        setLauncherMode('scratch');
                      }
                    }}
                  >
                    {ALL_RECIPES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title} {r.kitMode ? '(Kit available)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="launcher-field">
                  <span className="launcher-label">People eating</span>
                  <div className="launcher-stepper" role="group" aria-label="Number of people">
                    <button
                      type="button"
                      onClick={() => setLauncherGuests((g) => Math.max(1, g - 1))}
                      aria-label="Decrease guests"
                    >
                      -
                    </button>
                    <span>
                      <RollingNumber value={launcherGuests} /> {launcherGuests === 1 ? 'person' : 'people'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setLauncherGuests((g) => Math.min(40, g + 1))}
                      aria-label="Increase guests"
                    >
                      +
                    </button>
                  </div>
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
                <ArrowRight size={17} />
              </button>
            </form>

            {import.meta.env.DEV && onStartSharedMenu && (
              <button type="button" className="hero-utility-link home-shared-menu-entry" onClick={onStartSharedMenu}>
                Hosting? Build a shared menu <ArrowRight size={15} aria-hidden="true" />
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
                  <QrCode size={15} />
                  Preview the kit lid scanner
                </button>
              )}
              <button type="button" className="hero-utility-link" onClick={() => onNavigate('dinner')}>
                <Clock size={15} />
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
              const recipe = RECIPE_BY_ID[id];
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
                    <h3><a href={`#/recipe/${id}`}>{recipe.title} <ArrowRight size={16} aria-hidden="true" /></a></h3>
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
              <QrCode size={15} aria-hidden="true" /> Preview the kit lid scanner
            </button>
          )}
        </div>
      </section>

      {/* Complete 47-Dish Interactive Recipe Collection */}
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
              <Search size={16} />
              <label htmlFor="meal-search" className="sr-only">
                Search Ghanaian meals or ingredients
              </label>
              <input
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
                {BOOK_PARTS.map((part) => <option key={part} value={part}>{part === 'All' ? 'All categories' : part}</option>)}
              </select>
            </label>
          </div>
          <details className="home-catalog-details">
            <summary>More recipe filters</summary>
            <div className="filter-bar">
            <div className="segmented-control" role="group" aria-label="Culinary classification">
              {FAMILIES.map((fam) => (
                <button
                  key={fam}
                  type="button"
                  className={`segmented-option ${selectedFamily === fam ? 'active' : ''}`}
                  aria-pressed={selectedFamily === fam}
                  onClick={() => setSelectedFamily(fam)}
                >
                  {fam === 'Va Dunu Standard' ? 'Standard' : fam === 'Va Dunu Signature' ? 'Signature' : fam}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter by region"
              className="select-control"
              value={selectedRegion}
              onChange={(e) => setSelectedRegion(e.target.value as 'all' | GhanaRegionId)}
            >
              <option value="all">All regions</option>
              <option value="national">National</option>
              <option value="coastal-ga">Greater Accra & Ga</option>
              <option value="central-fante">Central & Fante Coast</option>
              <option value="volta-ewe">Volta & Ewe</option>
              <option value="forest-akan">Ashanti & Forest</option>
              <option value="northern-savannah">Northern Savannah</option>
              <option value="global-hub">Global Kitchens</option>
            </select>

            <select
              aria-label="Filter by heat level"
              className="select-control"
              value={selectedHeat}
              onChange={(e) => setSelectedHeat(e.target.value as 'all' | HeatLevel)}
            >
              <option value="all">Any heat</option>
              <option value="None">No heat</option>
              <option value="Mild">Mild</option>
              <option value="Medium">Medium</option>
              <option value="Medium-Hot">Medium-hot</option>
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
          <div className="home-catalog-tools">
            <p role="status">Showing {Math.min(limit, filteredRecipes.length)} of {filteredRecipes.length} {filteredRecipes.length === 1 ? 'matching recipe' : 'matching recipes'}</p>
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
              <SlidersHorizontal size={14} />
              {matcherOpen ? 'Close fridge matcher' : 'Cook with what you have'}
            </button>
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
              <button type="button" className="btn-secondary" onClick={() => {
                setQuery(''); setSelectedPart('All'); setSelectedFamily('All');
                setSelectedRegion('all'); setSelectedHeat('all'); setKitOnly(false);
                setExpanded(undefined);
                document.getElementById('meal-search')?.focus();
              }}>Clear search and filters</button>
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
            <a href="#/shop">Explore Shop <ArrowRight size={15} aria-hidden="true" /></a>
          </article>
          <article>
            <p className="home-editorial-kicker">Around the table</p>
            <h2>Plan a Ghanaian gathering</h2>
            <p>Explore example menus and make a plan for your guests. Bookings aren’t open.</p>
            <a href="#/partners">Explore Hosting <ArrowRight size={15} aria-hidden="true" /></a>
          </article>
        </div>
      </section>
    </main>
  );
}
