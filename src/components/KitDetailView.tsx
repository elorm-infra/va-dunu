import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Flame,
  Leaf,
  Package,
  QrCode,
  Repeat,
  ShoppingBag,
  Star,
  Truck,
} from 'lucide-react';
import {
  computeFreshEstimateUsd,
  computeKitPriceUsd,
  computePerPlateUsd,
  formatHubExactPrice,
  formatHubPrice,
  getKitTier,
  getScaledKitComponents,
  MONTHLY_CLUB_DISCOUNT_PCT,
} from '../data/commerce';
import { getProvidersForHub } from '../data/groceryProviders';
import { RECIPE_BY_ID } from '../data/recipes';
import {
  loadLocalKitReviews,
  submitKitReview,
  type SubmittedKitReview,
} from '../services/api';
import type {
  CartItem,
  GlobalHub,
  KitBoxSizeId,
  KitPurchaseCadence,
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
  const [cadence, setCadence] = useState<KitPurchaseCadence>('once');
  const [addedToBag, setAddedToBag] = useState(false);
  const [freshAdded, setFreshAdded] = useState(false);

  // Cook reviews state
  const [extraReviews, setExtraReviews] = useState<SubmittedKitReview[]>(() =>
    loadLocalKitReviews(product.id)
  );
  const [composerOpen, setComposerOpen] = useState(false);
  const [cookName, setCookName] = useState('');
  const [cookCity, setCookCity] = useState(hub.cities[0] || hub.name);
  const [rating, setRating] = useState(5);
  const [quote, setQuote] = useState('');
  const [firstTimeCook, setFirstTimeCook] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);

  const tier = useMemo(() => getKitTier(product, sizeId), [product, sizeId]);
  const scaledComponents = useMemo(
    () => getScaledKitComponents(product, sizeId),
    [product, sizeId]
  );

  const unitPriceUsd = computeKitPriceUsd(tier.priceUsd, cadence);
  const perPlateUsd = computePerPlateUsd(unitPriceUsd, tier);
  const takeoutSavingsUsd = Math.max(0, tier.takeoutCompareUsd - unitPriceUsd);
  const freshEstimateUsd = computeFreshEstimateUsd(product, sizeId);
  const totalBoxWeight =
    hub.defaultUnit === 'metric' ? tier.totalWeightMetric : tier.totalWeightUs;

  const primaryGrocer = useMemo(() => getProvidersForHub(hub.id)[0], [hub.id]);
  const primaryRecipeId = product.linkedRecipeIds[0];

  const allReviews = useMemo(
    () => [...extraReviews, ...(details?.reviews || [])],
    [extraReviews, details]
  );
  const totalReviewCount = (details?.reviewCount || allReviews.length) + extraReviews.length;

  const handleAddBoxToBag = () => {
    const cadenceLabel =
      cadence === 'monthly'
        ? `Monthly Table Club (-${MONTHLY_CLUB_DISCOUNT_PCT}%)`
        : 'One-Time Box';
    onAddToCart({
      productId: `${product.id}-${sizeId}-${cadence}-${heatPref.toLowerCase().replace(/\s+/g, '')}`,
      name: `${product.name} (${tier.label} · ${tier.feedsLabel})`,
      category: 'Meal Kits',
      variantLabel: `${heatPref} · ${cadenceLabel} · ${scaledComponents.length} items inside`,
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

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quote.trim() || submittingReview) return;
    setSubmittingReview(true);
    try {
      const created = await submitKitReview(product.id, {
        cookName: cookName.trim() || 'Home Cook',
        city: cookCity.trim() || hub.name,
        tierCooked: `${tier.label} (${tier.feedsLabel})`,
        rating,
        quote: quote.trim(),
        firstTimeGhanaianCook: firstTimeCook,
      });
      setExtraReviews((prev) => [created, ...prev]);
      setCookName('');
      setQuote('');
      setFirstTimeCook(false);
      setComposerOpen(false);
      setReviewNotice('Your verified cook review is now live.');
      window.setTimeout(() => setReviewNotice(null), 3500);
    } catch {
      window.alert('Va Dunu is in preview. This action is not available yet; nothing was submitted or charged.');
    } finally {
      setSubmittingReview(false);
    }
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
            Ships from {hub.name} ({hub.leadTimeLabel}) · Free shipping above {formatHubPrice(hub.freeShippingUsd, hub)}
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
                  <div className="meta-line">Shelf-stable pouches store in any pantry until dinner night.</div>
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
                    Deep homemade flavor for ~<RollingNumber value={perPlateUsd} format={(v) => formatHubExactPrice(v, hub)} /> per plate.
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
                    {scaledComponents.length} sealed components · {totalBoxWeight} net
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
                        {item.packedSeparately ? ' · Packed separately' : ''}
                      </div>
                      <strong style={{ fontSize: '0.98rem' }}>{item.name}</strong>
                      <span className="meta-line">{item.originNote}</span>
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
                      Just add fresh ({details.freshAdditions.length} local items · ~{formatHubPrice(freshEstimateUsd, hub)})
                    </h2>
                    <p className="meta-line" style={{ margin: '0.2rem 0 0' }}>
                      Everything shelf-stable arrives in your box. Pick up these fresh items locally on cook day.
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
                      Order via {primaryGrocer.name}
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
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', color: 'var(--accent)', fontWeight: 700 }}>
                  <Star size={13} fill="currentColor" /> {(details?.rating || 4.9).toFixed(1)} ({totalReviewCount} cooks)
                </span>
                <span>·</span>
                <span>{product.prepTimeLabel}</span>
                {product.timeSavedLabel && (
                  <>
                    <span>·</span>
                    <span className="text-fresh" style={{ fontWeight: 600 }}>{product.timeSavedLabel}</span>
                  </>
                )}
              </div>
              <p className="prose-muted" style={{ margin: '0.6rem 0 0', fontSize: '0.95rem' }}>
                {product.tagline}
              </p>
            </div>

            {details && (
              <div className="meta-line" style={{ color: 'var(--state-fresh)', fontWeight: 600 }}>
                {details.dietaryTags.join(' · ')}
              </div>
            )}

            {/* TRANSPARENT PER-PLATE & TAKEOUT VALUE CALLOUT */}
            <div className="kit-value-banner tabular">
              <div>
                <div style={{ fontSize: '0.825rem', color: 'var(--text-on-forest-muted)' }}>
                  Your box price ({tier.feedsLabel})
                </div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.55rem' }}>
                  <strong style={{ fontFamily: 'var(--font-display)', fontSize: '2rem', color: '#f6f6f2' }}>
                    <RollingNumber value={unitPriceUsd} format={(v) => formatHubPrice(Math.round(v), hub)} />
                  </strong>
                  {cadence === 'monthly' && (
                    <span style={{ textDecoration: 'line-through', color: 'var(--text-on-forest-muted)', fontSize: '0.95rem' }}>
                      {formatHubPrice(tier.priceUsd, hub)}
                    </span>
                  )}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#f39a82' }}>
                  ~<RollingNumber value={perPlateUsd} format={(v) => formatHubExactPrice(v, hub)} /> / plate
                </div>
                <div style={{ fontSize: '0.825rem', color: '#45b37c', fontWeight: 600 }}>
                  Saves ~<RollingNumber value={takeoutSavingsUsd} format={(v) => formatHubPrice(Math.round(v), hub)} /> vs. takeout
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
                    const optPrice = computeKitPriceUsd(opt.priceUsd, cadence);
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
                        {opt.badge && <span className="kit-tier-chip">{opt.badge}</span>}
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

            {/* STEP 3: ONE-TIME vs MONTHLY GHANA TABLE CLUB (-12%) */}
            <div style={{ display: 'grid', gap: '0.45rem' }}>
              <div className="planner-label">
                <Repeat size={14} className="text-accent" /> 3. Delivery cadence
              </div>
              <div className="cadence-grid" role="radiogroup" aria-label="Purchase cadence">
                <button
                  type="button"
                  className={`cadence-tile ${cadence === 'once' ? 'active' : ''}`}
                  onClick={() => setCadence('once')}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                    <strong>One-Time Box</strong>
                    <span className="tabular">{formatHubPrice(tier.priceUsd, hub)}</span>
                  </div>
                  <span className="meta-line">Order whenever dinner calls</span>
                </button>
                <button
                  type="button"
                  className={`cadence-tile ${cadence === 'monthly' ? 'active' : ''}`}
                  onClick={() => setCadence('monthly')}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                    <strong>Monthly Table Club</strong>
                    <span className="tabular text-fresh">
                      {formatHubPrice(computeKitPriceUsd(tier.priceUsd, 'monthly'), hub)}
                    </span>
                  </div>
                  <span className="meta-line">
                    Save {MONTHLY_CLUB_DISCOUNT_PCT}% · Swap dishes or pause anytime
                  </span>
                </button>
              </div>
            </div>

            {/* PRIMARY & SECONDARY CTAs */}
            <div style={{ display: 'grid', gap: '0.6rem' }}>
              <button type="button" className="btn-primary" style={{ height: '48px' }} onClick={handleAddBoxToBag}>
                {addedToBag ? <Check size={17} /> : <ShoppingBag size={17} />}
                {addedToBag
                  ? `Added ${tier.label} to Bag`
                  : `Add ${tier.label} (${tier.feedsLabel}) · ${formatHubPrice(unitPriceUsd, hub)}`}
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
                  Build a 3-Box Bundle (Save 15%)
                </button>
              )}
            </div>

            {/* ALLERGENS & STORAGE CLARITY */}
            {details && (
              <div className="kit-safety-box">
                <div>
                  <strong>Allergens:</strong> {details.allergensLabel}
                </div>
                <div>
                  <strong>Shelf life &amp; storage:</strong> {details.storageBadge}
                </div>
              </div>
            )}
          </aside>
        </section>

        {/* VERIFIED HOME-COOK REVIEWS */}
        <section className="chef-profile-panel" style={{ marginTop: '2.5rem' }} aria-label="Verified home cook reviews">
          <div className="chef-profile-header">
            <div>
              <h2 className="subheading" style={{ fontSize: '1.4rem' }}>
                Verified home-cook reviews ({totalReviewCount})
              </h2>
              <p className="meta-line" style={{ marginTop: '0.2rem' }}>
                Real kitchens cooking {product.name} across all six hubs.
              </p>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setComposerOpen((v) => !v)}
            >
              {composerOpen ? 'Close review form' : 'Write a cook review'}
            </button>
          </div>

          {reviewNotice && (
            <div className="inline-toast-banner" role="status" style={{ marginBottom: 0 }}>
              <CheckCircle2 size={15} />
              <span>{reviewNotice}</span>
            </div>
          )}

          {composerOpen && (
            <form className="review-composer-form" onSubmit={handleSubmitReview}>
              <div className="review-composer-grid">
                <label className="planner-field">
                  <span className="planner-label">Your name</span>
                  <input
                    type="text"
                    className="input-control"
                    placeholder="e.g. Samuel & Maya K."
                    value={cookName}
                    onChange={(e) => setCookName(e.target.value)}
                    required
                  />
                </label>
                <label className="planner-field">
                  <span className="planner-label">City</span>
                  <input
                    type="text"
                    className="input-control"
                    value={cookCity}
                    onChange={(e) => setCookCity(e.target.value)}
                  />
                </label>
                <div className="planner-field">
                  <span className="planner-label">Rating</span>
                  <div style={{ display: 'flex', gap: '0.3rem', alignItems: 'center', height: '42px' }}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`star-pick-btn ${n <= rating ? 'active' : ''}`}
                        aria-label={`${n} stars`}
                        onClick={() => setRating(n)}
                      >
                        <Star size={16} fill={n <= rating ? 'currentColor' : 'none'} />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <label className="planner-field">
                <span className="planner-label">How many people did it feed and how did it taste?</span>
                <textarea
                  className="input-control"
                  rows={3}
                  placeholder="Share how many people ate, how long it took, and what everyone loved..."
                  value={quote}
                  onChange={(e) => setQuote(e.target.value)}
                  required
                  style={{ height: 'auto', padding: '0.7rem 0.85rem' }}
                />
              </label>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={firstTimeCook}
                    onChange={(e) => setFirstTimeCook(e.target.checked)}
                  />
                  <span>First time cooking this Ghanaian dish</span>
                </label>
                <button type="submit" className="btn-primary" disabled={submittingReview}>
                  {submittingReview ? 'Publishing...' : 'Publish cook review'}
                </button>
              </div>
            </form>
          )}

          <div className="reviews-grid">
            {allReviews.map((rev) => (
              <blockquote key={rev.id} className="host-review-card">
                <div className="host-review-head">
                  <div>
                    <strong>{rev.cookName}</strong>
                    <span className="meta-line"> · {rev.tierCooked}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    {rev.firstTimeGhanaianCook && (
                      <span className="repeat-host-pill">First-Time Cook</span>
                    )}
                    <span className="tabular text-accent" style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                      ★ {rev.rating}.0
                    </span>
                  </div>
                </div>
                <p className="prose-muted" style={{ margin: 0, fontSize: 'var(--text-sm)' }}>
                  “{rev.quote}”
                </p>
                <div className="meta-line" style={{ fontSize: '0.78rem' }}>
                  {rev.city} · {rev.dateLabel}
                </div>
              </blockquote>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
