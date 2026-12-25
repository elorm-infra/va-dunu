import { useEffect, useMemo, useRef, useState } from 'react';
import { ChefHat, Clock, Globe, Package, QrCode, Search, UtensilsCrossed, X } from 'lucide-react';
import { lidVerificationEnabled, mealKitPreview } from '../utils/mealKitPreview';
import { GLOBAL_HUBS, STORE_PRODUCTS } from '@va-dunu/core';
import { CERTIFIED_PARTNERS } from '@va-dunu/core';
import { ALL_RECIPES } from '../data/recipes';
import type { GlobalHub, GlobalHubId } from '@va-dunu/core';
import { DINNER_PRESETS } from '@va-dunu/core';
import { ModalDialog } from './ModalDialog';
import './CommandPaletteWayfinding.css';

const EMPTY_STATUS_MESSAGE = 'No matches. Try a dish or ingredient, like jollof or prekese.';

const SEARCHABLE_PRODUCTS = STORE_PRODUCTS.filter(
  (product) => (mealKitPreview && product.category === 'Meal Kits') || product.category === 'Pantry Bases',
);

interface CommandPaletteModalProps {
  hub: GlobalHub;
  onClose: () => void;
  onSelectRecipe: (recipeId: string) => void;
  onSelectKit: (kitId: string) => void;
  onOpenShopTarget: (tab: 'kits' | 'bundle' | 'pantry') => void;
  onOpenPartnersTarget: (
    mode: 'host' | 'studio',
    options?: { chefId?: string }
  ) => void;
  onChangeHub: (hubId: GlobalHubId) => void;
  onOpenScanner: () => void;
  onLoadDinnerPreset: (presetId: string) => void;
}

