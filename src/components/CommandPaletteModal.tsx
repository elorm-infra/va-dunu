import { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Globe, Package, QrCode, Search, UtensilsCrossed, X } from 'lucide-react';
import { formatHubPrice, GLOBAL_HUBS, STORE_PRODUCTS } from '../data/commerce';
import { ALL_RECIPES } from '../data/recipes';
import type { GlobalHub, GlobalHubId } from '../types/cookbook';
import { DINNER_PRESETS } from '../utils/orchestrator';
import type { AppSection } from './SiteHeader';

interface CommandPaletteModalProps {
  hub: GlobalHub;
  onClose: () => void;
  onNavigate: (section: AppSection) => void;
  onSelectRecipe: (recipeId: string) => void;
  onChangeHub: (hubId: GlobalHubId) => void;
  onOpenScanner: () => void;
  onLoadDinnerPreset: (presetId: string) => void;
}

export function CommandPaletteModal({
  hub,
  onClose,
  onNavigate,
  onSelectRecipe,
  onChangeHub,
  onOpenScanner,
  onLoadDinnerPreset,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const q = query.trim().toLowerCase();

  const matchingRecipes = useMemo(() => {
    if (!q) return ALL_RECIPES.slice(0, 5);
    return ALL_RECIPES.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        (r.localName && r.localName.toLowerCase().includes(q)) ||
        r.part.toLowerCase().includes(q) ||
        r.ingredients.some((i) => i.name.toLowerCase().includes(q))
    ).slice(0, 6);
  }, [q]);

  const matchingProducts = useMemo(() => {
    if (!q) return STORE_PRODUCTS.slice(0, 3);
    return STORE_PRODUCTS.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q)
    ).slice(0, 4);
  }, [q]);

  const matchingHubs = useMemo(() => {
    if (!q) return GLOBAL_HUBS.filter((h) => h.id !== hub.id).slice(0, 3);
    return GLOBAL_HUBS.filter(
      (h) =>
        h.name.toLowerCase().includes(q) ||
        h.currencyCode.toLowerCase().includes(q) ||
        h.cities.some((c) => c.toLowerCase().includes(q))
    );
  }, [q, hub.id]);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Va Dunu command palette"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-shell" style={{ maxWidth: '660px', padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            padding: '1rem 1.25rem',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <Search size={18} className="text-accent" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to any Ghanaian dish, kit, cookware, Sydney hub, or dinner clock..."
            style={{
              flex: 1,
              border: 0,
              background: 'transparent',
              outline: 'none',
              fontSize: 'var(--text-body)',
              color: 'var(--text-primary)',
            }}
          />
          <button type="button" className="icon-control" onClick={onClose} aria-label="Close search">
            <X size={16} />
          </button>
        </div>

        <div style={{ maxHeight: '70vh', overflowY: 'auto', padding: '1rem 1.25rem', display: 'grid', gap: '1.25rem' }}>
          {/* Quick OS Actions */}
          {!q && (
            <div>
              <div className="meta-line" style={{ fontWeight: 600, marginBottom: '0.5rem' }}>
                Operating system shortcuts
              </div>
              <div style={{ display: 'grid', gap: '0.35rem' }}>
                <button
                  type="button"
                  className="cmd-row"
                  onClick={() => {
                    onClose();
                    onOpenScanner();
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem' }}>
                    <QrCode size={15} className="text-accent" />
                    <strong>Scan Va Dunu Box Kit QR code</strong>
                  </span>
                  <span className="meta-line">Instant express timers</span>
                </button>
                {DINNER_PRESETS.slice(0, 2).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className="cmd-row"
                    onClick={() => {
                      onLoadDinnerPreset(preset.id);
                      onClose();
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem' }}>
                      <Clock size={15} className="text-accent" />
                      <strong>Dinner clock: {preset.name}</strong>
                    </span>
                    <span className="meta-line">{preset.dishes.length} synced dishes</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Dishes */}
          {matchingRecipes.length > 0 && (
            <div>
              <div className="meta-line" style={{ fontWeight: 600, marginBottom: '0.5rem' }}>
                Ghanaian meals ({matchingRecipes.length})
              </div>
              <div style={{ display: 'grid', gap: '0.3rem' }}>
                {matchingRecipes.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className="cmd-row"
                    onClick={() => {
                      onSelectRecipe(r.id);
                      onClose();
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem' }}>
                      <UtensilsCrossed size={14} className="text-accent" />
                      <strong>{r.title}</strong>
                      {r.localName && <span className="meta-line">({r.localName})</span>}
                    </span>
                    <span className="meta-line tabular">
                      {r.kitMode ? `${r.kitMode.expressMinutes} min kit` : `${r.totalMinutes} min`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Kits & Cookware */}
          {matchingProducts.length > 0 && (
            <div>
              <div className="meta-line" style={{ fontWeight: 600, marginBottom: '0.5rem' }}>
                Box kits, pantry bases &amp; cookware
              </div>
              <div style={{ display: 'grid', gap: '0.3rem' }}>
                {matchingProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="cmd-row"
                    onClick={() => {
                      onNavigate('shop');
                      onClose();
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem' }}>
                      <Package size={14} className="text-accent" />
                      <strong>{p.name}</strong>
                    </span>
                    <span className="meta-line tabular">{formatHubPrice(p.priceUsd, hub)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Global Hubs */}
          {matchingHubs.length > 0 && (
            <div>
              <div className="meta-line" style={{ fontWeight: 600, marginBottom: '0.5rem' }}>
                Switch global distribution hub
              </div>
              <div style={{ display: 'grid', gap: '0.3rem' }}>
                {matchingHubs.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    className="cmd-row"
                    onClick={() => {
                      onChangeHub(h.id);
                      onClose();
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem' }}>
                      <Globe size={14} className="text-accent" />
                      <strong>Switch to {h.name}</strong>
                      <span className="meta-line">{h.cities.slice(0, 3).join(', ')}</span>
                    </span>
                    <span className="meta-line tabular">
                      {h.currencyCode} · {h.defaultUnit === 'metric' ? 'Metric' : 'U.S.'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
