import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Flame,
  Package,
  QrCode,
  Search,
  ShoppingBag,
  SlidersHorizontal,
} from 'lucide-react';
import {
  computePerPlateUsd,
  formatHubExactPrice,
  formatHubPrice,
  getKitTier,
  getScaledKitComponents,
  GLOBAL_HUBS,
  PRODUCT_BY_ID,
  STORE_PRODUCTS,
} from '../data/commerce';
import { ALL_RECIPES, RECIPE_BY_ID } from '../data/recipes';
import type {
  BookPart,
  CartItem,
  GhanaRegionId,
  GlobalHub,
  HeatLevel,
  RecipeFamily,
} from '../types/cookbook';
import { formatMinutesReadable } from '../utils/formatters';
import { QUICK_PANTRY_TOKENS, scoreRecipesByPantry } from '../utils/orchestrator';
import type { AppSection } from './SiteHeader';

interface HomeViewProps {
  hub: GlobalHub;
  onLaunchMeal: (recipeId: string, guests: number, mode: 'scratch' | 'kit') => void;
  onSelectRecipe: (recipeId: string) => void;
  onSelectKit: (kitId: string) => void;
  onNavigate: (section: AppSection) => void;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
  onOpenScanner: () => void;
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

export function HomeView({
  hub,
  onLaunchMeal,
  onSelectRecipe,
  onSelectKit,
  onNavigate,
  onAddToCart,
  onOpenScanner,
}: HomeViewProps) {
  // Interactive Hero Meal Launcher state
  const [launcherDishId, setLauncherDishId] = useState('VD-009');
  const [launcherGuests, setLauncherGuests] = useState(6);
  const [launcherMode, setLauncherMode] = useState<'scratch' | 'kit'>('scratch');

  // Full Cook Engine filter state
  const [query, setQuery] = useState('');
  const [selectedPart, setSelectedPart] = useState<'All' | BookPart>('All');
  const [selectedFamily, setSelectedFamily] = useState<'All' | RecipeFamily>('All');
  const [selectedRegion, setSelectedRegion] = useState<'all' | GhanaRegionId>('all');
  const [selectedHeat, setSelectedHeat] = useState<'all' | HeatLevel>('all');
  const [kitOnly, setKitOnly] = useState(false);

  // Smart "Cook With What You Have" Fridge & Pantry Matcher state
  const [matcherOpen, setMatcherOpen] = useState(false);
  const [selectedPantryIds, setSelectedPantryIds] = useState<string[]>(['rice', 'tomatoes', 'plantain']);

  const selectedLauncherRecipe = RECIPE_BY_ID[launcherDishId] || ALL_RECIPES[0];
  const kitAvailableForLauncher = Boolean(selectedLauncherRecipe?.kitMode);

  const pantryMatches = useMemo(
    () => (matcherOpen ? scoreRecipesByPantry(selectedPantryIds).slice(0, 4) : []),
    [matcherOpen, selectedPantryIds]
  );

  const togglePantryToken = (tokenId: string) => {
    setSelectedPantryIds((prev) =>
      prev.includes(tokenId) ? prev.filter((id) => id !== tokenId) : [...prev, tokenId]
    );
  };

  // Showcase 6 distinct products with unique photographs (3 Kits + 1 Pantry + 2 High-Margin Cookware)
  const featuredCommerce = useMemo(
    () => [
      STORE_PRODUCTS.find((p) => p.id === 'KIT-JOLLOF')!,
      STORE_PRODUCTS.find((p) => p.id === 'KIT-WAAKYE')!,
      STORE_PRODUCTS.find((p) => p.id === 'KIT-CHICHINGA')!,
      STORE_PRODUCTS.find((p) => p.id === 'GEAR-ASANKA')!,
      STORE_PRODUCTS.find((p) => p.id === 'PANTRY-SOBOLO')!,
      STORE_PRODUCTS.find((p) => p.id === 'GEAR-BANKUTA')!,
    ],
    []
  );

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

  const handleLauncherSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedMode = launcherMode === 'kit' && kitAvailableForLauncher ? 'kit' : 'scratch';
    onLaunchMeal(launcherDishId, launcherGuests, resolvedMode);
  };

