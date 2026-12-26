import { designFoundations } from '@va-dunu/core';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  BookOpen,
  ChefHat,
  Clock,
  Flame,
  Globe,
  Leaf,
  MapPin,
  Package,
  QrCode,
  Search,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import type { GhanaRegionId, GlobalHub, GlobalHubId } from '@va-dunu/core';
import {
  searchCommandPalette,
  type CommandPaletteSectionTarget,
} from '../utils/commandPaletteSearch';
import { lidVerificationEnabled, mealKitPreview } from '../utils/mealKitPreview';
import { FormField } from './ui/FormField';
import { StatusNotice } from './ui/StatusNotice';
import { DINNER_PRESETS } from '@va-dunu/core';
import type { AppSection } from './SiteHeader';
import { ModalDialog } from './ModalDialog';
import { useStatusAnnouncer } from '../utils/useStatusAnnouncer';
import './CommandPaletteWayfinding.css';

function CommandPaletteStatusAnnouncement({ message }: { message: string }) {
  const { announce, clear } = useStatusAnnouncer();
  useEffect(() => {
    if (!message) {
      clear('polite');
      return;
    }
    announce(message);
  }, [announce, clear, message]);
  return null;
}

interface CommandPaletteModalProps {
  hub: GlobalHub;
  onClose: () => void;
  onNavigate: (section: AppSection) => void;
  onOpenChefStudio?: () => void;
  onSelectRecipe: (recipeId: string) => void;
  onSelectKit: (kitId: string) => void;
  onOpenShopTarget: (tab: 'kits' | 'bundle' | 'pantry') => void;
  onChangeHub: (hubId: GlobalHubId) => void;
  onOpenScanner: () => void;
  onLoadDinnerPreset: (presetId: string) => void;
  onSelectPantryIngredient?: (ingredientName: string) => void;
  onSelectTechnique?: (techniqueTitle: string) => void;
  onSelectRegion?: (regionId: GhanaRegionId) => void;
  onSelectGlossaryTerm?: (term: string) => void;
}

interface PaletteOption {
  id: string;
  optionId: string;
  kind: 'row' | 'expand';
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  meta?: string;
  tabularMeta?: boolean;
  onSelect: () => void;
}

interface PaletteGroup {
  id: string;
  label: string;
  total: number;
  showCount: boolean;
  items: PaletteOption[];
  expandOption?: PaletteOption;
}

const DEFAULT_LIMITS = {
  sections: 7,
  recipes: 6,
  pantry: 4,
  techniques: 4,
  atlasGlossary: 5,
  products: 4,
  hubs: 3,
} as const;

function sectionIcon(target: CommandPaletteSectionTarget): ReactNode {
  const size = designFoundations.icon.size.sm;
  switch (target) {
    case 'home':
      return <UtensilsCrossed size={size} className="text-accent" aria-hidden="true" />;
    case 'dinner':
      return <Clock size={size} className="text-accent" aria-hidden="true" />;
    case 'shop':
      return <Package size={size} className="text-accent" aria-hidden="true" />;
    case 'partners':
      return <Users size={size} className="text-accent" aria-hidden="true" />;
    case 'studio':
      return <ChefHat size={size} className="text-accent" aria-hidden="true" />;
    case 'atlas':
      return <MapPin size={size} className="text-accent" aria-hidden="true" />;
    case 'pantry':
      return <Leaf size={size} className="text-accent" aria-hidden="true" />;
  }
}

