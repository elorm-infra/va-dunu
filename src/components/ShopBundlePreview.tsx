import { FirstScreenJump } from './FirstScreenJump';
import { Button } from './ui/Button';
import { EmptyState } from './EmptyState';
import { useRef, useState } from 'react';
import { useActionToast } from '../utils/useActionToast';
import { FormField } from './ui/FormField';
import { StatusNotice } from './ui/StatusNotice';
import {
  formatHubPrice,
  getKitTier,
  MEAL_KITS,
  PRODUCT_BY_ID,
  THREE_BOX_BUNDLE_BOX_SIZES,
  THREE_BOX_BUNDLE_FULL_NOTICE,
  THREE_BOX_BUNDLE_SPICE_LEVELS,
  addThreeBoxBundleKit,
  buildThreeBoxBundleCartItem,
  createThreeBoxBundleState,
  getThreeBoxBundleSummary,
  markThreeBoxBundleSaved,
  removeThreeBoxBundleKit,
  removeThreeBoxBundleSlot,
  setThreeBoxBundleSize,
  setThreeBoxBundleSpiceLevel,
  type CartItem,
  type GlobalHub,
  type ThreeBoxBundleSizeId,
  type ThreeBoxBundleSpiceLevel,
} from '@va-dunu/core';
import './ShopBundlePreview.css';

interface ShopBundlePreviewProps {
  hub: GlobalHub;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
  onOpenDrawerTab?: (tab: 'cart' | 'market') => void;
  onSelectKit: (kitId: string) => void;
  active?: boolean;
}

