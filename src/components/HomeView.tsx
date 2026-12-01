import { useMemo, useState } from 'react';
import { ArrowRight, Flame, Search } from 'lucide-react';
import { ALL_RECIPES, FEATURED_SPREAD_IDS, RECIPE_BY_ID } from '../data/recipes';
import { HOSTING_PLAYBOOKS } from '../data/playbooks';
import type { BookPart, GhanaRegionId, HeatLevel, Recipe, RecipeFamily } from '../types/cookbook';
import { formatMinutesReadable } from '../utils/formatters';
import type { AppSection } from './SiteHeader';

interface HomeViewProps {
  onSelectRecipe: (recipeId: string) => void;
  onNavigate: (section: AppSection) => void;
  onOpenPlaybook: (playbookId: string) => void;
  testVerdicts: Record<string, string>;
}

const BOOK_PARTS: ('All' | BookPart)[] = [
  'All',
  'Foundations',
  'Rice & Beans',
  'Starches & Sides',
  'Soups & Stews',
  'Fish & Meat',
  'Street Food & Sweets',
  'Fire Table',
  'The Bar',
];

const FAMILIES: ('All' | RecipeFamily)[] = [
  'All',
  'Ghana Canon',
  'Addae-Nuku Family Table',
  'Va Dunu Signature',
];

