import { designFoundations } from '@va-dunu/core';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { KeyboardEvent, RefObject } from 'react';
import { Copy, Minus, Plus, Trash2, Truck, X } from 'lucide-react';
import {
  calculateBagSubtotalUsd,
  createFreshListUndoController,
  formatFreshListText,
  formatHubPrice,
  freshListToGroceryLines,
  groupFreshListBySection,
  type CartItem,
  type GlobalHub,
  type ShoppingItem,
  type WebKitchenTimer,
} from '@va-dunu/core';
import type { GroceryOrderRequest } from './GroceryOrderModal';
import { KitchenTimerDock } from './KitchenTimerDock';
import { QuantityStepper } from './QuantityStepper';
import { useStatusAnnouncer } from '../utils/useStatusAnnouncer';
import { ModalDialog } from './ModalDialog';
import { ChoiceField } from './ui/ChoiceField';
import { FormField } from './ui/FormField';
import { StatusNotice } from './ui/StatusNotice';
import { StorageWarningBanner } from './StorageWarningBanner';
import { Button } from './ui/Button';
import './ShoppingDialogs.css';
import { mealKitPreview } from '../utils/mealKitPreview';

interface KitchenDockProps {
  hub: GlobalHub;
  timers: WebKitchenTimer[];
  onToggleTimer: (id: string) => void;
  onResetTimer: (id: string) => void;
  onRemoveTimer: (id: string) => void;
  drawerOpen: boolean;
  activeDrawerTab: 'cart' | 'market';
  onChangeDrawerTab: (tab: 'cart' | 'market') => void;
  onCloseDrawer: () => void;
  cartItems: CartItem[];
  onUpdateCartQty: (id: string, delta: number) => void;
  onRemoveCartItem: (id: string) => void;
  marketItems: ShoppingItem[];
  onToggleMarketItem: (id: string) => void;
  onRemoveMarketItem: (id: string) => void;
  onClearCheckedMarket: () => void;
  onClearAllMarket: () => void;
  onRestoreMarketItems: (items: ShoppingItem[]) => void;
  onFinalizeClearMarket: () => void;
  onOrderGroceries: (req: GroceryOrderRequest) => void;
  onBrowseShop?: () => void;
  onBrowseRecipes?: () => void;
  storageWarning?: string | null;
  onDismissStorageWarning?: () => void;
}

interface KitchenDockDrawerProps {
  hub: GlobalHub;
  activeDrawerTab: 'cart' | 'market';
  onChangeDrawerTab: (tab: 'cart' | 'market') => void;
  onCloseDrawer: () => void;
  cartItems: CartItem[];
  onUpdateCartQty: (id: string, delta: number) => void;
  onRemoveCartItem: (id: string) => void;
  marketItems: ShoppingItem[];
  onToggleMarketItem: (id: string) => void;
  onRemoveMarketItem: (id: string) => void;
  onClearCheckedMarket: () => void;
  onClearAllMarket: () => void;
  onRestoreMarketItems: (items: ShoppingItem[]) => void;
  onFinalizeClearMarket: () => void;
  onOrderGroceries: (req: GroceryOrderRequest) => void;
  onBrowseShop?: () => void;
  onBrowseRecipes?: () => void;
  storageWarning?: string | null;
  onDismissStorageWarning?: () => void;
  dialogRef: RefObject<HTMLDialogElement | null>;
  closeButtonRef: RefObject<HTMLButtonElement | null>;
}

