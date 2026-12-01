import { useMemo, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { CULINARY_GLOSSARY, GHANA_REGIONS } from '../data/atlasAndGlossary';
import { RECIPE_BY_ID } from '../data/recipes';
import type { GhanaRegionId, GlossaryTerm } from '../types/cookbook';
import { speakPronunciation } from '../utils/formatters';

interface AtlasViewProps {
  onSelectRecipe: (id: string) => void;
}

const LANGUAGES: ('All' | GlossaryTerm['language'])[] = [
  'All',
  'Ewe',
  'Twi (Akan)',
  'Ga',
  'Hausa / Northern',
  'Fante',
];

export function AtlasView({ onSelectRecipe }: AtlasViewProps) {
  const [selectedRegion, setSelectedRegion] = useState<GhanaRegionId>('volta-ewe');
  const [selectedLanguage, setSelectedLanguage] = useState<'All' | GlossaryTerm['language']>('All');

  const activeProfile = useMemo(
    () => GHANA_REGIONS.find((r) => r.id === selectedRegion) || GHANA_REGIONS[0],
    [selectedRegion]
  );

  const filteredGlossary = useMemo(
    () =>
      selectedLanguage === 'All'
        ? CULINARY_GLOSSARY
        : CULINARY_GLOSSARY.filter((t) => t.language === selectedLanguage),
    [selectedLanguage]
  );

  const regionFill = (id: GhanaRegionId, color: string) =>
    selectedRegion === id ? color : 'var(--bg-elevated)';

  return (
    <main className="page-top-offset">
      <div className="container" style={{ paddingBottom: '5rem' }}>
        <header style={{ marginBottom: '2.5rem' }}>
          <h1 className="section-heading" style={{ fontSize: 'clamp(2.25rem, 4vw, 3.4rem)' }}>
            Culinary atlas of Ghana
          </h1>
          <p className="section-intro">
            Ghanaian food cannot be reduced to one national plate. Explore how savannah grains,
            forest tubers, Volta lagoons, Atlantic fisheries, and global diaspora kitchens shape the
            table.
          </p>
        </header>

        <section className="atlas-layout" aria-label="Interactive regional map of Ghana">
          {/* Custom Handcrafted SVG Map of Ghana's Culinary Belts */}
          <div className="ghana-map-shell">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <span className="subheading">Select a culinary region</span>
              <button
                type="button"
                className="btn-secondary"
                style={{ padding: '0.38rem 0.75rem' }}
                onClick={() => setSelectedRegion('diaspora')}
              >
                Diaspora kitchen
              </button>
            </div>

            <svg
              viewBox="0 0 360 470"
              role="img"
              aria-label="Map of Ghana divided into five culinary regions"
              style={{ width: '100%', maxHeight: '460px', display: 'block', margin: '0 auto' }}
            >
              {/* Northern & Savannah Belt */}
              <path
                className="map-region-path"
                d="M72 34 L256 34 L276 88 L268 184 L216 196 L154 202 L82 186 L62 114 Z"
                fill={regionFill('northern-savannah', '#D98A36')}
                stroke="var(--border-strong)"
                strokeWidth="2"
                onClick={() => setSelectedRegion('northern-savannah')}
              />
              <text
                x="166"
                y="122"
                textAnchor="middle"
                fill={selectedRegion === 'northern-savannah' ? '#120e09' : 'var(--text-primary)'}
                fontSize="13"
                fontWeight="600"
                style={{ pointerEvents: 'none' }}
              >
                Northern &amp; Savannah
              </text>

              {/* Ashanti & Forest Belt */}
              <path
                className="map-region-path"
                d="M82 186 L154 202 L216 196 L224 270 L208 342 L114 352 L66 306 L60 236 Z"
                fill={regionFill('forest-akan', '#3E8E58')}
                stroke="var(--border-strong)"
                strokeWidth="2"
                onClick={() => setSelectedRegion('forest-akan')}
              />
              <text
                x="144"
                y="278"
                textAnchor="middle"
                fill={selectedRegion === 'forest-akan' ? '#ffffff' : 'var(--text-primary)'}
                fontSize="13"
                fontWeight="600"
                style={{ pointerEvents: 'none' }}
              >
                Ashanti &amp; Forest
              </text>

              {/* Volta Region & Ewe Coast */}
              <path
                className="map-region-path"
                d="M216 196 L268 184 L292 260 L294 344 L276 384 L240 376 L236 334 L224 270 Z"
                fill={regionFill('volta-ewe', '#3C8BA6')}
                stroke="var(--border-strong)"
                strokeWidth="2"
                onClick={() => setSelectedRegion('volta-ewe')}
              />
              <text
                x="262"
                y="286"
                textAnchor="middle"
                fill={selectedRegion === 'volta-ewe' ? '#ffffff' : 'var(--text-primary)'}
                fontSize="12"
                fontWeight="600"
                style={{ pointerEvents: 'none' }}
              >
                Volta / Ewe
              </text>

              {/* Greater Accra & Ga Coast */}
              <path
                className="map-region-path"
                d="M208 342 L236 334 L240 376 L276 384 L244 402 L192 406 L186 364 Z"
                fill={regionFill('coastal-ga', '#C84327')}
                stroke="var(--border-strong)"
                strokeWidth="2"
                onClick={() => setSelectedRegion('coastal-ga')}
              />
              <text
                x="216"
                y="385"
                textAnchor="middle"
                fill={selectedRegion === 'coastal-ga' ? '#ffffff' : 'var(--text-primary)'}
                fontSize="11"
                fontWeight="600"
                style={{ pointerEvents: 'none' }}
              >
                Accra
              </text>

              {/* Central & Western Fante Coast */}
              <path
                className="map-region-path"
                d="M66 306 L114 352 L186 364 L192 406 L124 434 L62 422 L54 358 Z"
                fill={regionFill('central-fante', '#D6A23C')}
                stroke="var(--border-strong)"
                strokeWidth="2"
                onClick={() => setSelectedRegion('central-fante')}
              />
              <text
                x="122"
                y="398"
                textAnchor="middle"
                fill={selectedRegion === 'central-fante' ? '#120e09' : 'var(--text-primary)'}
                fontSize="12"
                fontWeight="600"
                style={{ pointerEvents: 'none' }}
              >
                Central / Fante
              </text>

              {/* Lake Volta subtle watermark line */}
              <path
                d="M214 198 C222 240 232 276 234 328"
                fill="none"
                stroke="rgba(245,242,236,0.28)"
                strokeWidth="4"
                strokeLinecap="round"
                style={{ pointerEvents: 'none' }}
              />
              <text
                x="180"
                y="456"
                textAnchor="middle"
                fill="var(--text-muted)"
                fontSize="12"
              >
                Gulf of Guinea (Atlantic Ocean)
              </text>
            </svg>
          </div>

          {/* Selected Region Dossier */}
          <div style={{ display: 'grid', gap: '1.35rem' }}>
            <div className="segmented-control" role="tablist" aria-label="Regions quick switch">
              {GHANA_REGIONS.map((r) => {
                const shortNames: Record<GhanaRegionId, string> = {
                  'northern-savannah': 'Northern',
                  'forest-akan': 'Ashanti',
                  'volta-ewe': 'Volta',
                  'coastal-ga': 'Accra',
                  'central-fante': 'Central',
                  diaspora: 'Diaspora',
                  national: 'National',
                };
                return (
                  <button
                    key={r.id}
                    type="button"
                    role="tab"
                    aria-selected={selectedRegion === r.id}
                    className={`segmented-option ${selectedRegion === r.id ? 'active' : ''}`}
                    onClick={() => setSelectedRegion(r.id)}
                  >
                    {shortNames[r.id]}
                  </button>
                );
              })}
            </div>

            <div>
              <h2 className="section-heading">{activeProfile.name}</h2>
              <div className="meta-line" style={{ marginTop: '0.35rem' }}>
                {activeProfile.peoples}
              </div>
            </div>

            <p className="prose" style={{ margin: 0 }}>
              {activeProfile.geography}
            </p>

            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '1rem' }}>
              <h3 className="subheading">Flavor signature</h3>
              <p className="prose-muted" style={{ marginTop: '0.35rem', marginBottom: 0 }}>
                {activeProfile.flavorSignature}
              </p>
            </div>

            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '1rem' }}>
              <h3 className="subheading">Harvest staples</h3>
              <p className="meta-line" style={{ marginTop: '0.35rem', marginBottom: 0 }}>
                {activeProfile.stapleCrops.join(' · ')}
              </p>
            </div>

            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '1rem' }}>
              <h3 className="subheading">Hospitality custom</h3>
              <p className="prose-muted" style={{ marginTop: '0.35rem', marginBottom: 0 }}>
                {activeProfile.hospitalityNote}
              </p>
            </div>

            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '1rem' }}>
              <h3 className="subheading" style={{ marginBottom: '0.75rem' }}>
                Signature recipes from this table
              </h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
                {activeProfile.signatureDishIds.map((id) => {
                  const dish = RECIPE_BY_ID[id];
                  if (!dish) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      className="btn-secondary"
                      onClick={() => onSelectRecipe(dish.id)}
                    >
                      {dish.title}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Living Language & Pronunciation Glossary */}
        <section style={{ marginTop: '5rem', paddingTop: '3rem', borderTop: '1px solid var(--border-subtle)' }}>
          <div className="section-header">
            <div>
              <h2 className="section-heading">Languages of the Ghana table</h2>
              <p className="section-intro">
                Essential Ewe, Twi, Ga, Fante, and Hausa culinary and hospitality terms with
                phonetic guidance and audio pronunciation.
              </p>
            </div>
            <div className="segmented-control" role="group" aria-label="Filter glossary by language">
              {LANGUAGES.map((lang) => (
                <button
                  key={lang}
                  type="button"
                  className={`segmented-option ${selectedLanguage === lang ? 'active' : ''}`}
                  onClick={() => setSelectedLanguage(lang)}
                >
                  {lang === 'Hausa / Northern' ? 'Hausa' : lang === 'Twi (Akan)' ? 'Twi' : lang}
                </button>
              ))}
            </div>
          </div>

          <div className="recipe-index">
            {filteredGlossary.map((item) => (
              <div
                key={item.term}
                style={{
                  paddingBlock: '1.15rem',
                  borderBottom: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.35rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
                  <div>
                    <span className="subheading" style={{ marginRight: '0.6rem' }}>
                      {item.term}
                    </span>
                    <span className="meta-line">({item.pronunciation})</span>
                  </div>
                  <button
                    type="button"
                    className="icon-control"
                    style={{ height: '30px', padding: '0 0.55rem' }}
                    onClick={() => speakPronunciation(item.term)}
                    aria-label={`Pronounce ${item.term}`}
                  >
                    <Volume2 size={14} />
                  </button>
                </div>
                <div style={{ fontSize: 'var(--text-sm)', color: 'var(--accent)', fontWeight: 500 }}>
                  {item.language} · {item.meaning}
                </div>
                <p className="recipe-row-desc">{item.culinaryContext}</p>
                {item.relatedRecipeId && RECIPE_BY_ID[item.relatedRecipeId] && (
                  <div>
                    <button
                      type="button"
                      onClick={() => onSelectRecipe(item.relatedRecipeId!)}
                      style={{
                        border: 0,
                        background: 'transparent',
                        padding: 0,
                        color: 'var(--text-primary)',
                        textDecoration: 'underline',
                        fontSize: 'var(--text-sm)',
                      }}
                    >
                      Cook {RECIPE_BY_ID[item.relatedRecipeId].title}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
