import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Minus,
  Plus,
  ShoppingBag,
  Star,
  Truck,
} from 'lucide-react';
import {
  computeFreshEstimateUsd,
  computePerPlateUsd,
  computeThreeBoxBundle,
  formatHubExactPrice,
  formatHubPrice,
  getKitTier,
  getScaledKitComponents,
  MEAL_KITS,
  PANTRY_BASES,
  PRODUCT_BY_ID,
  THREE_BOX_BUNDLE_DISCOUNT_PCT,
} from '../data/commerce';
import type { CartItem, GlobalHub, KitBoxSizeId } from '../types/cookbook';
import { ForgePreorderShowcase } from './ForgePreorderShowcase';

export type StoreTab = 'kits' | 'bundle' | 'pantry' | 'forge';

interface ShopViewProps {
  hub: GlobalHub;
  initialTab?: StoreTab;
  initialForgeSku?: string;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
  onSelectKit: (kitId: string) => void;
  onLaunchMeal?: (recipeId: string, guests: number, mode: 'scratch' | 'kit') => void;
  onOpenChefStudio?: () => void;
}

export function ShopView({
  hub,
  initialTab,
  initialForgeSku,
  onAddToCart,
  onSelectKit,
  onOpenChefStudio,
}: ShopViewProps) {
  // Lead with Meal Kits by default; automatically focus requested tab or Forge SKU on deep link
  const [activeTab, setActiveTab] = useState<StoreTab>(() =>
    initialForgeSku ? 'forge' : initialTab || 'kits'
  );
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
        return kit.id === 'KIT-REDRED' || kit.id === 'KIT-CHICHINGA' || kit.id === 'KIT-BANKU';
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
        name: `3-Box Ghana Feast Bundle (-${THREE_BOX_BUNDLE_DISCOUNT_PCT}%)`,
        category: 'Meal Kits',
        variantLabel: `${names} · ${sizeLabel} · ${bundleHeat}`,
        unitPriceUsd: bundleSummary.bundlePriceUsd,
        quantity: 1,
        image: PRODUCT_BY_ID[bundleKitIds[0]]?.image || './images/hero-ghana-table.jpg',
      },
      'BUNDLE'
    );
  };

  return (
    <main className="page-top-offset">
      <div className="container" style={{ paddingBottom: '5rem' }}>
        {activeTab !== 'forge' && <header style={{ marginBottom: '1.75rem' }}>
          <h1 className="section-heading" style={{ fontSize: 'clamp(2.15rem, 4vw, 3.35rem)' }}>
            Meal kits, pantry bases &amp; Va Dunu Forge
          </h1>
          <p className="section-intro">
            Every meal kit lists exact feeding counts, itemized shelf-stable pouches, and fresh
            additions across Table, Gathering, and Feast sizes. Ships from {hub.name} (
            {hub.leadTimeLabel}, free above {formatHubPrice(hub.freeShippingUsd, hub)}).
          </p>
        </header>}

        {/* STOREFRONT LEAD TAB NAVIGATION (MEAL KITS FIRST) */}
        <div className={`tab-strip${activeTab === 'forge' ? ' forge-shop-tabs' : ''}`} role="tablist" aria-label="Storefront sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'kits'}
            className={`tab-item ${activeTab === 'kits' ? 'active' : ''}`}
            onClick={() => setActiveTab('kits')}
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
            onClick={() => setActiveTab('bundle')}
          >
            {activeTab === 'forge' ? (<>
              <span className="forge-tab-long">Build a 3-Box Bundle · Save {THREE_BOX_BUNDLE_DISCOUNT_PCT}%</span>
              <span className="forge-tab-short">3-box bundle</span>
            </>) : <>Build a 3-Box Bundle · Save {THREE_BOX_BUNDLE_DISCOUNT_PCT}%</>}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'pantry'}
            className={`tab-item ${activeTab === 'pantry' ? 'active' : ''}`}
            onClick={() => setActiveTab('pantry')}
          >
            {activeTab === 'forge' ? (<>
              <span className="forge-tab-long">Pantry Bases ({PANTRY_BASES.length})</span>
              <span className="forge-tab-short">Pantry</span>
            </>) : <>Pantry Bases ({PANTRY_BASES.length})</>}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'forge'}
            className={`tab-item ${activeTab === 'forge' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('forge');
              if (initialForgeSku) window.location.hash = '#/shop/forge';
            }}
          >
            {activeTab === 'forge' ? (<>
              <span className="forge-tab-long">Va Dunu Forge Cookware</span>
              <span className="forge-tab-short">Forge</span>
            </>) : <>Va Dunu Forge Cookware</>}
          </button>
        </div>

        {/* ================================================================
            TAB 1: MEAL KITS IN A BOX (AT-A-GLANCE TRANSPARENCY)
            ================================================================ */}
        {activeTab === 'kits' && (
          <section style={{ display: 'grid', gap: '1.75rem' }} aria-label="Ghanaian meal kits">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
              {[
                { id: 'all', label: 'All Meal Kits' },
                { id: 'plant', label: 'Plant-Based & Vegan' },
                { id: 'fast', label: '40 Min or Less' },
                { id: 'fire', label: 'Grill & Live-Fire' },
                { id: 'double', label: 'Sunday Feast & 2-Pot' },
              ].map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  className={`filter-chip ${kitFilter === chip.id ? 'active' : ''}`}
                  onClick={() => setKitFilter(chip.id as typeof kitFilter)}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="kit-shelf-grid vd-editorial-stagger">
              {visibleKits.map((kit) => {
                const tableTier = getKitTier(kit, 'table');
                const components = getScaledKitComponents(kit, 'table');
                const perPlate = computePerPlateUsd(tableTier.priceUsd, tableTier);
                const freshEst = computeFreshEstimateUsd(kit, 'table');
                const freshSummary =
                  kit.kitDetails?.freshAdditions
                    .slice(0, 2)
                    .map((f) => f.name.split('(')[0].trim())
                    .join(' + ') || 'Water or stock';

                return (
                  <article key={kit.id} className="kit-shelf-card">
                    <button
                      type="button"
                      className="kit-shelf-media"
                      style={{ viewTransitionName: `kit-hero-${kit.id}` }}
                      onClick={() => onSelectKit(kit.id)}
                      aria-label={`Inspect what is inside ${kit.name}`}
                    >
                      <img src={kit.image} alt={kit.name} loading="lazy" />
                    </button>

                    <div className="kit-shelf-body">
                      <div className="chef-card-title-row">
                        <div>
                          <button
                            type="button"
                            className="kit-title-btn"
                            onClick={() => onSelectKit(kit.id)}
                          >
                            {kit.name}
                          </button>
                          <div className="meta-line tabular" style={{ marginTop: '0.25rem', color: 'var(--state-fresh)', fontWeight: 600 }}>
                            {tableTier.feedsLabel} · ~{formatHubExactPrice(perPlate, hub)}/plate · {components.length} items inside
                          </div>
                          <div className="meta-line tabular" style={{ marginTop: '0.15rem' }}>
                            {kit.prepTimeLabel} ({kit.timeSavedLabel}) · 3 sizes (4–16 guests)
                          </div>
                        </div>
                        <div style={{ textAlign: 'right', flexShrink: 0 }}>
                          <div className="tabular" style={{ fontFamily: 'var(--font-display)', fontSize: '1.3rem', fontWeight: 700, color: 'var(--accent)' }}>
                            {formatHubPrice(tableTier.priceUsd, hub)}
                          </div>
                          {kit.kitDetails && (
                            <div className="meta-line tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                              <Star size={12} fill="currentColor" className="text-accent" />
                              {kit.kitDetails.rating.toFixed(1)} ({kit.kitDetails.reviewCount})
                            </div>
                          )}
                        </div>
                      </div>

                      <p className="prose-muted" style={{ margin: 0, fontSize: 'var(--text-sm)' }}>
                        {kit.tagline}
                      </p>

                      <div className="kit-unbox-summary">
                        <div>
                          <strong>Inside ({hub.defaultUnit === 'metric' ? tableTier.totalWeightMetric : tableTier.totalWeightUs}):</strong>{' '}
                          {components
                            .slice(0, 3)
                            .map(({ item }) => item.name)
                            .join(', ')}
                          {components.length > 3 ? ` + ${components.length - 3} more` : ''}
                        </div>
                        <div>
                          <strong>Just add fresh (~{formatHubPrice(freshEst, hub)}):</strong> {freshSummary}
                        </div>
                      </div>

                      <div className="chef-card-footer">
                        <button
                          type="button"
                          className="btn-primary"
                          style={{ height: '40px', padding: '0 0.95rem', flex: 1 }}
                          onClick={() => onSelectKit(kit.id)}
                        >
                          Inspect box &amp; sizes
                          <ArrowRight size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{ height: '40px', padding: '0 0.85rem' }}
                          onClick={() =>
                            triggerAdd(
                              {
                                productId: `${kit.id}-table-once`,
                                name: `${kit.name} (${tableTier.label} · ${tableTier.feedsLabel})`,
                                category: 'Meal Kits',
                                variantLabel: `House Medium · One-Time Box · ${components.length} items inside`,
                                unitPriceUsd: tableTier.priceUsd,
                                quantity: 1,
                                image: kit.image,
                              },
                              kit.id
                            )
                          }
                        >
                          {addedId === kit.id ? <Check size={14} /> : <ShoppingBag size={14} />}
                          {addedId === kit.id ? 'Added' : 'Quick add'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Clean Consumer -> Chef Studio Bridge */}
            <div className="chef-wholesale-callout">
              <div>
                <strong>Cooking for 20 to 120 guests or catering commercially?</strong>
                <div className="meta-line">
                  Order gallon stew pouches, 20-guest wholesale cases, thermal carriers, and commissary kitchen shifts inside Chef Studio.
                </div>
              </div>
              {onOpenChefStudio && (
                <button type="button" className="btn-secondary" onClick={onOpenChefStudio}>
                  Open Chef Studio Wholesale
                  <ArrowRight size={14} />
                </button>
              )}
            </div>
          </section>
        )}

        {/* ================================================================
            TAB 2: BUILD YOUR 3-BOX GHANA FEAST BUNDLE (SAVE 15% + FREE SHIPPING)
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
                    Pick any 3 shelf-stable boxes to save {THREE_BOX_BUNDLE_DISCOUNT_PCT}% with free {hub.name} shipping. Stores in your pantry for 9 to 12 months.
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
                        {formatHubPrice(bundleSummary.bundlePriceUsd, hub)}
                      </strong>
                      <span style={{ textDecoration: 'line-through', color: 'var(--text-on-forest-muted)' }}>
                        {formatHubPrice(bundleSummary.retailTotalUsd, hub)}
                      </span>
                      <span style={{ color: '#45b37c', fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                        You save {formatHubPrice(bundleSummary.savingsUsd, hub)} + Free Shipping · Feeds {bundleSummary.totalFeedsMin}–{bundleSummary.totalFeedsMax} total
                      </span>
                    </div>
                  ) : (
                    <span style={{ color: '#f39a82', fontWeight: 600 }}>
                      Add {3 - bundleSummary.count} more box{3 - bundleSummary.count > 1 ? 'es' : ''} to unlock {THREE_BOX_BUNDLE_DISCOUNT_PCT}% off + free {hub.name} shipping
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
                    ? 'Bundle Added to Bag'
                    : `Add 3-Box Bundle · ${formatHubPrice(bundleSummary.bundlePriceUsd, hub)}`}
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
              <span className="meta-line">
                <Truck size={14} style={{ verticalAlign: 'middle' }} /> Free shipping above {formatHubPrice(hub.freeShippingUsd, hub)}
              </span>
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
                      {product.servingsOrSize} · {product.shelfLife}
                    </div>
                    <p className="recipe-row-desc" style={{ marginTop: '0.5rem' }}>
                      {product.tagline}
                    </p>
                    <div style={{ marginTop: '0.65rem', display: 'grid', gap: '0.25rem' }}>
                      {product.specs.map((s) => (
                        <div key={s.label} className="meta-line">
                          <strong>{s.label}:</strong> {s.value}
                        </div>
                      ))}
                    </div>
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
                    {addedId === product.id ? 'Added to bag' : `Add to bag · ${formatHubPrice(product.priceUsd, hub)}`}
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
