import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { PANTRY_INGREDIENTS, TECHNIQUE_GUIDES } from '../data/pantryAndTechniques';
import { KITCHEN_EQUIPMENT } from '../data/principles';
import { RECIPE_BY_ID } from '../data/recipes';
import type { PantryIngredient } from '../types/cookbook';

interface PantryViewProps {
  onSelectRecipe: (id: string) => void;
}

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

export function PantryView({ onSelectRecipe }: PantryViewProps) {
  const [section, setSection] = useState<'encyclopedia' | 'techniques' | 'equipment'>('encyclopedia');
  const [category, setCategory] = useState<'All' | PantryIngredient['category']>('All');
  const [query, setQuery] = useState('');

  const filteredIngredients = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PANTRY_INGREDIENTS.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.localNames.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.flavorProfile.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  return (
    <main className="page-top-offset">
      <div className="container" style={{ paddingBottom: '5rem' }}>
        <header style={{ marginBottom: '2rem' }}>
          <h1 className="section-heading" style={{ fontSize: 'clamp(2.25rem, 4vw, 3.4rem)' }}>
            Build the Ghana kitchen
          </h1>
          <p className="section-intro">
            The pantry should reduce friction and make the next meal easier. Explore thirty core
            Ghanaian ingredients with honest diaspora substitution ladders, twelve foundational
            techniques, and equipment that earns its counter space.
          </p>
        </header>

        <div className="tab-strip" role="tablist" aria-label="Kitchen handbook sections">
          <button
            type="button"
            role="tab"
            aria-selected={section === 'encyclopedia'}
            className={`tab-item ${section === 'encyclopedia' ? 'active' : ''}`}
            onClick={() => setSection('encyclopedia')}
          >
            Ingredient encyclopedia ({PANTRY_INGREDIENTS.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'techniques'}
            className={`tab-item ${section === 'techniques' ? 'active' : ''}`}
            onClick={() => setSection('techniques')}
          >
            Technique handbook ({TECHNIQUE_GUIDES.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'equipment'}
            className={`tab-item ${section === 'equipment' ? 'active' : ''}`}
            onClick={() => setSection('equipment')}
          >
            Equipment that earns its place ({KITCHEN_EQUIPMENT.length})
          </button>
        </div>

        {section === 'encyclopedia' && (
          <>
            <div className="filter-bar">
              <div className="search-field">
                <Search size={16} />
                <label htmlFor="pantry-search" className="sr-only">
                  Search pantry ingredients
                </label>
                <input
                  id="pantry-search"
                  type="search"
                  className="search-input"
                  placeholder="Search prekese, hwentia, zomi, dawadawa, kontomire..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>

              <select
                aria-label="Filter ingredient category"
                className="select-control"
                value={category}
                onChange={(e) => setCategory(e.target.value as 'All' | PantryIngredient['category'])}
              >
                {PANTRY_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'All' ? 'All categories' : cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="recipe-index">
              {filteredIngredients.map((item) => (
                <article
                  key={item.id}
                  style={{
                    paddingBlock: '1.5rem',
                    borderBottom: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.55rem',
                  }}
                >
                  <div className="recipe-row-head">
                    <h2 className="subheading" style={{ fontSize: '1.15rem' }}>
                      {item.name}
                    </h2>
                    <span className="recipe-row-id">{item.id}</span>
                  </div>

                  <div className="meta-line">
                    {item.localNames}
                    {item.botanicalName ? ` · ${item.botanicalName}` : ''}
                  </div>

                  <p className="prose" style={{ margin: 0 }}>
                    {item.description}
                  </p>

                  <div className="meta-line">
                    <strong>Flavor:</strong> {item.flavorProfile}
                  </div>
                  <div className="meta-line">
                    <strong>Storage:</strong> {item.storage}
                  </div>
                  <div className="meta-line">
                    <strong>Working note:</strong> {item.workingNote}
                  </div>

                  <div
                    style={{
                      marginTop: '0.35rem',
                      paddingLeft: '0.9rem',
                      borderLeft: '2px solid var(--accent)',
                      fontSize: 'var(--text-sm)',
                      color: 'var(--text-muted)',
                      display: 'grid',
                      gap: '0.25rem',
                    }}
                  >
                    <div>
                      <strong>Preferred:</strong> {item.substitutions.preferred}
                    </div>
                    <div>
                      <strong>Acceptable:</strong> {item.substitutions.acceptable}
                    </div>
                    <div>
                      <strong>Emergency:</strong> {item.substitutions.emergency}
                    </div>
                  </div>

                  {item.usedInIds.length > 0 && (
                    <div className="meta-line" style={{ marginTop: '0.35rem' }}>
                      Used in:{' '}
                      {item.usedInIds.slice(0, 5).map((rId, idx) => {
                        const r = RECIPE_BY_ID[rId];
                        if (!r) return null;
                        return (
                          <span key={rId}>
                            {idx > 0 ? ', ' : ''}
                            <button
                              type="button"
                              onClick={() => onSelectRecipe(r.id)}
                              style={{
                                border: 0,
                                background: 'transparent',
                                padding: 0,
                                color: 'var(--accent)',
                                textDecoration: 'underline',
                                fontSize: 'var(--text-sm)',
                              }}
                            >
                              {r.title}
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </article>
              ))}
            </div>
          </>
        )}

        {section === 'techniques' && (
          <div className="recipe-index">
            {TECHNIQUE_GUIDES.map((tech) => (
              <article
                key={tech.id}
                style={{
                  paddingBlock: '1.5rem',
                  borderBottom: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.65rem',
                }}
              >
                <div className="recipe-row-head">
                  <h2 className="subheading" style={{ fontSize: '1.15rem' }}>
                    {tech.title}
                  </h2>
                  <span className="recipe-row-id">{tech.id}</span>
                </div>
                <p className="prose-muted" style={{ margin: 0 }}>
                  {tech.summary}
                </p>
                <ol style={{ margin: '0.25rem 0', paddingLeft: '1.25rem', display: 'grid', gap: '0.4rem' }}>
                  {tech.steps.map((st) => (
                    <li key={st} className="prose">
                      {st}
                    </li>
                  ))}
                </ol>
                <div className="step-checkpoint" style={{ marginTop: '0.25rem' }}>
                  <strong>Sensory readiness:</strong> {tech.sensoryCue}
                </div>
                <div className="meta-line">
                  <strong>Avoid:</strong> {tech.commonMistake}
                </div>
                <div className="meta-line">
                  Practice in:{' '}
                  {tech.relatedRecipeIds.map((rId, idx) => {
                    const r = RECIPE_BY_ID[rId];
                    if (!r) return null;
                    return (
                      <span key={rId}>
                        {idx > 0 ? ', ' : ''}
                        <button
                          type="button"
                          onClick={() => onSelectRecipe(r.id)}
                          style={{
                            border: 0,
                            background: 'transparent',
                            padding: 0,
                            color: 'var(--accent)',
                            textDecoration: 'underline',
                            fontSize: 'var(--text-sm)',
                          }}
                        >
                          {r.title}
                        </button>
                      </span>
                    );
                  })}
                </div>
              </article>
            ))}
          </div>
        )}

        {section === 'equipment' && (
          <div className="recipe-index">
            {KITCHEN_EQUIPMENT.map((eq) => (
              <article
                key={eq.name}
                style={{
                  paddingBlock: '1.35rem',
                  borderBottom: '1px solid var(--border-subtle)',
                }}
              >
                <h2 className="subheading" style={{ fontSize: '1.1rem', marginBottom: '0.35rem' }}>
                  {eq.name}
                </h2>
                <p className="prose-muted" style={{ margin: 0 }}>
                  {eq.purpose}
                </p>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