export function CommandPaletteModal({
  hub,
  onClose,
  onNavigate,
  onOpenChefStudio,
  onSelectRecipe,
  onSelectKit,
  onOpenShopTarget,
  onChangeHub,
  onOpenScanner,
  onLoadDinnerPreset,
  onSelectPantryIngredient,
  onSelectTechnique,
  onSelectRegion,
  onSelectGlossaryTerm,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [keyboardNavTick, setKeyboardNavTick] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const listboxId = useId();
  const navigatedRef = useRef(false);

  const q = query.trim();

  const searchResults = useMemo(
    () => searchCommandPalette(query, { activeHubId: hub.id, mealKitPreview }),
    [query, hub.id],
  );

  const groups = useMemo<PaletteGroup[]>(() => {
    const built: PaletteGroup[] = [];
    const makeId = (key: string) => `${listboxId}-opt-${key}`;
    const selectAndNavigate = (action: () => void) => {
      navigatedRef.current = true;
      action();
      onClose();
    };

    if (!q) {
      const quickItems: PaletteOption[] = DINNER_PRESETS.slice(0, 2).map((preset) => ({
        id: `preset-${preset.id}`,
        optionId: makeId(`preset-${preset.id}`),
        kind: 'row',
        icon: <Clock size={designFoundations.icon.size.sm} className="text-accent" aria-hidden="true" />,
        title: `Dinner clock: ${preset.name}`,
        meta: `${preset.dishes.length} synced dishes`,
        onSelect: () => selectAndNavigate(() => onLoadDinnerPreset(preset.id)),
      }));

      if (mealKitPreview) {
        quickItems.push({
          id: 'quick-bundle',
          optionId: makeId('quick-bundle'),
          kind: 'row',
          icon: <Package size={designFoundations.icon.size.sm} className="text-accent" aria-hidden="true" />,
          title: 'Build a 3-Box Ghana Feast Bundle',
          meta: 'Plan three sample boxes',
          onSelect: () => selectAndNavigate(() => onOpenShopTarget('bundle')),
        });
      }

      if (mealKitPreview && lidVerificationEnabled) {
        quickItems.push({
          id: 'quick-scanner',
          optionId: makeId('quick-scanner'),
          kind: 'row',
          icon: <QrCode size={designFoundations.icon.size.sm} className="text-accent" aria-hidden="true" />,
          title: 'Preview the kit lid scanner',
          meta: 'Live lid verification is not open',
          onSelect: () => {
            onClose();
            onOpenScanner();
          },
        });
      }

      built.push({
        id: 'quick',
        label: 'Quick actions',
        total: quickItems.length,
        showCount: false,
        items: quickItems,
      });
    }

    const pushExpandableGroup = <T,>(config: {
      id: string;
      label: string;
      pluralNoun: string;
      allItems: T[];
      limit: number;
      showCount?: boolean;
      toOption: (item: T) => PaletteOption;
    }) => {
      if (config.allItems.length === 0) return;
      const isExpanded = Boolean(expandedGroups[config.id]);
      const visible = isExpanded ? config.allItems : config.allItems.slice(0, config.limit);
      const hasHidden = !isExpanded && config.allItems.length > config.limit;
      built.push({
        id: config.id,
        label: config.label,
        total: config.allItems.length,
        showCount: config.showCount ?? true,
        items: visible.map(config.toOption),
        expandOption: hasHidden
          ? {
              id: `expand-${config.id}`,
              optionId: makeId(`expand-${config.id}`),
              kind: 'expand',
              title: `Show all ${config.allItems.length} ${config.pluralNoun}`,
              onSelect: () => {
                setExpandedGroups((prev) => ({ ...prev, [config.id]: true }));
              },
            }
          : undefined,
      });
    };

    pushExpandableGroup({
      id: 'sections',
      label: 'Jump to section',
      pluralNoun: 'sections',
      allItems: searchResults.sections,
      limit: DEFAULT_LIMITS.sections,
      showCount: Boolean(q),
      toOption: (entry) => ({
        id: entry.id,
        optionId: makeId(entry.id),
        kind: 'row',
        icon: sectionIcon(entry.target),
        title: entry.title,
        subtitle: entry.subtitle,
        meta: entry.meta,
        onSelect: () => selectAndNavigate(() => {
          if (entry.target === 'studio') {
            if (onOpenChefStudio) {
              onOpenChefStudio();
            } else {
              onNavigate('partners');
            }
            return;
          }
          onNavigate(entry.target);
        }),
      }),
    });

    pushExpandableGroup({
      id: 'recipes',
      label: 'Ghanaian dishes',
      pluralNoun: 'dishes',
      allItems: searchResults.recipes,
      limit: q ? DEFAULT_LIMITS.recipes : 5,
      toOption: (r) => ({
        id: `recipe-${r.id}`,
        optionId: makeId(`recipe-${r.id}`),
        kind: 'row',
        icon: <UtensilsCrossed size={designFoundations.icon.size.sm} className="text-accent" aria-hidden="true" />,
        title: r.title,
        subtitle: r.localName ? `(${r.localName})` : undefined,
        meta: r.hasKitMode && r.kitExpressMinutes !== undefined ? `Est. ${r.kitExpressMinutes} min kit` : `Est. ${r.totalMinutes} min`,
        tabularMeta: true,
        onSelect: () => selectAndNavigate(() => onSelectRecipe(r.id)),
      }),
    });

    pushExpandableGroup({
      id: 'pantry',
      label: 'Pantry ingredients',
      pluralNoun: 'ingredients',
      allItems: searchResults.pantry,
      limit: DEFAULT_LIMITS.pantry,
      toOption: (item) => ({
        id: `pantry-${item.id}`,
        optionId: makeId(`pantry-${item.id}`),
        kind: 'row',
        icon: <Leaf size={designFoundations.icon.size.sm} className="text-accent" aria-hidden="true" />,
        title: item.name,
        subtitle: item.localNames ? item.localNames.split(',')[0]?.trim() : undefined,
        meta: 'Pantry',
        onSelect: () => selectAndNavigate(() => {
          if (onSelectPantryIngredient) {
            onSelectPantryIngredient(item.name);
          } else {
            onNavigate('pantry');
          }
        }),
      }),
    });

    pushExpandableGroup({
      id: 'techniques',
      label: 'Techniques',
      pluralNoun: 'techniques',
      allItems: searchResults.techniques,
      limit: DEFAULT_LIMITS.techniques,
      toOption: (guide) => ({
        id: `technique-${guide.id}`,
        optionId: makeId(`technique-${guide.id}`),
        kind: 'row',
        icon: <Flame size={designFoundations.icon.size.sm} className="text-accent" aria-hidden="true" />,
        title: guide.title,
        meta: 'Technique',
        onSelect: () => selectAndNavigate(() => {
          if (onSelectTechnique) {
            onSelectTechnique(guide.title);
          } else {
            onNavigate('pantry');
          }
        }),
      }),
    });

    pushExpandableGroup({
      id: 'atlas-glossary',
      label: 'Glossary & Atlas',
      pluralNoun: 'entries',
      allItems: searchResults.atlasGlossary,
      limit: DEFAULT_LIMITS.atlasGlossary,
      toOption: (entry) =>
        entry.kind === 'region'
          ? {
              id: entry.id,
              optionId: makeId(entry.id),
              kind: 'row',
              icon: <MapPin size={designFoundations.icon.size.sm} className="text-accent" aria-hidden="true" />,
              title: entry.region.name,
              subtitle: entry.region.biomeLabel?.split('·')[0]?.trim(),
              meta: 'Atlas region',
              onSelect: () => selectAndNavigate(() => {
                if (onSelectRegion) {
                  onSelectRegion(entry.region.id);
                } else {
                  onNavigate('atlas');
                }
              }),
            }
          : {
              id: entry.id,
              optionId: makeId(entry.id),
              kind: 'row',
              icon: <BookOpen size={designFoundations.icon.size.sm} className="text-accent" aria-hidden="true" />,
              title: entry.term.term,
              subtitle: entry.term.meaning,
              meta: 'Glossary',
              onSelect: () => selectAndNavigate(() => {
                if (onSelectGlossaryTerm) {
                  onSelectGlossaryTerm(entry.term.term);
                } else {
                  onNavigate('atlas');
                }
              }),
            },
    });

    pushExpandableGroup({
      id: 'products',
      label: mealKitPreview ? 'Meal kits & pantry bases' : 'Pantry bases',
      pluralNoun: mealKitPreview ? 'items' : 'pantry bases',
      allItems: searchResults.products,
      limit: DEFAULT_LIMITS.products,
      toOption: (p) => ({
        id: `product-${p.id}`,
        optionId: makeId(`product-${p.id}`),
        kind: 'row',
        icon: <Package size={designFoundations.icon.size.sm} className="text-accent" aria-hidden="true" />,
        title: p.name,
        subtitle: p.servingsOrSize,
        meta: 'Preview',
        onSelect: () => selectAndNavigate(() => {
          if (p.category === 'Meal Kits') {
            onSelectKit(p.id);
          } else {
            onOpenShopTarget('pantry');
          }
        }),
      }),
    });

    pushExpandableGroup({
      id: 'hubs',
      label: 'Switch region & currency',
      pluralNoun: 'regions',
      allItems: searchResults.hubs,
      limit: q ? searchResults.hubs.length : DEFAULT_LIMITS.hubs,
      toOption: (h) => ({
        id: `hub-${h.id}`,
        optionId: makeId(`hub-${h.id}`),
        kind: 'row',
        icon: <Globe size={designFoundations.icon.size.sm} className="text-accent" aria-hidden="true" />,
        title: `Switch to ${h.name}`,
        subtitle: h.cities.slice(0, 3).join(', '),
        meta: `${h.currencyCode} · ${h.defaultUnit === 'metric' ? 'Metric' : 'U.S.'}`,
        tabularMeta: true,
        onSelect: () => {
          onChangeHub(h.id);
          onClose();
        },
      }),
    });

    return built;
  }, [
    q,
    listboxId,
    searchResults,
    expandedGroups,
    onClose,
    onNavigate,
    onOpenChefStudio,
    onSelectRecipe,
    onSelectKit,
    onOpenShopTarget,
    onChangeHub,
    onOpenScanner,
    onLoadDinnerPreset,
    onSelectPantryIngredient,
    onSelectTechnique,
    onSelectRegion,
    onSelectGlossaryTerm,
  ]);

  const flatOptions = useMemo(() => {
    const list: PaletteOption[] = [];
    for (const group of groups) {
      for (const item of group.items) list.push(item);
      if (group.expandOption) list.push(group.expandOption);
    }
    return list;
  }, [groups]);

  const optionIndexById = useMemo(
    () => new Map(flatOptions.map((option, index) => [option.optionId, index])),
    [flatOptions],
  );

  const safeActiveIndex = flatOptions.length > 0 ? Math.min(activeIndex, flatOptions.length - 1) : -1;
  const activeOption = safeActiveIndex >= 0 ? flatOptions[safeActiveIndex] : null;
  const noMatches = Boolean(q) && flatOptions.length === 0;
  const statusMessage = noMatches
    ? 'No matches. Try a dish, ingredient, technique, or region like jollof, prekese, or asanka.'
    : q
      ? `${flatOptions.length} ${flatOptions.length === 1 ? 'result' : 'results'} found.`
      : '';

  useEffect(() => {
    if (keyboardNavTick === 0 || !activeOption) return;
    optionRefs.current[activeOption.optionId]?.scrollIntoView({ block: 'nearest' });
  }, [keyboardNavTick, activeOption]);

  const clearSearch = () => {
    setQuery('');
    setActiveIndex(0);
    setExpandedGroups({});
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
        if (flatOptions.length > 0) {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setActiveIndex((current) => {
              const clamped = Math.min(current, flatOptions.length - 1);
              return (clamped + 1) % flatOptions.length;
            });
            setKeyboardNavTick((tick) => tick + 1);
            return;
          }
          if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActiveIndex((current) => {
              const clamped = Math.min(current, flatOptions.length - 1);
              return (clamped - 1 + flatOptions.length) % flatOptions.length;
            });
            setKeyboardNavTick((tick) => tick + 1);
            return;
          }
          if (event.key === 'Home') {
            event.preventDefault();
            setActiveIndex(0);
            setKeyboardNavTick((tick) => tick + 1);
            return;
          }
          if (event.key === 'End') {
            event.preventDefault();
            setActiveIndex(flatOptions.length - 1);
            setKeyboardNavTick((tick) => tick + 1);
            return;
          }
          if (event.key === 'Enter' && document.activeElement === inputRef.current && activeOption) {
            event.preventDefault();
            activeOption.onSelect();
            return;
          }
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
    >
      <div className="modal-shell command-palette-shell">
        <div className="command-palette-head">
          <FormField
            label="Search Va Dunu"
            hideLabel
            density="compact"
            leadingIcon={<Search size={designFoundations.icon.size.lg} className="text-accent" />}
            className="command-palette-field"
          >
            <input
              ref={inputRef}
              type="search"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={flatOptions.length > 0}
              aria-controls={flatOptions.length > 0 ? listboxId : undefined}
              aria-activedescendant={activeOption?.optionId}
              aria-label="Search Va Dunu"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
                setExpandedGroups({});
              }}
              placeholder="Search dishes, ingredients, techniques, or regions…"
              className="command-palette-input"
            />
          </FormField>
          {query && (
            <button type="button" className="icon-control command-palette-clear" onClick={clearSearch}>
              Clear
            </button>
          )}
          <button type="button" className="icon-control command-palette-close" onClick={onClose} aria-label="Close search">
            <X size={designFoundations.icon.size.md} aria-hidden="true" />
          </button>
        </div>

        <div className="command-palette-results">
          <CommandPaletteStatusAnnouncement message={statusMessage} />
          {noMatches && (
            <StatusNotice tone="neutral" compact role="none" className="command-palette-empty">
              No matches. Try a dish, ingredient, technique, or region like jollof, prekese, or asanka.
            </StatusNotice>
          )}

          {flatOptions.length > 0 && (
            <div id={listboxId} role="listbox" aria-label="Search results" className="command-palette-listbox">
              {groups.map((group) => {
                const headingId = `${listboxId}-group-${group.id}`;
                return (
                  <div key={group.id} role="group" aria-labelledby={headingId} className="command-palette-group">
                    <div id={headingId} role="presentation" className="meta-line command-palette-group-heading">
                      {group.showCount ? `${group.label} (${group.total})` : group.label}
                    </div>
                    <div className="command-palette-group-items">
                      {group.items.map((option) => {
                        const index = optionIndexById.get(option.optionId) ?? -1;
                        const isActive = index === safeActiveIndex;
                        return (
                          <button
                            key={option.id}
                            ref={(node) => {
                              optionRefs.current[option.optionId] = node;
                            }}
                            id={option.optionId}
                            type="button"
                            role="option"
                            aria-selected={isActive}
                            tabIndex={-1}
                            className={`cmd-row${isActive ? ' is-active' : ''}`}
                            onMouseEnter={() => {
                              if (index >= 0) setActiveIndex(index);
                            }}
                            onClick={option.onSelect}
                          >
                            <span className="cmd-row-main">
                              {option.icon}
                              <strong>{option.title}</strong>
                              {option.subtitle && (
                                <span className="meta-line cmd-row-subtitle">{option.subtitle}</span>
                              )}
                            </span>
                            <span className="cmd-row-trailing">
                              {option.meta && (
                                <span className={`meta-line${option.tabularMeta ? ' tabular' : ''}`}>
                                  {option.meta}
                                </span>
                              )}
                              {isActive && (
                                <kbd className="cmd-return-badge" aria-hidden="true">↵</kbd>
                              )}
                            </span>
                          </button>
                        );
                      })}
                      {group.expandOption && (() => {
                        const expand = group.expandOption;
                        const index = optionIndexById.get(expand.optionId) ?? -1;
                        const isActive = index === safeActiveIndex;
                        return (
                          <button
                            key={expand.id}
                            ref={(node) => {
                              optionRefs.current[expand.optionId] = node;
                            }}
                            id={expand.optionId}
                            type="button"
                            role="option"
                            aria-selected={isActive}
                            tabIndex={-1}
                            className={`command-palette-expand${isActive ? ' is-active' : ''}`}
                            onMouseEnter={() => {
                              if (index >= 0) setActiveIndex(index);
                            }}
                            onClick={() => {
                              expand.onSelect();
                              inputRef.current?.focus({ preventScroll: true });
                            }}
                          >
                            <span>{expand.title}</span>
                            {isActive && (
                              <kbd className="cmd-return-badge" aria-hidden="true">↵</kbd>
                            )}
                          </button>
                        );
                      })()}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <footer className="command-palette-footer" aria-hidden="true">
          <span>↑↓ Navigate</span>
          <span>·</span>
          <span>↵ Open</span>
          <span>·</span>
          <span>Esc Close</span>
        </footer>
      </div>
    </ModalDialog>
  );
}