export function KitchenDock({
  hub,
  timers,
  onToggleTimer,
  onResetTimer,
  onRemoveTimer,
  drawerOpen,
  activeDrawerTab,
  onChangeDrawerTab,
  onCloseDrawer,
  cartItems,
  onUpdateCartQty,
  onRemoveCartItem,
  marketItems,
  onToggleMarketItem,
  onRemoveMarketItem,
  onClearCheckedMarket,
  onClearAllMarket,
  onRestoreMarketItems,
  onFinalizeClearMarket,
  onOrderGroceries,
  onBrowseShop,
  onBrowseRecipes,
  storageWarning,
  onDismissStorageWarning,
}: KitchenDockProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <KitchenTimerDock
        timers={timers}
        onToggleTimer={onToggleTimer}
        onResetTimer={onResetTimer}
        onRemoveTimer={onRemoveTimer}
      />

      {drawerOpen && (
        <ModalDialog
          open
          onClose={onCloseDrawer}
          dialogRef={dialogRef}
          className="drawer-backdrop va-dunu-shopping-dialog"
          backdrop="transparent"
          aria-label="Preview bag and fresh grocery list"
          initialFocusRef={closeButtonRef}
        >
          <KitchenDockDrawer
            hub={hub}
            activeDrawerTab={activeDrawerTab}
            onChangeDrawerTab={onChangeDrawerTab}
            onCloseDrawer={onCloseDrawer}
            cartItems={cartItems}
            onUpdateCartQty={onUpdateCartQty}
            onRemoveCartItem={onRemoveCartItem}
            marketItems={marketItems}
            onToggleMarketItem={onToggleMarketItem}
            onRemoveMarketItem={onRemoveMarketItem}
            onClearCheckedMarket={onClearCheckedMarket}
            onClearAllMarket={onClearAllMarket}
            onRestoreMarketItems={onRestoreMarketItems}
            onFinalizeClearMarket={onFinalizeClearMarket}
            onOrderGroceries={onOrderGroceries}
            onBrowseShop={onBrowseShop}
            onBrowseRecipes={onBrowseRecipes}
            storageWarning={storageWarning}
            onDismissStorageWarning={onDismissStorageWarning}
            dialogRef={dialogRef}
            closeButtonRef={closeButtonRef}
          />
        </ModalDialog>
      )}
    </>
  );
}

