import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  ExternalLink,
  Package,
  ShieldCheck,
  ShoppingBag,
  Truck,
  X,
} from 'lucide-react';
import { formatHubPrice } from '../data/commerce';
import {
  classifyTwoBasket,
  getProvidersForHub,
  toInstacartUnit,
} from '../data/groceryProviders';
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

  useEffect(() => {
    setProviderId(providers[0].id);
  }, [providers]);

  const activeProvider = providers.find((p) => p.id === providerId) || providers[0];

  const split = useMemo(
    () => classifyTwoBasket(request.items, request.defaultKitProductId),
    [request.items, request.defaultKitProductId]
  );

  // Allow user to exclude items they already have in their pantry (Instacart enable_pantry_items)
  const [excludedIds, setExcludedIds] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [handoff, setHandoff] = useState<GroceryHandoffResult | null>(null);
  const [showPayload, setShowPayload] = useState(false);
  const [addedSpecialtyIds, setAddedSpecialtyIds] = useState<Record<string, boolean>>({});

  const activeSupermarketItems = useMemo(
    () => split.supermarketItems.filter((item) => !excludedIds[item.id]),
    [split.supermarketItems, excludedIds]
  );

  const estimatedActiveUsd = useMemo(
    () => Math.round(activeSupermarketItems.reduce((s, i) => s + i.estimatedUsd, 0)),
    [activeSupermarketItems]
  );

  const toggleItem = (id: string) => {
    setHandoff(null);
    setExcludedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleGenerateCart = async () => {
    if (activeSupermarketItems.length === 0 || submitting) return;
    setSubmitting(true);
    try {
      const fallbackUrl = activeProvider.buildSearchUrl(
        activeSupermarketItems.map((i) => i.name)
      );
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
        ingredients: activeSupermarketItems.map((i) => ({
          name: i.name,
          quantity: i.quantity,
          idpUnit: toInstacartUnit(i.unit),
          displayAmount: i.displayAmount,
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
      aria-label="Two-basket grocery delivery checkout"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-shell" style={{ maxWidth: '940px' }}>
        <div className="modal-head">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              <Truck size={18} className="text-accent" />
              <h2 className="subheading" style={{ fontSize: '1.2rem' }}>
                Order ingredients: {request.title}
              </h2>
            </div>
            <div className="meta-line" style={{ marginTop: '0.2rem' }}>
              Two-basket smart split calibrated for {hub.name} ({hub.currencyCode}) · {request.servings}{' '}
              {request.servings === 1 ? 'person' : 'people'}
            </div>
          </div>

          <button type="button" className="icon-control" onClick={onClose} aria-label="Close grocery checkout">
            <X size={17} />
          </button>
        </div>

        {/* Provider Switcher Bar for Active Global Hub */}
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
          {/* BASKET 1: LOCAL SUPERMARKET DELIVERY (Instacart / Woolworths / Ocado / REWE) */}
          <section className="basket-column">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.75rem' }}>
              <div>
                <h3 className="subheading" style={{ fontSize: '1.05rem' }}>
                  Basket 1: {activeProvider.name} fresh delivery
                </h3>
                <div className="meta-line" style={{ marginTop: '0.15rem' }}>
                  {activeProvider.retailersLabel}
                </div>
              </div>
              <span className="product-price tabular">
                ~{formatHubPrice(estimatedActiveUsd, hub)}
              </span>
            </div>

            <div className="meta-line" style={{ marginTop: '0.55rem' }}>
              Uncheck pantry staples you already have on hand ({activeSupermarketItems.length} of{' '}
              {split.supermarketItems.length} selected):
            </div>

            {split.supermarketItems.length === 0 ? (
              <p className="meta-line" style={{ marginTop: '0.75rem' }}>
                All ingredients for this item are Ghanaian specialty staples covered in Basket 2.
              </p>
            ) : (
              <ul className="ingredient-list" style={{ maxHeight: '260px', overflowY: 'auto', marginTop: '0.65rem', paddingRight: '0.35rem' }}>
                {split.supermarketItems.map((item) => {
                  const excluded = Boolean(excludedIds[item.id]);
                  return (
                    <li
                      key={item.id}
                      className="ingredient-row"
                      style={{ opacity: excluded ? 0.45 : 1, paddingBlock: '0.5rem' }}
                    >
                      <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.65rem', cursor: 'pointer' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'flex-start', gap: '0.55rem', fontSize: 'var(--text-sm)' }}>
                          <input
                            type="checkbox"
                            checked={!excluded}
                            onChange={() => toggleItem(item.id)}
                            style={{ marginTop: '0.2rem', accentColor: 'var(--accent)' }}
                          />
                          <span style={{ textDecoration: excluded ? 'line-through' : 'none' }}>
                            <strong>{item.name}</strong>
                          </span>
                        </span>
                        <span className="tabular meta-line" style={{ whiteSpace: 'nowrap' }}>
                          {item.displayAmount}
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Handoff Result OR Generate Cart Action */}
            {handoff ? (
              <div className="grocery-handoff-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#45b37c', fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                  <ShieldCheck size={15} />
                  {handoff.idpMode === 'live_instacart_idp'
                    ? 'Live Instacart shoppable cart ready'
                    : `${handoff.providerName} shoppable cart ready`}
                </div>
                <div className="tabular" style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)', marginTop: '0.3rem' }}>
                  Ref: <strong style={{ color: '#f6f6f2' }}>{handoff.id}</strong> · {handoff.itemCount} fresh items mapped for {hub.name}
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
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ height: '40px', borderColor: 'var(--border-on-forest)', color: '#f6f6f2' }}
                    onClick={() => setShowPayload((v) => !v)}
                  >
                    <Code2 size={14} />
                    {showPayload ? 'Hide cart payload' : 'View cart payload'}
                  </button>
                </div>

                {showPayload && (
                  <pre className="idp-json-preview">
                    {`POST ${handoff.idpEndpoint}\n${JSON.stringify(handoff.idpPayload, null, 2)}`}
                  </pre>
                )}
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
                    : `Send ${activeSupermarketItems.length} fresh items to ${activeProvider.name}`}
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
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#f39a82', fontSize: 'var(--text-sm)', fontWeight: 600 }}>
                <Package size={15} />
                Va Dunu Direct · Hard-to-find Ghanaian essentials
              </div>
              <h3 className="subheading" style={{ fontSize: '1.05rem', color: '#f6f6f2', marginTop: '0.25rem' }}>
                Basket 2: Specialty bases supermarkets miss
              </h3>
              <p style={{ margin: '0.3rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
                {split.specialtyItems.length > 0
                  ? `Detected ${split.specialtyItems.length} specialty Ghanaian ${split.specialtyItems.length === 1 ? 'item' : 'items'} (${split.specialtyItems.map((s) => s.name).slice(0, 3).join(', ')}). Pair with shelf-stable Va Dunu bases so nothing gets substituted out.`
                  : 'Pair your fresh supermarket delivery with slow-reduced Va Dunu bases to cut 2+ hours off stovetop prep.'}
              </p>
            </div>

            <div style={{ display: 'grid', gap: '0.75rem', marginTop: '1rem' }}>
              {split.recommendedVaDunuProducts.map(({ product, reason }) => {
                const added = Boolean(addedSpecialtyIds[product.id]);
                const isKit = product.category === 'Meal Kits';
                return (
                  <div
                    key={product.id}
                    style={{
                      padding: '0.9rem 1rem',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'var(--bg-forest-elevated)',
                      border: '1px solid var(--border-on-forest)',
                      display: 'grid',
                      gap: '0.5rem',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.5rem' }}>
                      <strong style={{ color: '#f6f6f2', fontSize: 'var(--text-sm)' }}>{product.name}</strong>
                      <span className="tabular" style={{ color: '#f39a82', fontWeight: 700, fontSize: 'var(--text-sm)' }}>
                        {formatHubPrice(product.priceUsd, hub)}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.8125rem', color: 'var(--text-on-forest-muted)' }}>
                      {reason}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{
                          height: '32px',
                          padding: '0 0.75rem',
                          borderColor: 'var(--border-on-forest)',
                          color: added ? '#45b37c' : '#f6f6f2',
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
                            height: '32px',
                            padding: '0 0.75rem',
                            borderColor: 'var(--border-on-forest)',
                            color: '#f6f6f2',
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
