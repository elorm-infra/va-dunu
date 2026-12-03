import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Minus,
  Plus,
  ShoppingBag,
} from 'lucide-react';
import {
  computeThreeBoxBundle,
  formatHubPrice,
  getKitTier,
  MEAL_KITS,
  PANTRY_BASES,
  PRODUCT_BY_ID,
} from '../data/commerce';
import type { CartItem, GlobalHub, KitBoxSizeId } from '../types/cookbook';
import { ForgePreorderShowcase } from './ForgePreorderShowcase';
import type { RouteShopTab } from '../utils/routes';
import './ShopEditorial.css';

export type StoreTab = RouteShopTab;

interface ShopViewProps {
  hub: GlobalHub;
  activeTab: StoreTab;
  onChangeTab: (tab: StoreTab) => void;
  initialForgeSku?: string;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
  onSelectKit: (kitId: string) => void;
  onLaunchMeal?: (recipeId: string, guests: number, mode: 'scratch' | 'kit') => void;
}

export function ShopView({
  hub,
  activeTab,
  onChangeTab,
  initialForgeSku,
  onAddToCart,
  onSelectKit,
}: ShopViewProps) {
  const [kitFilter, setKitFilter] = useState<'all' | 'plant' | 'fast' | 'fire' | 'double'>('all');
  const [addedId, setAddedId] = useState<string | null>(null);

  // Build Your 3-Box Bundle state
  const [bundleKitIds, setBundleKitIds] = useState<string[]>(['KIT-JOLLOF', 'KIT-WAAKYE']);
  const [bundleSize, setBundleSize] = useState<KitBoxSizeId>('table');
  const [bundleHeat, setBundleHeat] = useState<'Mild' | 'House Medium' | 'Accra Fire'>('House Medium');

  const bundleSummary = useMemo(
    () => computeThreeBoxBundle(bundleKitIds, bundleSize),
    [bundleKitIds, bundleSize]
  );

  const visibleKits = useMemo(() => {
    return MEAL_KITS.filter((kit) => {
      if (kitFilter === 'plant') {
        return kit.kitDetails?.dietaryTags.some((t) => /vegan|plant-based/i.test(t));
      }
      if (kitFilter === 'fast') {
        const advertisedMinutes = Number(kit.prepTimeLabel?.match(/^(\d+) min box-to-table$/)?.[1]);
        return Number.isFinite(advertisedMinutes) && advertisedMinutes <= 40;
      }
      if (kitFilter === 'fire') {
        return kit.id === 'KIT-CHICHINGA' || kit.id === 'KIT-BANKU';
      }
      if (kitFilter === 'double') {
        return kit.id === 'KIT-SOUPS' || kit.id === 'KIT-WAAKYE';
      }
      return true;
    });
  }, [kitFilter]);

  const triggerAdd = (item: Omit<CartItem, 'id'>, key: string) => {
    onAddToCart(item);
    setAddedId(key);
    window.setTimeout(() => setAddedId(null), 1800);
  };

  const addKitToBundle = (kitId: string) => {
    setBundleKitIds((prev) => (prev.length >= 3 ? prev : [...prev, kitId]));
  };

  const removeKitFromBundle = (kitId: string) => {
    setBundleKitIds((prev) => {
      const idx = prev.lastIndexOf(kitId);
      if (idx === -1) return prev;
      return [...prev.slice(0, idx), ...prev.slice(idx + 1)];
    });
  };

  const handleCheckoutBundle = () => {
    if (!bundleSummary.isComplete) return;
    const names = bundleKitIds.map((id) => PRODUCT_BY_ID[id]?.name.replace(/ Kit$| Box Kit$/, '')).join(' + ');
    const sizeLabel = bundleSize === 'table' ? 'Table Boxes (4–6 ea)' : 'Gathering Boxes (8–10 ea)';
    triggerAdd(
      {
        productId: `BUNDLE-3BOX-${bundleSize}-${bundleKitIds.join('-')}`,
        name: '3-Box Ghana Feast Bundle Preview',
        category: 'Meal Kits',
        variantLabel: `${names} · ${sizeLabel} · ${bundleHeat}`,
        unitPriceUsd: bundleSummary.retailTotalUsd,
        quantity: 1,
        image: PRODUCT_BY_ID[bundleKitIds[0]]?.image || './images/hero-ghana-table.jpg',
      },
      'BUNDLE'
    );
  };

  return (
    <main className="page-top-offset">
      <div className="container" style={{ paddingBottom: '5rem' }}>
        {activeTab !== 'forge' && activeTab !== 'kits' && <header style={{ marginBottom: '1.75rem' }}>
          <h1 className="section-heading" style={{ fontSize: 'clamp(2.15rem, 4vw, 3.35rem)' }}>
            Meal kits, pantry bases &amp; Va Dunu Forge
          </h1>
          <p className="section-intro">
            Browse proposed meal kits, pantry bases and cookware. Product details and prices are examples. Ordering is not open.
          </p>
        </header>}

        {/* STOREFRONT LEAD TAB NAVIGATION (MEAL KITS FIRST) */}
        <div className={`tab-strip${activeTab === 'forge' ? ' forge-shop-tabs' : ' shop-edit-tabs'}`} role="tablist" aria-label="Storefront sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'kits'}
            className={`tab-item ${activeTab === 'kits' ? 'active' : ''}`}
            onClick={() => onChangeTab('kits')}
          >
            {activeTab === 'forge' ? (<>
              <span className="forge-tab-long">Meal Kits ({MEAL_KITS.length})</span>
              <span className="forge-tab-short">Meal kits</span>
            </>) : <>Meal Kits ({MEAL_KITS.length})</>}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'bundle'}
            className={`tab-item ${activeTab === 'bundle' ? 'active' : ''}`}
            onClick={() => onChangeTab('bundle')}
          >
            {activeTab === 'forge' ? (<>
              <span className="forge-tab-long">Build a 3-Box Bundle</span>
              <span className="forge-tab-short">3-box bundle</span>
            </>) : <>Bundles</>}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'pantry'}
            className={`tab-item ${activeTab === 'pantry' ? 'active' : ''}`}
            onClick={() => onChangeTab('pantry')}
          >
            {activeTab === 'forge' ? (<>
              <span className="forge-tab-long">Pantry Bases ({PANTRY_BASES.length})</span>
              <span className="forge-tab-short">Pantry</span>
            </>) : <>Pantry Bases</>}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'forge'}
            aria-label="Va Dunu Forge Cookware"
            className={`tab-item ${activeTab === 'forge' ? 'active' : ''}`}
            onClick={() => onChangeTab('forge')}
          >
            {activeTab === 'forge' ? (<>
              <span className="forge-tab-long">Va Dunu Forge Cookware</span>
              <span className="forge-tab-short">Forge</span>
            </>) : <>Forge</>}
          </button>
        </div>

        {/* ================================================================
            TAB 1: MEAL KITS IN A BOX (AT-A-GLANCE TRANSPARENCY)
            ================================================================ */}
        {activeTab === 'kits' && (
          <section className="shop-edit" aria-label="Ghanaian meal kit previews">
            <header className="shop-edit-hero">
              <div className="shop-edit-lead">
                <p className="shop-edit-eyebrow">Va Dunu shop · Preview</p>
                <h1>Ghanaian supper starts here.</h1>
                <p>Explore our proposed meal kits. Ordering isn’t open.</p>
                <a className="btn-primary shop-edit-feature-link" href="#/kit/KIT-JOLLOF"
                  onClick={(event) => {
                    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                    event.preventDefault();
                    onSelectKit('KIT-JOLLOF');
                  }}>
                  Explore the Party Jollof kit <ArrowRight size={16} aria-hidden="true" />
                </a>
              </div>
              <figure>
                <img src={PRODUCT_BY_ID['KIT-JOLLOF'].image} alt="A serving of Ghanaian Party Jollof rice" />
                <figcaption>Party Jollof · Serving inspiration</figcaption>
              </figure>
            </header>
            <div className="shop-edit-shelf-head">
              <h2>Meal kit collection</h2>
              <div className="shop-edit-filters" role="group" aria-label="Filter meal kit previews">
                {([
                  { id: 'all', label: 'All kits' },
                  { id: 'plant', label: 'Plant-based' },
                  { id: 'fast', label: '40 min or less' },
                  { id: 'fire', label: 'Grill & fire' },
                  { id: 'double', label: 'Sunday feast' },
                ] as const).map(({ id, label }) => (
                  <button key={id} type="button" className="filter-chip" aria-pressed={kitFilter === id} onClick={() => setKitFilter(id)}>
                    {label}
                  </button>
                ))}
              </div>
              <p role="status" className="meta-line">{visibleKits.length} {visibleKits.length === 1 ? 'kit' : 'kits'}</p>
            </div>
            <div className="shop-edit-shelf">
              {visibleKits.map((kit) => {
                const tier = getKitTier(kit, 'table');
                return (
                  <article key={kit.id} className="shop-edit-card">
                    <img src={kit.image} alt="" loading="lazy" />
                    <div>
                      <h3>{kit.name}</h3>
                      <p>{tier.feedsLabel} · {kit.prepTimeLabel}</p>
                      <a href={`#/kit/${kit.id}`} onClick={(event) => {
                        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                        event.preventDefault();
                        onSelectKit(kit.id);
                      }}>See what’s inside<span className="sr-only"> {kit.name}</span> <ArrowRight size={15} aria-hidden="true" /></a>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* ================================================================
            TAB 2: PREVIEW YOUR 3-BOX GHANA FEAST BUNDLE
            ================================================================ */}
        {activeTab === 'bundle' && (
          <section style={{ display: 'grid', gap: '1.75rem' }} aria-label="Build a 3-box Ghanaian meal kit bundle">
            <div className="bundle-tray-forest">
              <div className="bundle-tray-top">
                <div>
                  <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.75rem', color: '#f6f6f2', margin: 0 }}>
                    Build your 3-Box Ghana Feast Bundle
                  </h2>
                  <p style={{ margin: '0.4rem 0 0', color: 'var(--text-on-forest-muted)', fontSize: 'var(--text-sm)' }}>
                    Pick three example boxes and compare the proposed contents. Nothing is ordered or shipped.
                  </p>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', alignItems: 'center' }}>
                  <div className="segmented-control dark-segmented" role="radiogroup" aria-label="Bundle box size">
                    <button
                      type="button"
                      className={`segmented-option ${bundleSize === 'table' ? 'active' : ''}`}
                      onClick={() => setBundleSize('table')}
                    >
                      Table (4–6 ea)
                    </button>
                    <button
                      type="button"
                      className={`segmented-option ${bundleSize === 'gathering' ? 'active' : ''}`}
                      onClick={() => setBundleSize('gathering')}
                    >
                      Gathering (8–10 ea)
                    </button>
                  </div>

                  <select
                    className="input-control-forest"
                    style={{ width: 'auto', minWidth: '150px' }}
                    aria-label="Bundle heat level"
                    value={bundleHeat}
                    onChange={(e) => setBundleHeat(e.target.value as typeof bundleHeat)}
                  >
                    <option value="Mild">Mild heat</option>
                    <option value="House Medium">House Medium</option>
                    <option value="Accra Fire">Accra Fire</option>
                  </select>
                </div>
              </div>

              {/* 3 VISUAL SLOTS */}
              <div className="bundle-slots-grid">
                {[0, 1, 2].map((slotIdx) => {
                  const chosenId = bundleKitIds[slotIdx];
                  const chosen = chosenId ? PRODUCT_BY_ID[chosenId] : undefined;
                  const slotTier = chosen ? getKitTier(chosen, bundleSize) : undefined;
                  return (
                    <div key={slotIdx} className={`bundle-slot-tile ${chosen ? 'filled' : ''}`}>
                      {chosen && slotTier ? (
                        <>
                          <img src={chosen.image} alt={chosen.name} className="bundle-slot-thumb" />
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <strong style={{ color: '#f6f6f2', fontSize: '0.9rem', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {chosen.name}
                            </strong>
                            <span className="tabular" style={{ fontSize: '0.78rem', color: 'var(--text-on-forest-muted)' }}>
                              {slotTier.feedsLabel} · {formatHubPrice(slotTier.priceUsd, hub)}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="bundle-slot-remove"
                            aria-label={`Remove ${chosen.name} from slot ${slotIdx + 1}`}
                            onClick={() => removeKitFromBundle(chosen.id)}
                          >
                            <Minus size={14} />
                          </button>
                        </>
                      ) : (
                        <div style={{ color: 'var(--text-on-forest-muted)', fontSize: 'var(--text-sm)' }}>
                          Slot {slotIdx + 1} · Pick a meal box below
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="bundle-tray-footer">
                <div className="tabular">
                  {bundleSummary.isComplete ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '0.6rem' }}>
                      <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.8rem', color: '#f6f6f2' }}>
                        {formatHubPrice(bundleSummary.retailTotalUsd, hub)}
                      </strong>
                      <span style={{ color: '#45b37c', fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                        Example total · Feeds {bundleSummary.totalFeedsMin}–{bundleSummary.totalFeedsMax} total
                      </span>
                    </div>
                  ) : (
                    <span style={{ color: '#f39a82', fontWeight: 600 }}>
                      Add {3 - bundleSummary.count} more box{3 - bundleSummary.count > 1 ? 'es' : ''} to finish the preview
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  className="btn-primary"
                  disabled={!bundleSummary.isComplete}
                  style={{ opacity: bundleSummary.isComplete ? 1 : 0.48 }}
                  onClick={handleCheckoutBundle}
                >
                  {addedId === 'BUNDLE' ? <Check size={16} /> : <ShoppingBag size={16} />}
                  {addedId === 'BUNDLE'
                    ? 'Bundle saved to preview bag'
                    : 'Save bundle to preview bag'}
                </button>
              </div>
            </div>

            <div className="kit-shelf-grid">
              {MEAL_KITS.map((kit) => {
                const countInBundle = bundleKitIds.filter((id) => id === kit.id).length;
                const tier = getKitTier(kit, bundleSize);
                return (
                  <article key={kit.id} className={`kit-shelf-card ${countInBundle > 0 ? 'is-selected' : ''}`}>
                    <div className="kit-shelf-media" style={{ cursor: 'default' }}>
                      <img src={kit.image} alt={kit.name} loading="lazy" />
                      <div className="chef-card-scrim" />
                      <div className="kit-shelf-media-top">
                        <span className="kit-badge-forest">{tier.feedsLabel}</span>
                        {countInBundle > 0 && (
                          <span className="savings-pill" style={{ position: 'static' }}>
                            In bundle ×{countInBundle}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="kit-shelf-body">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.5rem' }}>
                        <h3 className="subheading" style={{ fontSize: '1.08rem' }}>{kit.name}</h3>
                        <strong className="tabular text-accent">{formatHubPrice(tier.priceUsd, hub)}</strong>
                      </div>
                      <p className="prose-muted" style={{ margin: 0, fontSize: 'var(--text-sm)' }}>
                        {kit.whatsInside.slice(0, 2).join(' · ')}
                      </p>
                      <div className="chef-card-footer">
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ height: '36px', padding: '0 0.75rem' }}
                          onClick={() => onSelectKit(kit.id)}
                        >
                          See contents
                        </button>
                        <div style={{ display: 'flex', gap: '0.45rem' }}>
                          {countInBundle > 0 && (
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ height: '36px', padding: '0 0.7rem' }}
                              onClick={() => removeKitFromBundle(kit.id)}
                            >
                              <Minus size={14} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn-primary"
                            style={{ height: '36px', padding: '0 0.9rem' }}
                            disabled={bundleKitIds.length >= 3}
                            onClick={() => addKitToBundle(kit.id)}
                          >
                            <Plus size={14} /> {bundleKitIds.length >= 3 ? 'Bundle full' : 'Add to bundle'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* ================================================================
            TAB 3: SIGNATURE PANTRY BASES (NO B2B CLUTTER)
            ================================================================ */}
        {activeTab === 'pantry' && (
          <section style={{ display: 'grid', gap: '1.5rem' }} aria-label="Ghanaian pantry foundations">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
              <div>
                <h2 className="subheading" style={{ fontSize: '1.45rem' }}>
                  Small-batch Ghanaian pantry foundations
                </h2>
                <p className="meta-line" style={{ marginTop: '0.2rem' }}>
                  Stock your cupboard with slow-reduced Tomato Stew Base, Black Shito, Volta Zomi oil, Ruby Sobolo, and whole Ghanaian spices.
                </p>
              </div>
            </div>

            <div className="product-grid">
              {PANTRY_BASES.map((product) => (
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
                      {product.servingsOrSize}
                    </div>
                    <p className="recipe-row-desc" style={{ marginTop: '0.5rem' }}>
                      {product.whatsInside[0]}
                    </p>
                  </div>

                  <button
                    type="button"
                    className="btn-primary"
                    style={{ height: '40px', width: '100%' }}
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
                    {addedId === product.id ? 'Saved to preview bag' : 'Save to preview bag'}
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* ================================================================
            TAB 4: VA DUNU FORGE ARCHITECTURAL COOKWARE
            ================================================================ */}
        {activeTab === 'forge' && (
          <ForgePreorderShowcase initialSku={initialForgeSku} />
        )}
      </div>
    </main>
  );
}