export function HomeView({
  onSelectRecipe,
  onNavigate,
  onOpenPlaybook,
  testVerdicts,
}: HomeViewProps) {
  const [query, setQuery] = useState('');
  const [selectedPart, setSelectedPart] = useState<'All' | BookPart>('All');
  const [selectedFamily, setSelectedFamily] = useState<'All' | RecipeFamily>('All');
  const [selectedRegion, setSelectedRegion] = useState<'all' | GhanaRegionId>('all');
  const [selectedHeat, setSelectedHeat] = useState<'all' | HeatLevel>('all');

  const leadRecipe = RECIPE_BY_ID[FEATURED_SPREAD_IDS.lead];
  const sideRecipes = FEATURED_SPREAD_IDS.sideStack.map((id) => RECIPE_BY_ID[id]).filter(Boolean);
  const galleryRecipes = FEATURED_SPREAD_IDS.galleryRow.map((id) => RECIPE_BY_ID[id]).filter(Boolean);

  const filteredRecipes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_RECIPES.filter((r) => {
      if (selectedPart !== 'All' && r.part !== selectedPart) return false;
      if (selectedFamily !== 'All' && r.family !== selectedFamily) return false;
      if (selectedRegion !== 'all' && r.region !== selectedRegion) return false;
      if (selectedHeat !== 'all' && r.heat !== selectedHeat) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        (r.localName && r.localName.toLowerCase().includes(q)) ||
        r.descriptor.toLowerCase().includes(q) ||
        r.regionLabel.toLowerCase().includes(q) ||
        r.ingredients.some((i) => i.name.toLowerCase().includes(q))
      );
    });
  }, [query, selectedPart, selectedFamily, selectedRegion, selectedHeat]);

  const scrollToCatalog = () => {
    document.getElementById('recipe-catalog')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <main>
      {/* Monumental Full-Bleed Hero Bleeding to y = 0 */}
      <section className="hero-stage" aria-label="Introduction">
        <div className="hero-backdrop">
          <img
            src="./images/hero-ghana-table.jpg"
            alt="Ghanaian feast featuring Party Jollof in a black clay pot, charred beef chichinga skewers, fried kelewele, black and green shito, and chilled ruby sobolo on dark wood"
          />
          <div className="hero-scrim" />
        </div>

        <div className="container">
          <div className="hero-content">
            <h1 className="hero-title">Va Dunu</h1>
            <p className="hero-lead">
              Come and eat. Forty-seven authentic Ghanaian recipes, six complete hosting playbooks,
              and the culinary atlas of the Ghana table.
            </p>
            <button type="button" className="btn-primary" onClick={scrollToCatalog}>
              Explore the kitchen
              <ArrowRight size={18} />
            </button>
          </div>
        </div>
      </section>

      <div className="kente-hairline" aria-hidden="true" />

      {/* Asymmetric Signature Table Spread (4 Unique Photographs) */}
      <section className="section" aria-labelledby="spread-heading">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 id="spread-heading" className="section-heading">
                Cook with intention, serve with generosity
              </h2>
              <p className="section-intro">
                From the Addae-Nuku family table to kitchens everywhere: foundational stews,
                coastal charcoal grills, Volta okra soups, and celebratory rice dishes with clear
                sensory checkpoints.
              </p>
            </div>
          </div>

          <div className="editorial-spread">
            {leadRecipe && (
              <button
                type="button"
                className="spread-feature"
                onClick={() => onSelectRecipe(leadRecipe.id)}
              >
                <div className="spread-feature-media">
                  <img
                    src={leadRecipe.featuredImage}
                    alt={leadRecipe.title}
                    loading="eager"
                  />
                </div>
                <div className="spread-feature-body">
                  <div className="meta-line tabular">
                    {leadRecipe.id} · {leadRecipe.family} · {formatMinutesReadable(leadRecipe.totalMinutes)}
                  </div>
                  <h3
                    className="subheading"
                    style={{ fontSize: '1.35rem', marginTop: '0.35rem', marginBottom: '0.45rem' }}
                  >
                    {leadRecipe.title}
                  </h3>
                  <p className="prose-muted" style={{ margin: 0 }}>
                    {leadRecipe.promise}
                  </p>
                </div>
              </button>
            )}

            <div className="spread-stack">
              {sideRecipes.map((dish: Recipe) => (
                <button
                  key={dish.id}
                  type="button"
                  className="spread-mini"
                  onClick={() => onSelectRecipe(dish.id)}
                >
                  <div className="spread-mini-media">
                    <img src={dish.featuredImage} alt={dish.title} loading="lazy" />
                  </div>
                  <div>
                    <div className="meta-line tabular">
                      {dish.regionLabel} · {formatMinutesReadable(dish.totalMinutes)}
                    </div>
                    <h3 className="subheading" style={{ marginTop: '0.25rem', marginBottom: '0.3rem' }}>
                      {dish.title}
                    </h3>
                    <p className="recipe-row-desc">{dish.descriptor}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Complete 41-Recipe Architectural Directory */}
      <section id="recipe-catalog" className="section section-surface" aria-labelledby="catalog-heading">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 id="catalog-heading" className="section-heading">
                The complete Ghana cookbook
              </h2>
              <p className="section-intro">
                Search by dish, local Ewe, Twi, or Ga name, or ingredient. Every recipe scales live
                between U.S. and metric measures and opens in hands-free cook mode.
              </p>
            </div>
            <div className="meta-line tabular">
              Showing {filteredRecipes.length} of {ALL_RECIPES.length} recipes
            </div>
          </div>

          <div className="tab-strip" role="tablist" aria-label="Cookbook chapters">
            {BOOK_PARTS.map((part) => (
              <button
                key={part}
                type="button"
                role="tab"
                aria-selected={selectedPart === part}
                className={`tab-item ${selectedPart === part ? 'active' : ''}`}
                onClick={() => setSelectedPart(part)}
              >
                {part}
              </button>
            ))}
          </div>

          <div className="filter-bar">
            <div className="search-field">
              <Search size={16} />
              <label htmlFor="recipe-search" className="sr-only">
                Search recipes or ingredients
              </label>
              <input
                id="recipe-search"
                type="search"
                className="search-input"
                placeholder="Search shito, waakye, banku, prekese, tilapia..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <div className="segmented-control" role="group" aria-label="Recipe family">
              {FAMILIES.map((fam) => (
                <button
                  key={fam}
                  type="button"
                  className={`segmented-option ${selectedFamily === fam ? 'active' : ''}`}
                  onClick={() => setSelectedFamily(fam)}
                >
                  {fam === 'Addae-Nuku Family Table'
                    ? 'Family Table'
                    : fam === 'Va Dunu Signature'
                      ? 'Signature'
                      : fam}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter by region"
              className="select-control"
              value={selectedRegion}
              onChange={(e) => setSelectedRegion(e.target.value as 'all' | GhanaRegionId)}
            >
              <option value="all">All regions</option>
              <option value="national">National standard</option>
              <option value="coastal-ga">Greater Accra & Ga Coast</option>
              <option value="volta-ewe">Volta Region & Ewe</option>
              <option value="forest-akan">Ashanti & Forest Belt</option>
              <option value="northern-savannah">Northern & Savannah</option>
              <option value="diaspora">Diaspora & Va Dunu Table</option>
            </select>

            <select
              aria-label="Filter by heat level"
              className="select-control"
              value={selectedHeat}
              onChange={(e) => setSelectedHeat(e.target.value as 'all' | HeatLevel)}
            >
              <option value="all">Any heat</option>
              <option value="None">No chile heat</option>
              <option value="Mild">Mild warmth</option>
              <option value="Medium">Medium heat</option>
              <option value="Medium-Hot">Medium-hot</option>
              <option value="Hot">Hot</option>
            </select>
          </div>

          {filteredRecipes.length === 0 ? (
            <div style={{ paddingBlock: '3rem' }}>
              <p className="prose-muted">
                No recipes match your current filter combination. Clear a filter or try searching by
                core ingredient like ginger, plantain, or groundnut.
              </p>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setQuery('');
                  setSelectedPart('All');
                  setSelectedFamily('All');
                  setSelectedRegion('all');
                  setSelectedHeat('all');
                }}
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="recipe-index">
              {filteredRecipes.map((recipe) => {
                const personalVerdict = testVerdicts[recipe.id];
                return (
                  <button
                    key={recipe.id}
                    type="button"
                    className="recipe-row"
                    onClick={() => onSelectRecipe(recipe.id)}
                  >
                    <div className="recipe-row-head">
                      <span className="recipe-row-title">
                        {recipe.title}
                        {recipe.localName &&
                        !recipe.title.toLowerCase().includes(recipe.localName.toLowerCase())
                          ? ` (${recipe.localName})`
                          : ''}
                      </span>
                      <span className="recipe-row-id">{recipe.id}</span>
                    </div>
                    <p className="recipe-row-desc">{recipe.descriptor}</p>
                    <div className="recipe-row-meta tabular">
                      <span>{recipe.part}</span>
                      <span>·</span>
                      <span>{formatMinutesReadable(recipe.totalMinutes)}</span>
                      <span>·</span>
                      <span>{recipe.family}</span>
                      {recipe.liveFire && (
                        <>
                          <span>·</span>
                          <span className="text-fire" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            <Flame size={13} /> Live fire
                          </span>
                        </>
                      )}
                      {personalVerdict && (
                        <>
                          <span>·</span>
                          <span className="text-fresh">{personalVerdict}</span>
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Six-Plate Editorial Photo Gallery (6 Distinct Dish Photographs) */}
      <section className="section" aria-labelledby="gallery-heading">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 id="gallery-heading" className="section-heading">
                Across Ghana’s regions and seasons
              </h2>
              <p className="section-intro">
                From red palm oil bean stews and Sunday palm-nut soups to evening chichinga embers
                and cold ruby hibiscus infusions.
              </p>
            </div>
            <button type="button" className="btn-secondary" onClick={() => onNavigate('atlas')}>
              Open culinary atlas
              <ArrowRight size={15} />
            </button>
          </div>

          <div className="gallery-grid">
            {galleryRecipes.map((recipe) => (
              <button
                key={recipe.id}
                type="button"
                className="gallery-tile"
                onClick={() => onSelectRecipe(recipe.id)}
              >
                <div className="gallery-tile-media">
                  <img src={recipe.featuredImage} alt={recipe.title} loading="lazy" />
                </div>
                <div className="meta-line">
                  {recipe.regionLabel} · {recipe.hostingRole}
                </div>
                <h3 className="subheading" style={{ marginTop: '0.25rem', marginBottom: '0.3rem' }}>
                  {recipe.title}
                </h3>
                <p className="recipe-row-desc">{recipe.descriptor}</p>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Hosting Playbooks Spotlight */}
      <section className="section section-surface" aria-labelledby="hosting-heading">
        <div className="container">
          <div className="section-header">
            <div>
              <h2 id="hosting-heading" className="section-heading">
                Turn individual dishes into a calm gathering
              </h2>
              <p className="section-intro">
                Va Dunu treats hospitality as a repeatable craft. Choose one of six complete hosting
                playbooks to scale guest quantities, calculate exact clock workbacks, and generate
                one unified market list.
              </p>
            </div>
            <button type="button" className="btn-primary" onClick={() => onNavigate('playbooks')}>
              Open hosting command center
              <ArrowRight size={17} />
            </button>
          </div>

          <div className="recipe-index">
            {HOSTING_PLAYBOOKS.map((pb) => (
              <button
                key={pb.id}
                type="button"
                className="recipe-row"
                onClick={() => onOpenPlaybook(pb.id)}
              >
                <div className="recipe-row-head">
                  <span className="recipe-row-title">{pb.title}</span>
                  <span className="recipe-row-id">
                    {pb.guestRange[0]} to {pb.guestRange[1]} guests
                  </span>
                </div>
                <p className="recipe-row-desc">{pb.subtitle}</p>
                <div className="recipe-row-meta">
                  <span>{pb.hostingMode}</span>
                  <span>·</span>
                  <span className="text-accent">Hero: {pb.liveFireHero}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
