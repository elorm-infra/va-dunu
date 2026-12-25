import { mealKitPreview } from '../utils/mealKitPreview';
import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Minus,
  Package,
  Plus,
  ShoppingBag,
  Truck,
  X,
} from 'lucide-react';
import { formatHubPrice, type GroceryListLine } from '@va-dunu/core';
import { SrOnlyContext } from './SrOnlyContext';
import {
  classifyTwoBasket,
  estimateActiveSupermarketUsd,
  getActiveSupermarketItems,
  getProvidersForHub,
  partitionGroceryListLines,
  stepBasketPackOverrides,
  toggleBasketItemExclusion,
  type BasketOverrideState,
} from '@va-dunu/core';
import { formatRetailPackLabel } from '@va-dunu/core';
import type { CartItem, GlobalHub } from '@va-dunu/core';
import { useModalFocus } from '../utils/useModalFocus';
import { QuantityStepper } from './QuantityStepper';
import './ShoppingDialogs.css';
import { designFoundations } from '../../packages/core/src/design/tokens';

export interface GroceryOrderRequest {
  mode: 'recipe' | 'shopping_list';
  title: string;
  servings?: number;
  cookTimeMinutes?: number;
  imageUrl?: string;
  instructions?: string[];
  defaultKitProductId?: string;
  items: GroceryListLine[];
}

interface GroceryOrderModalProps {
  hub: GlobalHub;
  request: GroceryOrderRequest;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
  onAddManyToCart?: (items: Omit<CartItem, 'id'>[]) => void;
  onViewPreviewBag?: () => void;
  onSelectKit?: (kitId: string) => void;
  onClose: () => void;
}

