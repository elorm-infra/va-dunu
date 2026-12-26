import { FirstScreenJump } from './FirstScreenJump';
import { DishImage } from './DishImage';
import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import {
  SHOPPING_GLOSSARY,
  computeFreshEstimateUsd,
  computePerPlateUsd,
  designFoundations,
  formatHubExactPrice,
  formatHubPrice,
  getKitTier,
  getScaledKitComponents,
  PRODUCT_BY_ID,
} from '@va-dunu/core';
import { RECIPE_SUMMARY_BY_ID } from '../data/recipeSummaries';
import { kitFreshGroceryLine, toFreshListItem } from '@va-dunu/core';
import type {
  CartItem,
  GlobalHub,
  KitBoxSizeId,
  ShoppingItem,
} from '@va-dunu/core';
import type { GroceryOrderRequest } from './GroceryOrderModal';
import { useStatusAnnouncer } from '../utils/useStatusAnnouncer';
import { ChoiceField } from './ui/ChoiceField';
import { FormField } from './ui/FormField';
import './ShopEditorial.css';

interface KitDetailViewProps {
  kitId: string;
  hub: GlobalHub;
  onBack: () => void;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
  onAddItemsToMarket: (items: Omit<ShoppingItem, 'id' | 'checked'>[]) => void;
  onOrderGroceries: (req: GroceryOrderRequest) => void;
  onLaunchMeal: (recipeId: string, guests: number, mode: 'scratch' | 'kit') => void;
  onOpenBundle?: () => void;
}

