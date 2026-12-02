import { useState } from 'react';
import { Check, Copy, Minus, Pause, Play, Plus, RotateCcw, ShieldCheck, Trash2, Truck, X } from 'lucide-react';
import { formatHubPrice } from '../data/commerce';
import { getProvidersForHub } from '../data/groceryProviders';
import { submitCheckoutOrder, type OrderConfirmation } from '../services/api';
import type {
  CartItem,
  GlobalHub,
  KitchenTimer,
  MarketSection,
  ShoppingItem,
} from '../types/cookbook';
import { formatTimerSeconds } from '../utils/formatters';
import type { GroceryOrderRequest } from './GroceryOrderModal';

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
  onClearCart: () => void;
  onOrderPlaced?: (confirmation: OrderConfirmation) => void;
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
  onClearCart,
  onOrderPlaced,
  marketItems,
  onToggleMarketItem,
  onRemoveMarketItem,
  onClearCheckedMarket,
  onClearAllMarket,
  onOrderGroceries,
}: KitchenDockProps) {
  const tab = activeDrawerTab;
  const setTab = onChangeDrawerTab;
  const [copied, setCopied] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState<OrderConfirmation | null>(null);

  const subtotalUsd = cartItems.reduce((sum, item) => sum + item.unitPriceUsd * item.quantity, 0);
  const shippingUsd =
    subtotalUsd === 0 || subtotalUsd >= hub.freeShippingUsd ? 0 : hub.shippingFlatUsd;
  const totalUsd = subtotalUsd + shippingUsd;
  const showOrderConfirmation = Boolean(orderPlaced && (cartItems.length === 0 || !orderPlaced.persistedToBackend));

  const handleCopyMarket = () => {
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
    navigator.clipboard?.writeText(lines.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCheckout = async () => {
    if (cartItems.length === 0 || checkingOut) return;
    setCheckingOut(true);
    try {
      const confirmation = await submitCheckoutOrder({
        hubId: hub.id,
        currencyCode: hub.currencyCode,
        items: cartItems,
        shippingUsd,
      });
      setOrderPlaced(confirmation);
      if (confirmation.persistedToBackend) {
        onClearCart();
        onOrderPlaced?.(confirmation);
      }
    } catch {
      window.alert('Va Dunu is in preview. This action is not available yet; nothing was submitted or charged.');
    } finally {
      setCheckingOut(false);
    }
  };

  return (
    <>
      {timers.length > 0 && (
        <aside className="timer-dock" aria-label="Active kitchen timers">
          {timers.map((timer) => (
            <div
              key={timer.id}
              className={`timer-card ${timer.completed ? 'completed' : ''}`}
            >
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 'var(--text-sm)',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {timer.label}
                </div>
                <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
                  {timer.completed ? 'Verify sensory checkpoint' : timer.recipeTitle}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
                <span
                  className={`tabular ${timer.completed ? 'text-accent' : ''}`}
                  style={{ fontWeight: 700, minWidth: '52px', textAlign: 'right' }}
                >
                  {formatTimerSeconds(timer.remainingSeconds)}
                </span>
                {!timer.completed && (
                  <button
                    type="button"
                    className="icon-control"
                    style={{ height: '30px', padding: '0 0.45rem', borderColor: 'var(--border-on-forest)', color: 'var(--text-on-forest)' }}
                    onClick={() => onToggleTimer(timer.id)}
                    aria-label={timer.running ? 'Pause timer' : 'Resume timer'}
                  >
                    {timer.running ? <Pause size={13} /> : <Play size={13} />}
                  </button>
                )}
                <button
                  type="button"
                  className="icon-control"
                  style={{ height: '30px', padding: '0 0.45rem', borderColor: 'var(--border-on-forest)', color: 'var(--text-on-forest)' }}
                  onClick={() => onResetTimer(timer.id)}
                  aria-label="Reset timer"
                >
                  <RotateCcw size={13} />
                </button>
                <button
                  type="button"
                  className="icon-control"
                  style={{ height: '30px', padding: '0 0.45rem', borderColor: 'var(--border-on-forest)', color: 'var(--text-on-forest)' }}
                  onClick={() => onRemoveTimer(timer.id)}
                  aria-label="Dismiss timer"
                >
                  <X size={13} />
                </button>
              </div>
            </div>
          ))}
        </aside>
      )}

      {drawerOpen && (
        <div
          className="drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Store cart and fresh grocery list"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setOrderPlaced(null);
              onCloseDrawer();
            }
          }}
        >
          <div className="drawer-panel">
            <div className="drawer-head">
              <div className="segmented-control" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'cart'}
                  className={`segmented-option ${tab === 'cart' ? 'active' : ''}`}
                  onClick={() => setTab('cart')}
                >
                  Store bag ({cartItems.reduce((s, i) => s + i.quantity, 0)})
                </button>
                <button
                  type="button"
                  role="tab"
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
                onClick={() => {
                  setOrderPlaced(null);
                  onCloseDrawer();
                }}
                aria-label="Close drawer"
              >
                <X size={18} />
              </button>
            </div>

            {tab === 'cart' ? (
              <>
                <div className="drawer-scroll">
                  <div className="meta-line" style={{ marginBottom: '1rem' }}>
                    Shipping from: <strong>{hub.name}</strong> ({hub.leadTimeLabel})
                  </div>

                  {showOrderConfirmation && orderPlaced ? (
                    <div
                      style={{
                        padding: '1.5rem',
                        borderRadius: 'var(--radius-md)',
                        backgroundColor: 'var(--bg-forest)',
                        color: 'var(--text-on-forest)',
                        display: 'grid',
                        gap: '0.65rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#45b37c', fontSize: 'var(--text-sm)', fontWeight: 700 }}>
                        <ShieldCheck size={15} />
                        {orderPlaced.persistedToBackend ? 'Received by Va Dunu' : 'Awaiting confirmation'}
                      </div>
                      <div className="subheading" style={{ color: 'var(--text-on-forest)', fontSize: '1.15rem' }}>
                        {orderPlaced.persistedToBackend ? 'Order confirmed' : 'Your bag is still saved'}
                      </div>
                      <div className="tabular" style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)', display: 'grid', gap: '0.2rem' }}>
                        {orderPlaced.persistedToBackend && <span>Order reference: <strong>{orderPlaced.id}</strong></span>}
                        {orderPlaced.persistedToBackend && orderPlaced.split.partnerPayoutUsd > 0 && (
                          <span>
                            Event confirmed: your local chef and kitchen date are reserved.
                          </span>
                        )}
                      </div>
                      <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
                        {orderPlaced.persistedToBackend
                          ? 'Keep your order reference for delivery updates.'
                          : 'We could not confirm receipt right now. Your items remain saved in your bag.'}
                      </p>
                      <button
                        type="button"
                        className="btn-primary"
                        style={{ marginTop: '0.5rem' }}
                        onClick={() => {
                          setOrderPlaced(null);
                          onCloseDrawer();
                        }}
                      >
                        Continue cooking
                      </button>
                    </div>
                  ) : cartItems.length === 0 ? (
                    <p className="prose-muted">
                      Your Va Dunu bag is empty. Add a meal kit, small-batch pantry base, heirloom
                      cookware piece, or hosted chef spread.
                    </p>
                  ) : (
                    <ul className="ingredient-list" style={{ marginTop: 0 }}>
                      {cartItems.map((item) => (
                        <li key={item.id} className="ingredient-row" style={{ gap: '0.5rem' }}>
                          <div className="ingredient-main">
                            <div>
                              <div className="subheading">{item.name}</div>
                              <div className="meta-line">
                                {item.category} · {item.variantLabel}
                              </div>
                            </div>
                            <span className="product-price">
                              {formatHubPrice(item.unitPriceUsd * item.quantity, hub)}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div className="segmented-control">
                              <button
                                type="button"
                                className="segmented-option"
                                style={{ padding: '0.3rem 0.65rem' }}
                                onClick={() => onUpdateCartQty(item.id, -1)}
                                aria-label="Decrease quantity"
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
                                aria-label="Increase quantity"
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

                {cartItems.length > 0 && !showOrderConfirmation && (
                  <div className="drawer-footer">
                    <div style={{ display: 'grid', gap: '0.35rem', marginBottom: '1rem', fontSize: 'var(--text-sm)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span className="meta-line">Subtotal</span>
                        <span className="tabular">{formatHubPrice(subtotalUsd, hub)}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span className="meta-line">
                          {hub.name} shipping {shippingUsd === 0 ? '(Free unlocked)' : ''}
                        </span>
                        <span className="tabular">
                          {shippingUsd === 0 ? 'Free' : formatHubPrice(shippingUsd, hub)}
                        </span>
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          paddingTop: '0.5rem',
                          borderTop: '1px solid var(--border-subtle)',
                          fontWeight: 700,
                          fontSize: 'var(--text-body)',
                        }}
                      >
                        <span>Total ({hub.currencyCode})</span>
                        <span className="tabular">{formatHubPrice(totalUsd, hub)}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ width: '100%' }}
                      disabled={checkingOut}
                      onClick={() => void handleCheckout()}
                    >
                      {checkingOut ? 'Placing order…' : `Place order (${hub.name})`}
                    </button>
                  </div>
                )}
              </>
            ) : (
              <>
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
                    <button type="button" className="btn-secondary" style={{ height: '34px' }} onClick={handleCopyMarket}>
                      {copied ? <Check size={14} /> : <Copy size={14} />}
                      {copied ? 'Copied' : 'Copy list'}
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
                  <div className="meta-line" style={{ marginBottom: '1rem' }}>
                    {hub.localGrocersNote}
                  </div>
                  {marketItems.length === 0 ? (
                    <p className="prose-muted">
                      No fresh ingredients listed yet. Pick any meal and guest count to populate a
                      sorted grocery run.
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
                                <label style={{ display: 'flex', gap: '0.65rem', cursor: 'pointer', flex: 1 }}>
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
                        const remaining = marketItems.filter((i) => !i.checked);
                        onCloseDrawer();
                        onOrderGroceries({
                          mode: 'shopping_list',
                          title: `Va Dunu Fresh List (${remaining.length} items)`,
                          servings: 6,
                          cookTimeMinutes: 45,
                          items: remaining.map((i) => ({
                            name: i.name,
                            quantity: 1,
                            unit: 'each',
                            displayAmount: i.amountLabel,
                            marketSection: i.marketSection,
                            sourceLabel: i.sourceLabel,
                          })),
                        });
                      }}
                    >
                      <Truck size={16} />
                      Order via {getProvidersForHub(hub.id)[0].name}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
