import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { BellRing, ChevronDown, ChevronUp, Copy, Minus, Pause, Play, Plus, RotateCcw, Trash2, Truck, X } from 'lucide-react';
import type {
  CartItem,
  GlobalHub,
  KitchenTimer,
  MarketSection,
  ShoppingItem,
} from '../types/cookbook';
import { formatTimerRemainingForSpeech } from '../utils/cookTimers';
import { formatTimerSeconds } from '../utils/formatters';
import { freshListToGroceryLines } from '../data/freshList';
import type { GroceryOrderRequest } from './GroceryOrderModal';
import { useModalFocus } from '../utils/useModalFocus';
import './ShoppingDialogs.css';
import { mealKitPreview } from '../utils/mealKitPreview';
import './KitchenTimers.css';

interface KitchenDockProps {
  hub: GlobalHub;
  timers: KitchenTimer[];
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
  onOrderGroceries: (req: GroceryOrderRequest) => void;
}

const MARKET_SECTIONS: MarketSection[] = [
  'African & International Grocer',
  'Produce',
  'Butcher & Fishmonger',
  'Supermarket Pantry',
];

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
  onOrderGroceries,
}: KitchenDockProps) {
  const { dialogRef, closeButtonRef, onKeyDown } = useModalFocus(drawerOpen, onCloseDrawer);
  const panelPrefix = useId();
  const cartTabId = `${panelPrefix}-cart-tab`;
  const listTabId = `${panelPrefix}-list-tab`;
  const cartPanelId = `${panelPrefix}-cart-panel`;
  const listPanelId = `${panelPrefix}-list-panel`;
  // If an action removes the control holding focus (for example, Clear all),
  // keep the next keyboard step inside the drawer instead of on the page.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (dialog?.open && !dialog.contains(document.activeElement)) {
      closeButtonRef.current?.focus({ preventScroll: true });
    }
  }, [cartItems, marketItems, activeDrawerTab, dialogRef, closeButtonRef]);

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
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const isMobileExpanded = mobileExpanded && timers.length > 0;
  const primaryTimer =
    timers.find((t) => t.completed) ??
    timers.find((t) => t.running) ??
    timers[0];
  const copyField = useRef<HTMLTextAreaElement>(null);
  const remaining = marketItems.filter(item => !item.checked);
  const hasChecked = remaining.length < marketItems.length;
  const listText = [
    `VA DUNU FRESH MARKET LIST (${hub.name})`, '',
    ...MARKET_SECTIONS.flatMap(section => {
      const items = remaining.filter(item => item.marketSection === section);
      return items.length ? [section, ...items.map(item => `[ ] ${item.amountLabel} ${item.name} (${item.sourceLabel})`), ''] : [];
    }),
  ].join('\n');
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
    } catch {
      setCopyResult(previous => ({ text: listText, fallback: true, attempt: (previous?.attempt ?? 0) + 1 }));
    }
  };

  return (
    <>
      {timers.length > 0 && primaryTimer && (
        <aside
          className={`timer-dock ${isMobileExpanded ? 'timer-dock--expanded' : 'timer-dock--collapsed'}`}
          data-expanded={isMobileExpanded ? 'true' : 'false'}
          aria-label="Active kitchen timers"
        >
          {!isMobileExpanded && (
            <div
              className={`timer-dock-pill ${primaryTimer.completed ? 'completed' : ''}`}
              data-timer-state={primaryTimer.completed ? 'done' : primaryTimer.running ? 'running' : 'paused'}
            >
              <button
                type="button"
                className="timer-dock-pill-main"
                aria-expanded={false}
                aria-label={`Expand ${primaryTimer.label} timer (${formatTimerRemainingForSpeech(primaryTimer.remainingSeconds)})`}
                onClick={() => setMobileExpanded(true)}
              >
                <span className="timer-dock-pill-dot" aria-hidden="true" />
                <span className="timer-dock-pill-label">{primaryTimer.label}</span>
                {timers.length > 1 && (
                  <span className="timer-dock-pill-count tabular">+{timers.length - 1}</span>
                )}
                <span className="timer-dock-pill-time tabular" aria-hidden="true">
                  {formatTimerSeconds(primaryTimer.remainingSeconds)}
                </span>
              </button>
              <div className="timer-dock-pill-actions">
                {!primaryTimer.completed && (
                  <button
                    type="button"
                    className="timer-dock-pill-btn"
                    onClick={() => onToggleTimer(primaryTimer.id)}
                    aria-label={primaryTimer.running ? 'Pause timer' : 'Resume timer'}
                  >
                    {primaryTimer.running ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
                  </button>
                )}
                <button
                  type="button"
                  className="timer-dock-pill-btn"
                  aria-expanded={false}
                  aria-label="Expand kitchen timers"
                  onClick={() => setMobileExpanded(true)}
                >
                  <ChevronUp size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {isMobileExpanded && (
            <div className="timer-dock-mobile-bar">
              <span className="timer-dock-mobile-title">
                Kitchen timers ({timers.length})
              </span>
              <button
                type="button"
                className="timer-dock-pill-btn"
                aria-expanded={true}
                aria-label="Collapse kitchen timers"
                onClick={() => setMobileExpanded(false)}
              >
                <ChevronDown size={16} aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="timer-dock-stack">
          {timers.map((timer) => {
            const state = timer.completed ? 'Done' : timer.running ? 'Running' : 'Paused';
            const elapsed = Math.min(1, Math.max(0, 1 - timer.remainingSeconds / timer.totalSeconds));
            return (
              <div
                key={timer.id}
                className={`timer-card ${timer.completed ? 'completed' : ''}`}
                role="group"
                aria-label={timer.label}
                data-timer-state={state.toLowerCase()}
              >
                <div className="kitchen-timer-heading">
                  <span className="kitchen-timer-label">{timer.label}</span>
                  <span className="kitchen-timer-state">
                    {timer.completed && <BellRing size={14} aria-hidden="true" />}
                    {state}
                  </span>
                </div>
                <div className="kitchen-timer-context">{timer.recipeTitle}</div>
                <div className="kitchen-timer-readout-row">
                  <span
                    role="timer"
                    aria-label={`${timer.label}: ${formatTimerRemainingForSpeech(timer.remainingSeconds)}`}
                    aria-live="off"
                    className="kitchen-timer-readout tabular"
                  >
                    <span aria-hidden="true">{formatTimerSeconds(timer.remainingSeconds)}</span>
                  </span>
                  <div className="kitchen-timer-controls">
                    {!timer.completed && (
                      <button
                        type="button"
                        className="icon-control kitchen-timer-control"
                        onClick={() => onToggleTimer(timer.id)}
                        aria-label={timer.running ? 'Pause timer' : 'Resume timer'}
                      >
                        {timer.running ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                      </button>
                    )}
                    <button
                      type="button"
                      className="icon-control kitchen-timer-control"
                      onClick={() => onResetTimer(timer.id)}
                      aria-label="Reset timer"
                    >
                      <RotateCcw size={16} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="icon-control kitchen-timer-control"
                      onClick={() => onRemoveTimer(timer.id)}
                      aria-label="Dismiss timer"
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  </div>
                </div>
                <div className="kitchen-timer-track" aria-hidden="true">
                  <span style={{ inlineSize: `${elapsed * 100}%` }} />
                </div>
                <div role="status" aria-atomic="true" className="kitchen-timer-finish">
                  {timer.completed && (
                    <>
                      <span className="sr-only">{timer.label} is done. </span>
                      Check the food before moving on.
                    </>
                  )}
                </div>
              </div>
            );
          })}
          </div>
        </aside>
      )}

      {drawerOpen && (
        <dialog
          ref={dialogRef}
          className="drawer-backdrop va-dunu-shopping-dialog"
          aria-label="Preview bag and fresh grocery list"
          onKeyDown={onKeyDown}
          onCancel={(event) => { event.preventDefault(); onCloseDrawer(); }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseDrawer();
          }}
        >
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
                <X size={18} />
              </button>
            </div>

            <div id={cartPanelId} className="va-dunu-fresh-panel" role="tabpanel" aria-labelledby={cartTabId} hidden={tab !== 'cart'}>
                <div className="drawer-scroll">
                  <div className="shopping-panel-intro">
                    <h2 className="subheading">Saved Va Dunu previews</h2>
                    <p>Saved on this device. This isn’t an order, and checkout isn’t open.</p>
                  </div>

                  {cartItems.length === 0 ? (
                    <p className="prose-muted">
                      Nothing saved yet. {mealKitPreview ? 'Browse Shop to save meal kits, bundles, or pantry bases.' : 'Browse Shop to save pantry bases.'}
                    </p>
                  ) : (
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
                            </div>
                          </div>
                          <div className="preview-bag-item-actions">
                            <div className="segmented-control">
                              <button
                                type="button"
                                className="segmented-option"
                                style={{ padding: '0.3rem 0.65rem' }}
                                aria-disabled={item.quantity <= 1}
                                onClick={() => { if (item.quantity > 1) onUpdateCartQty(item.id, -1); }}
                                aria-label={`Decrease quantity of ${label}`}
                              >
                                <Minus size={13} />
                              </button>
                              <span
                                className="measure-inline tabular"
                                role="status"
                                aria-label={`Quantity of ${label}`}
                                style={{ padding: '0.3rem 0.75rem' }}
                              >
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                className="segmented-option"
                                style={{ padding: '0.3rem 0.65rem' }}
                                onClick={() => onUpdateCartQty(item.id, 1)}
                                aria-label={`Increase quantity of ${label}`}
                              >
                                <Plus size={13} />
                              </button>
                            </div>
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
                  )}
                </div>

            </div>
            <div id={listPanelId} className="va-dunu-fresh-panel" role="tabpanel" aria-labelledby={listTabId} hidden={tab !== 'market'}>
                {marketItems.length > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '0.55rem',
                      padding: '0.85rem 1.5rem',
                      borderBottom: '1px solid var(--border-subtle)',
                    }}
                  >
                    <button type="button" className="btn-secondary" disabled={!remaining.length} onClick={() => void handleCopyMarket()}>
                      <Copy size={14} aria-hidden="true" /> Copy list
                    </button>
                    <button type="button" className="btn-secondary" disabled={!hasChecked} onClick={onClearCheckedMarket}>
                      Clear checked
                    </button>
                    <button type="button" className="btn-secondary" onClick={onClearAllMarket}>
                      <Trash2 size={14} />
                      Clear all
                    </button>
                  </div>
                )}

                <div className="drawer-scroll">
                  <div className="shopping-panel-intro">
                    <h2 className="subheading">Groceries to buy elsewhere</h2>
                    <p>Check off what you have, or copy what’s left. Nothing is sent to a retailer.</p>
                  </div>
                  {visibleCopy && <p className="meta-line" role="status">{visibleCopy.fallback
                    ? 'Automatic copy isn’t available. Copy the selected list manually.'
                    : 'Remaining ingredients copied.'}</p>}
                  {visibleCopy?.fallback && <textarea ref={copyField} aria-label="Fresh list text" readOnly value={listText} rows={5} style={{ width: '100%' }} />}
                  {marketItems.length > 0 && !remaining.length && <p className="meta-line">Everything is checked off.</p>}
                  {marketItems.length === 0 ? (
                    <p className="prose-muted">
                      No ingredients yet. Open a recipe and choose “Add ingredients & view list”.
                    </p>
                  ) : (
                    MARKET_SECTIONS.map((section) => {
                      const items = marketItems.filter((item) => item.marketSection === section);
                      if (items.length === 0) return null;
                      return (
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
                                className="ingredient-row"
                                style={{
                                  flexDirection: 'row',
                                  alignItems: 'flex-start',
                                  justifyContent: 'space-between',
                                  gap: '0.75rem',
                                  opacity: item.checked ? 0.45 : 1,
                                }}
                              >
                                <label className="fresh-list-item-check" style={{ display: 'flex', gap: '0.65rem', cursor: 'pointer', flex: 1 }}>
                                  <input
                                    type="checkbox"
                                    checked={item.checked}
                                    onChange={() => onToggleMarketItem(item.id)}
                                    style={{ marginTop: '0.28rem', accentColor: 'var(--accent)' }}
                                  />
                                  <div>
                                    <div style={{ fontSize: 'var(--text-sm)', textDecoration: item.checked ? 'line-through' : 'none' }}>
                                      <strong className="measure-inline tabular">{item.amountLabel}</strong> {item.name}
                                    </div>
                                    <div className="meta-line">{item.sourceLabel}</div>
                                  </div>
                                </label>
                                <button
                                  type="button"
                                  onClick={() => onRemoveMarketItem(item.id)}
                                  aria-label={`Remove ${item.name}`}
                                  style={{ border: 0, background: 'transparent', color: 'var(--text-muted)' }}
                                >
                                  <X size={14} />
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })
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
                      <Truck size={16} />
                      Build grocery list
                    </button>
                  </div>
                )}
            </div>
          </div>
        </dialog>
      )}
    </>
  );
}
