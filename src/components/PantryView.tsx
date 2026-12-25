import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { PANTRY_INGREDIENTS } from '@va-dunu/core';
import { PantryEquipment } from './PantryEquipment';
import { TomatoBaseWays } from './TomatoBaseWays';
import { PantryTechniques } from './PantryTechniques';
import { PronounceButton } from './PronounceButton';
import { ContextualDisclosure } from './ContextualDisclosure';
import { RECIPE_BY_ID } from '../data/recipes';
import type { PantryIngredient } from '@va-dunu/core';
import {
  getPantryPhraseFallbackIds,
  makePantryClipId,
  speakPronunciation,
  stopSpeech,
} from '@va-dunu/core';
import './PantryView.css';
import { designFoundations } from '../../packages/core/src/design/tokens';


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
const currentUrl = () => window.location.pathname + window.location.search + window.location.hash;
const recipeLinkId = (ingredient: string, recipe: string) => `pantry-${ingredient}-${recipe}`;

function readPantryReturn(): PantryReturn | null {
  const saved = window.history.state?.[RETURN_KEY] as Partial<PantryReturn> | undefined;
  const ingredient = PANTRY_INGREDIENTS.find(item => item.id === saved?.ingredient);
  return saved && saved.url === currentUrl() && typeof saved.query === 'string'
    && saved.query.length <= 512 && saved.category && PANTRY_CATEGORIES.includes(saved.category)
    && typeof saved.expanded === 'boolean' && typeof saved.recipe === 'string'
    && ingredient?.usedInIds.includes(saved.recipe) && Object.hasOwn(RECIPE_BY_ID, saved.recipe)
    ? saved as PantryReturn : null;
}

function rememberPantryReturn(checkpoint: PantryReturn | null) {
  try {
    const state = { ...window.history.state };
    if (checkpoint) state[RETURN_KEY] = checkpoint;
    else delete state[RETURN_KEY];
    window.history.replaceState(state, '');
  } catch { /* Following an ordinary recipe link must still work. */ }
}


export type PantryTarget =
  | { section: 'encyclopedia'; query: string; nonce: number }
  | { section: 'techniques'; query: string; nonce: number };

interface PantryViewProps {
  target?: PantryTarget | null;
}

export function PantryView({ target }: PantryViewProps = {}) {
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

  useEffect(() => () => stopSpeech(), []);

  useEffect(() => {
    if (!target || target.section !== 'encyclopedia') return;
    const frame = requestAnimationFrame(() => {
      const searchInput = document.getElementById('pantry-search');
      searchInput?.focus({ preventScroll: true });
      const firstEntry = document.querySelector<HTMLElement>('.pantry-entry');
      firstEntry?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [target]);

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
    rememberPantryReturn(null);
    const frame = requestAnimationFrame(() => {
      const link = document.getElementById(recipeLinkId(returnTo.ingredient, returnTo.recipe));
      const target = link ?? document.getElementById('pantry-search');
      target?.focus({ preventScroll: true });
      // A restored browser scroll offset can be stale at another viewport size.
      if (target) {
        const bounds = target.getBoundingClientRect();
        if (bounds.top < window.innerHeight * 0.2 || bounds.bottom > window.innerHeight * 0.78) {
          target.scrollIntoView({ block: 'center' });
        }
      }
    });
    return () => cancelAnimationFrame(frame);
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
        item.usedInIds.some((id) => RECIPE_BY_ID[id]?.title.toLowerCase().includes(q))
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
              <label htmlFor="pantry-search">Search pantry ingredients</label>
              <div className="pantry-search">
                <Search size={designFoundations.icon.size.lg} aria-hidden="true" />
                <input
                  id="pantry-search"
                  type="search"
                  value={query}
                  placeholder="Ingredient, swap, or dish"
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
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

        <div className="tab-strip pantry-sections" role="group" aria-label="Kitchen handbook sections">
          <button
            type="button"
            aria-pressed={section === 'encyclopedia'}
            className={`tab-item ${section === 'encyclopedia' ? 'active' : ''}`}
            onClick={() => setSection('encyclopedia')}
          >
            Ingredients
          </button>
          <button
            type="button"
            aria-pressed={section === 'techniques'}
            className={`tab-item ${section === 'techniques' ? 'active' : ''}`}
            onClick={() => setSection('techniques')}
          >
            Techniques
          </button>
          <button
            type="button"
            aria-pressed={section === 'equipment'}
            className={`tab-item ${section === 'equipment' ? 'active' : ''}`}
            onClick={() => setSection('equipment')}
          >
            Equipment
          </button>
        </div>

        {section === 'encyclopedia' && (
          <>
            {!query.trim() && category === 'All' && <TomatoBaseWays />}
            <div className="pantry-results-bar">
              <p role="status">
                {filteredIngredients.length} {filteredIngredients.length === 1 ? 'ingredient' : 'ingredients'}
                {query.trim() ? <> for <strong>“{query.trim()}”</strong></> : null}
              </p>
              <select
                aria-label="Filter ingredient category"
                className="select-control"
                value={category}
                onChange={(e) => setCategory(e.target.value as PantryCategory)}
              >
                {PANTRY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'All' ? 'All categories' : cat}
                  </option>
                ))}
              </select>
            </div>

            {filteredIngredients.length === 0 && (
              <div className="pantry-empty">
                <h2>No ingredients match</h2>
                <p>Try another name, substitution, or dish, or clear your filters.</p>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setQuery('');
                    setCategory('All');
                    document.getElementById('pantry-search')?.focus();
                  }}
                >
                  Clear search and filters
                </button>
              </div>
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

                  {item.usedInIds.some((rId) => RECIPE_BY_ID[rId]) && (
                    <div className="pantry-used-in">
                      <p>Cook with it</p>
                      <ul>
                        {item.usedInIds.slice(0, 5).map((rId) => {
                          const r = RECIPE_BY_ID[rId];
                          return r ? (
                            <li key={rId}>
                              <a
                                id={recipeLinkId(item.id, r.id)}
                                className="pantry-recipe-link"
                                href={`#/recipe/${r.id}`}
                                onClick={(event) => {
                                  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                                  rememberPantryReturn({
                                    url: currentUrl(), query: query.slice(0, 512), category,
                                    ingredient: item.id, recipe: r.id,
                                    expanded: event.currentTarget.closest('article')?.querySelector('details')?.open ?? false,
                                  });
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
          </>
        )}

        {section === 'techniques' && (
          <PantryTechniques
            targetQuery={target?.section === 'techniques' ? target.query : undefined}
            targetNonce={target?.section === 'techniques' ? target.nonce : undefined}
          />
        )}

        {section === 'equipment' && <PantryEquipment />}
      </div>
    </main>
  );
}
