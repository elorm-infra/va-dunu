import { FirstScreenJump } from './FirstScreenJump';
import { useRef, useState } from 'react';
import {
  computeThreeBoxBundle,
  formatHubPrice,
  getKitTier,
  MEAL_KITS,
  PRODUCT_BY_ID,
} from '@va-dunu/core';
import type { CartItem, GlobalHub } from '@va-dunu/core';
import './ShopBundlePreview.css';

const boxSizes = [
  { id: 'table', name: 'Table', feeds: '4–6 per box', bagLabel: 'Table Boxes (4–6 ea)' },
  { id: 'gathering', name: 'Gathering', feeds: '8–10 per box', bagLabel: 'Gathering Boxes (8–10 ea)' },
] as const;
const heatLevels = ['Mild', 'House Medium', 'Accra Fire'] as const;
type BundleSize = typeof boxSizes[number];
type BundleHeat = typeof heatLevels[number];

interface ShopBundlePreviewProps {
  hub: GlobalHub;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
  onSelectKit: (kitId: string) => void;
  active?: boolean;
}

export function ShopBundlePreview({ hub, onAddToCart, onSelectKit, active = true }: ShopBundlePreviewProps) {
  const [selected, setSelected] = useState<string[]>([]);
  const [size, setSize] = useState<BundleSize>(boxSizes[0]);
  const [heat, setHeat] = useState<BundleHeat>('House Medium');
  const [saved, setSaved] = useState(false);
  const pickHeading = useRef<HTMLHeadingElement>(null);
  const summary = computeThreeBoxBundle(selected, size.id);

  if (!active) return null;

  function addBox(id: string) {
    if (summary.isComplete) return;
    setSelected((boxes) => boxes.length >= 3 ? boxes : [...boxes, id]);
    setSaved(false);
  }

  function removeBox(index: number) {
    setSelected((boxes) => boxes.filter((_, slot) => slot !== index));
    pickHeading.current?.focus();
    setSaved(false);
  }

  function savePreview() {
    if (!summary.isComplete || saved) return;
    const names = selected.map((id) => PRODUCT_BY_ID[id].name.replace(/(?: Box)? Kit$/, '')).join(' + ');
    onAddToCart({
      productId: `BUNDLE-3BOX-${size.id}-${selected.join('-')}`,
      name: '3-Box Ghana Feast Bundle Preview',
      category: 'Meal Kits',
      variantLabel: `${names} · ${size.bagLabel} · ${heat}`,
      unitPriceUsd: summary.retailTotalUsd,
      quantity: 1,
      image: PRODUCT_BY_ID[selected[0]].image,
    });
    setSaved(true);
  }

  return (
    <section className="bundle-edit" aria-labelledby="bundle-edit-title">
      <header className="bundle-edit-lead">
        <p className="bundle-edit-kicker">Va Dunu Shop · Preview</p>
        <h1 id="bundle-edit-title">Build a three-box feast.</h1>
        <p>Bring three Ghanaian dishes to one table. Mix and match or choose the same kit twice. Ordering isn’t open.</p>
          <FirstScreenJump target="bundle-edit-picks">Pick your kits</FirstScreenJump>
      </header>

      <div className="bundle-edit-layout">
        <section className="bundle-edit-review" aria-labelledby="bundle-edit-review">
          <h2 id="bundle-edit-review">Your bundle</h2>
          <p className="bundle-edit-progress" role="status">
            <span className="measure-inline-subtle">{summary.count} of 3</span> boxes selected{summary.isComplete ? ' · Ready to save' : ''}
          </p>

          <div className="bundle-edit-options">
            <label>Box size
              <select className="select-control" value={size.id} onChange={(event) => {
                const next = boxSizes.find((option) => option.id === event.target.value);
                if (next) setSize(next);
                setSaved(false);
              }}>
                {boxSizes.map((option) => <option key={option.id} value={option.id}>{option.name} · {option.feeds}</option>)}
              </select>
            </label>
            <label>Spice level
              <select className="select-control" value={heat} onChange={(event) => {
                setHeat(event.target.value as BundleHeat);
                setSaved(false);
              }}>
                {heatLevels.map((level) => <option key={level}>{level}</option>)}
              </select>
            </label>
          </div>

          <ol className="bundle-edit-slots">
            {[0, 1, 2].map((index) => {
              const kit = PRODUCT_BY_ID[selected[index]];
              return <li key={index}>
                <span className="bundle-edit-slot-number" aria-hidden="true">0{index + 1}</span>
                {kit ? <>
                  <span><strong>{kit.name}</strong><br /><small className="measure-inline-subtle">{getKitTier(kit, size.id).feedsLabel}</small></span>
                  <button type="button" className="bundle-edit-remove" aria-label={`Remove ${kit.name} from box ${index + 1}`} onClick={() => removeBox(index)}>Remove</button>
                </> : <span className="bundle-edit-empty">Box {index + 1} · No kit selected</span>}
              </li>;
            })}
          </ol>

          {summary.count > 0 ? <div className="bundle-edit-total">
            <span>{summary.isComplete ? 'Example total' : 'Example subtotal'}</span>
            <strong>{formatHubPrice(summary.retailTotalUsd, hub)}</strong>
            <small className="measure-inline-subtle">Feeds {summary.totalFeedsMin}–{summary.totalFeedsMax}</small>
          </div> : <p className="bundle-edit-empty">Add a kit to see an example subtotal and servings.</p>}
          {!summary.isComplete && <button type="button" className="bundle-edit-remove" onClick={() => pickHeading.current?.focus()}>
            Go to the box choices
          </button>}
          <button type="button" className="btn-primary bundle-edit-save" disabled={!summary.isComplete || saved} onClick={savePreview}>
            {saved ? 'Saved to preview bag' : 'Save bundle to preview bag'}
          </button>
        </section>
        <section className="bundle-edit-picker" aria-labelledby="bundle-edit-picks">
          <h2 id="bundle-edit-picks" ref={pickHeading} tabIndex={-1} className="first-screen-target">Choose your boxes</h2>
          <div className="bundle-edit-grid">
            {MEAL_KITS.map((kit) => {
              const tier = getKitTier(kit, size.id);
              const count = selected.filter((id) => id === kit.id).length;
              return (
                <article className="bundle-edit-card" key={kit.id}>
                  <div>
                    <h3>{kit.name}</h3>
                    <p><span className="measure-inline-subtle">{tier.feedsLabel}</span> · Example {formatHubPrice(tier.priceUsd, hub)}</p>
                    {count > 0 && <p className="bundle-edit-included">In your bundle: <span className="measure-inline-subtle">{count}</span></p>}
                  </div>
                  <div className="bundle-edit-card-actions">
                    <a href={`#/kit/${kit.id}`} onClick={(event) => {
                      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                      event.preventDefault();
                      onSelectKit(kit.id);
                    }}>See contents<span className="sr-only"> of {kit.name}</span></a>
                    <button type="button" className="btn-secondary" aria-disabled={summary.isComplete}
                      onClick={() => addBox(kit.id)}>
                      Add box<span className="sr-only"> of {kit.name}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

      </div>
    </section>
  );
}