  return (
    <main>
      {/* Monumental Volta Forest + Full-Bleed Culinary OS Hero with Wide Interactive Meal Launcher */}
      <section className="hero-os" aria-label="Va Dunu culinary operating platform">
        <div className="hero-os-backdrop">
          <img
            src="./images/hero-ghana-table.jpg"
            alt="Ghanaian feast featuring Party Jollof, charred chichinga skewers, kelewele, black and green shito, and chilled ruby sobolo"
          />
          <div className="hero-os-scrim" />
        </div>

        <div className="container hero-os-inner">
          <div className="hero-copy-block">
            <h1 className="hero-title">Cook Ghana anywhere</h1>
            <p className="hero-lead">
              Pick a meal, set your guest count, and cook with guided timers from scratch or with
              Va Dunu box kits. Built to scale Ghanaian food worldwide.
            </p>
          </div>

          <div>
            <form className="cook-launcher-bar" onSubmit={handleLauncherSubmit}>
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
                      {r.title} {r.kitMode ? '(Box Kit Ready)' : ''}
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
                    {launcherGuests} {launcherGuests === 1 ? 'person' : 'people'}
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

              <div className="launcher-field">
                <span className="launcher-label">Cooking track</span>
                <div className="launcher-mode-toggle" role="group" aria-label="Cooking mode">
                  <button
                    type="button"
                    className={launcherMode === 'kit' && kitAvailableForLauncher ? 'active' : ''}
                    disabled={!kitAvailableForLauncher}
                    style={{ opacity: kitAvailableForLauncher ? 1 : 0.45 }}
                    onClick={() => setLauncherMode('kit')}
                  >
                    Box kit
                  </button>
                  <button
                    type="button"
                    className={launcherMode === 'scratch' || !kitAvailableForLauncher ? 'active' : ''}
                    onClick={() => setLauncherMode('scratch')}
                  >
                    From scratch
                  </button>
                </div>
              </div>

              <button type="submit" className="btn-primary">
                Start cooking
                <ArrowRight size={17} />
              </button>
            </form>

            <div className="hero-os-quicklinks">
              <button type="button" className="hero-utility-link" onClick={onOpenScanner}>
                <QrCode size={15} />
                Have a Va Dunu box? Scan QR to unlock express timers
              </button>
              <button type="button" className="hero-utility-link" onClick={() => onNavigate('dinner')}>
                <Clock size={15} />
                Cooking multiple dishes? Open synchronized dinner clock
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Pillar 2 Showcase: Meal Kits in a Box, Pantry Foundations & High-Margin Cookware */}
      <section className="section" aria-labelledby="kits-showcase-heading">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 id="kits-showcase-heading" className="section-heading">
                Meal kits, pantry bases, and engineered cookware
              </h2>
              <p className="section-intro">
                Skip three-hour reductions with shelf-stable Ghanaian stew bases, spice kits, and
                cookware shipped through our {hub.name} distribution hub ({hub.currencyCode}).
              </p>
            </div>
            <button type="button" className="btn-primary" onClick={() => onNavigate('shop')}>
              Shop all kits and cookware
              <ArrowRight size={16} />
            </button>
          </div>