function KitchenDockDrawer({
  hub,
  activeDrawerTab,
  onChangeDrawerTab,
  onCloseDrawer,
  cartItems,
  onUpdateCartQty,
  onRemoveCartItem,
  marketItems,
  onToggleMarketItem,
  onRemoveMarketItem,
  onClearCheckedMarket,
  onClearAllMarket,
  onRestoreMarketItems,
  onFinalizeClearMarket,
  onOrderGroceries,
  onBrowseShop,
  onBrowseRecipes,
  storageWarning,
  onDismissStorageWarning,
  dialogRef,
  closeButtonRef,
}: KitchenDockDrawerProps) {
  const { announce } = useStatusAnnouncer();
  const panelPrefix = useId();
  const cartTabId = `${panelPrefix}-cart-tab`;
  const listTabId = `${panelPrefix}-list-tab`;
  const cartPanelId = `${panelPrefix}-cart-panel`;
  const listPanelId = `${panelPrefix}-list-panel`;
  const tab = activeDrawerTab;
  const setTab = onChangeDrawerTab;
  const onDrawerTabKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 'cart'
      : event.key === 'End' ? 'market'
      : tab === 'cart' ? 'market' : 'cart';
    setTab(next);
    document.getElementById(next === 'cart' ? cartTabId : listTabId)?.focus();
  };
  const [copyResult, setCopyResult] = useState<{ text: string; fallback: boolean; attempt: number } | null>(null);
  const copyField = useRef<HTMLTextAreaElement>(null);
  const undoController = useMemo(() => createFreshListUndoController({ windowMs: null }), []);
  const { clearedSnapshot } = useSyncExternalStore(undoController.subscribe, undoController.getSnapshot);
  const undoButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    undoController.setCallbacks({
      onClear: onClearAllMarket,
      onRestore: onRestoreMarketItems,
      onFinalize: onFinalizeClearMarket,
      onAnnounce: announce,
    });
  }, [undoController, onClearAllMarket, onRestoreMarketItems, onFinalizeClearMarket, announce]);

  // If an action removes the control holding focus (for example, Clear all or
  // dismissing the undo bar), keep the next keyboard step inside the drawer.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (dialog?.open && !dialog.contains(document.activeElement)) {
      closeButtonRef.current?.focus({ preventScroll: true });
    }
  }, [cartItems, marketItems, activeDrawerTab, clearedSnapshot, dialogRef, closeButtonRef]);

  useEffect(() => {
    if (marketItems.length > 0) {
      undoController.finalize();
    }
  }, [marketItems.length, undoController]);

  useEffect(() => () => undoController.dispose(), [undoController]);

  useLayoutEffect(() => {
    if (clearedSnapshot) {
      undoButtonRef.current?.focus({ preventScroll: true });
    }
  }, [clearedSnapshot]);

  const handleClearAllMarket = () => {
    undoController.clear(marketItems);
  };

  const handleUndoClearMarket = () => {
    undoController.undo();
  };

  const subtotalUsd = calculateBagSubtotalUsd(cartItems);
  const remaining = marketItems.filter(item => !item.checked);
  const hasChecked = remaining.length < marketItems.length;
  const sectionGroups = groupFreshListBySection(marketItems);
  const listText = formatFreshListText(marketItems, hub.name);
  const visibleCopy = remaining.length && copyResult?.text === listText ? copyResult : null;
  const fallbackAttempt = copyResult?.fallback ? copyResult.attempt : 0;
  useLayoutEffect(() => {
    if (!fallbackAttempt) return;
    copyField.current?.focus();
    copyField.current?.select();
  }, [fallbackAttempt]);
  const handleCopyMarket = async () => {
    if (!remaining.length) return;
    try {
      await navigator.clipboard.writeText(listText);
      setCopyResult({ text: listText, fallback: false, attempt: 0 });
      announce('Remaining ingredients copied.');
    } catch {
      setCopyResult(previous => ({ text: listText, fallback: true, attempt: (previous?.attempt ?? 0) + 1 }));
      announce('Automatic copy isn’t available. Copy the selected list manually.', { politeness: 'assertive' });
    }
  };

  return (
          <div className="drawer-panel">
            <div className="drawer-head">
              <div className="segmented-control" role="tablist" aria-label="Shopping lists" onKeyDown={onDrawerTabKeys}>
                <button
                  type="button"
                  role="tab"
                  id={cartTabId}
                  aria-controls={cartPanelId}
                  tabIndex={tab === 'cart' ? 0 : -1}
                  aria-selected={tab === 'cart'}
                  className={`segmented-option ${tab === 'cart' ? 'active' : ''}`}
                  onClick={() => setTab('cart')}
                >
                  Preview bag ({cartItems.reduce((s, i) => s + i.quantity, 0)})
                </button>
                <button
                  type="button"
                  role="tab"
                  id={listTabId}
                  aria-controls={listPanelId}
                  tabIndex={tab === 'market' ? 0 : -1}
                  aria-selected={tab === 'market'}
                  className={`segmented-option ${tab === 'market' ? 'active' : ''}`}
                  onClick={() => setTab('market')}
                >
                  Fresh list ({marketItems.filter((i) => !i.checked).length})
                </button>
              </div>
              <button
                type="button"
                className="icon-control"
                ref={closeButtonRef}
                onClick={onCloseDrawer}
                aria-label="Close drawer"
              >
                <X size={designFoundations.icon.size.lg} />
              </button>
            </div>
            {storageWarning && onDismissStorageWarning && (
              <StorageWarningBanner
                message={storageWarning}
                onDismiss={onDismissStorageWarning}
                inline
              />
            )}

            <div id={cartPanelId} className="va-dunu-fresh-panel" role="tabpanel" aria-labelledby={cartTabId} hidden={tab !== 'cart'}>
                <div className="drawer-scroll">
                  <div className="shopping-panel-intro">
                    <h2 className="subheading">Saved Va Dunu previews</h2>
                    <p>Saved on this device. This isn’t an order, and checkout isn’t open.</p>
                  </div>

                  {cartItems.length === 0 ? (
                    <div className="drawer-empty-state">
                      <p className="prose-muted">
                        Nothing saved yet. {mealKitPreview ? 'Browse Shop to save meal kits, bundles, or pantry bases.' : 'Browse Shop to save pantry bases.'}
                      </p>
                      {onBrowseShop && (
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => {
                            onCloseDrawer();
                            onBrowseShop();
                          }}
                        >
                          Browse Shop
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      <ul className="ingredient-list" style={{ marginTop: 0 }}>
                        {cartItems.map((item) => {
                          const name = item.name.replace(/\s*\(-\d+%\)$/, '');
                          const variant = item.variantLabel;
                          const label = variant ? `${name}, ${variant}` : name;
                          return <li key={item.id} className="ingredient-row" style={{ gap: '0.5rem' }}>
                            <div className="ingredient-main">
                              <div>
                                <div className="subheading">{name}</div>
                                <div className="meta-line">
                                  {variant || item.category}
                                </div>
                                <div className="preview-bag-item-price measure-inline tabular">
                                  {formatHubPrice(item.unitPriceUsd * item.quantity, hub)}
                                </div>
                              </div>
                            </div>
                            <div className="preview-bag-item-actions">
                              <QuantityStepper
                                className="segmented-control"
                                buttonClassName="segmented-option"
                                buttonStyle={{ padding: 'var(--space-xs) var(--space-sm)' }}
                                valueClassName="measure-inline tabular"
                                valueStyle={{ padding: 'var(--space-xs) var(--space-sm)' }}
                                ariaLabel={`Quantity of ${label}`}
                                value={item.quantity}
                                min={1}
                                onChange={(nextQty) => onUpdateCartQty(item.id, nextQty - item.quantity)}
                                decrementLabel={`Decrease quantity of ${label}`}
                                incrementLabel={`Increase quantity of ${label}`}
                                decrementIcon={<Minus size={designFoundations.icon.size.sm} />}
                                incrementIcon={<Plus size={designFoundations.icon.size.sm} />}
                                formatAnnouncement={(nextQty) => `${nextQty} of ${label}`}
                              />
                              <button
                                type="button"
                                onClick={() => onRemoveCartItem(item.id)}
                                aria-label={`Remove ${label}`}
                                style={{ border: 0, background: 'transparent', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}
                              >
                                Remove
                              </button>
                            </div>
                          </li>;
                        })}
                      </ul>

                      <div className="preview-bag-subtotal-card">
                        <div className="preview-bag-subtotal-row">
                          <span className="meta-line">Item estimate ({hub.currencyCode})</span>
                          <strong className="preview-bag-subtotal-amount tabular">
                            {formatHubPrice(subtotalUsd, hub)}
                          </strong>
                        </div>
                        <p className="meta-line preview-bag-subtotal-note">
                          Bag preview only. Items are saved on this device. Checkout is not available.
                        </p>
                      </div>
                    </>
                  )}
                </div>

            </div>
            <div id={listPanelId} className="va-dunu-fresh-panel" role="tabpanel" aria-labelledby={listTabId} hidden={tab !== 'market'}>
                {(marketItems.length > 0 || clearedSnapshot !== null) && (
                  <div className="fresh-list-toolbar">
                    <div className="fresh-list-toolbar-actions">
                      <button type="button" className="btn-secondary" disabled={!remaining.length} onClick={() => void handleCopyMarket()}>
                        <Copy size={designFoundations.icon.size.sm} aria-hidden="true" /> Copy list
                      </button>
                      <button type="button" className="btn-secondary" disabled={!hasChecked} onClick={onClearCheckedMarket}>
                        Clear checked
                      </button>
                    </div>
                    <Button
                      variant="dangerOutline"
                      size="sm"
                      className="fresh-list-clear-btn"
                      disabled={marketItems.length === 0}
                      onClick={handleClearAllMarket}
                    >
                      <Trash2 size={designFoundations.icon.size.sm} aria-hidden="true" />
                      Clear all
                    </Button>
                  </div>
                )}

                <div className="drawer-scroll">
                  <div className="shopping-panel-intro">
                    <h2 className="subheading">Groceries to buy elsewhere</h2>
                    <p>Check off what you have, or copy what’s left. Nothing is sent to a retailer.</p>
                  </div>
                  {visibleCopy && <p className="meta-line">{visibleCopy.fallback
                    ? 'Automatic copy isn’t available. Copy the selected list manually.'
                    : 'Remaining ingredients copied.'}</p>}
                  {visibleCopy?.fallback && (
                    <FormField label="Fresh list text" hideLabel>
                      <textarea ref={copyField} aria-label="Fresh list text" readOnly value={listText} rows={5} style={{ width: '100%' }} />
                    </FormField>
                  )}
                  {marketItems.length > 0 && !remaining.length && <p className="meta-line">Everything is checked off.</p>}
                  {marketItems.length === 0 ? (
                    <div className="drawer-empty-state">
                      <p className="prose-muted">
                        No ingredients yet. Open any recipe to add its ingredients to your Fresh list.
                      </p>
                      {onBrowseRecipes && (
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => {
                            onCloseDrawer();
                            onBrowseRecipes();
                          }}
                        >
                          Browse Recipes
                        </button>
                      )}
                    </div>
                  ) : (
                    sectionGroups.map(({ section, items }) => (
                        <div key={section} style={{ marginBottom: '1.6rem' }}>
                          <h3
                            className="subheading"
                            style={{
                              paddingBottom: '0.45rem',
                              borderBottom: '1px solid var(--border-strong)',
                              color: 'var(--accent)',
                            }}
                          >
                            {section}
                          </h3>
                          <ul className="ingredient-list" style={{ marginTop: '0.2rem' }}>
                            {items.map((item) => (
                              <li
                                key={item.id}
                                className={`ingredient-row${item.checked ? ' is-shopping-row-muted' : ''}`}
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'flex-start',
                                  justifyContent: 'space-between',
                                  gap: '0.75rem',
                                }}
                              >
                                <ChoiceField
                                  variant="inline"
                                  className="fresh-list-item-check"
                                  checked={item.checked}
                                  onChange={() => onToggleMarketItem(item.id)}
                                  label={
                                    <div className="fresh-list-item-body">
                                      <div className="shopping-row-title" style={{ fontSize: 'var(--text-sm)' }}>
                                        <strong className="measure-inline tabular">{item.amountLabel}</strong> {item.name}
                                      </div>
                                      <div className="fresh-list-item-meta">
                                        <span className="meta-line">{item.sourceLabel}</span>
                                        {item.checked && (
                                          <span className="shopping-row-status-pill" aria-hidden="true">Checked</span>
                                        )}
                                      </div>
                                    </div>
                                  }
                                />
                                <button
                                  type="button"
                                  onClick={() => onRemoveMarketItem(item.id)}
                                  aria-label={`Remove ${item.name}`}
                                  style={{ border: 0, background: 'transparent', color: 'var(--text-muted)' }}
                                >
                                  <X size={designFoundations.icon.size.sm} />
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                    ))
                  )}
                </div>

                {remaining.length > 0 && (
                  <div className="drawer-footer">
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ width: '100%' }}
                      onClick={() => {
                        const groceryLines = freshListToGroceryLines(marketItems);
                        onCloseDrawer();
                        onOrderGroceries({
                          mode: 'shopping_list',
                          title: `Va Dunu Fresh List (${groceryLines.length} items)`,
                          items: groceryLines,
                        });
                      }}
                    >
                      <Truck size={designFoundations.icon.size.md} />
                      Build grocery list
                    </button>
                  </div>
                )}

                {clearedSnapshot && (
                  <div className="fresh-list-undo-footer">
                    <StatusNotice
                      tone="neutral"
                      compact
                      role="none"
                      className="fresh-list-undo-bar"
                      action={
                        <div className="fresh-list-undo-actions">
                          <button
                            ref={undoButtonRef}
                            type="button"
                            className="fresh-list-undo-btn"
                            onClick={handleUndoClearMarket}
                          >
                            Undo
                          </button>
                          <button
                            type="button"
                            className="fresh-list-undo-dismiss"
                            onClick={() => undoController.finalize()}
                            aria-label="Dismiss notification"
                          >
                            <X size={designFoundations.icon.size.md} aria-hidden="true" />
                          </button>
                        </div>
                      }
                    >
                      Cleared {clearedSnapshot.length} {clearedSnapshot.length === 1 ? 'ingredient' : 'ingredients'} from Fresh list
                    </StatusNotice>
                  </div>
                )}
            </div>
          </div>
  );
}
