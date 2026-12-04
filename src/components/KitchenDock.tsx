import { useId, useLayoutEffect, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { BellRing, Copy, Minus, Pause, Play, Plus, RotateCcw, Trash2, Truck, X } from 'lucide-react';
import type {
  CartItem,
  GlobalHub,
  KitchenTimer,
  MarketSection,
  ShoppingItem,
} from '../types/cookbook';
import { formatTimerSeconds } from '../utils/formatters';
import { freshListToGroceryLines } from '../data/freshList';
import type { GroceryOrderRequest } from './GroceryOrderModal';
import { useModalFocus } from '../utils/useModalFocus';
import './ShoppingDialogs.css';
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
  const [copyStatus, setCopyStatus] = useState('');
  const [showCopyFallback, setShowCopyFallback] = useState(false);
  const marketListText = () => {
    const lines: string[] = [`VA DUNU FRESH MARKET LIST (${hub.name})`, ''];
    for (const section of MARKET_SECTIONS) {
      const items = marketItems.filter((item) => item.marketSection === section);
      if (items.length === 0) continue;
      lines.push(section);
      for (const item of items) {
        lines.push(`${item.checked ? '[x]' : '[ ]'} ${item.amountLabel} ${item.name} (${item.sourceLabel})`);
      }
      lines.push('');
    }
    return lines.join('\n');
  };
  const handleCopyMarket = async () => {
    try {
      await navigator.clipboard.writeText(marketListText());
      setShowCopyFallback(false);
      setCopyStatus('Fresh list copied.');
    } catch {
      setShowCopyFallback(true);
      setCopyStatus('Automatic copy isn’t available. Select and copy the list below.');
    }
  };

  return (
    <>
      {timers.length > 0 && (
        <aside className="timer-dock" aria-label="Active kitchen timers">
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
                    aria-label={`${timer.label}: time remaining`}
                    aria-live="off"
                    className="kitchen-timer-readout tabular"
                  >
                    {formatTimerSeconds(timer.remainingSeconds)}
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
                      Nothing saved yet. Browse Shop to save a kit or cookware preview.
                    </p>
                  ) : (
                    <ul className="ingredient-list" style={{ marginTop: 0 }}>
                      {cartItems.map((item) => (
                        <li key={item.id} className="ingredient-row" style={{ gap: '0.5rem' }}>
                          <div className="ingredient-main">
                            <div>
                              <div className="subheading">{item.name.replace(/\s*\(-\d+%\)$/, '')}</div>
                              <div className="meta-line">
                                {item.category}
                              </div>
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div className="segmented-control">
                              <button
                                type="button"
                                className="segmented-option"
                                style={{ padding: '0.3rem 0.65rem' }}
                                onClick={() => onUpdateCartQty(item.id, -1)}
                                aria-label={`Decrease quantity of ${item.name}`}
                              >
                                <Minus size={13} />
                              </button>
                              <span
                                className="tabular"
                                style={{ padding: '0.3rem 0.75rem', fontSize: 'var(--text-sm)', fontWeight: 600 }}
                              >
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                className="segmented-option"
                                style={{ padding: '0.3rem 0.65rem' }}
                                onClick={() => onUpdateCartQty(item.id, 1)}
                                aria-label={`Increase quantity of ${item.name}`}
                              >
                                <Plus size={13} />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => onRemoveCartItem(item.id)}
                              style={{ border: 0, background: 'transparent', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}
                            >
                              Remove
                            </button>
                          </div>
                        </li>
                      ))}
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
                    <button type="button" className="btn-secondary" style={{ height: '34px' }} onClick={() => void handleCopyMarket()}>
                      <Copy size={14} aria-hidden="true" /> Copy list
                    </button>
                    <button type="button" className="btn-secondary" style={{ height: '34px' }} onClick={onClearCheckedMarket}>
                      Clear checked
                    </button>
                    <button type="button" className="btn-secondary" style={{ height: '34px' }} onClick={onClearAllMarket}>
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
                  {copyStatus && <p className="meta-line" role="status">{copyStatus}</p>}
                  {showCopyFallback && marketItems.length > 0 && <textarea aria-label="Fresh list text" readOnly value={marketListText()} rows={5} style={{ width: '100%' }} />}
                  {marketItems.length === 0 ? (
                    <p className="prose-muted">
                      No ingredients yet. Open a recipe and choose “Add ingredients to list”.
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
                                      <strong className="tabular">{item.amountLabel}</strong> {item.name}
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

                {marketItems.some((i) => !i.checked) && (
                  <div className="drawer-footer">
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ width: '100%' }}
                      onClick={() => {
                        const remaining = freshListToGroceryLines(marketItems);
                        onCloseDrawer();
                        onOrderGroceries({
                          mode: 'shopping_list',
                          title: `Va Dunu Fresh List (${remaining.length} items)`,
                          items: remaining,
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
