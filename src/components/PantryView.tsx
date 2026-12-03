import { useMemo, useState } from 'react';
import { ArrowRight, ExternalLink, Flame, Info, Search, ShieldCheck } from 'lucide-react';
import { PANTRY_INGREDIENTS, TECHNIQUE_GUIDES } from '../data/pantryAndTechniques';
import {
  KITCHEN_EQUIPMENT,
  resolveEquipmentAffiliateUrl,
  type EquipmentMonetizationPath,
} from '../data/principles';
import { RECIPE_BY_ID } from '../data/recipes';
import type { PantryIngredient } from '../types/cookbook';

interface PantryViewProps {
  onSelectRecipe: (id: string) => void;
  onOpenForgeShop?: (forgeSku?: string) => void;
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

const AMAZON_ASSOCIATE_TAG =
  (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_AMAZON_AFFILIATE_TAG || 'vadunu-20';

export function PantryView({ onSelectRecipe, onOpenForgeShop }: PantryViewProps) {
  const [section, setSection] = useState<'encyclopedia' | 'techniques' | 'equipment'>('encyclopedia');
  const [category, setCategory] = useState<'All' | PantryIngredient['category']>('All');
  const [equipmentFilter, setEquipmentFilter] = useState<'all' | EquipmentMonetizationPath>('all');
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

  const ownBrandCount = useMemo(
    () => KITCHEN_EQUIPMENT.filter((e) => e.monetization === 'own-brand').length,
    []
  );
  const affiliateCount = useMemo(
    () => KITCHEN_EQUIPMENT.filter((e) => e.monetization === 'affiliate').length,
    []
  );
  const filteredEquipment = useMemo(
    () =>
      equipmentFilter === 'all'
        ? KITCHEN_EQUIPMENT
        : KITCHEN_EQUIPMENT.filter((e) => e.monetization === equipmentFilter),
    [equipmentFilter]
  );

  return (
    <main className="page-top-offset">
      <div className="container" style={{ paddingBottom: '5rem' }}>
        <header style={{ marginBottom: '2rem' }}>
          <h1 className="section-heading" style={{ fontSize: 'clamp(2.25rem, 4vw, 3.4rem)' }}>
            Build the Ghana kitchen
          </h1>
          <p className="section-intro">
            A thoughtful pantry makes every Ghanaian meal effortless. Explore{' '}
            {PANTRY_INGREDIENTS.length} core Ghanaian ingredients with honest diaspora
            substitutions, {TECHNIQUE_GUIDES.length} foundational techniques, and{' '}
            {KITCHEN_EQUIPMENT.length} pieces of cookware and tools that earn their counter space.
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
                    <span className="recipe-row-id">{item.category}</span>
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
                  <span className="recipe-row-id">{tech.category}</span>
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
          <section aria-label="Recommended kitchen equipment and affiliate disclosure" style={{ display: 'grid', gap: '1.5rem' }}>
            {/* Unavoidable FTC 16 CFR Part 255 Plain-English Disclosure Banner */}
            <aside className="ftc-disclosure-banner" role="note" aria-label="Affiliate and own-brand disclosure">
              <Info size={18} style={{ flexShrink: 0, marginTop: '2px', color: 'var(--accent)' }} />
              <div style={{ display: 'grid', gap: '0.25rem' }}>
                <strong style={{ fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>
                  About our equipment links
                </strong>
                <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-muted)', lineHeight: 1.55 }}>
                  Forge equipment is shown as concept previews and isn’t available to buy. Retailer links go to third-party sites, with their own prices and terms. We may earn a commission on links marked “Paid link.”
                </p>
              </div>
            </aside>

            {/* Hybrid Split Filter */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
              <div className="segmented-control" role="group" aria-label="Filter equipment by source">
                <button
                  type="button"
                  className={`segmented-option ${equipmentFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setEquipmentFilter('all')}
                >
                  All gear ({KITCHEN_EQUIPMENT.length})
                </button>
                <button
                  type="button"
                  className={`segmented-option ${equipmentFilter === 'own-brand' ? 'active' : ''}`}
                  onClick={() => setEquipmentFilter('own-brand')}
                >
                  Va Dunu Forge ({ownBrandCount})
                </button>
                <button
                  type="button"
                  className={`segmented-option ${equipmentFilter === 'affiliate' ? 'active' : ''}`}
                  onClick={() => setEquipmentFilter('affiliate')}
                >
                  Partner appliances &amp; tools ({affiliateCount})
                </button>
              </div>
              <span className="meta-line">
                Forge concepts are not for sale · Third-party links marked <strong>Paid link</strong>
              </span>
            </div>

            {/* Hybrid Equipment Cards */}
            <div className="equipment-grid">
              {filteredEquipment.map((eq) => {
                const isOwnBrand = eq.monetization === 'own-brand';
                return (
                  <article
                    key={eq.id}
                    className={`equipment-card ${isOwnBrand ? 'is-own-brand' : 'is-affiliate'}`}
                  >
                    <div className="equipment-card-head">
                      <span className={`equipment-path-pill ${isOwnBrand ? 'own' : 'partner'}`}>
                        {isOwnBrand ? (
                          <>
                            <Flame size={12} /> Va Dunu Own Brand
                          </>
                        ) : (
                          <>
                            <ShieldCheck size={12} /> Curated Partner Gear
                          </>
                        )}
                      </span>
                      <span className="tabular equipment-price-tag">{eq.priceRangeLabel}</span>
                    </div>

                    <div>
                      <div className="meta-line" style={{ fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>
                        {eq.slot}
                      </div>
                      <h2 className="subheading" style={{ fontSize: '1.2rem', marginTop: '0.2rem', marginBottom: '0.35rem' }}>
                        {eq.recommendedProduct}
                      </h2>
                      <p className="prose-muted" style={{ margin: 0, fontSize: 'var(--text-sm)' }}>
                        {eq.purpose}
                      </p>
                    </div>

                    <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-primary)', lineHeight: 1.5, borderLeft: '2px solid var(--border-strong)', paddingLeft: '0.75rem' }}>
                      {eq.whyItEarnsItsPlace}
                    </p>

                    <div className="equipment-card-actions">
                      {isOwnBrand ? (
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() => {
                            if (onOpenForgeShop) {
                              onOpenForgeShop(eq.forgeSku);
                            } else {
                              window.location.hash = eq.forgeSku ? `#/shop/${eq.forgeSku}` : '#/shop';
                            }
                          }}
                        >
                          View Forge concept <ArrowRight size={15} />
                        </button>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', width: '100%' }}>
                          {(eq.affiliateOffers || []).map((offer, idx) => (
                            <div key={offer.retailer} className="affiliate-cta-row">
                              <a
                                href={resolveEquipmentAffiliateUrl(offer.url, AMAZON_ASSOCIATE_TAG)}
                                target="_blank"
                                rel="sponsored noopener noreferrer"
                                className={idx === 0 ? 'btn-secondary' : 'affiliate-secondary-link'}
                                style={idx === 0 ? { flex: '1 1 auto' } : undefined}
                              >
                                <span>{offer.label}</span>
                                <ExternalLink size={14} />
                              </a>
                              <span className="paid-link-tag" title={`${offer.programNote} · ${offer.commissionNote}`}>
                                Paid link
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
