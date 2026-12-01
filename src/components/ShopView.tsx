import { useMemo, useState } from 'react';
import { ArrowRight, Check, Package, ShoppingBag } from 'lucide-react';
import { formatHubPrice, STORE_PRODUCTS } from '../data/commerce';
import { RECIPE_BY_ID } from '../data/recipes';
import type { CartItem, GlobalHub, ProductCategory } from '../types/cookbook';
import { ForgePreorderShowcase } from './ForgePreorderShowcase';

interface ShopViewProps {
  hub: GlobalHub;
  initialForgeSku?: string;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
  onLaunchMeal: (recipeId: string, guests: number, mode: 'scratch' | 'kit') => void;
}

const CATEGORIES: ('All' | ProductCategory)[] = [
  'All',
  'Cookware',
  'Meal Kits',
  'Pantry Bases',
];

export function ShopView({ hub, initialForgeSku, onAddToCart, onLaunchMeal }: ShopViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | ProductCategory>('All');
  const [configKitId, setConfigKitId] = useState('KIT-JOLLOF');
  const [boxTier, setBoxTier] = useState<'home' | 'party' | 'bulk'>('home');
  const [heatPref, setHeatPref] = useState<'Mild' | 'House Medium' | 'Accra Fire'>('House Medium');
  const [addedId, setAddedId] = useState<string | null>(null);

  const mealKits = useMemo(
    () => STORE_PRODUCTS.filter((p) => p.category === 'Meal Kits'),
    []
  );
  const activeKit = mealKits.find((k) => k.id === configKitId) || mealKits[0];

  const tierMultiplier = boxTier === 'home' ? 1 : boxTier === 'party' ? 1.85 : 2.65;
  const configuredPriceUsd =
    boxTier === 'bulk' && activeKit.bulkPriceUsd
      ? activeKit.bulkPriceUsd
      : Math.round(activeKit.priceUsd * tierMultiplier);

  const tierLabel =
    boxTier === 'home'
      ? activeKit.servingsOrSize
      : boxTier === 'party'
        ? 'Party Pack (12 to 14 diners)'
        : activeKit.bulkUnitLabel || 'Partner Bulk Case (20+ diners)';

  const filteredProducts = useMemo(
    () =>
      selectedCategory === 'All'
        ? STORE_PRODUCTS
        : STORE_PRODUCTS.filter((p) => p.category === selectedCategory),
    [selectedCategory]
  );

  const triggerAdd = (item: Omit<CartItem, 'id'>, key: string) => {
    onAddToCart(item);
    setAddedId(key);
    setTimeout(() => setAddedId(null), 1600);
  };

  return (
    <main className="page-top-offset">
      <div className="container" style={{ paddingBottom: '5rem' }}>
        <header style={{ marginBottom: '2.5rem' }}>
          <h1 className="section-heading" style={{ fontSize: 'clamp(2.2rem, 4vw, 3.4rem)' }}>
            Va Dunu Forge, meal kits, and pantry bases
          </h1>
          <p className="section-intro">
            Reserve Founding Batch #001 architectural cookware from Va Dunu Forge, configure shelf-stable
            Ghanaian meal kits in a box, and stock pantry foundations fulfilled across {hub.name} (
            {hub.leadTimeLabel}).
          </p>
        </header>

        {/* Flagship Cookware Sub-Brand: Va Dunu Forge Founding Batch #001 Pre-Orders */}
        <ForgePreorderShowcase hub={hub} initialSku={initialForgeSku} onAddToCart={onAddToCart} />

        {/* Interactive Meal-Kit-in-a-Box Configurator */}
        <section
          aria-labelledby="configurator-heading"
          style={{
            padding: 'clamp(1.5rem, 3vw, 2.5rem)',
            borderRadius: 'var(--radius-lg)',
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-primary)',
            marginBottom: '4rem',
          }}
        >
          <div className="editorial-spread" style={{ alignItems: 'center' }}>
            <div>
              <div className="spread-feature-media">
                <img src={activeKit.image} alt={activeKit.name} />
              </div>
              <div style={{ marginTop: '1.15rem', display: 'grid', gap: '0.4rem' }}>
                <div className="subheading">Inside this box</div>
                <ul
                  style={{
                    margin: 0,
                    paddingLeft: '1.15rem',
                    display: 'grid',
                    gap: '0.3rem',
                    fontSize: 'var(--text-sm)',
                    color: 'var(--text-muted)',
                  }}
                >
                  {activeKit.whatsInside.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div style={{ display: 'grid', gap: '1.25rem' }}>
              <div>
                <h2 id="configurator-heading" className="section-heading">
                  Configure a Ghana meal kit
                </h2>
                <p style={{ margin: '0.5rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                  Every box links directly to timed express instructions inside the app so anyone
                  whips up authentic Ghanaian food in under an hour.
                </p>
              </div>

              <label style={{ display: 'grid', gap: '0.35rem', fontSize: 'var(--text-sm)' }}>
                Choose kit
                <select
                  className="select-control"
                  style={{ width: '100%' }}
                  value={configKitId}
                  onChange={(e) => setConfigKitId(e.target.value)}
                >
                  {mealKits.map((kit) => (
                    <option key={kit.id} value={kit.id}>
                      {kit.name} ({kit.timeSavedLabel})
                    </option>
                  ))}
                </select>
              </label>

              <div style={{ display: 'grid', gap: '0.35rem', fontSize: 'var(--text-sm)' }}>
                <span>Box size and supply tier</span>
                <div className="launcher-mode-toggle" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
                  <button
                    type="button"
                    className={boxTier === 'home' ? 'active' : ''}
                    onClick={() => setBoxTier('home')}
                  >
                    Home (6)
                  </button>
                  <button
                    type="button"
                    className={boxTier === 'party' ? 'active' : ''}
                    onClick={() => setBoxTier('party')}
                  >
                    Party (12)
                  </button>
                  <button
                    type="button"
                    className={boxTier === 'bulk' ? 'active' : ''}
                    onClick={() => setBoxTier('bulk')}
                  >
                    Partner Bulk
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gap: '0.35rem', fontSize: 'var(--text-sm)' }}>
                <span>Chile calibration</span>
                <div className="launcher-mode-toggle" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
                  {(['Mild', 'House Medium', 'Accra Fire'] as const).map((level) => (
                    <button
                      key={level}
                      type="button"
                      className={heatPref === level ? 'active' : ''}
                      onClick={() => setHeatPref(level)}
                    >
                      {level}
                    </button>
                  ))}
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '1rem',
                  paddingTop: '1rem',
                  borderTop: '1px solid var(--border-subtle)',
                }}
              >
                <div>
                  <div className="tabular" style={{ fontFamily: 'var(--font-display)', fontSize: '1.75rem', fontWeight: 700 }}>
                    {formatHubPrice(configuredPriceUsd, hub)}
                  </div>
                  <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                    {tierLabel} · {activeKit.prepTimeLabel}
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() =>
                      triggerAdd(
                        {
                          productId: `${activeKit.id}-${boxTier}`,
                          name: activeKit.name,
                          category: 'Meal Kits',
                          variantLabel: `${tierLabel} · ${heatPref}`,
                          unitPriceUsd: configuredPriceUsd,
                          quantity: 1,
                          image: activeKit.image,
                        },
                        'CONFIG'
                      )
                    }
                  >
                    {addedId === 'CONFIG' ? <Check size={16} /> : <ShoppingBag size={16} />}
                    {addedId === 'CONFIG' ? 'Added to bag' : 'Add box to bag'}
                  </button>

                  {activeKit.linkedRecipeIds[0] && (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() =>
                        onLaunchMeal(
                          activeKit.linkedRecipeIds[0],
                          boxTier === 'home' ? 6 : boxTier === 'party' ? 12 : 20,
                          RECIPE_BY_ID[activeKit.linkedRecipeIds[0]]?.kitMode ? 'kit' : 'scratch'
                        )
                      }
                    >
                      Preview cook flow
                      <ArrowRight size={15} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Full Catalog Shelf */}
        <section aria-label="Full store catalog">
          <div className="section-header" style={{ marginBottom: '1.5rem' }}>
            <div className="tab-strip" role="tablist" style={{ marginBottom: 0, borderBottom: 0 }}>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={selectedCategory === cat}
                  className={`tab-item ${selectedCategory === cat ? 'active' : ''}`}
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="meta-line">
              Free {hub.name} shipping above {formatHubPrice(hub.freeShippingUsd, hub)}
            </div>
          </div>

          <div className="product-grid">
            {filteredProducts.map((product) => (
              <article key={product.id} className="product-item">
                <div>
                  <div className="product-media" style={{ marginBottom: '0.9rem' }}>
                    <img src={product.image} alt={product.name} loading="lazy" />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.75rem' }}>
                    <h3 className="subheading">{product.name}</h3>
                    <span className="product-price">{formatHubPrice(product.priceUsd, hub)}</span>
                  </div>
                  <div className="meta-line" style={{ marginTop: '0.2rem' }}>
                    {product.category} · {product.servingsOrSize}
                  </div>
                  <p className="recipe-row-desc" style={{ marginTop: '0.5rem' }}>
                    {product.tagline}
                  </p>
                  <div style={{ marginTop: '0.75rem', display: 'grid', gap: '0.25rem' }}>
                    {product.specs.slice(0, 2).map((s) => (
                      <div key={s.label} className="meta-line">
                        <strong>{s.label}:</strong> {s.value}
                      </div>
                    ))}
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center', justifyContent: 'space-between' }}>
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ height: '38px', padding: '0 1rem', fontSize: 'var(--text-sm)' }}
                    onClick={() =>
                      triggerAdd(
                        {
                          productId: product.id,
                          name: product.name,
                          category: product.category,
                          variantLabel: product.servingsOrSize,
                          unitPriceUsd: product.priceUsd,
                          quantity: 1,
                          image: product.image,
                        },
                        product.id
                      )
                    }
                  >
                    {addedId === product.id ? <Check size={14} /> : <ShoppingBag size={14} />}
                    {addedId === product.id ? 'Added' : 'Add to bag'}
                  </button>

                  {product.bulkAvailable && product.bulkPriceUsd && (
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ height: '38px', padding: '0 0.85rem' }}
                      onClick={() =>
                        triggerAdd(
                          {
                            productId: `${product.id}-BULK`,
                            name: `${product.name} (${product.bulkUnitLabel})`,
                            category: product.category,
                            variantLabel: 'Partner Bulk Wholesale',
                            unitPriceUsd: product.bulkPriceUsd!,
                            quantity: 1,
                            image: product.image,
                          },
                          `${product.id}-BULK`
                        )
                      }
                    >
                      <Package size={14} />
                      Bulk ({formatHubPrice(product.bulkPriceUsd, hub)})
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