export function CommandPaletteModal({
  hub,
  onClose,
  onSelectRecipe,
  onSelectKit,
  onOpenShopTarget,
  onOpenPartnersTarget,
  onChangeHub,
  onOpenScanner,
  onLoadDinnerPreset,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const [debouncedStatus, setDebouncedStatus] = useState({ query: '', message: '' });
  const inputRef = useRef<HTMLInputElement>(null);
  const navigatedRef = useRef(false);
  const statusTimerRef = useRef<number | null>(null);

  const navigateAndClose = (action: () => void) => {
    navigatedRef.current = true;
    action();
    onClose();
  };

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
    if (!q) return SEARCHABLE_PRODUCTS.slice(0, 4);
    return SEARCHABLE_PRODUCTS.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q) ||
        p.whatsInside.some((w) => w.toLowerCase().includes(q))
    ).slice(0, 5);
  }, [q]);

  const matchingChefs = useMemo(() => {
    if (!q) return [];
    return CERTIFIED_PARTNERS.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.kitchenName.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.neighborhood.toLowerCase().includes(q) ||
        c.specialty.toLowerCase().includes(q) ||
        c.bio.toLowerCase().includes(q)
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

  const totalMatches =
    matchingRecipes.length +
    matchingProducts.length +
    matchingChefs.length +
    matchingHubs.length;

  const noMatches = Boolean(q) && totalMatches === 0;
  const statusMessage = q && debouncedStatus.query === q ? debouncedStatus.message : '';

  useEffect(() => {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
      statusTimerRef.current = null;
    }
    if (!q) return;
    statusTimerRef.current = window.setTimeout(() => {
      statusTimerRef.current = null;
      setDebouncedStatus({
        query: q,
        message: noMatches
          ? EMPTY_STATUS_MESSAGE
          : `${totalMatches} ${totalMatches === 1 ? 'result' : 'results'} found.`,
      });
    }, 150);
    return () => {
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
        statusTimerRef.current = null;
      }
    };
  }, [q, noMatches, totalMatches]);

  const clearSearch = () => {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
      statusTimerRef.current = null;
    }
    setQuery('');
    setDebouncedStatus({ query: '', message: '' });
    inputRef.current?.focus({ preventScroll: true });
  };

  return (
    <ModalDialog
      open
      onClose={onClose}
      className="modal-backdrop command-palette-dialog"
      backdrop="transparent"
      aria-label="Va Dunu command palette"
      initialFocusRef={inputRef}
      suppressCommandPalette={false}
      shouldRestoreFocus={() => !navigatedRef.current}
      fallbackSelector="[data-search-trigger]"
      onKeyDown={(event) => {
        const rows = [
          ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
            '.command-palette-results .cmd-row:not(:disabled)'
          ),
        ].filter((row) => row.getClientRects().length > 0);
        const focusRow = (row: HTMLButtonElement | undefined) => {
          if (!row) return;
          row.focus({ preventScroll: true });
          row.scrollIntoView({ block: 'nearest' });
        };

        const active = document.activeElement;
        if (active === inputRef.current) {
          if (event.key === 'ArrowDown' && rows.length > 0) {
            event.preventDefault();
            focusRow(rows[0]);
            return;
          }
          if (event.key === 'ArrowUp' && rows.length > 0) {
            event.preventDefault();
            focusRow(rows[rows.length - 1]);
            return;
          }
          if (
            event.key === 'Enter' &&
            !event.nativeEvent.isComposing &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.altKey &&
            !event.shiftKey &&
            Boolean(q) &&
            !noMatches &&
            rows.length > 0
          ) {
            event.preventDefault();
            rows[0].click();
          }
          return;
        }

        const rowIndex = active instanceof HTMLButtonElement ? rows.indexOf(active) : -1;
        if (rowIndex === -1) return;

        if (event.key === 'ArrowDown') {
          event.preventDefault();
          focusRow(rows[(rowIndex + 1) % rows.length]);
          return;
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          if (rowIndex === 0) {
            inputRef.current?.focus({ preventScroll: true });
          } else {
            focusRow(rows[rowIndex - 1]);
          }
          return;
        }
        if (event.key === 'Home') {
          event.preventDefault();
          focusRow(rows[0]);
          return;
        }
        if (event.key === 'End') {
          event.preventDefault();
          focusRow(rows[rows.length - 1]);
          return;
        }
        const isPrintable =
          event.key.length === 1 &&
          event.key !== ' ' &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.altKey;
        if (isPrintable || event.key === 'Backspace') {
          inputRef.current?.focus({ preventScroll: true });
        }
      }}
    >
      <div className="modal-shell command-palette-shell">
        <div className="command-palette-head">
          <Search size={18} className="text-accent" />
          <input
            ref={inputRef}
            type="search"
            aria-label="Search recipes and previews"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={mealKitPreview ? "Recipe, ingredient, or kit…" : "Recipe or ingredient…"}
            className="command-palette-input"
          />
          {query && (
            <button type="button" className="icon-control command-palette-clear" onClick={clearSearch}>
              Clear
            </button>
          )}
          <button type="button" className="icon-control command-palette-close" onClick={onClose} aria-label="Close search">
            <X size={16} />
          </button>
        </div>

        <div className="command-palette-results">
          <p
            role="status"
            aria-atomic="true"
            className={noMatches && statusMessage === EMPTY_STATUS_MESSAGE ? 'command-palette-empty' : 'sr-only'}
          >
            {statusMessage}
          </p>
          {/* Quick Actions */}
          {!q && (
            <div>
              <div className="meta-line" style={{ fontWeight: 600, marginBottom: '0.5rem' }}>
                Quick actions
              </div>
              <div style={{ display: 'grid', gap: '0.35rem' }}>
                {DINNER_PRESETS.slice(0, 2).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className="cmd-row"
                    onClick={() => navigateAndClose(() => onLoadDinnerPreset(preset.id))}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem' }}>
                      <Clock size={15} className="text-accent" />
                      <strong>Dinner clock: {preset.name}</strong>
                    </span>
                    <span className="meta-line">{preset.dishes.length} synced dishes</span>
                  </button>
                ))}
                {mealKitPreview && (
                  <button
                    type="button"
                    className="cmd-row"
                    onClick={() => navigateAndClose(() => onOpenShopTarget('bundle'))}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem' }}>
                      <Package size={15} className="text-accent" />
                      <strong>Build a 3-Box Ghana Feast Bundle</strong>
                    </span>
                    <span className="meta-line">Plan three sample boxes</span>
                  </button>
                )}
                {mealKitPreview && lidVerificationEnabled && (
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
                      <strong>Preview the kit lid scanner</strong>
                    </span>
                    <span className="meta-line">Live lid verification is not open</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Dishes */}
          {matchingRecipes.length > 0 && (
            <div>
              <div className="meta-line" style={{ fontWeight: 600, marginBottom: '0.5rem' }}>
                Ghanaian dishes ({matchingRecipes.length})
              </div>
              <div style={{ display: 'grid', gap: '0.3rem' }}>
                {matchingRecipes.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className="cmd-row"
                    onClick={() => navigateAndClose(() => onSelectRecipe(r.id))}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem' }}>
                      <UtensilsCrossed size={14} className="text-accent" />
                      <strong>{r.title}</strong>
                      {r.localName && <span className="meta-line">({r.localName})</span>}
                    </span>
                    <span className="meta-line tabular">
                      {r.kitMode ? `Est. ${r.kitMode.expressMinutes} min kit` : `Est. ${r.totalMinutes} min`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Kits & Pantry Bases */}
          {matchingProducts.length > 0 && (
            <div>
              <div className="meta-line" style={{ fontWeight: 600, marginBottom: '0.5rem' }}>
                {mealKitPreview ? 'Meal kits & pantry bases' : 'Pantry bases'}
              </div>
              <div style={{ display: 'grid', gap: '0.3rem' }}>
                {matchingProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="cmd-row"
                    onClick={() =>
                      navigateAndClose(() => {
                        if (p.category === 'Meal Kits') {
                          onSelectKit(p.id);
                        } else {
                          onOpenShopTarget('pantry');
                        }
                      })
                    }
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem' }}>
                      <Package size={14} className="text-accent" />
                      <strong>{p.name}</strong>
                      <span className="meta-line measure-inline-subtle">{p.servingsOrSize}</span>
                    </span>
                    <span className="meta-line">Preview</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Example cooks */}
          {matchingChefs.length > 0 && (
            <div>
              <div className="meta-line" style={{ fontWeight: 600, marginBottom: '0.5rem' }}>
                Example cooks · Bookings closed
              </div>
              <div style={{ display: 'grid', gap: '0.3rem' }}>
                {matchingChefs.map((chef) => (
                  <button
                    key={chef.id}
                    type="button"
                    className="cmd-row"
                    onClick={() => navigateAndClose(() => onOpenPartnersTarget('host', { chefId: chef.id }))}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem' }}>
                      <ChefHat size={14} className="text-accent" />
                      <strong>{chef.kitchenName}</strong>
                      <span className="meta-line">{chef.name} · {chef.city}</span>
                    </span>
                    <span className="meta-line">Illustrative</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Regions & Currencies */}
          {matchingHubs.length > 0 && (
            <div>
              <div className="meta-line" style={{ fontWeight: 600, marginBottom: '0.5rem' }}>
                Switch region &amp; currency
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
    </ModalDialog>
  );
}
