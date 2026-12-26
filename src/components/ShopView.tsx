import { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { mealKitPreview } from '../utils/mealKitPreview';
import { designFoundations, filterMealKits, formatHubPrice, getKitTier, MEAL_KIT_FILTERS, MEAL_KITS, PRODUCT_BY_ID } from '@va-dunu/core';
import type { CartItem, GlobalHub, MealKitFilterId } from '@va-dunu/core';
import { ShopBundlePreview } from './ShopBundlePreview';
import { ShopPantryBases } from './ShopPantryBases';
import { DishImage } from './DishImage';
import { ToggleGroup } from './ToggleGroup';
import type { RouteShopTab } from '../utils/routes';
import './ShopEditorial.css';

export type StoreTab = RouteShopTab;

interface ShopViewProps {
  hub: GlobalHub;
  activeTab: StoreTab;
  onChangeTab: (tab: StoreTab) => void;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
  onSelectKit: (kitId: string) => void;
}

export function ShopView({
  hub,
  activeTab,
  onChangeTab,
  onAddToCart,
  onSelectKit,
}: ShopViewProps) {
  const [kitFilter, setKitFilter] = useState<MealKitFilterId>('all');
  const visibleKits = useMemo(() => filterMealKits(MEAL_KITS, kitFilter), [kitFilter]);

  return (
    <main id="main-content" tabIndex={-1} className="page-top-offset shop-opening-page">
      <div className="container" style={{ paddingBottom: '5rem' }}>
        {mealKitPreview && <nav className="tab-strip shop-edit-tabs" aria-label="Shop collections">
          {([
            ['kits', 'Meal kits'],
            ['bundle', 'Bundles'],
            ['pantry', 'Pantry bases'],
          ] as const).map(([tab, label]) => (
            <a key={tab} href={tab === 'kits' ? '#/shop' : `#/shop/${tab}`}
              className={`tab-item ${activeTab === tab ? 'active' : ''}`}
              aria-current={activeTab === tab ? 'page' : undefined}
              onClick={(event) => {
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                onChangeTab(tab);
              }}>
              {label}
            </a>
          ))}
        </nav>}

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
                  Explore the Party Jollof kit <ArrowRight size={designFoundations.icon.size.md} aria-hidden="true" />
                </a>
              </div>
              <figure>
                <DishImage
                  src={PRODUCT_BY_ID['KIT-JOLLOF'].image}
                  alt="A serving of Ghanaian Party Jollof rice"
                  variant="detail"
                  loading="eager"
                />
                <figcaption>Party Jollof · Serving inspiration</figcaption>
              </figure>
            </header>
            <div className="shop-edit-shelf-head">
              <h2>Meal kit collection</h2>
              <ToggleGroup<MealKitFilterId>
                className="shop-edit-filters"
                optionClassName="filter-chip"
                activeClassName=""
                ariaLabel="Filter meal kit previews"
                value={kitFilter}
                onChange={setKitFilter}
                options={MEAL_KIT_FILTERS}
              />
              <p role="status" className="meta-line">{visibleKits.length} {visibleKits.length === 1 ? 'kit' : 'kits'}</p>
            </div>
            <div className="shop-edit-shelf">
              {visibleKits.map((kit) => {
                const tier = getKitTier(kit, 'table');
                return (
                  <article key={kit.id} className="shop-edit-card">
                    <DishImage src={kit.image} alt="" variant="card" loading="lazy" />
                    <div>
                      <h3>{kit.name}</h3>
                      <p><span className="measure-inline-subtle">{tier.feedsLabel}</span>{kit.id !== 'KIT-JOLLOF' && kit.prepTimeLabel ? ` · Est. ${kit.prepTimeLabel}` : ''}</p>
                      <p className="shop-edit-card-price">Example <strong className="tabular">{formatHubPrice(tier.priceUsd, hub)}</strong></p>
                      <a href={`#/kit/${kit.id}`} onClick={(event) => {
                        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                        event.preventDefault();
                        onSelectKit(kit.id);
                      }}>See what’s inside<span className="sr-only"> {kit.name}</span> <ArrowRight size={designFoundations.icon.size.md} aria-hidden="true" /></a>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {mealKitPreview && <ShopBundlePreview active={activeTab === 'bundle'} hub={hub} onAddToCart={onAddToCart} onSelectKit={onSelectKit} />}
        {activeTab === 'pantry' && <ShopPantryBases hub={hub} onAddToCart={onAddToCart} />}
      </div>
    </main>
  );
}
