import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Flame,
  Leaf,
  Package,
  QrCode,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import {
  computePerPlateUsd,
  formatHubExactPrice,
  formatHubPrice,
  getKitTier,
  getScaledKitComponents,
} from '../data/commerce';
import { RECIPE_BY_ID } from '../data/recipes';
import type {
  CartItem,
  GlobalHub,
  KitBoxSizeId,
  ShoppingItem,
  StoreProduct,
} from '../types/cookbook';
import type { GroceryOrderRequest } from './GroceryOrderModal';
import { RollingNumber } from './MotionPrimitives';

interface KitDetailViewProps {
  product: StoreProduct;
  hub: GlobalHub;
  onBack: () => void;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
  onAddItemsToMarket: (items: Omit<ShoppingItem, 'id' | 'checked'>[]) => void;
  onOrderGroceries: (req: GroceryOrderRequest) => void;
  onLaunchMeal: (recipeId: string, guests: number, mode: 'scratch' | 'kit') => void;
  onOpenBundle?: () => void;
}

export function KitDetailView({
  product,
  hub,
  onBack,
  onAddToCart,
  onAddItemsToMarket,
  onOrderGroceries,
  onLaunchMeal,
  onOpenBundle,
}: KitDetailViewProps) {
  const details = product.kitDetails;
  const [sizeId, setSizeId] = useState<KitBoxSizeId>('table');
  const [boxOpened, setBoxOpened] = useState<boolean>(true);
  const [heatPref, setHeatPref] = useState<'Mild' | 'House Medium' | 'Accra Fire'>('House Medium');
  const [addedToBag, setAddedToBag] = useState(false);
  const [freshAdded, setFreshAdded] = useState(false);

  const tier = useMemo(() => getKitTier(product, sizeId), [product, sizeId]);
  const scaledComponents = useMemo(
    () => getScaledKitComponents(product, sizeId),
    [product, sizeId]
  );

  const unitPriceUsd = tier.priceUsd;
  const perPlateUsd = computePerPlateUsd(unitPriceUsd, tier);
  const totalBoxWeight =
    hub.defaultUnit === 'metric' ? tier.totalWeightMetric : tier.totalWeightUs;

  const primaryRecipeId = product.linkedRecipeIds[0];

  const handleAddBoxToBag = () => {
    onAddToCart({
      productId: `${product.id}-${sizeId}-once-${heatPref.toLowerCase().replace(/\s+/g, '')}`,
      name: `${product.name} (${tier.label} · ${tier.feedsLabel})`,
      category: 'Meal Kits',
      variantLabel: `${heatPref} · Box preview · ${scaledComponents.length} items inside`,
      unitPriceUsd,
      quantity: 1,
      image: product.image,
    });
    setAddedToBag(true);
    window.setTimeout(() => setAddedToBag(false), 2000);
  };

  const handleSendFreshToList = () => {
    if (!details) return;
    const items: Omit<ShoppingItem, 'id' | 'checked'>[] = details.freshAdditions.map((f) => ({
      name: f.name,
      amountLabel: `${hub.defaultUnit === 'metric' ? f.amountMetric : f.amountUs}${
        tier.componentMultiplier > 1 ? ` (×${tier.componentMultiplier} for ${tier.feedsLabel})` : ''
      }`,
      marketSection: 'Produce',
      sourceLabel: `${product.name} (${tier.label})`,
    }));
    onAddItemsToMarket(items);
    setFreshAdded(true);
    window.setTimeout(() => setFreshAdded(false), 2200);
  };

  const handleOrderFreshGroceries = () => {
    if (!details) return;
    onOrderGroceries({
      mode: 'shopping_list',
      title: `Fresh Additions for ${product.name} (${tier.feedsLabel})`,
      servings: tier.feedsMax,
      cookTimeMinutes: 45,
      defaultKitProductId: product.id,
      items: details.freshAdditions.map((f) => ({
        name: f.name,
        quantity: tier.componentMultiplier,
        unit: 'each',
        displayAmount: hub.defaultUnit === 'metric' ? f.amountMetric : f.amountUs,
        marketSection: 'Produce',
        sourceLabel: `${product.name} (${tier.label})`,
      })),
    });
  };

  return (
    <main className="page-top-offset">
      <div className="container" style={{ paddingBottom: '5rem' }}>
        <div style={{ marginBottom: '1.35rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <button type="button" className="btn-secondary" onClick={onBack}>
            <ArrowLeft size={15} />
            Back to Meal Kits
          </button>
          <span className="meta-line tabular">
            Meal kit preview · Not available to buy
          </span>
        </div>

        {/* TWO-COLUMN EDITORIAL UNBOXING PDP */}
        <section className="kit-pdp-grid" aria-label={`${product.name} unboxing and configuration`}>
          {/* LEFT COLUMN: HERO PHOTO, HOW IT WORKS, LIVE-SCALED UNBOXING MANIFEST & FRESH SPLIT */}
          <div style={{ display: 'grid', gap: '1.65rem', alignContent: 'start', minWidth: 0 }}>
            <div
              className="kit-pdp-hero"
              style={{ viewTransitionName: `kit-hero-${product.id}` }}
            >
              <img src={product.image} alt={product.name} />
            </div>

            {/* 3-Step How Box Night Works Strip */}
            <div className="how-box-works-strip">
              <div className="how-box-step">
                <span className="how-step-num">1</span>
                <div>
                  <strong>Open &amp; Scan QR</strong>
                  <div className="meta-line">Explore the proposed contents and follow the linked recipe.</div>
                </div>
              </div>
              <div className="how-box-step">
                <span className="how-step-num">2</span>
                <div>
                  <strong>Follow Timed Steps</strong>
                  <div className="meta-line">Hands-free timers and sensory cues guide you from start to steam.</div>
                </div>
              </div>
              <div className="how-box-step">
                <span className="how-step-num">3</span>
                <div>
                  <strong>Serve Authentic Ghana</strong>
                  <div className="meta-line">
                    Serve the finished dish following the recipe’s sensory checks.
                  </div>
                </div>
              </div>
            </div>

            {/* INTERACTIVE VA DUNU BOX UNBOXING STAGE */}
            <div className={`kit-unbox-stage ${boxOpened ? 'is-open' : ''}`} aria-label="Interactive box unboxing view">
              <div className="kit-unbox-stage-bar">
                <div>
                  <strong style={{ fontSize: '0.96rem', color: '#f6f6f2' }}>
                    {product.name} · {tier.label} ({tier.feedsLabel})
                  </strong>
                  <div className="tabular" style={{ fontSize: '0.825rem', color: 'rgba(246, 246, 242, 0.76)' }}>
                    {scaledComponents.length} proposed components · {totalBoxWeight} net
                  </div>
                </div>
                <button
                  type="button"
                  className="kit-unbox-toggle-btn"
                  aria-expanded={boxOpened}
                  onClick={() => setBoxOpened((o) => !o)}
                >
                  <Package size={14} />
                  {boxOpened ? 'Close box lid' : 'Slide open box'}
                </button>
              </div>

              <div className="kit-unbox-theatre">
                <button
                  type="button"
                  className="kit-box-lid"
                  onClick={() => setBoxOpened(true)}
                  aria-label="Slide open the Va Dunu meal kit box"
                >
                  <span style={{ fontFamily: 'var(--font-display)', fontSize: '1.25rem', fontWeight: 700, letterSpacing: '-0.02em', color: '#f6f6f2' }}>
                    Va Dunu
                  </span>
                  <span className="kit-box-seal" aria-hidden="true" />
                  <span style={{ fontSize: '0.875rem', color: 'rgba(246, 246, 242, 0.88)' }}>
                    {product.name} · {tier.feedsLabel}
                  </span>
                  <span style={{ fontSize: '0.825rem', color: '#f39a82', fontWeight: 600 }}>
                    Tap to lift the lid and inspect every pouch
                  </span>
                </button>

                <div className="kit-pouch-tray">
                  {scaledComponents.map(({ item, count, displayQtyLabel, isBonus }, idx) => (
                    <div
                      key={`tray-${item.id}-${sizeId}`}
                      className={`kit-pouch-card ${isBonus ? 'is-bonus' : ''}`}
                      style={{ transitionDelay: boxOpened ? `${idx * 55}ms` : '0ms' }}
                    >
                      <div className="kit-pouch-badge">
                        <span>{item.role}</span>
                        <span
                          key={`cnt-${item.id}-${count}`}
                          className={`kit-pouch-count tabular ${sizeId !== 'table' ? 'is-scaled' : ''}`}
                        >
                          {count}×
                        </span>
                      </div>
                      <strong style={{ fontSize: '0.875rem', lineHeight: 1.3, color: '#f6f6f2' }}>
                        {item.name}
                      </strong>
                      <span className="tabular" style={{ fontSize: '0.8125rem', color: 'rgba(246, 246, 242, 0.74)' }}>
                        {displayQtyLabel} · {hub.defaultUnit === 'metric' ? item.netWeightMetric : item.netWeightUs}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* LIVE-SCALED UNBOXING MANIFEST */}
            <div className="kit-unboxing-card">
              <div className="kit-unboxing-header">
                <h2 className="subheading" style={{ fontSize: '1.4rem', margin: 0 }}>
                  What’s inside your {tier.label} ({tier.feedsLabel})
                </h2>
                <div className="meta-line tabular" style={{ fontWeight: 600 }}>
                  {scaledComponents.length} items · {totalBoxWeight}
                </div>
              </div>

              <div className="kit-component-list">
                {scaledComponents.map(({ item, count, displayQtyLabel, isBonus }) => (
                  <div
                    key={`${item.id}-${sizeId}`}
                    className={`kit-component-row ${isBonus ? 'is-bonus' : ''}`}
                  >
                    <div style={{ display: 'grid', gap: '0.22rem', minWidth: 0 }}>
                      <div className="meta-line" style={{ fontWeight: 600, color: isBonus ? 'var(--state-fresh)' : 'var(--accent)' }}>
                        {isBonus ? `Bonus included with ${tier.label} · ${item.role}` : item.role}

                      </div>
                      <strong style={{ fontSize: '0.98rem' }}>{item.name}</strong>
                    </div>

                    <div className="kit-component-qty tabular">
                      <strong>{displayQtyLabel}</strong>
                      <span className="meta-line">
                        {hub.defaultUnit === 'metric' ? item.netWeightMetric : item.netWeightUs}
                        {count > 1 && !item.netWeightUs.includes('total') && item.netWeightUs !== 'Included'
                          ? ' each'
                          : ''}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* IN YOUR BOX vs JUST ADD FRESH SPLIT */}
            {details && (
              <div className="kit-fresh-split-card">
                <div className="kit-unboxing-header">
                  <div>
                    <h2 className="subheading" style={{ fontSize: '1.35rem', margin: 0 }}>
                      Just add fresh ({details.freshAdditions.length} local items)
                    </h2>
                    <p className="meta-line" style={{ margin: '0.2rem 0 0' }}>
                      These fresh ingredients are not part of the proposed kit.
                    </p>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ height: '38px', padding: '0 0.85rem' }}
                      onClick={handleSendFreshToList}
                    >
                      {freshAdded ? <Check size={14} /> : <ShoppingBag size={14} />}
                      {freshAdded ? 'Saved to Fresh List' : 'Add to Fresh List'}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ height: '38px', padding: '0 0.85rem' }}
                      onClick={handleOrderFreshGroceries}
                    >
                      <Truck size={14} />
                      Build grocery list
                    </button>
                  </div>
                </div>

                <div style={{ display: 'grid', gap: '0.65rem' }}>
                  {details.freshAdditions.map((fresh) => (
                    <div key={fresh.name} className="fresh-addition-row">
                      <div style={{ display: 'grid', gap: '0.2rem', minWidth: 0 }}>
                        <div>
                          <strong>{fresh.name}</strong>
                          {fresh.optional && <span className="meta-line"> (optional)</span>}
                        </div>
                        {fresh.plantBasedSwap && (
                          <span className="meta-line" style={{ color: 'var(--state-fresh)' }}>
                            <Leaf size={12} style={{ verticalAlign: 'middle' }} /> Plant-based swap: {fresh.plantBasedSwap}
                          </span>
                        )}
                      </div>
                      <div className="kit-component-qty tabular">
                        <strong style={{ fontSize: '0.9rem' }}>
                          {hub.defaultUnit === 'metric' ? fresh.amountMetric : fresh.amountUs}
                          {tier.componentMultiplier > 1 ? ` × ${tier.componentMultiplier}` : ''}
                        </strong>
                        <span className="meta-line">
                          ~{formatHubPrice(fresh.estimatedUsd * tier.componentMultiplier, hub)} est.
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: STICKY CONFIGURATION & PURCHASE DECK */}
          <aside className="kit-config-deck">
            <div>
              <h1 className="section-heading" style={{ fontSize: 'clamp(1.75rem, 2.8vw, 2.35rem)', margin: 0 }}>
                {product.name}
              </h1>
              <div className="meta-line tabular" style={{ marginTop: '0.4rem', display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
                <span>{product.prepTimeLabel}</span>
              </div>
              <p className="prose-muted" style={{ margin: '0.6rem 0 0', fontSize: '0.95rem' }}>
                {product.tagline}
              </p>
            </div>

            {/* TRANSPARENT PER-PLATE & TAKEOUT VALUE CALLOUT */}
            <div className="kit-value-banner tabular">
              <div>
                <div style={{ fontSize: '0.825rem', color: 'var(--text-on-forest-muted)' }}>
                  Estimated concept price ({tier.feedsLabel})
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.55rem' }}>
                  <strong style={{ fontFamily: 'var(--font-display)', fontSize: '2rem', color: '#f6f6f2' }}>
                    <RollingNumber value={unitPriceUsd} format={(v) => formatHubPrice(Math.round(v), hub)} />
                  </strong>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#f39a82' }}>
                  ~<RollingNumber value={perPlateUsd} format={(v) => formatHubExactPrice(v, hub)} /> / plate
                </div>
              </div>
            </div>

            {/* STEP 1: CHOOSE BOX SIZE TIER */}
            {details && (
              <div style={{ display: 'grid', gap: '0.55rem' }}>
                <div className="planner-label">1. Choose box size (updates exact items on left)</div>
                <div className="kit-tier-selector">
                  {details.tiers.map((opt) => {
                    const active = opt.id === sizeId;
                    const optPrice = opt.priceUsd;
                    const optPerPlate = computePerPlateUsd(optPrice, opt);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        className={`kit-tier-btn ${active ? 'active' : ''}`}
                        onClick={() => setSizeId(opt.id)}
                      >
                        <strong>{opt.label}</strong>
                        <div className="meta-line" style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                          {opt.feedsLabel}
                        </div>
                        <div className="tabular" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.2rem', width: '100%', fontSize: '0.825rem' }}>
                          <strong className="text-accent">{formatHubPrice(optPrice, hub)}</strong>
                          <span className="meta-line">{formatHubExactPrice(optPerPlate, hub)}/plate</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 2: HEAT CALIBRATION */}
            <div style={{ display: 'grid', gap: '0.45rem' }}>
              <div className="planner-label">
                <Flame size={14} className="text-accent" /> 2. Choose your spice level
              </div>
              <div className="segmented-control" role="radiogroup" aria-label="Chile heat preference">
                {(['Mild', 'House Medium', 'Accra Fire'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    className={`segmented-option ${heatPref === lvl ? 'active' : ''}`}
                    onClick={() => setHeatPref(lvl)}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
              {details && (
                <p className="meta-line" style={{ margin: 0 }}>
                  {details.heatControlNote}
                </p>
              )}
            </div>

            {/* PRIMARY & SECONDARY CTAs */}
            <div style={{ display: 'grid', gap: '0.6rem' }}>
              <button type="button" className="btn-primary" style={{ height: '48px' }} onClick={handleAddBoxToBag}>
                {addedToBag ? <Check size={17} /> : <ShoppingBag size={17} />}
                {addedToBag
                  ? `Added ${tier.label} to preview bag`
                  : `Save ${tier.label} to preview bag`}
              </button>

              {primaryRecipeId && (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ height: '44px' }}
                  onClick={() =>
                    onLaunchMeal(
                      primaryRecipeId,
                      tier.feedsMax,
                      RECIPE_BY_ID[primaryRecipeId]?.kitMode ? 'kit' : 'scratch'
                    )
                  }
                >
                  <QrCode size={15} />
                  Preview step-by-step recipe
                  <ArrowRight size={15} />
                </button>
              )}

              {onOpenBundle && (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ minHeight: '42px', height: 'auto', padding: '0.55rem 0.9rem', whiteSpace: 'normal', textAlign: 'center' }}
                  onClick={onOpenBundle}
                >
                  Preview a 3-box bundle
                </button>
              )}
            </div>

            <div className="kit-safety-box">
              <strong>Ingredients and allergies</strong>
              <p style={{ margin: '0.35rem 0 0' }}>This is a concept ingredient list, not a verified product label. Check the actual labels of every ingredient you use for allergens, cross-contact warnings, and storage instructions.</p>
            </div>
          </aside>
        </section>

      </div>
    </main>
  );
}
