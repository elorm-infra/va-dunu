import { useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  Minus,
  Package,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Truck,
  X,
} from 'lucide-react';
import { formatHubPrice } from '../data/commerce';
import {
  classifyTwoBasket,
  getProvidersForHub,
  toInstacartPackLine,
} from '../data/groceryProviders';
import { formatRetailPackLabel } from '../data/retailPacks';
import {
  createGroceryCheckoutHandoff,
  type GroceryHandoffResult,
} from '../services/api';
import type { CartItem, GlobalHub, MarketSection } from '../types/cookbook';

export interface GroceryOrderRequest {
  mode: 'recipe' | 'shopping_list';
  title: string;
  servings: number;
  cookTimeMinutes: number;
  imageUrl?: string;
  instructions?: string[];
  defaultKitProductId?: string;
  items: {
    name: string;
    quantity: number | null;
    unit: string;
    displayAmount: string;
    marketSection: MarketSection;
    sourceLabel: string;
    weightGrams?: number;
    volumeMl?: number;
    countAmount?: number;
    countUnit?: string;
  }[];
}

interface GroceryOrderModalProps {
  hub: GlobalHub;
  request: GroceryOrderRequest;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
  onSelectKit?: (kitId: string) => void;
  onClose: () => void;
}

export function GroceryOrderModal({
  hub,
  request,
  onAddToCart,
  onSelectKit,
  onClose,
}: GroceryOrderModalProps) {
  const providers = useMemo(() => getProvidersForHub(hub.id), [hub.id]);
  const [providerId, setProviderId] = useState<string>(providers[0].id);

  const activeProvider = providers.find((p) => p.id === providerId) || providers[0];

  const split = useMemo(
    () => classifyTwoBasket(request.items, request.defaultKitProductId, hub.defaultUnit),
    [request.items, request.defaultKitProductId, hub.defaultUnit]
  );

  // Override maps keyed by item id; defaults come straight from split (auto-unchecking pantry staples)
  const [excludedOverrides, setExcludedOverrides] = useState<Record<string, boolean>>({});
  const [packOverrides, setPackOverrides] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [handoff, setHandoff] = useState<GroceryHandoffResult | null>(null);
  const [addedSpecialtyIds, setAddedSpecialtyIds] = useState<Record<string, boolean>>({});

  const activeSupermarketItems = useMemo(
    () =>
      split.supermarketItems.filter((item) => {
        const override = excludedOverrides[item.id];
        return override !== undefined ? !override : item.selected;
      }),
    [split.supermarketItems, excludedOverrides]
  );

  const estimatedActiveUsd = useMemo(
    () =>
      Math.round(
        activeSupermarketItems.reduce((sum, item) => {
          const count = Math.max(1, packOverrides[item.id] ?? item.packCount);
          return sum + count * item.unitPackPriceUsd;
        }, 0)
      ),
    [activeSupermarketItems, packOverrides]
  );

  const toggleItem = (id: string, defaultSelected: boolean) => {
    setHandoff(null);
    setExcludedOverrides((prev) => {
      const currentlyExcluded = prev[id] !== undefined ? prev[id] : !defaultSelected;
      return { ...prev, [id]: !currentlyExcluded };
    });
  };

  const adjustPackCount = (id: string, fallback: number, delta: number) => {
    setHandoff(null);
    setPackOverrides((prev) => {
      const current = prev[id] ?? fallback;
      const next = Math.max(1, Math.min(20, current + delta));
      return { ...prev, [id]: next };
    });
    if (delta > 0) {
      setExcludedOverrides((prev) => ({ ...prev, [id]: false }));
    }
  };

  const handleGenerateCart = async () => {
    if (activeSupermarketItems.length === 0 || submitting) return;
    setSubmitting(true);
    try {
      const packLines = activeSupermarketItems.map((item) =>
        toInstacartPackLine(item, Math.max(1, packOverrides[item.id] ?? item.packCount))
      );
      const fallbackUrl = activeProvider.buildSearchUrl(packLines.map((line) => line.name));
      const res = await createGroceryCheckoutHandoff({
        mode: request.mode,
        hubId: hub.id,
        providerId: activeProvider.id,
        providerName: activeProvider.name,
        title: request.title,
        servings: request.servings,
        cookTimeMinutes: request.cookTimeMinutes,
        imageUrl: request.imageUrl,
        instructions: request.instructions,
        ingredients: packLines.map((line) => ({
          name: line.name,
          quantity: line.quantity,
          idpUnit: line.idpUnit,
          displayAmount: line.displayAmount,
          displayText: line.displayText,
        })),
        fallbackUrl,
        estimatedGroceryUsd: estimatedActiveUsd,
      });
      setHandoff(res);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddSpecialtyProduct = (productId: string) => {
    const match = split.recommendedVaDunuProducts.find((s) => s.product.id === productId);
    if (!match) return;
    const prod = match.product;
    onAddToCart({
      productId: prod.id,
      name: prod.name,
      category: prod.category,
      variantLabel: prod.servingsOrSize,
      unitPriceUsd: prod.priceUsd,
      quantity: 1,
      image: prod.image,
    });
    setAddedSpecialtyIds((prev) => ({ ...prev, [productId]: true }));
  };

  const handleAddAllSpecialty = () => {
    split.recommendedVaDunuProducts.forEach((s) => {
      handleAddSpecialtyProduct(s.product.id);
    });
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Grocery delivery checkout"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-shell" style={{ maxWidth: '1040px' }}>
        <div className="modal-head">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              <Truck size={18} className="text-accent" />
              <h2 className="subheading" style={{ fontSize: '1.25rem' }}>
                Order store-ready groceries: {request.title}
              </h2>
            </div>
            <div className="meta-line" style={{ marginTop: '0.25rem' }}>
              Converted to real store pack sizes for {hub.name} ({hub.currencyCode}) · {request.servings}{' '}
              {request.servings === 1 ? 'person' : 'people'}
            </div>
          </div>

          <button type="button" className="icon-control" onClick={onClose} aria-label="Close grocery checkout">
            <X size={17} />
          </button>
        </div>

        {/* Provider Switcher Bar for Active Region */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.85rem', marginBottom: '1.35rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.65rem' }}>
            <span className="meta-line" style={{ fontWeight: 600 }}>
              Local delivery partner ({hub.name}):
            </span>
            <div className="segmented-control" role="tablist" aria-label="Local grocery delivery providers">
              {providers.map((prov) => (
                <button
                  key={prov.id}
                  type="button"
                  role="tab"
                  aria-selected={prov.id === activeProvider.id}
                  className={`segmented-option ${prov.id === activeProvider.id ? 'active' : ''}`}
                  onClick={() => {
                    setProviderId(prov.id);
                    setHandoff(null);
                  }}
                >
                  {prov.name}
                </button>
              ))}
            </div>
          </div>

          <div className="meta-line">
            {activeProvider.deliveryEta} · {activeProvider.retailersLabel}
          </div>
        </div>

        {/* Two-Basket Smart Split Grid */}
        <div className="two-basket-grid">
          {/* BASKET 1: LOCAL SUPERMARKET DELIVERY WITH RETAIL PACKS */}
          <section className="basket-column">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.75rem' }}>
              <div>
                <h3 className="subheading" style={{ fontSize: '1.08rem' }}>
                  Basket 1: {activeProvider.name} store packs
                </h3>
                <div className="meta-line" style={{ marginTop: '0.18rem' }}>
                  {activeSupermarketItems.length} of {split.supermarketItems.length} store items selected
                  {split.pantryStapleCount > 0
                    ? ` · ${split.pantryStapleCount} pantry ${split.pantryStapleCount === 1 ? 'staple' : 'staples'} unchecked by default`
                    : ''}
                </div>
              </div>
              <span className="product-price tabular">
                ~{formatHubPrice(estimatedActiveUsd, hub)}
              </span>
            </div>

            {split.supermarketItems.length === 0 ? (
              <p className="meta-line" style={{ marginTop: '0.85rem' }}>
                All ingredients for this table are Ghanaian specialty staples covered in Basket 2.
              </p>
            ) : (
              <ul className="retail-pack-list" aria-label="Store-ready grocery pack list">
                {split.supermarketItems.map((item) => {
                  const override = excludedOverrides[item.id];
                  const excluded = override !== undefined ? override : !item.selected;
                  const count = Math.max(1, packOverrides[item.id] ?? item.packCount);
                  const liveSummary = formatRetailPackLabel(count, item.packUnit, item.packSizeLabel);
                  const linePrice = Math.max(1, Math.round(count * item.unitPackPriceUsd));
                  const isStaple = item.pantryStatus === 'pantry_staple';

                  return (
                    <li
                      key={item.id}
                      className={`retail-pack-row ${excluded ? 'is-excluded' : ''}`}
                    >
                      <div className="retail-pack-info">
                        <label className="retail-pack-check">
                          <input
                            type="checkbox"
                            checked={!excluded}
                            onChange={() => toggleItem(item.id, item.selected)}
                          />
                          <span className="retail-pack-title-wrap">
                            <strong className="retail-pack-name">{item.retailName}</strong>
                            <span className="retail-pack-need">
                              Recipe needs {item.recipeNeedLabel}
                              {isStaple && (
                                <span className="retail-staple-pill">Pantry staple</span>
                              )}
                              {!isStaple && item.leftoverNote && (
                                <span className="retail-pack-note"> · {item.leftoverNote}</span>
                              )}
                            </span>
                          </span>
                        </label>
                      </div>

                      <div className="retail-pack-controls">
                        <div
                          className="retail-pack-stepper"
                          role="group"
                          aria-label={`Adjust pack quantity for ${item.retailName}`}
                        >
                          <button
                            type="button"
                            className="retail-pack-step-btn"
                            aria-label={`Decrease ${item.retailName} packs`}
                            disabled={count <= 1}
                            onClick={() => adjustPackCount(item.id, item.packCount, -1)}
                          >
                            <Minus size={13} />
                          </button>
                          <span className="retail-pack-badge tabular">{liveSummary}</span>
                          <button
                            type="button"
                            className="retail-pack-step-btn"
                            aria-label={`Increase ${item.retailName} packs`}
                            onClick={() => adjustPackCount(item.id, item.packCount, 1)}
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                        <span className="retail-pack-price tabular">
                          ~{formatHubPrice(linePrice, hub)}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {split.excludedTapItems.length > 0 && (
              <div className="retail-excluded-note">
                Excluded from cart:{' '}
                <strong>{split.excludedTapItems.map((i) => i.retailName).join(', ')}</strong> (from your kitchen tap)
              </div>
            )}

            {/* Handoff Result OR Generate Cart Action */}
            {handoff ? (
              <div className="grocery-handoff-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: 'var(--fresh-on-forest)', fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                  <ShieldCheck size={15} />
                  {handoff.providerName} store-ready cart prepared
                </div>
                <div className="tabular" style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)', marginTop: '0.3rem' }}>
                  Ref: <strong style={{ color: 'var(--text-on-forest)' }}>{handoff.id}</strong> · {handoff.itemCount} store packs ready for {hub.name}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', marginTop: '0.85rem' }}>
                  <a
                    href={handoff.checkoutUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-primary"
                    style={{ height: '40px', fontSize: 'var(--text-sm)' }}
                  >
                    Open cart on {handoff.providerName}
                    <ExternalLink size={14} />
                  </a>
                </div>
              </div>
            ) : (
              <div style={{ marginTop: '1rem', display: 'grid', gap: '0.55rem' }}>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ width: '100%' }}
                  disabled={activeSupermarketItems.length === 0 || submitting}
                  onClick={() => void handleGenerateCart()}
                >
                  <Truck size={16} />
                  {submitting
                    ? `Building ${activeProvider.name} cart...`
                    : `Send ${activeSupermarketItems.length} store items to ${activeProvider.name}`}
                </button>
                <div className="meta-line" style={{ fontSize: '0.8125rem' }}>
                  Paid partner link · Fulfilled by {activeProvider.name}. Va Dunu may earn a commission on completed orders at no extra cost to you.
                </div>
              </div>
            )}
          </section>

          {/* BASKET 2: VA DUNU DIRECT SPECIALTY GHANAIAN BASES & BOX KITS */}
          <section className="basket-column basket-specialty">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: 'var(--accent-on-forest)', fontSize: 'var(--text-sm)', fontWeight: 600 }}>
                <Package size={15} />
                Va Dunu Direct · Hard-to-find Ghanaian essentials
              </div>
              <h3 className="subheading" style={{ fontSize: '1.08rem', color: 'var(--text-on-forest)', marginTop: '0.25rem' }}>
                Basket 2: Specialty bases supermarkets miss
              </h3>
              <p style={{ margin: '0.35rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)', lineHeight: 1.5 }}>
                {split.specialtyItems.length > 0
                  ? `Routed ${split.specialtyItems.length} Ghanaian ${split.specialtyItems.length === 1 ? 'base' : 'bases & spices'} (${split.specialtyItems.map((s) => s.retailName).slice(0, 3).join(', ')}) out of ${activeProvider.name} so nothing gets substituted.`
                  : 'Pair your fresh supermarket delivery with slow-reduced Va Dunu bases to cut hours off stovetop prep.'}
              </p>
            </div>

            <div style={{ display: 'grid', gap: '0.8rem', marginTop: '1rem' }}>
              {split.recommendedVaDunuProducts.map(({ product, reason }) => {
                const added = Boolean(addedSpecialtyIds[product.id]);
                const isKit = product.category === 'Meal Kits';
                return (
                  <div
                    key={product.id}
                    style={{
                      padding: '0.95rem 1.05rem',
                      borderRadius: 'var(--radius-md)',
                      backgroundColor: 'var(--bg-forest-elevated)',
                      border: '1px solid var(--border-on-forest)',
                      display: 'grid',
                      gap: '0.5rem',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.5rem' }}>
                      <strong style={{ color: 'var(--text-on-forest)', fontSize: 'var(--text-sm)' }}>{product.name}</strong>
                      <span className="tabular" style={{ color: 'var(--accent-on-forest)', fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                        {formatHubPrice(product.priceUsd, hub)}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--text-on-forest-muted)', lineHeight: 1.45 }}>
                      {reason}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.15rem' }}>
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{
                          height: '34px',
                          padding: '0 0.8rem',
                          borderColor: 'var(--border-on-forest)',
                          color: added ? 'var(--fresh-on-forest)' : 'var(--text-on-forest)',
                        }}
                        onClick={() => handleAddSpecialtyProduct(product.id)}
                      >
                        {added ? <Check size={14} /> : <ShoppingBag size={14} />}
                        {added ? 'Added to Va Dunu bag' : 'Add to Va Dunu bag'}
                      </button>
                      {isKit && onSelectKit && (
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{
                            height: '34px',
                            padding: '0 0.8rem',
                            borderColor: 'var(--border-on-forest)',
                            color: 'var(--text-on-forest)',
                          }}
                          onClick={() => {
                            onClose();
                            onSelectKit(product.id);
                          }}
                        >
                          See what’s inside
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {split.recommendedVaDunuProducts.length > 1 && (
              <button
                type="button"
                className="btn-primary"
                style={{ width: '100%', marginTop: '1rem' }}
                onClick={handleAddAllSpecialty}
              >
                <ShoppingBag size={15} />
                Add all {split.recommendedVaDunuProducts.length} specialty bases to Va Dunu bag
              </button>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
