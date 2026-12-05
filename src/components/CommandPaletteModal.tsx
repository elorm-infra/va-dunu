import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChefHat, Clock, Flame, Globe, Package, QrCode, Search, UtensilsCrossed, X } from 'lucide-react';
import { GLOBAL_HUBS, STORE_PRODUCTS } from '../data/commerce';
import { FORGE_HARDWARE } from '../data/forge';
import { CERTIFIED_PARTNERS } from '../data/partners';
import { ALL_RECIPES, publicKitMinutes } from '../data/recipes';
import type { GlobalHub, GlobalHubId } from '../types/cookbook';
import { DINNER_PRESETS } from '../utils/orchestrator';
import type { AppSection } from './SiteHeader';
import './CommandPaletteWayfinding.css';

// Compatibility catalog entries still support older links. In search, their
// terms resolve to the corresponding Forge preview rather than a second card.
const GEAR_SEARCH_ALIASES: Partial<Record<string, string>> = {
  'FORGE-01': 'GEAR-DUTCHOVEN',
  'FORGE-02': 'GEAR-ASANKA',
  'FORGE-03': 'GEAR-FIREKIT',
  'FORGE-04': 'GEAR-BANKUTA',
  'FORGE-05': 'GEAR-KNIFE',
  'FORGE-06': 'GEAR-BOARD',
};

const SEARCHABLE_PRODUCTS = STORE_PRODUCTS.filter(
  (product) => product.category === 'Meal Kits' || product.category === 'Pantry Bases',
);

interface CommandPaletteModalProps {
  hub: GlobalHub;
  onClose: () => void;
  onNavigate: (section: AppSection) => void;
  onSelectRecipe: (recipeId: string) => void;
  onSelectKit: (kitId: string) => void;
  onOpenShopTarget: (tab: 'kits' | 'bundle' | 'pantry' | 'forge', forgeSku?: string) => void;
  onOpenPartnersTarget: (
    mode: 'host' | 'studio',
    options?: { studioTab?: 'bookings' | 'wholesale' | 'kits' | 'kitchens' | 'tiers'; chefId?: string }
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
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    inputRef.current?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      queueMicrotask(() => {
        if (dialog.open) return;
        const focused = document.activeElement;
        if (focused !== document.body && focused !== trigger && focused && !dialog.contains(focused)) return;
        const canFocus = (element: HTMLElement | null) => element?.isConnected && element.getClientRects().length > 0;
        if (trigger && trigger !== document.body && canFocus(trigger)) {
          trigger.focus({ preventScroll: true });
        } else {
          const headerTrigger = [...document.querySelectorAll<HTMLElement>('[data-search-trigger]')].find(canFocus);
          headerTrigger?.focus({ preventScroll: true });
        }
      });
    };
  }, []);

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

  const matchingForge = useMemo(() => {
    if (!q) return [];
    return FORGE_HARDWARE.filter((piece) => {
      const alias = STORE_PRODUCTS.find((product) => product.id === GEAR_SEARCH_ALIASES[piece.sku]);
      return [
        piece.name, piece.sku, piece.category, piece.subtitle,
        alias?.name, alias?.category, alias?.tagline, ...(alias?.whatsInside ?? []),
      ].some((term) => term?.toLowerCase().includes(q));
    }).slice(0, 3);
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

  const noMatches = Boolean(q) &&
    [matchingRecipes, matchingProducts, matchingForge, matchingChefs, matchingHubs].every((group) => !group.length);

  const clearSearch = () => {
    setQuery('');
    inputRef.current?.focus({ preventScroll: true });
  };

  return (
    <dialog
      ref={dialogRef}
      className="modal-backdrop command-palette-dialog"
      aria-modal="true"
      aria-label="Va Dunu command palette"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onClose();
          return;
        }
        if (event.key !== 'Tab') return;
        const controls = [...event.currentTarget.querySelectorAll<HTMLElement>(
          'input:not(:disabled), button:not(:disabled), a[href], select:not(:disabled), [tabindex="0"]'
        )].filter((element) => element.tabIndex >= 0 && element.getClientRects().length > 0);
        const first = controls[0];
        const last = controls.at(-1);
        if (event.shiftKey && document.activeElement === first && last) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last && first) {
          event.preventDefault();
          first.focus();
        }
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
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
            placeholder="Recipe, ingredient, or kit…"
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
          {noMatches && (
            <p className="command-palette-empty" role="status">
              No matches. Try a dish or ingredient, like jollof or prekese.
            </p>
          )}
          {/* Quick Actions */}
          {!q && (
            <div>
              <div className="meta-line" style={{ fontWeight: 600, marginBottom: '0.5rem' }}>
                Quick actions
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
                    <strong>Preview the kit lid scanner</strong>
                  </span>
                  <span className="meta-line">Live lid verification is not open</span>
                </button>
                <button
                  type="button"
                  className="cmd-row"
                  onClick={() => {
                    onOpenShopTarget('bundle');
                    onClose();
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem' }}>
                    <Package size={15} className="text-accent" />
                    <strong>Build a 3-Box Ghana Feast Bundle</strong>
                  </span>
                  <span className="meta-line">Plan three sample boxes</span>
                </button>
                <button
                  type="button"
                  className="cmd-row"
                  onClick={() => {
                    onOpenPartnersTarget('studio', { studioTab: 'wholesale' });
                    onClose();
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem' }}>
                    <ChefHat size={15} className="text-accent" />
                    <strong>Open Chef Studio (Wholesale, Kits &amp; Kitchens)</strong>
                  </span>
                  <span className="meta-line">For chefs &amp; caterers</span>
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
                Ghanaian dishes ({matchingRecipes.length})
              </div>
              <div style={{ display: 'grid', gap: '0.3rem' }}>
                {matchingRecipes.map((r) => {
                  const kitMinutes = publicKitMinutes(r);
                  return (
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
                        {kitMinutes !== undefined ? `Est. ${kitMinutes} min kit` : `Est. ${r.totalMinutes} min${r.kitMode ? ' scratch' : ''}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Kits & Pantry Bases */}
          {matchingProducts.length > 0 && (
            <div>
              <div className="meta-line" style={{ fontWeight: 600, marginBottom: '0.5rem' }}>
                Meal kits &amp; pantry bases
              </div>
              <div style={{ display: 'grid', gap: '0.3rem' }}>
                {matchingProducts.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="cmd-row"
                    onClick={() => {
                      if (p.category === 'Meal Kits') {
                        onSelectKit(p.id);
                      } else {
                        onOpenShopTarget('pantry');
                      }
                      onClose();
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem' }}>
                      <Package size={14} className="text-accent" />
                      <strong>{p.name}</strong>
                      <span className="meta-line">{p.servingsOrSize}</span>
                    </span>
                    <span className="meta-line">Preview</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Va Dunu Forge Cookware */}
          {matchingForge.length > 0 && (
            <div>
              <div className="meta-line" style={{ fontWeight: 600, marginBottom: '0.5rem' }}>
                Va Dunu Forge cookware
              </div>
              <div style={{ display: 'grid', gap: '0.3rem' }}>
                {matchingForge.map((f) => (
                  <button
                    key={f.sku}
                    type="button"
                    className="cmd-row"
                    onClick={() => {
                      onOpenShopTarget('forge', f.sku);
                      onClose();
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem' }}>
                      <Flame size={14} className="text-accent" />
                      <strong>{f.name}</strong>
                    </span>
                    <span className="meta-line">Concept</span>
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
                    onClick={() => {
                      onOpenPartnersTarget('host', { chefId: chef.id });
                      onClose();
                    }}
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
    </dialog>
  );
}
