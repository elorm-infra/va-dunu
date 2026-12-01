import { useState } from 'react';
import { Check, Copy, Pause, Play, RotateCcw, Trash2, X } from 'lucide-react';
import type { KitchenTimer, MarketSection, ShoppingItem } from '../types/cookbook';
import { formatTimerSeconds } from '../utils/formatters';

interface KitchenDockProps {
  timers: KitchenTimer[];
  onToggleTimer: (id: string) => void;
  onResetTimer: (id: string) => void;
  onRemoveTimer: (id: string) => void;
  marketOpen: boolean;
  onCloseMarket: () => void;
  marketItems: ShoppingItem[];
  onToggleMarketItem: (id: string) => void;
  onRemoveMarketItem: (id: string) => void;
  onClearCheckedMarket: () => void;
  onClearAllMarket: () => void;
}

const MARKET_SECTIONS: MarketSection[] = [
  'Ghanaian & International Market',
  'Produce',
  'Butcher & Fishmonger',
  'Pantry & Supermarket',
];

export function KitchenDock({
  timers,
  onToggleTimer,
  onResetTimer,
  onRemoveTimer,
  marketOpen,
  onCloseMarket,
  marketItems,
  onToggleMarketItem,
  onRemoveMarketItem,
  onClearCheckedMarket,
  onClearAllMarket,
}: KitchenDockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyList = () => {
    const lines: string[] = ['VA DUNU MARKET LIST', ''];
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
                <div className="meta-line" style={{ fontSize: 'var(--text-sm)' }}>
                  {timer.completed ? 'Check sensory cue now' : timer.recipeTitle}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0 }}>
                <span
                  className={`tabular ${timer.completed ? 'text-accent' : ''}`}
                  style={{ fontWeight: 700, minWidth: '54px', textAlign: 'right' }}
                >
                  {formatTimerSeconds(timer.remainingSeconds)}
                </span>
                {!timer.completed && (
                  <button
                    type="button"
                    className="icon-control"
                    style={{ height: '32px', padding: '0 0.45rem' }}
                    onClick={() => onToggleTimer(timer.id)}
                    aria-label={timer.running ? 'Pause timer' : 'Resume timer'}
                  >
                    {timer.running ? <Pause size={14} /> : <Play size={14} />}
                  </button>
                )}
                <button
                  type="button"
                  className="icon-control"
                  style={{ height: '32px', padding: '0 0.45rem' }}
                  onClick={() => onResetTimer(timer.id)}
                  aria-label="Reset timer"
                >
                  <RotateCcw size={14} />
                </button>
                <button
                  type="button"
                  className="icon-control"
                  style={{ height: '32px', padding: '0 0.45rem' }}
                  onClick={() => onRemoveTimer(timer.id)}
                  aria-label="Dismiss timer"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          ))}
        </aside>
      )}

      {marketOpen && (
        <div
          className="drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Market shopping list"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseMarket();
          }}
        >
          <div className="drawer-panel">
            <div className="drawer-head">
              <div>
                <h2 className="subheading" style={{ fontSize: '1.25rem' }}>
                  Market list
                </h2>
                <div className="meta-line tabular">
                  {marketItems.filter((i) => !i.checked).length} remaining of {marketItems.length} items
                </div>
              </div>
              <button
                type="button"
                className="icon-control"
                onClick={onCloseMarket}
                aria-label="Close market list"
              >
                <X size={18} />
              </button>
            </div>

            {marketItems.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '0.6rem',
                  padding: '0.85rem 1.5rem',
                  borderBottom: '1px solid var(--border-subtle)',
                }}
              >
                <button type="button" className="btn-secondary" onClick={handleCopyList}>
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? 'Copied list' : 'Copy list'}
                </button>
                <button type="button" className="btn-secondary" onClick={onClearCheckedMarket}>
                  Clear checked
                </button>
                <button type="button" className="btn-secondary" onClick={onClearAllMarket}>
                  <Trash2 size={14} />
                  Clear all
                </button>
              </div>
            )}

            <div className="drawer-scroll">
              {marketItems.length === 0 ? (
                <p className="prose-muted">
                  Your market list is empty. Add ingredients from any recipe or bundle an entire
                  hosting playbook scaled to your guest count.
                </p>
              ) : (
                MARKET_SECTIONS.map((section) => {
                  const items = marketItems.filter((item) => item.marketSection === section);
                  if (items.length === 0) return null;
                  return (
                    <div key={section} style={{ marginBottom: '1.75rem' }}>
                      <h3
                        className="subheading"
                        style={{
                          paddingBottom: '0.5rem',
                          borderBottom: '1px solid var(--border-strong)',
                          color: 'var(--accent)',
                        }}
                      >
                        {section}
                      </h3>
                      <ul className="ingredient-list" style={{ marginTop: '0.25rem' }}>
                        {items.map((item) => (
                          <li
                            key={item.id}
                            className="ingredient-row"
                            style={{
                              flexDirection: 'row',
                              alignItems: 'flex-start',
                              justifyContent: 'space-between',
                              gap: '0.75rem',
                              opacity: item.checked ? 0.5 : 1,
                            }}
                          >
                            <label
                              style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: '0.7rem',
                                cursor: 'pointer',
                                flex: 1,
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={item.checked}
                                onChange={() => onToggleMarketItem(item.id)}
                                style={{ marginTop: '0.3rem', accentColor: 'var(--accent)' }}
                              />
                              <div>
                                <div
                                  style={{
                                    textDecoration: item.checked ? 'line-through' : 'none',
                                    fontSize: 'var(--text-sm)',
                                  }}
                                >
                                  <strong className="tabular">{item.amountLabel}</strong> {item.name}
                                </div>
                                <div className="meta-line">{item.sourceLabel}</div>
                              </div>
                            </label>
                            <button
                              type="button"
                              onClick={() => onRemoveMarketItem(item.id)}
                              aria-label={`Remove ${item.name}`}
                              style={{
                                border: 0,
                                background: 'transparent',
                                color: 'var(--text-muted)',
                                padding: '0.2rem',
                              }}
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
          </div>
        </div>
      )}
    </>
  );
}
