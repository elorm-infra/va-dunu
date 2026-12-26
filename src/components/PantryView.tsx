import { useEffect, useId, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { PANTRY_INGREDIENTS } from '@va-dunu/core';
import { PantryEquipment } from './PantryEquipment';
import { TomatoBaseWays } from './TomatoBaseWays';
import { PantryTechniques } from './PantryTechniques';
import { PronounceButton } from './PronounceButton';
import { ContextualDisclosure } from './ContextualDisclosure';
import { TabList } from './TabList';
import { EmptyState } from './EmptyState';
import { FormField } from './ui/FormField';
import { RECIPE_SUMMARY_BY_ID } from '../data/recipeSummaries';
import type { PantryIngredient } from '@va-dunu/core';
import {
  designFoundations,
  getPantryPhraseFallbackIds,
  makePantryClipId,
  speakPronunciation,
  stopSpeech,
} from '@va-dunu/core';
import {
  currentUrl,
  scheduleViewportClampedFocus,
  writeHistoryStateKey,
} from '../utils/historyState';
import './PantryView.css';


const PANTRY_CATEGORIES: ('All' | PantryIngredient['category'])[] = [
  'All',
  'Oils & Fats',
  'Seafood & Umami',
  'Spices & Aromatics',
  'Peppers',
  'Starches & Legumes',
  'Greens & Produce',
  'Beverage Botanicals',
];

const PANTRY_SHORTCUTS = ['Prekese', 'Zomi', 'Kontomire'] as const;

type PantryCategory = typeof PANTRY_CATEGORIES[number];
type PantryReturn = {
  url: string; query: string; category: PantryCategory;
  ingredient: string; recipe: string; expanded: boolean;
};
const RETURN_KEY = 'vaDunuPantryReturnV1';
const recipeLinkId = (ingredient: string, recipe: string) => `pantry-${ingredient}-${recipe}`;

function readPantryReturn(): PantryReturn | null {
  const saved = window.history.state?.[RETURN_KEY] as Partial<PantryReturn> | undefined;
  const ingredient = PANTRY_INGREDIENTS.find(item => item.id === saved?.ingredient);
  return saved && saved.url === currentUrl() && typeof saved.query === 'string'
    && saved.query.length <= 512 && saved.category && PANTRY_CATEGORIES.includes(saved.category)
    && typeof saved.expanded === 'boolean' && typeof saved.recipe === 'string'
    && ingredient?.usedInIds.includes(saved.recipe) && Object.hasOwn(RECIPE_SUMMARY_BY_ID, saved.recipe)
    ? saved as PantryReturn : null;
}


export type PantryTarget =
  | { section: 'encyclopedia'; query: string; nonce: number }
  | { section: 'techniques'; query: string; nonce: number };

interface PantryViewProps {
  target?: PantryTarget | null;
  onConsumeTarget?: (nonce: number) => void;
}

export function PantryView({ target, onConsumeTarget }: PantryViewProps = {}) {
  const sectionTabsId = useId();
  const [appliedTargetNonce, setAppliedTargetNonce] = useState<number | null>(() => target?.nonce ?? null);
  const [section, setSection] = useState<'encyclopedia' | 'techniques' | 'equipment'>(
    () => target?.section ?? 'encyclopedia',
  );
  const [returnTo] = useState(readPantryReturn);
  const [category, setCategory] = useState<PantryCategory>(
    () => (target ? 'All' : returnTo?.category ?? 'All'),
  );
  const [query, setQuery] = useState(
    () => (target?.section === 'encyclopedia' ? target.query : returnTo?.query ?? ''),
  );
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  if (target && target.nonce !== appliedTargetNonce) {
    setAppliedTargetNonce(target.nonce);
    setSection(target.section);
    if (target.section === 'encyclopedia') {
      setCategory('All');
      setQuery(target.query);
    }
  }

  useEffect(() => () => stopSpeech(), []);

  useEffect(() => {
    if (!target || target.section !== 'encyclopedia') return;
    const { nonce } = target;
    const frame = requestAnimationFrame(() => {
      const searchInput = document.getElementById('pantry-search');
      searchInput?.focus({ preventScroll: true });
      const firstEntry = document.querySelector<HTMLElement>('.pantry-entry');
      firstEntry?.scrollIntoView({ block: 'center' });
      onConsumeTarget?.(nonce);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, onConsumeTarget]);

  const handleSpeakIngredient = (item: PantryIngredient) => {
    if (speakingId === item.id) {
      stopSpeech();
      setSpeakingId(null);
      return;
    }
    const localLead = item.localNames
      .split(',')[0]
      ?.replace(/\([^)]*\)/g, '')
      .split('/')[0]
      ?.trim();
    const spokenLabel = localLead && !item.name.toLowerCase().includes(localLead.toLowerCase())
      ? `${item.name}, ${localLead}`
      : item.name;
    setSpeakingId(item.id);
    speakPronunciation(spokenLabel, {
      clipId: makePantryClipId(item.id),
      fallbackClipIds: getPantryPhraseFallbackIds(item.name, item.localNames),
      isShortPhrase: true,
      onEnd: () => {
        setSpeakingId((current) => (current === item.id ? null : current));
      },
    });
  };

  useEffect(() => {
    if (!returnTo) return;
    writeHistoryStateKey(RETURN_KEY, null);
    // A restored browser scroll offset can be stale at another viewport size.
    return scheduleViewportClampedFocus(
      () => document.getElementById(recipeLinkId(returnTo.ingredient, returnTo.recipe))
        ?? document.getElementById('pantry-search'),
    );
  }, [returnTo]);

  const filteredIngredients = useMemo(() => {
    const q = query.trim().toLowerCase();
    const directMatch = (item: PantryIngredient) =>
      item.name.toLowerCase().includes(q) || item.localNames.toLowerCase().includes(q);
    const matches = PANTRY_INGREDIENTS.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (!q) return true;
      return (
        directMatch(item) ||
        item.description.toLowerCase().includes(q) ||
        item.flavorProfile.toLowerCase().includes(q) ||
        Object.values(item.substitutions).some((swap) => swap.toLowerCase().includes(q)) ||
        item.usedInIds.some((id) => RECIPE_SUMMARY_BY_ID[id]?.title.toLowerCase().includes(q))
      );
    });
    return q ? matches.sort((a, b) => Number(directMatch(b)) - Number(directMatch(a))) : matches;
  }, [category, query]);

  return (
    <main id="main-content" tabIndex={-1} className="page-top-offset pantry-page">
      <div className="container pantry-container">
        {section === 'encyclopedia' && (
          <header className="pantry-masthead">
            <div className="pantry-title">
              <p className="pantry-kicker">The kitchen field guide</p>
              <h1>Ghanaian Pantry</h1>
              <p>What to look for, what to swap, and how to cook with it.</p>
            </div>
            <div className="pantry-lookup">
              <FormField
                id="pantry-search"
                label="Search pantry ingredients"
                leadingIcon={<Search size={designFoundations.icon.size.lg} aria-hidden="true" />}
                className="pantry-search-field"
              >
                <input
                  id="pantry-search"
                  type="search"
                  value={query}
                  placeholder="Ingredient, swap, or dish"
                  onChange={(event) => setQuery(event.target.value)}
                />
              </FormField>
              <div className="pantry-shortcuts" aria-label="Quick searches" role="group">
                {PANTRY_SHORTCUTS.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => { setCategory('All'); setQuery(name); }}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>
          </header>
        )}

        <TabList<'encyclopedia' | 'techniques' | 'equipment'>
          variant="strip"
          className="pantry-sections"
          idPrefix={sectionTabsId}
          ariaLabel="Kitchen handbook sections"
          value={section}
          onChange={(nextSection) => {
            if (target) {
              onConsumeTarget?.(target.nonce);
            }
            setSection(nextSection);
          }}
          tabs={[
            {
              value: 'encyclopedia',
              label: 'Ingredients',
              id: `${sectionTabsId}-tab-encyclopedia`,
              panelId: `${sectionTabsId}-panel-encyclopedia`,
            },
            {
              value: 'techniques',
              label: 'Techniques',
              id: `${sectionTabsId}-tab-techniques`,
              panelId: `${sectionTabsId}-panel-techniques`,
            },
            {
              value: 'equipment',
              label: 'Equipment',
              id: `${sectionTabsId}-tab-equipment`,
              panelId: `${sectionTabsId}-panel-equipment`,
            },
          ]}
        />

        {section === 'encyclopedia' && (
          <div
            id={`${sectionTabsId}-panel-encyclopedia`}
            role="tabpanel"
            aria-labelledby={`${sectionTabsId}-tab-encyclopedia`}
          >
            {!query.trim() && category === 'All' && <TomatoBaseWays />}
            <div className="pantry-results-bar">
              <p className="meta-line" role="status">
                {filteredIngredients.length} {filteredIngredients.length === 1 ? 'ingredient' : 'ingredients'}
                {query.trim() ? <> for <strong>“{query.trim()}”</strong></> : null}
              </p>
              <div className="pantry-results-actions">
                {(Boolean(query.trim()) || category !== 'All') && (
                  <button
                    type="button"
                    className="pantry-results-clear"
                    onClick={() => {
                      setQuery('');
                      setCategory('All');
                      document.getElementById('pantry-search')?.focus();
                    }}
                  >
                    Clear filters
                  </button>
                )}
                <FormField
                  id="pantry-category-filter"
                  label="Filter ingredient category"
                  hideLabel
                  density="compact"
                >
                  <select
                    id="pantry-category-filter"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as PantryCategory)}
                  >
                    {PANTRY_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat === 'All' ? 'All categories' : cat}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>
            </div>

            {filteredIngredients.length === 0 && (
              <EmptyState
                variant="card"
                headingLevel="h2"
                icon={<Search size={designFoundations.icon.size.md} aria-hidden="true" />}
                title="No ingredients match"
                body="Try another name, substitution, or dish, or clear your filters."
                action={{
                  label: 'Clear search and filters',
                  onClick: () => {
                    setQuery('');
                    setCategory('All');
                    document.getElementById('pantry-search')?.focus();
                  },
                }}
                suggestions={{
                  label: 'Or try:',
                  items: PANTRY_SHORTCUTS.map((name) => ({
                    label: name,
                    onClick: () => {
                      setCategory('All');
                      setQuery(name);
                    },
                  })),
                }}
              />
            )}
            <div className="pantry-entries">
              {filteredIngredients.map((item) => (
                <article key={item.id} className="pantry-entry">
                  <div className="pantry-entry-head">
                    <p className="pantry-entry-category">{item.category}</p>
                    <h2>{item.name}</h2>
                    <div className="pantry-entry-names-row">
                      <p className="pantry-entry-names">{item.localNames}</p>
                      <PronounceButton
                        term={item.name}
                        playing={speakingId === item.id}
                        activeLabel="Stop"
                        className="pantry-listen-btn"
                        iconSize={designFoundations.icon.size.md}
                        onClick={() => handleSpeakIngredient(item)}
                      />
                    </div>
                  </div>

                  <section className="pantry-swaps" aria-label={`Substitutions for ${item.name}`}>
                    <h3>Can’t find it?</h3>
                    <p>{item.substitutions.acceptable}</p>
                  </section>

                  <ContextualDisclosure
                    className="pantry-entry-details"
                    open={returnTo?.ingredient === item.id && returnTo.expanded}
                    summary="Buying, using & storing"
                    context={item.name}
                  >
                    <p>{item.description}</p>
                    <dl>
                      <div><dt>Look for</dt><dd>{item.substitutions.preferred}</dd></div>
                      <div><dt>Last resort</dt><dd>{item.substitutions.emergency}</dd></div>
                      <div><dt>How to use it</dt><dd>{item.workingNote}</dd></div>
                      <div><dt>Flavor</dt><dd>{item.flavorProfile}</dd></div>
                      <div><dt>Store it</dt><dd>{item.storage}</dd></div>
                      {item.botanicalName && <div><dt>Botanical name</dt><dd><i>{item.botanicalName}</i></dd></div>}
                    </dl>
                  </ContextualDisclosure>

                  {item.usedInIds.some((rId) => RECIPE_SUMMARY_BY_ID[rId]) && (
                    <div className="pantry-used-in">
                      <p>Cook with it</p>
                      <ul>
                        {item.usedInIds.slice(0, 5).map((rId) => {
                          const r = RECIPE_SUMMARY_BY_ID[rId];
                          return r ? (
                            <li key={rId}>
                              <a
                                id={recipeLinkId(item.id, r.id)}
                                className="pantry-recipe-link"
                                href={`#/recipe/${r.id}`}
                                onClick={(event) => {
                                  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                                  writeHistoryStateKey(RETURN_KEY, {
                                    url: currentUrl(), query: query.slice(0, 512), category,
                                    ingredient: item.id, recipe: r.id,
                                    expanded: event.currentTarget.closest('article')?.querySelector('details')?.open ?? false,
                                  } satisfies PantryReturn);
                                }}
                              >
                                {r.title}
                              </a>
                            </li>
                          ) : null;
                        })}
                      </ul>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </div>
        )}

        {section === 'techniques' && (
          <div
            id={`${sectionTabsId}-panel-techniques`}
            role="tabpanel"
            aria-labelledby={`${sectionTabsId}-tab-techniques`}
          >
            <PantryTechniques
              targetQuery={target?.section === 'techniques' ? target.query : undefined}
              targetNonce={target?.section === 'techniques' ? target.nonce : undefined}
              onConsumeTarget={onConsumeTarget}
            />
          </div>
        )}

        {section === 'equipment' && (
          <div
            id={`${sectionTabsId}-panel-equipment`}
            role="tabpanel"
            aria-labelledby={`${sectionTabsId}-tab-equipment`}
          >
            <PantryEquipment />
          </div>
        )}
      </div>
    </main>
  );
}