export function ShopBundlePreview({ hub, onAddToCart, onOpenDrawerTab, onSelectKit, active = true }: ShopBundlePreviewProps) {
  const [bundleState, setBundleState] = useState(createThreeBoxBundleState);
  const pickHeading = useRef<HTMLHeadingElement>(null);
  const addBoxButtons = useRef<Record<string, HTMLButtonElement | null>>({});
  const { showToast } = useActionToast();
  const summary = getThreeBoxBundleSummary(bundleState);

  if (!active) return null;

  function addBox(id: string) {
    setBundleState((prev) => addThreeBoxBundleKit(prev, id));
  }

  function removeBox(index: number) {
    setBundleState((prev) => removeThreeBoxBundleSlot(prev, index));
    pickHeading.current?.focus();
  }

  function removeKit(id: string) {
    const remaining = bundleState.kitIds.filter((kitId) => kitId === id).length - 1;
    setBundleState((prev) => removeThreeBoxBundleKit(prev, id));
    if (remaining <= 0) {
      const target = addBoxButtons.current[id] ?? pickHeading.current;
      target?.focus();
    }
  }

  function savePreview() {
    if (!summary.isComplete || bundleState.saved) return;
    const item = buildThreeBoxBundleCartItem(bundleState);
    if (!item) return;
    onAddToCart(item);
    setBundleState((prev) => markThreeBoxBundleSaved(prev));
    showToast({
      message: 'Bundle saved to preview bag.',
      action: onOpenDrawerTab
        ? { label: 'View preview bag', onClick: () => onOpenDrawerTab('cart') }
        : undefined,
    });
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
            <span className="measure-inline-subtle">{summary.count} of 3</span> boxes selected
            {bundleState.saved ? ' · Saved to preview bag' : summary.isComplete ? ' · Ready to save' : ''}
          </p>

          <div className="bundle-edit-options">
            <FormField id="bundle-box-size" label="Box size" density="compact">
              <select
                id="bundle-box-size"
                value={bundleState.sizeId}
                onChange={(event) => {
                  setBundleState((prev) => setThreeBoxBundleSize(prev, event.target.value as ThreeBoxBundleSizeId));
                }}
              >
                {THREE_BOX_BUNDLE_BOX_SIZES.map((option) => <option key={option.id} value={option.id}>{option.name} · {option.feeds}</option>)}
              </select>
            </FormField>
            <FormField id="bundle-spice-level" label="Spice level" density="compact">
              <select
                id="bundle-spice-level"
                value={bundleState.spiceLevel}
                onChange={(event) => {
                  setBundleState((prev) => setThreeBoxBundleSpiceLevel(prev, event.target.value as ThreeBoxBundleSpiceLevel));
                }}
              >
                {THREE_BOX_BUNDLE_SPICE_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
              </select>
            </FormField>
          </div>

          <ol className="bundle-edit-slots">
            {[0, 1, 2].map((index) => {
              const kit = PRODUCT_BY_ID[bundleState.kitIds[index]];
              return <li key={index}>
                <span className="bundle-edit-slot-number" aria-hidden="true">0{index + 1}</span>
                {kit ? <>
                  <span><strong>{kit.name}</strong><br /><small className="measure-inline-subtle">{getKitTier(kit, bundleState.sizeId).feedsLabel}</small></span>
                  <button type="button" className="bundle-edit-remove" aria-label={`Remove ${kit.name} from box ${index + 1}`} onClick={() => removeBox(index)}>Remove</button>
                </> : <EmptyState variant="inline" as="span">Box {index + 1} · No kit selected</EmptyState>}
              </li>;
            })}
          </ol>

          {summary.count > 0 ? <div className="bundle-edit-total">
            <span className="bundle-edit-total-label">{summary.isComplete ? 'Example total' : 'Example subtotal'}</span>
            <div className="bundle-edit-price-row">
              <strong>{formatHubPrice(summary.isComplete ? summary.bundlePriceUsd : summary.retailTotalUsd, hub)}</strong>
              {summary.isComplete && (
                <>
                  <s className="bundle-edit-retail">{formatHubPrice(summary.retailTotalUsd, hub)}</s>
                  <span className="bundle-edit-savings">
                    Save {summary.discountPct}% ({formatHubPrice(summary.savingsUsd, hub)})
                  </span>
                </>
              )}
            </div>
            <small className="measure-inline-subtle">
              Feeds {summary.totalFeedsMin}–{summary.totalFeedsMax}{summary.isComplete ? ' · Ordering isn’t open' : ''}
            </small>
          </div> : <EmptyState variant="inline" as="p">Add a kit to see an example subtotal and servings.</EmptyState>}
          {!summary.isComplete && <button type="button" className="bundle-edit-remove" onClick={() => pickHeading.current?.focus()}>
            Go to the box choices
          </button>}
          <button type="button" className="btn-primary bundle-edit-save" aria-disabled={!summary.isComplete || bundleState.saved} onClick={savePreview}>
            {bundleState.saved ? 'Saved to preview bag' : 'Save bundle to preview bag'}
          </button>
        </section>
        <section className="bundle-edit-picker" aria-labelledby="bundle-edit-picks">
          <h2 id="bundle-edit-picks" ref={pickHeading} tabIndex={-1} className="first-screen-target">Choose your boxes</h2>
          {summary.isComplete ? (
            <StatusNotice
              tone={bundleState.fullBundleFeedback ? 'warning' : 'neutral'}
              compact
              role="status"
              ariaLive="polite"
              ariaAtomic
              className={`bundle-edit-notice${bundleState.fullBundleFeedback ? ' bundle-edit-notice-active' : ''}`}
            >
              {THREE_BOX_BUNDLE_FULL_NOTICE}
              {bundleState.fullBundleAttemptCount > 0 && (
                <span className="sr-only">
                  {' '}Use Remove in Your bundle or Remove 1 on a selected kit to free a slot.
                  {bundleState.fullBundleAttemptCount > 1 ? ` (${bundleState.fullBundleAttemptCount})` : ''}
                </span>
              )}
            </StatusNotice>
          ) : (
            <div className="sr-only" role="status" aria-live="polite" aria-atomic="true" />
          )}
          <div className="bundle-edit-grid">
            {MEAL_KITS.map((kit) => {
              const tier = getKitTier(kit, bundleState.sizeId);
              const count = bundleState.kitIds.filter((id) => id === kit.id).length;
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
                    <div className="bundle-edit-card-buttons">
                      {count > 0 && (
                        <Button
                          variant="dangerOutline"
                          size="sm"
                          aria-label={`Remove 1 ${kit.name} from bundle`}
                          onClick={() => removeKit(kit.id)}
                        >
                          Remove 1
                        </Button>
                      )}
                      <button
                        type="button"
                        ref={(element) => { addBoxButtons.current[kit.id] = element; }}
                        className="btn-secondary"
                        aria-disabled={summary.isComplete}
                        onClick={() => addBox(kit.id)}
                      >
                        Add box<span className="sr-only"> of {kit.name}</span>
                      </button>
                    </div>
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