export function GroceryOrderModal({
  hub,
  request,
  onAddToCart,
  onAddManyToCart,
  onViewPreviewBag,
  onSelectKit,
  onClose,
}: GroceryOrderModalProps) {
  const { dialogRef, closeButtonRef, onKeyDown } = useModalFocus(true, onClose);
  const providers = useMemo(() => getProvidersForHub(hub.id), [hub.id]);
  const [providerId, setProviderId] = useState<string>(providers[0].id);

  const activeProvider = providers.find((p) => p.id === providerId) || providers[0];

  const { split, manualLines } = useMemo(() => {
    const unitSystem = hub.defaultUnit;
    const { knownLines, manualLines } = partitionGroceryListLines(request.items, unitSystem);
    const split = classifyTwoBasket(knownLines, mealKitPreview ? request.defaultKitProductId : undefined, unitSystem);
    return { split: mealKitPreview ? split : {
      ...split, recommendedVaDunuProducts: split.recommendedVaDunuProducts.filter(({ product }) => product.category !== 'Meal Kits'),
    }, manualLines };
  }, [request.items, request.defaultKitProductId, hub.defaultUnit]);

  // Override maps keyed by item id; defaults come straight from split (auto-unchecking pantry staples)
  const [{ excludedOverrides, packOverrides }, setOverrides] = useState<BasketOverrideState>({
    excludedOverrides: {},
    packOverrides: {},
  });
  const [copyResult, setCopyResult] = useState<{ text: string; manual: boolean; attempt: number } | null>(null);
  const [showList, setShowList] = useState(false);
  const listId = useId();
  const listField = useRef<HTMLTextAreaElement>(null);
  const manualAttempt = copyResult?.manual ? copyResult.attempt : 0;
  useLayoutEffect(() => {
    if (!manualAttempt) return;
    listField.current?.focus();
    listField.current?.select();
  }, [manualAttempt]);
  const [addedSpecialtyIds, setAddedSpecialtyIds] = useState<Record<string, boolean>>({});

  const activeSupermarketItems = useMemo(
    () => getActiveSupermarketItems(split.supermarketItems, excludedOverrides),
    [split.supermarketItems, excludedOverrides]
  );

  const estimatedActiveUsd = useMemo(
    () => estimateActiveSupermarketUsd(activeSupermarketItems, packOverrides),
    [activeSupermarketItems, packOverrides]
  );

  const toggleItem = (id: string, defaultSelected: boolean) => {
    setCopyResult(null);
    setOverrides((prev) => ({
      ...prev,
      excludedOverrides: toggleBasketItemExclusion(prev.excludedOverrides, id, defaultSelected),
    }));
  };

  const adjustPackCount = (id: string, fallback: number, delta: -1 | 1) => {
    setCopyResult(null);
    setOverrides((prev) => stepBasketPackOverrides(prev, id, fallback, delta));
  };

  // This public preview never creates a store cart or sends the list to a backend.
  const formattedPackLines = activeSupermarketItems.map((item) => {
    const count = Math.max(1, packOverrides[item.id] ?? item.packCount);
    return `- ${item.retailName}: ${formatRetailPackLabel(count, item.packUnit, item.packSizeLabel)} (Recipe needs ${item.recipeNeedLabel})`;
  });
  const formattedSpecialtyLines = split.specialtyItems.map((item) =>
    `- ${item.name}: ${item.recipeNeedLabel}`,
  );
  const formattedManualLines = manualLines.map((item) =>
    `- ${item.name}: ${item.displayAmount || 'Amount not provided'} (${item.sourceLabel}; confirm amount)`,
  );
  const hasShoppingLines = formattedPackLines.length + formattedSpecialtyLines.length + formattedManualLines.length > 0;
  const shoppingList = [
    request.title,
    ...(formattedPackLines.length ? ['Supermarket groceries', ...formattedPackLines] : []),
    ...(formattedSpecialtyLines.length ? ['Specialty groceries', ...formattedSpecialtyLines] : []),
    ...(formattedManualLines.length ? ['Check these amounts before shopping', ...formattedManualLines] : []),
  ].join('\n');
  const providerSearchUrl = activeSupermarketItems.length
    ? activeProvider.buildSearchUrl(activeSupermarketItems.map((item) => item.retailName))
    : null;
  const handleCopyList = async () => {
    if (!hasShoppingLines) return;
    try {
      await navigator.clipboard.writeText(shoppingList);
      setCopyResult({ text: shoppingList, manual: false, attempt: 0 });
    } catch {
      setShowList(true);
      setCopyResult(previous => ({ text: shoppingList, manual: true, attempt: (previous?.attempt ?? 0) + 1 }));
    }
  };

  const toCartItem = (prod: (typeof split.recommendedVaDunuProducts)[number]['product']): Omit<CartItem, 'id'> => ({
    productId: prod.id,
    name: prod.name,
    category: prod.category,
    variantLabel: prod.servingsOrSize,
    unitPriceUsd: prod.priceUsd,
    quantity: 1,
    image: prod.image,
  });

  const handleAddSpecialtyProduct = (productId: string) => {
    const match = split.recommendedVaDunuProducts.find((s) => s.product.id === productId);
    if (!match) return;
    onAddToCart(toCartItem(match.product));
    setAddedSpecialtyIds((prev) => ({ ...prev, [productId]: true }));
  };

  const handleAddAllSpecialty = () => {
    const unsaved = split.recommendedVaDunuProducts.filter(
      ({ product }) => !addedSpecialtyIds[product.id]
    );
    const targets = unsaved.length > 0 ? unsaved : split.recommendedVaDunuProducts;
    if (targets.length === 0) return;

    const batch = targets.map(({ product }) => toCartItem(product));
    if (onAddManyToCart) {
      onAddManyToCart(batch);
    } else {
      batch.forEach((item) => onAddToCart(item));
    }
    setAddedSpecialtyIds((prev) => {
      const next = { ...prev };
      for (const { product } of targets) {
        next[product.id] = true;
      }
      return next;
    });
  };

  const savedSpecialtyCount = split.recommendedVaDunuProducts.filter(
    ({ product }) => addedSpecialtyIds[product.id]
  ).length;

  return (
    <dialog
      ref={dialogRef}
      className="modal-backdrop va-dunu-shopping-dialog"
      aria-label="Grocery shopping list"
      onKeyDown={onKeyDown}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-shell" style={{ maxWidth: '1040px' }}>
        <div className="modal-head">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              <Truck size={designFoundations.icon.size.lg} className="text-accent" />
              <h2 className="subheading" style={{ fontSize: 'var(--text-title)' }}>
                Grocery shopping list: {request.title}
              </h2>
            </div>
            <div className="meta-line" style={{ marginTop: '0.25rem' }}>
              Suggested pack sizes for {hub.name} ({hub.currencyCode})
              {request.servings ? ` · ${request.servings} ${request.servings === 1 ? 'person' : 'people'}` : ''}
            </div>
          </div>

          <button type="button" className="icon-control" ref={closeButtonRef} onClick={onClose} aria-label="Close grocery shopping list">
            <X size={designFoundations.icon.size.md} />
          </button>
        </div>

        {/* Provider Switcher Bar for Active Region */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.85rem', marginBottom: '1.35rem', minWidth: 0 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.65rem', minWidth: 0, maxWidth: '100%' }}>
            <span className="meta-line" style={{ fontWeight: 600 }}>
              Look up groceries ({hub.name}):
            </span>
            <div className="segmented-control" role="group" aria-label="Grocery search websites">
              {providers.map((prov) => (
                <button
                  key={prov.id}
                  type="button"
                  aria-pressed={prov.id === activeProvider.id}
                  className={`segmented-option ${prov.id === activeProvider.id ? 'active' : ''}`}
                  onClick={() => {
                    setProviderId(prov.id);
                    setCopyResult(null);
                  }}
                >
                  {prov.name}
                </button>
              ))}
            </div>
          </div>

          <div className="meta-line">
            Stock, pack sizes and prices can vary by retailer.
          </div>
        </div>

        {/* Two-Basket Smart Split Grid */}
        <div className="two-basket-grid">
          {/* Groceries for the customer to buy independently. */}
          <section className="basket-column">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.75rem' }}>
              <div>
                <h3 className="subheading" style={{ fontSize: 'var(--text-body)' }}>
                  Supermarket shopping list
                </h3>
                <div className="meta-line" style={{ marginTop: '0.18rem' }}>
                  {activeSupermarketItems.length} of {split.supermarketItems.length} store items selected
                  {split.pantryStapleCount > 0
                    ? ` · ${split.pantryStapleCount} pantry ${split.pantryStapleCount === 1 ? 'staple' : 'staples'} unchecked by default`
                    : ''}
                </div>
              </div>
              <span className="product-price tabular">
                {activeSupermarketItems.length > 0 ? `~${formatHubPrice(estimatedActiveUsd, hub)}` : ''}
              </span>
            </div>

            {split.supermarketItems.length === 0 ? (
              <p className="meta-line" style={{ marginTop: '0.85rem' }}>
                No supermarket packs can be suggested for this list.
              </p>
            ) : (
              <ul className="retail-pack-list" aria-label="Suggested grocery packs">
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
                      className={`retail-pack-row${excluded ? ' is-excluded is-shopping-row-muted' : ''}`}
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
                              <span>
                                Recipe needs <span className="measure-inline-subtle">{item.recipeNeedLabel}</span>
                              </span>
                              {isStaple && (
                                <span className="retail-staple-pill">Pantry staple</span>
                              )}
                              {excluded && (
                                <span className="shopping-row-status-pill" aria-hidden="true">Excluded</span>
                              )}
                              {!isStaple && item.leftoverNote && (
                                <span className="retail-pack-note"> · {item.leftoverNote}</span>
                              )}
                            </span>
                          </span>
                        </label>
                      </div>

                      <div className="retail-pack-controls">
                        <QuantityStepper
                          className="retail-pack-stepper"
                          buttonClassName="retail-pack-step-btn"
                          valueClassName="retail-pack-badge tabular"
                          ariaLabel={`Adjust pack quantity for ${item.retailName}`}
                          value={count}
                          min={1}
                          max={Number.MAX_SAFE_INTEGER}
                          onChange={(nextCount) =>
                            adjustPackCount(item.id, item.packCount, nextCount > count ? 1 : -1)
                          }
                          decrementLabel={`Decrease ${item.retailName} packs`}
                          incrementLabel={`Increase ${item.retailName} packs`}
                          decrementIcon={<Minus size={designFoundations.icon.size.sm} />}
                          incrementIcon={<Plus size={designFoundations.icon.size.sm} />}
                          renderValue={() => liveSummary}
                          formatAnnouncement={(nextCount) =>
                            `${formatRetailPackLabel(nextCount, item.packUnit, item.packSizeLabel)} of ${item.retailName}`
                          }
                        />
                      </div>
                      <span className="retail-pack-price tabular">
                        ~{formatHubPrice(linePrice, hub)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}

            {manualLines.length > 0 && (
              <section aria-label="Ingredients to check" style={{ marginTop: '1rem' }}>
                <h4 className="subheading">Check these amounts before shopping</h4>
                <p className="meta-line">
                  These lines stay in your copyable list. No pack sizes, prices, or retailer searches are suggested for them.
                </p>
                <ul className="ingredient-list">
                  {manualLines.map((item, index) => (
                    <li key={index} className="ingredient-row">
                      <div>
                        <strong>{item.name}</strong>
                        <div className="meta-line"><span className="measure-inline-subtle">{item.displayAmount || 'Amount not provided'}</span> · {item.sourceLabel}</div>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {split.excludedTapItems.length > 0 && (
              <div className="retail-excluded-note">
                Not on the grocery list:{' '}
                <strong>{split.excludedTapItems.map((i) => i.retailName).join(', ')}</strong> (from your kitchen tap)
              </div>
            )}

            <div style={{ marginTop: '1rem', display: 'grid', gap: '0.55rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem' }}>
                <button type="button" className="btn-primary" disabled={!hasShoppingLines} onClick={() => void handleCopyList()}>
                  <Copy size={designFoundations.icon.size.md} aria-hidden="true" /> Copy grocery list
                </button>
                <button type="button" className="btn-secondary" disabled={!hasShoppingLines} aria-expanded={showList && hasShoppingLines} aria-controls={listId} onClick={() => setShowList((visible) => !visible)}>
                  {showList ? 'Hide text list' : 'Show text list'}
                </button>
                {providerSearchUrl && <a href={providerSearchUrl} target="_blank" rel="noopener noreferrer" className="btn-secondary">
                  Search on {activeProvider.name} <ExternalLink size={designFoundations.icon.size.sm} aria-hidden="true" />
                </a>}
              </div>
              <p className="meta-line" style={{ margin: 0 }}>{providerSearchUrl
                ? 'The search may show only some ingredients. Nothing is added to a cart or ordered.'
                : hasShoppingLines
                  ? 'No retailer search is available for these items. You can still copy the list.'
                  : 'Select items to build your list. Nothing will be ordered.'}</p>
              <p className="meta-line grocery-copy-status" role="status" style={{ margin: 0 }}>
                {hasShoppingLines && copyResult?.text === shoppingList ? copyResult.manual
                  ? 'Automatic copy isn’t available. Copy the selected list manually.'
                  : 'Grocery list copied.'
                  : ''}
              </p>
              <div id={listId} hidden={!showList || !hasShoppingLines}>
                <textarea ref={listField} aria-label="Grocery list text" readOnly value={shoppingList}
                  rows={Math.min(12, shoppingList.split('\n').length)} style={{ width: '100%', resize: 'vertical' }} />
              </div>
            </div>
          </section>

          {/* Va Dunu concepts are previews, not a second cart. */}
          <section className="basket-column basket-specialty">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: 'var(--accent-on-forest)', fontSize: 'var(--text-sm)', fontWeight: 600 }}>
                <Package size={designFoundations.icon.size.md} />
                Va Dunu product preview · Not available to order
              </div>
              <h3 className="subheading" style={{ fontSize: 'var(--text-body)', color: 'var(--text-on-forest)', marginTop: '0.25rem' }}>
                {mealKitPreview ? 'Specialty bases and kits' : 'Specialty bases'}
              </h3>
              <p style={{ margin: '0.35rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)', lineHeight: 1.5 }}>
                {split.specialtyItems.length > 0
                  ? `Listed ${split.specialtyItems.length} Ghanaian ${split.specialtyItems.length === 1 ? 'base' : 'bases & spices'} (${split.specialtyItems.map((s) => s.retailName).slice(0, 3).join(', ')}) separately from the supermarket list.`
                  : (mealKitPreview ? 'Explore ingredients and kits shown in the shop preview.' : 'Explore pantry bases shown in the shop preview.')}
              </p>
            </div>

            <div style={{ display: 'grid', gap: '0.8rem', marginTop: '1rem' }}>
              {split.recommendedVaDunuProducts.map(({ product }) => {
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
                    <div style={{ fontSize: 'var(--text-caption)', color: 'var(--text-on-forest-muted)', lineHeight: 1.45 }}>
                      Product concept. Availability and final details are not confirmed.
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.15rem' }}>
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{
                          padding: '0 0.8rem',
                          borderColor: 'var(--border-on-forest)',
                          color: added ? 'var(--fresh-on-forest)' : 'var(--text-on-forest)',
                        }}
                        onClick={() => handleAddSpecialtyProduct(product.id)}
                      >
                        {added ? <Check size={designFoundations.icon.size.sm} aria-hidden="true" /> : <ShoppingBag size={designFoundations.icon.size.sm} aria-hidden="true" />}
                        {added ? 'Saved to preview bag' : 'Save to preview bag'}
                        <SrOnlyContext context={product.name} separator=": " />
                      </button>
                      {isKit && onSelectKit && (
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{
                            padding: '0 0.8rem',
                            borderColor: 'var(--border-on-forest)',
                            color: 'var(--text-on-forest)',
                          }}
                          onClick={() => {
                            onClose();
                            onSelectKit(product.id);
                          }}
                        >
                          See what’s inside<SrOnlyContext context={product.name} separator=": " />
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
                <ShoppingBag size={designFoundations.icon.size.md} aria-hidden="true" />
                Save all {split.recommendedVaDunuProducts.length} specialty bases to preview bag
              </button>
            )}
          </section>
        </div>

        {savedSpecialtyCount > 0 && (
          <div className="grocery-saved-bar" role="status" aria-live="polite">
            <div className="grocery-saved-bar-message">
              <span className="grocery-saved-bar-icon" aria-hidden="true">
                <Check size={designFoundations.icon.size.sm} />
              </span>
              <span>
                {savedSpecialtyCount} specialty {savedSpecialtyCount === 1 ? 'base' : 'bases'} saved to Preview bag
              </span>
            </div>
            {onViewPreviewBag && (
              <button
                type="button"
                className="grocery-saved-bar-action"
                onClick={onViewPreviewBag}
              >
                View preview bag
              </button>
            )}
          </div>
        )}
      </div>
    </dialog>
  );
}