          <div className="product-grid">
            {featuredCommerce.map((product) => {
              const isKit = product.category === 'Meal Kits' && Boolean(product.kitDetails);
              const tableTier = isKit ? getKitTier(product, 'table') : undefined;
              const kitParts = isKit ? getScaledKitComponents(product, 'table') : [];
              const perPlate = tableTier ? computePerPlateUsd(tableTier.priceUsd, tableTier) : 0;

              return (
                <article key={product.id} className="product-item">
                  <div>
                    <div
                      className="product-media"
                      style={{ marginBottom: '0.9rem', position: 'relative', cursor: isKit ? 'pointer' : 'default' }}
                      onClick={() => {
                        if (isKit) onSelectKit(product.id);
                      }}
                    >
                      <img src={product.image} alt={product.name} loading="lazy" />
                      {isKit && tableTier && (
                        <div className="kit-shelf-media-top" style={{ pointerEvents: 'none' }}>
                          <span className="kit-badge-forest">{tableTier.feedsLabel}</span>
                          <span className="kit-badge-light">{kitParts.length} items inside</span>
                        </div>
                      )}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '1rem' }}>
                      <h3 className="subheading">{product.name}</h3>
                      <span className="product-price">{formatHubPrice(product.priceUsd, hub)}</span>
                    </div>
                    <div className="meta-line tabular" style={{ marginTop: '0.2rem' }}>
                      {isKit && tableTier
                        ? `${tableTier.feedsLabel} · ~${formatHubExactPrice(perPlate, hub)}/plate · ${product.prepTimeLabel || product.timeSavedLabel}`
                        : `${product.category} · ${product.servingsOrSize}`}
                    </div>
                    <p className="recipe-row-desc" style={{ marginTop: '0.5rem' }}>
                      {product.tagline}
                    </p>
                    {isKit && kitParts.length > 0 && (
                      <div className="chef-dish-tags" style={{ marginTop: '0.6rem' }}>
                        {kitParts.slice(0, 2).map(({ item }) => (
                          <span key={item.id} className="chef-tag-neutral">
                            {item.name}
                          </span>
                        ))}
                        {kitParts.length > 2 && (
                          <span className="chef-tag-plant">+{kitParts.length - 2} more</span>
                        )}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                    {isKit ? (
                      <button
                        type="button"
                        className="btn-primary"
                        style={{ height: '38px', padding: '0 0.95rem', fontSize: 'var(--text-sm)' }}
                        onClick={() => onSelectKit(product.id)}
                      >
                        Inspect box
                        <ArrowRight size={14} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() =>
                          onAddToCart({
                            productId: product.id,
                            name: product.name,
                            category: product.category,
                            variantLabel: product.servingsOrSize,
                            unitPriceUsd: product.priceUsd,
                            quantity: 1,
                            image: product.image,
                          })
                        }
                      >
                        <ShoppingBag size={14} />
                        Add to bag
                      </button>
                    )}

                    {product.linkedRecipeIds[0] && (
                      <button
                        type="button"
                        onClick={() =>
                          onLaunchMeal(
                            product.linkedRecipeIds[0],
                            6,
                            RECIPE_BY_ID[product.linkedRecipeIds[0]]?.kitMode ? 'kit' : 'scratch'
                          )
                        }
                        style={{
                          border: 0,
                          background: 'transparent',
                          padding: 0,
                          color: 'var(--accent)',
                          fontSize: 'var(--text-sm)',
                          fontWeight: 600,
                        }}
                      >
                        Open cook flow
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Pillar 1 Deep Catalog: Complete 47-Meal Interactive Cook Engine */}
      <section id="cook-catalog" className="section section-surface" aria-labelledby="engine-heading">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 id="engine-heading" className="section-heading">
                Turn any kitchen into a Ghanaian kitchen
              </h2>
              <p className="section-intro">
                Every one of our forty-seven Ghanaian dishes scales cleanly to your guest count,
                converts automatically to {hub.defaultUnit === 'metric' ? 'metric' : 'U.S.'} measures
                for {hub.name}, and pairs step-by-step timers with real-time rescue fixes.
              </p>
            </div>
            <div className="meta-line tabular">
              Showing {filteredRecipes.length} of {ALL_RECIPES.length} meals
            </div>
          </div>

          <div className="tab-strip" role="tablist" aria-label="Meal categories">
            {BOOK_PARTS.map((part) => (
              <button
                key={part}
                type="button"
                role="tab"
                aria-selected={selectedPart === part}
                className={`tab-item ${selectedPart === part ? 'active' : ''}`}
                onClick={() => setSelectedPart(part)}
              >
                {part}
              </button>
            ))}
          </div>

          <div className="filter-bar">
            <div className="search-field">
              <Search size={16} />
              <label htmlFor="meal-search" className="sr-only">
                Search Ghanaian meals or ingredients
              </label>
              <input
                id="meal-search"
                type="search"
                className="search-input"
                placeholder="Search jollof, waakye, banku, tilapia, shito, sobolo..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <div className="segmented-control" role="group" aria-label="Culinary classification">
              {FAMILIES.map((fam) => (
                <button
                  key={fam}
                  type="button"
                  className={`segmented-option ${selectedFamily === fam ? 'active' : ''}`}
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
            <button
              type="button"
              className="btn-secondary"
              style={{
                backgroundColor: matcherOpen ? 'var(--bg-forest)' : 'transparent',
                color: matcherOpen ? 'var(--text-on-forest)' : 'var(--text-primary)',
                borderColor: matcherOpen ? 'var(--bg-forest)' : 'var(--border-strong)',
              }}
              onClick={() => setMatcherOpen((open) => !open)}
            >
              <SlidersHorizontal size={14} />
              {matcherOpen ? 'Close fridge matcher' : 'Cook with what you have'}
            </button>
          </div>

          {matcherOpen && (
            <div className="pantry-matcher-panel">
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.75rem' }}>
                <div>
                  <h3 className="subheading" style={{ fontSize: '1.15rem' }}>
                    What is in your kitchen right now?
                  </h3>
                  <p className="meta-line" style={{ margin: '0.2rem 0 0' }}>
                    Select ingredients on hand to rank all 47 Ghanaian meals and see which single Va Dunu jar or kit completes dinner.
                  </p>
                </div>
                {selectedPantryIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedPantryIds([])}
                    style={{ border: 0, background: 'transparent', color: 'var(--accent)', fontSize: 'var(--text-sm)', fontWeight: 600 }}
                  >
                    Clear selection
                  </button>
                )}
              </div>

              <div className="pantry-token-grid">
                {QUICK_PANTRY_TOKENS.map((tok) => {
                  const active = selectedPantryIds.includes(tok.id);
                  return (
                    <button
                      key={tok.id}
                      type="button"
                      className={`pantry-token-btn ${active ? 'active' : ''}`}
                      onClick={() => togglePantryToken(tok.id)}
                    >
                      {tok.label}
                    </button>
                  );
                })}
              </div>

              {pantryMatches.length > 0 && (
                <div className="pantry-match-grid">
                  {pantryMatches.map((m) => {
                    const bridgeProd = m.bridgeProductId ? PRODUCT_BY_ID[m.bridgeProductId] : undefined;
                    return (
                      <div key={m.recipe.id} className="pantry-match-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.5rem' }}>
                          <button
                            type="button"
                            onClick={() => onSelectRecipe(m.recipe.id)}
                            style={{ border: 0, background: 'transparent', padding: 0, textAlign: 'left' }}
                          >
                            <span className="subheading">{m.recipe.title}</span>
                          </button>
                          <span className="tabular text-fresh" style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                            {m.matchPercent}% match
                          </span>
                        </div>
                        <div className="meta-line" style={{ marginTop: '0.25rem' }}>
                          Uses your {m.matchedLabels.join(', ')}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginTop: '0.75rem' }}>
                          <button
                            type="button"
                            onClick={() => onSelectRecipe(m.recipe.id)}
                            style={{ border: 0, background: 'transparent', padding: 0, color: 'var(--accent)', fontSize: 'var(--text-sm)', fontWeight: 600 }}
                          >
                            Cook now
                          </button>
                          {bridgeProd && (
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ height: '32px', padding: '0 0.7rem' }}
                              onClick={() =>
                                onAddToCart({
                                  productId: bridgeProd.id,
                                  name: bridgeProd.name,
                                  category: bridgeProd.category,
                                  variantLabel: bridgeProd.servingsOrSize,
                                  unitPriceUsd: bridgeProd.priceUsd,
                                  quantity: 1,
                                  image: bridgeProd.image,
                                })
                              }
                            >
                              + {bridgeProd.category === 'Meal Kits' ? 'Box kit' : 'Base'} ({formatHubPrice(bridgeProd.priceUsd, hub)})
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="recipe-index">
            {filteredRecipes.map((recipe) => (
              <button
                key={recipe.id}
                type="button"
                className="recipe-row"
                onClick={() => onSelectRecipe(recipe.id)}
              >
                <div className="recipe-row-head">
                  <span className="recipe-row-title">
                    {recipe.title}
                    {recipe.localName &&
                    !recipe.title.toLowerCase().includes(recipe.localName.toLowerCase())
                      ? ` (${recipe.localName})`
                      : ''}
                  </span>
                  <span className="recipe-row-id">{recipe.regionLabel}</span>
                </div>
                <p className="recipe-row-desc">{recipe.descriptor}</p>
                <div className="recipe-row-meta tabular">
                  <span>{recipe.part}</span>
                  <span>·</span>
                  <span>
                    {recipe.kitMode
                      ? `${recipe.kitMode.expressMinutes} min kit / ${formatMinutesReadable(recipe.totalMinutes)} scratch`
                      : formatMinutesReadable(recipe.totalMinutes)}
                  </span>
                  {recipe.kitMode && (
                    <>
                      <span>·</span>
                      <span className="text-fresh" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        <Package size={13} /> Box kit ready
                      </span>
                    </>
                  )}
                  {recipe.liveFire && (
                    <>
                      <span>·</span>
                      <span className="text-fire" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        <Flame size={13} /> Live fire
                      </span>
                    </>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Pillar 3 Chromatic Contrast Band: Global Certified Partner Fulfillment & Distribution OS */}
      <section className="section section-forest" aria-labelledby="partners-heading">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 id="partners-heading" className="section-heading">
                Host 10 to 120 guests with verified local Ghanaian chefs
              </h2>
              <p className="section-intro">
                Browse rated chefs in your city for hot drop-off spreads or on-site live-fire
                grilling — backed by Va Dunu’s freshness guarantee, standardized menus, and direct
                rebooking across six global hubs.
              </p>
            </div>
            <button type="button" className="btn-primary" onClick={() => onNavigate('partners')}>
              Explore Host &amp; Chefs
              <ArrowRight size={17} />
            </button>
          </div>

          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Global hub</th>
                  <th>Metro corridors</th>
                  <th>Certified kitchens</th>
                  <th>Fulfillment lead time</th>
                  <th>Network status</th>
                </tr>
              </thead>
              <tbody>
                {GLOBAL_HUBS.map((h) => (
                  <tr key={h.id}>
                    <td>
                      <strong>{h.name}</strong> ({h.currencyCode})
                    </td>
                    <td>{h.cities.join(', ')}</td>
                    <td className="tabular">{h.partnerCount} kitchens</td>
                    <td>{h.leadTimeLabel}</td>
                    <td style={{ color: h.bulkHubStatus === 'Live hub' ? '#45b37c' : '#f39a82', fontWeight: 600 }}>
                      {h.bulkHubStatus}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </main>
  );
}