export function KitDetailView({
  kitId,
  hub,
  onBack,
  onAddToCart,
  onAddItemsToMarket,
  onOrderGroceries,
  onLaunchMeal,
  onOpenBundle,
}: KitDetailViewProps) {
  const product = PRODUCT_BY_ID[kitId];
  const details = product?.kitDetails;
  const isJollof = product?.id === 'KIT-JOLLOF';
  const [sizeId, setSizeId] = useState<KitBoxSizeId>('table');
  const [heatPref, setHeatPref] = useState<'Mild' | 'House Medium' | 'Accra Fire'>('House Medium');
  const [addedToBag, setAddedToBag] = useState(false);
  const [freshAdded, setFreshAdded] = useState(false);
  const { announce } = useStatusAnnouncer();

  const tier = useMemo(() => (product ? getKitTier(product, sizeId) : null), [product, sizeId]);
  const scaledComponents = useMemo(
    () => (product ? getScaledKitComponents(product, sizeId) : []),
    [product, sizeId]
  );
  const freshEstimateUsd = useMemo(
    () => (product ? computeFreshEstimateUsd(product, sizeId) : 0),
    [product, sizeId]
  );

  if (!product || !tier) return null;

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
    announce(`Added ${tier.label} to preview bag.`);
    window.setTimeout(() => setAddedToBag(false), 2000);
  };

  const freshGroceryLines = () => (details?.freshAdditions ?? []).map((item, index) => ({
    ...kitFreshGroceryLine(item, tier.componentMultiplier, hub.defaultUnit, `${product.name} (${tier.label})`),
    sourceRowKey: `kit:${product.id}:${tier.id}:${index}`,
  }));

  const handleSendFreshToList = () => {
    if (!details) return;
    onAddItemsToMarket(freshGroceryLines().map(toFreshListItem));
    setFreshAdded(true);
    announce(SHOPPING_GLOSSARY.freshList.savedAnnouncement);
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
      items: freshGroceryLines(),
    });
  };

  return (
    <main id="main-content" tabIndex={-1} className="page-top-offset kit-edit">
      <div className="container">
        <button type="button" className="btn-secondary kit-edit-back" onClick={onBack}>
          <ArrowLeft size={designFoundations.icon.size.md} aria-hidden="true" /> Back to Meal Kits
        </button>
        <header className="kit-edit-hero">
          <div>
            <p className="shop-edit-eyebrow">Meal kit preview · Not available to buy</p>
            <h1>{product.name}</h1>
            <p><span className="measure-inline-subtle-on-forest">{tier.feedsLabel}</span>{!isJollof && ` · Est. ${product.prepTimeLabel}`}</p>
            <p>{isJollof
              ? 'A proposed kit for separate-grain Ghanaian jollof, built around a slow-reduced tomato base.'
              : product.tagline}</p>
            <FirstScreenJump target="kit-options-heading">Choose box size</FirstScreenJump>
            {details?.allergensLabel && (
              <p className="kit-edit-hero-allergens">
                <strong>Allergens: {details.allergensLabel}</strong>
              </p>
            )}
          </div>
          <figure>
            <DishImage src={product.image} alt="" variant="detail" loading="eager" />
            <figcaption>Serving inspiration · Not a picture of box contents</figcaption>
          </figure>
        </header>

        <div className="kit-edit-layout">
          <section className="kit-edit-options" aria-labelledby="kit-options-heading">
            <h2 id="kit-options-heading" tabIndex={-1} className="first-screen-target">Configure a preview</h2>
            {details && (
              <fieldset>
                <legend>Box size</legend>
                <div className="kit-edit-sizes">
                  {details.tiers.map((option) => (
                    <ChoiceField
                      key={option.id}
                      type="radio"
                      name="box-size"
                      variant="row"
                      checked={option.id === sizeId}
                      onChange={() => { setSizeId(option.id); setAddedToBag(false); setFreshAdded(false); }}
                      label={
                        <>
                          <strong>{option.label}</strong>{' '}
                          <small className="measure-inline-subtle">{option.feedsLabel}</small>
                        </>
                      }
                    />
                  ))}
                </div>
              </fieldset>
            )}
            <FormField
              id="kit-spice-level"
              label="Spice level"
              className="kit-edit-heat"
              helper={
                details
                  ? isJollof
                    ? 'Compare heat options for the proposed separate Black Shito finish.'
                    : details.heatControlNote
                  : undefined
              }
            >
              <select
                id="kit-spice-level"
                value={heatPref}
                onChange={(event) => { setHeatPref(event.target.value as typeof heatPref); setAddedToBag(false); }}
              >
                <option value="Mild">Mild</option>
                <option value="House Medium">House Medium</option>
                <option value="Accra Fire">Accra Fire</option>
              </select>
            </FormField>
            <p className="kit-edit-price" aria-live="polite">
              <span>Example price</span>
              <strong>{formatHubPrice(unitPriceUsd, hub)}</strong>
              <span>About {formatHubExactPrice(perPlateUsd, hub)} per serving</span>
            </p>
            <button type="button" className="btn-secondary" onClick={handleAddBoxToBag}>
              {addedToBag ? `Added ${tier.label} to preview bag` : SHOPPING_GLOSSARY.previewBag.saveItemAction(tier.label)}
            </button>
            {primaryRecipeId && <button type="button" className="btn-primary" onClick={() => onLaunchMeal(primaryRecipeId, tier.feedsMax, RECIPE_SUMMARY_BY_ID[primaryRecipeId]?.hasKitMode ? 'kit' : 'scratch')}>
              Preview step-by-step recipe <ArrowRight size={designFoundations.icon.size.md} aria-hidden="true" />
            </button>}
            {onOpenBundle && <button type="button" className="kit-edit-text-action" onClick={onOpenBundle}>Preview a 3-box bundle</button>}
          </section>

          <div className="kit-edit-contents">
            <section aria-labelledby="kit-contents-heading">
              <h2 id="kit-contents-heading">What’s inside</h2>
              <p className="meta-line">{tier.label} · {scaledComponents.length} items · <span className="measure-inline-subtle">{totalBoxWeight}</span></p>
              <ul>
                {scaledComponents.map(({ item, count, displayQtyLabel, isBonus }) => (
                  <li key={item.id}>
                    <div><strong>{item.name}</strong><span>{isBonus ? 'Box bonus · ' : ''}{item.role}</span></div>
                    <div className={`kit-edit-quantity tabular${sizeId !== 'table' ? ' is-scaled' : ''}`}>
                      <strong>{displayQtyLabel}</strong>
                      <span>{hub.defaultUnit === 'metric' ? item.netWeightMetric : item.netWeightUs}{count > 1 && !item.netWeightUs.includes('total') && item.netWeightUs !== 'Included' ? ' each' : ''}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
            {details && (
              <section aria-labelledby="kit-fresh-heading">
                <h2 id="kit-fresh-heading">Add fresh</h2>
                <p className="meta-line" aria-live="polite">
                  Fresh additions est. <span className="measure-inline-subtle tabular">{formatHubPrice(freshEstimateUsd, hub)}</span> · These ingredients aren’t in the proposed kit.
                </p>
                <ul>
                  {freshGroceryLines().map((line, index) => {
                    const fresh = details.freshAdditions[index];
                    return (
                      <li key={fresh.name}>
                        <div><strong>{fresh.name}{fresh.optional ? ' (optional)' : ''}</strong>{fresh.plantBasedSwap && <span>Plant-based swap: {fresh.plantBasedSwap}</span>}</div>
                        <div className={`kit-edit-quantity tabular${sizeId !== 'table' ? ' is-scaled' : ''}`}><strong>{line.displayAmount}</strong></div>
                      </li>
                    );
                  })}
                </ul>
                <div className="kit-edit-list-actions">
                  <button type="button" className="btn-secondary" onClick={handleSendFreshToList}>
                    {freshAdded ? SHOPPING_GLOSSARY.freshList.savedAction : SHOPPING_GLOSSARY.freshList.addAction}
                  </button>
                  <button type="button" className="btn-secondary" onClick={handleOrderFreshGroceries}>
                    {SHOPPING_GLOSSARY.storePackEstimator.planAction}
                  </button>
                </div>
              </section>
            )}
            <aside className="kit-edit-allergens">
              <h2>Ingredients and allergies</h2>
              {details?.allergensLabel && <p><strong>Allergens:</strong> {details.allergensLabel}</p>}
              <p>This is a concept ingredient list, not a verified product label. Check the actual labels of every ingredient you use for allergens, cross-contact warnings, and storage instructions.</p>
              {details?.storageBadge && <p><strong>Storage:</strong> {details.storageBadge}</p>}
              {isJollof && <a href="#/recipe/VD-009/tomato-base">See where the base goes in scratch Jollof</a>}
            </aside>
          </div>
        </div>
      </div>
    </main>
  );
}
