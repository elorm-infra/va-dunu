import { designFoundations } from '@va-dunu/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Flame,
  Globe2,
  HeartHandshake,
  MapPin,
  Route,
  Search,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  atlasFestivals,
  CULINARY_GLOSSARY,
  GHANA_REGIONS,
  INGREDIENT_TRAILS,
  type IngredientOriginTrail,
} from '@va-dunu/core';
import { RECIPE_SUMMARY_BY_ID } from '../data/recipeSummaries';
import { DishImage } from './DishImage';
import { SrOnlyContext } from './SrOnlyContext';
import { FormField } from './ui/FormField';
import type {
  GhanaRegionId,
  GlossaryTerm,
  RegionProfile,
} from '@va-dunu/core';
import {
  formatMinutesReadable,
  makePhraseClipId,
  registerExternalSpeechStopper,
  speakPronunciation,
  stopSpeech,
} from '@va-dunu/core';
import { AtlasVoltaLead } from './AtlasVoltaLead';
import { ToggleGroup } from './ToggleGroup';
import { GhanaAtlasMap } from './GhanaAtlasMap';
import { PronounceButton } from './PronounceButton';
import {
  currentUrl,
  scheduleViewportClampedFocus,
  writeHistoryStateKey,
} from '../utils/historyState';

export type AtlasTarget =
  | { kind: 'region'; regionId: GhanaRegionId; nonce: number }
  | { kind: 'glossary'; query: string; nonce: number };

interface AtlasViewProps {
  onSelectRecipe: (id: string) => void;
  target?: AtlasTarget | null;
  onConsumeTarget?: (nonce: number) => void;
}

type MapLens = 'regions' | 'trails' | 'flavor' | 'festivals';

const LANGUAGES: ('All' | GlossaryTerm['language'])[] = [
  'All',
  'Ewe',
  'Twi (Akan)',
  'Ga',
  'Hausa / Northern',
  'Fante',
  'Nzema & Ahanta',
];

type AtlasReturn = {
  url: string; region: GhanaRegionId; lens: MapLens; trail: string;
  language: typeof LANGUAGES[number]; query: string; focus: string;
};
const LENSES: MapLens[] = ['regions', 'trails', 'flavor', 'festivals'];
const RETURN_KEY = 'vaDunuAtlasReturnV1';
const cookButtonId = (place: string) => 'atlas-return-' + encodeURIComponent(place);

function readAtlasReturn(): AtlasReturn | null {
  const s = window.history.state?.[RETURN_KEY] as Partial<AtlasReturn> | undefined;
  return s && s.url === currentUrl()
    && GHANA_REGIONS.some(r => r.id === s.region) && s.lens && LENSES.includes(s.lens)
    && INGREDIENT_TRAILS.some(t => t.id === s.trail) && s.language && LANGUAGES.includes(s.language)
    && typeof s.query === 'string' && s.query.length <= 512
    && typeof s.focus === 'string' && s.focus.startsWith('atlas-return-') && s.focus.length <= 240
    ? s as AtlasReturn : null;
}

const SHORT_REGION_NAMES: Record<GhanaRegionId, string> = {
  'northern-savannah': 'Northern',
  'forest-akan': 'Ashanti',
  'volta-ewe': 'Volta',
  'coastal-ga': 'Accra',
  'central-fante': 'Fante',
  'global-hub': 'Global Hubs',
  national: 'National',
};

// One example per represented language, in the same order as the filters.
const LANGUAGE_OPENERS: Record<GlossaryTerm['language'], string> = {
  Ewe: 'Va ɖu nu!',
  'Twi (Akan)': 'Akwaaba',
  Ga: 'Shito',
  'Hausa / Northern': 'Waakye',
  Fante: 'Dokono',
  'Nzema & Ahanta': 'Akyɛkɛ',
};

const glossaryOpeners = LANGUAGES.flatMap((language) =>
  language === 'All' ? [] : CULINARY_GLOSSARY.filter(term =>
    term.language === language && term.term === LANGUAGE_OPENERS[language]));

const languageLabel = (language: 'All' | GlossaryTerm['language']) =>
  language === 'Hausa / Northern'
    ? 'Hausa'
    : language === 'Twi (Akan)'
      ? 'Twi'
      : language === 'Nzema & Ahanta'
        ? 'Nzema'
        : language;

export function AtlasView({ onSelectRecipe, target, onConsumeTarget }: AtlasViewProps) {
  const mapHeading = useRef<HTMLHeadingElement>(null);
  const [returnTo] = useState(readAtlasReturn);
  const [appliedTargetNonce, setAppliedTargetNonce] = useState<number | null>(() => target?.nonce ?? null);
  const [selectedRegion, setSelectedRegion] = useState<GhanaRegionId>(
    () => (target?.kind === 'region' ? target.regionId : returnTo?.region ?? 'volta-ewe'),
  );
  const [mapLens, setMapLens] = useState<MapLens>(
    () => (target?.kind === 'region' ? 'regions' : returnTo?.lens ?? 'regions'),
  );
  const [activeTrailId, setActiveTrailId] = useState<string>(returnTo?.trail ?? INGREDIENT_TRAILS[2].id);
  const [selectedLanguage, setSelectedLanguage] = useState<'All' | GlossaryTerm['language']>(
    () => (target?.kind === 'glossary' ? 'All' : returnTo?.language ?? 'All'),
  );
  const [glossaryQuery, setGlossaryQuery] = useState(
    () => (target?.kind === 'glossary' ? target.query : returnTo?.query ?? ''),
  );
  const [speakingTerm, setSpeakingTerm] = useState<string | null>(null);
  const startingSpeechRef = useRef(false);

  if (target && target.nonce !== appliedTargetNonce) {
    setAppliedTargetNonce(target.nonce);
    if (target.kind === 'region') {
      setSelectedRegion(target.regionId);
      setMapLens('regions');
    } else {
      setSelectedLanguage('All');
      setGlossaryQuery(target.query);
    }
  }

  useEffect(() => {
    const unregister = registerExternalSpeechStopper(() => {
      if (!startingSpeechRef.current) {
        setSpeakingTerm(null);
      }
    });
    return () => {
      unregister();
      stopSpeech();
    };
  }, []);

  useEffect(() => {
    if (!target) return;
    const { nonce } = target;
    if (target.kind === 'region') {
      const frame = requestAnimationFrame(() => {
        mapHeading.current?.focus({ preventScroll: true });
        mapHeading.current?.scrollIntoView({ block: 'start' });
        onConsumeTarget?.(nonce);
      });
      return () => cancelAnimationFrame(frame);
    }
    const frame = requestAnimationFrame(() => {
      const searchInput = document.getElementById('glossary-search');
      searchInput?.focus({ preventScroll: true });
      searchInput?.scrollIntoView({ block: 'center' });
      onConsumeTarget?.(nonce);
    });
    return () => cancelAnimationFrame(frame);
  }, [target, onConsumeTarget]);

  useEffect(() => {
    if (!returnTo) return;
    writeHistoryStateKey(RETURN_KEY, null);
    return scheduleViewportClampedFocus(
      () => document.getElementById(returnTo.focus) ?? mapHeading.current,
    );
  }, [returnTo]);

  function cookFromStory(id: string, place: string) {
    writeHistoryStateKey(RETURN_KEY, {
      url: currentUrl(), region: selectedRegion, lens: mapLens, trail: activeTrailId,
      language: selectedLanguage, query: glossaryQuery.slice(0, 512), focus: cookButtonId(place),
    } satisfies AtlasReturn);
    onSelectRecipe(id);
  }

  const regionById = useMemo(
    () => Object.fromEntries(GHANA_REGIONS.map((r) => [r.id, r])) as Record<GhanaRegionId, RegionProfile>,
    []
  );

  const activeProfile = regionById[selectedRegion] || GHANA_REGIONS[0];
  const festivals = atlasFestivals(activeProfile);
  const activeTrail =
    INGREDIENT_TRAILS.find((t) => t.id === activeTrailId) || INGREDIENT_TRAILS[0];

  const filteredGlossary = useMemo(() => {
    const q = glossaryQuery.trim().toLowerCase();
    return CULINARY_GLOSSARY.filter((item) => {
      if (selectedLanguage !== 'All' && item.language !== selectedLanguage) return false;
      if (!q) return true;
      return (
        item.term.toLowerCase().includes(q) ||
        item.meaning.toLowerCase().includes(q) ||
        item.culinaryContext.toLowerCase().includes(q) ||
        item.language.toLowerCase().includes(q)
      );
    });
  }, [selectedLanguage, glossaryQuery]);

  const handleSpeak = (phrase: string, pronunciationHint?: string) => {
    if (speakingTerm === phrase) {
      stopSpeech();
      setSpeakingTerm(null);
      return;
    }
    startingSpeechRef.current = true;
    try {
      setSpeakingTerm(phrase);
      speakPronunciation(phrase, {
        clipId: makePhraseClipId(phrase),
        pronunciationHint,
        isShortPhrase: true,
        onEnd: () => {
          setSpeakingTerm((cur) => (cur === phrase ? null : cur));
        },
      });
    } finally {
      startingSpeechRef.current = false;
    }
  };

  const selectTrail = (trail: IngredientOriginTrail) => {
    setActiveTrailId(trail.id);
    setSelectedRegion(trail.originRegionId);
    setMapLens('trails');
  };

  const isDiaspora = selectedRegion === 'global-hub';

  const switchLens = (lens: MapLens) => {
    if (lens === 'trails') setSelectedRegion(activeTrail.originRegionId);
    else if (isDiaspora) setSelectedRegion('volta-ewe');
    setMapLens(lens);
  };

  return (
    <main id="main-content" tabIndex={-1} className="page-top-offset">
      <div className="container" style={{ paddingBottom: '5rem' }}>
        {/* Editorial Header */}
        <header className="atlas-opening-heading">
          <h1 className="section-heading">
            Culinary atlas of Ghana
          </h1>
        </header>

        <AtlasVoltaLead cookId={cookButtonId('volta-lead')} onSelectRecipe={id => cookFromStory(id, 'volta-lead')} onExploreMap={() => {
          mapHeading.current?.focus({ preventScroll: true });
          mapHeading.current?.scrollIntoView({ block: 'start' });
        }} />

        <h2 ref={mapHeading} tabIndex={-1} className="section-heading atlas-map-heading">Explore Ghana’s culinary regions</h2>
        <section className="atlas-stage-grid" aria-label="Interactive culinary map and regional dossier">
          {/* LEFT: Museum-Grade Dark Botanical Cartography Plate */}
          <div className="atlas-map-plate">
            {/* Map Lens Switcher */}
            <div className="atlas-plate-toolbar">
              <ToggleGroup<'regions' | 'trails' | 'flavor' | 'festivals'>
                className="atlas-lens-strip"
                optionClassName="atlas-lens-btn"
                ariaLabel="Map cartography lens"
                value={isDiaspora ? null : mapLens}
                onChange={switchLens}
                options={(
                  [
                    { id: 'regions', label: 'Regions', icon: MapPin },
                    { id: 'trails', label: 'Spice Trails', icon: Route },
                    { id: 'flavor', label: 'Flavor Notes', icon: Flame },
                    { id: 'festivals', label: 'Festivals', icon: Calendar },
                  ] as const
                ).map(({ id, label, icon: Icon }) => ({
                  value: id,
                  label: (
                    <>
                      <Icon size={designFoundations.icon.size.sm} />
                      <span>{label}</span>
                    </>
                  ),
                }))}
              />

              <button
                type="button"
                className={`atlas-diaspora-btn ${selectedRegion === 'global-hub' ? 'active' : ''}`}
                onClick={() => {
                  setSelectedRegion(isDiaspora ? 'volta-ewe' : 'global-hub');
                  setMapLens('regions');
                }}
              >
                <Globe2 size={designFoundations.icon.size.sm} />
                <span>{selectedRegion === 'global-hub' ? 'Back to Ghana' : 'Diaspora Bridge'}</span>
              </button>
            </div>

            <GhanaAtlasMap story={selectedRegion} onSelectStory={setSelectedRegion} />

            {isDiaspora ? (
              <section className="atlas-lens-note" aria-labelledby="atlas-diaspora-notes">
                <p className="atlas-lens-kicker">Diaspora Bridge</p>
                <h3 id="atlas-diaspora-notes">Ghanaian tables abroad</h3>
                <p>Explore how home cooks adapt Ghanaian recipes abroad. The cities below are examples, not delivery areas or routes.</p>
                <ul className="atlas-lens-places" aria-label="Diaspora cities">
                  {['London', 'Berlin', 'Toronto', 'Atlanta', 'Sydney'].map((city) => <li key={city}>{city}</li>)}
                </ul>
              </section>
            ) : mapLens === 'trails' ? (
              <section className="atlas-lens-note" aria-labelledby="atlas-trail-notes">
                <p className="atlas-lens-kicker">Spice Trails</p>
                <h3 id="atlas-trail-notes">From harvest to pot</h3>
                <FormField label="Choose an ingredient trail" density="compact" className="atlas-lens-select">
                  <select value={activeTrail.id} onChange={(event) => {
                    const trail = INGREDIENT_TRAILS.find((item) => item.id === event.target.value);
                    if (trail) selectTrail(trail);
                  }}>
                    {INGREDIENT_TRAILS.map((trail) => <option key={trail.id} value={trail.id}>{trail.name}</option>)}
                  </select>
                </FormField>
                <dl className="atlas-lens-route">
                  <div><dt>Places in the origin story</dt><dd>{activeTrail.originLabel}</dd></div>
                  <div><dt>Where it’s used</dt><dd>{activeTrail.destinationLabel}</dd></div>
                </dl>
                <p className="atlas-lens-disclaimer">Editorial connections, not measured routes. The map shows administrative geography only.</p>
                <button type="button" className="atlas-lens-action" id={cookButtonId('trail-lens')} onClick={() => cookFromStory(activeTrail.recipeId, 'trail-lens')}>
                  Cook dish <ArrowRight size={designFoundations.icon.size.sm} aria-hidden="true" />
                </button>
              </section>
            ) : mapLens === 'flavor' ? (
              <section className="atlas-lens-note" aria-labelledby="atlas-flavor-notes">
                <p className="atlas-lens-kicker">Flavor Notes</p>
                <h3 id="atlas-flavor-notes">{activeProfile.name}</h3>
                <p>{activeProfile.flavorSignature}</p>
                <p className="atlas-lens-disclaimer">An editorial tasting note, not a measurement or a flavor boundary.</p>
              </section>
            ) : mapLens === 'festivals' ? (
              <section className="atlas-lens-note" aria-labelledby="atlas-festival-notes">
                <p className="atlas-lens-kicker">Festivals</p>
                <h3 id="atlas-festival-notes">Festival notes</h3>
                {festivals.length ? festivals.map((festival) => (
                  <article key={festival.name}>
                    <h4>{festival.name}</h4>
                    <dl className="atlas-lens-route">
                      <div><dt>Traditional timing</dt><dd>{festival.timing}</dd></div>
                      {festival.ceremonialDish && <div><dt>At the table</dt><dd>{festival.ceremonialDish}</dd></div>}
                    </dl>
                    <p>{festival.note}</p>
                    {festival.sourceUrl && <a href={festival.sourceUrl}>Source for {festival.name}</a>}
                  </article>
                )) : <p>Choose a nearby city pin or food story to explore its festival traditions.</p>}
                <p className="atlas-lens-disclaimer">Cultural context, not an event listing or a mapped venue.</p>
              </section>
            ) : null}
          </div>

          {/* RIGHT: Editorial Regional Field Dossier */}
          <div className="atlas-dossier">
            {/* Region Quick Switcher */}
            <ToggleGroup
              className="segmented-control"
              optionClassName="segmented-option"
              ariaLabel="Regions quick switch"
              value={selectedRegion}
              onChange={setSelectedRegion}
              options={GHANA_REGIONS.map((r) => ({
                value: r.id,
                label: SHORT_REGION_NAMES[r.id],
              }))}
            />

            {/* Hero Photo Banner + Spoken Greeting */}
            <div className="atlas-hero-card">
              {activeProfile.heroImage && (
                <DishImage
                  src={activeProfile.heroImage}
                  alt={activeProfile.name}
                  className="atlas-hero-img"
                  variant="detail"
                  loading="eager"
                  sizes="(max-width: 768px) 100vw, 720px"
                />
              )}
              <div className="atlas-hero-scrim" />
              <div className="atlas-hero-overlay">
                <h2 className="section-heading" style={{ color: 'var(--text-on-forest)', fontSize: 'clamp(1.65rem, 2.8vw, 2.25rem)', margin: 0 }}>
                  {activeProfile.name}
                </h2>
                <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest)', fontWeight: 500 }}>
                  {isDiaspora ? 'Cooking across borders' : `${activeProfile.biomeLabel || 'Ghana Culinary Region'} · ${activeProfile.peoples}`}
                </div>

                {activeProfile.greeting && (
                  <button
                    type="button"
                    aria-pressed={speakingTerm === activeProfile.greeting.phrase}
                    className={`atlas-greeting-btn ${speakingTerm === activeProfile.greeting.phrase ? 'is-speaking' : ''}`}
                    onClick={() =>
                      handleSpeak(activeProfile.greeting!.phrase, activeProfile.greeting!.pronunciation)
                    }
                  >
                    <Volume2 size={designFoundations.icon.size.sm} aria-hidden="true" />
                    <span>
                      <strong>“{activeProfile.greeting.phrase}”</strong> · {activeProfile.greeting.translation}{' '}
                      <span>({activeProfile.greeting.language})</span>
                    </span>
                    <span className="sr-only">, listen to greeting</span>
                  </button>
                )}
              </div>
            </div>

            <p className="prose" style={{ margin: 0 }}>
              {activeProfile.geography}
            </p>

            {/* Flavor Signature Prose + Harvest Staples Pills */}
            <div style={{ display: 'grid', gap: '0.75rem' }}>
              <div>
                <h3 className="subheading">Flavor signature</h3>
                <p className="prose-muted" style={{ margin: '0.25rem 0 0' }}>
                  {activeProfile.flavorSignature}
                </p>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                {activeProfile.stapleCrops.map((crop) => (
                  <span key={crop} className="atlas-crop-pill">
                    {crop}
                  </span>
                ))}
              </div>
            </div>

            {/* Hospitality Ritual + Signature Festival Cards */}
            <div className="atlas-culture-pair">
              <div className="atlas-culture-card">
                <div className="atlas-culture-kicker">
                  <HeartHandshake size={designFoundations.icon.size.sm} color="var(--accent)" />
                  Table hospitality
                </div>
                <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-muted)', lineHeight: 1.55 }}>
                  {activeProfile.hospitalityNote}
                </p>
              </div>

              {!isDiaspora && festivals.map((festival) => (
                <div className="atlas-culture-card" key={festival.name}>
                  <div className="atlas-culture-kicker">
                    <Calendar size={designFoundations.icon.size.sm} color="var(--accent)" />
                    {festival.name}
                  </div>
                  <div style={{ fontSize: 'var(--text-caption)', fontWeight: 600, color: 'var(--text-primary)' }}>
                    {festival.timing}{festival.ceremonialDish && ` · ${festival.ceremonialDish}`}
                  </div>
                  <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    {festival.note}
                  </p>
                  {festival.sourceUrl && <a href={festival.sourceUrl}>Source for {festival.name}</a>}
                </div>
              ))}

            </div>

            {/* Visual Signature Dishes Grid */}
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.75rem' }}>
                <h3 className="subheading" style={{ margin: 0 }}>
                  Cook dishes from {SHORT_REGION_NAMES[activeProfile.id]}
                </h3>
                <span className="meta-line">{activeProfile.signatureDishIds.length} signature dishes</span>
              </div>
              <div className="atlas-dish-grid">
                {activeProfile.signatureDishIds.map((id) => {
                  const dish = RECIPE_SUMMARY_BY_ID[id];
                  if (!dish) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      className="atlas-dish-card"
                      id={cookButtonId('region-' + dish.id)}
                      onClick={() => cookFromStory(dish.id, 'region-' + dish.id)}
                    >
                      {dish.featuredImage && (
                        <DishImage
                          src={dish.featuredImage}
                          alt=""
                          className="atlas-dish-thumb"
                          variant="thumb"
                          width={48}
                          height={48}
                          loading="lazy"
                        />
                      )}
                      <div style={{ minWidth: 0, textAlign: 'left', flex: 1 }}>
                        <div className="atlas-dish-title">{dish.title}</div>
                        <div className="atlas-dish-meta tabular">
                          {formatMinutesReadable(dish.totalMinutes)} · {dish.heat}
                        </div>
                      </div>
                      <ArrowRight size={designFoundations.icon.size.sm} style={{ flexShrink: 0, color: 'var(--text-muted)' }} />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Harvest & Spice Origin Trails Explorer */}
        <section style={{ marginTop: '4rem', paddingTop: '2.75rem', borderTop: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: '1rem', marginBottom: '1.35rem' }}>
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: 'var(--accent)', fontSize: 'var(--text-caption)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                <Sparkles size={designFoundations.icon.size.sm} />
                From harvest to pot
              </div>
              <h2 className="section-heading" style={{ marginTop: '0.2rem' }}>
                Five iconic Ghanaian ingredient trails
              </h2>
            </div>
            <span className="meta-line">Choose a trail to read its story alongside the map.</span>
          </div>

          <div className="atlas-trails-grid">
            {INGREDIENT_TRAILS.map((trail) => {
              const isSelected = mapLens === 'trails' && activeTrail.id === trail.id;
              const trailRecipe = RECIPE_SUMMARY_BY_ID[trail.recipeId];
              const cookContext = trailRecipe ? `${trailRecipe.title} (${trail.name})` : trail.name;
              return (
                <article
                  key={trail.id}
                  className={`atlas-trail-card ${isSelected ? 'is-active' : ''}`}
                  style={isSelected ? { borderColor: trail.color } : undefined}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <span
                      style={{
                        display: 'inline-block',
                        width: '10px',
                        height: '10px',
                        borderRadius: '999px',
                        backgroundColor: trail.color,
                      }}
                    />
                    <span className="meta-line" style={{ fontSize: 'var(--text-caption)', flex: 1 }}>
                      {trail.originLabel} → {trail.destinationLabel}
                    </span>
                  </div>
                  <div>
                    <h3 className="subheading" style={{ fontSize: 'var(--text-body)', margin: 0 }}>
                      {trail.name}
                    </h3>
                    <div style={{ fontSize: 'var(--text-caption)', color: 'var(--accent)', fontWeight: 600 }}>
                      {trail.localName}
                    </div>
                  </div>
                  <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    {trail.note}
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: 'auto', paddingTop: '0.45rem', minWidth: 0 }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ minHeight: 'var(--min-tap-height)', height: 'auto', padding: '0.35rem 0.7rem', fontSize: 'var(--text-caption)', flex: '1 1 auto', whiteSpace: 'normal', maxWidth: '100%' }}
                      onClick={() => {
                        selectTrail(trail);
                        mapHeading.current?.focus({ preventScroll: true });
                        mapHeading.current?.scrollIntoView({ block: 'start' });
                      }}
                    >
                      Open trail notes<SrOnlyContext context={trail.name} separator=" for " />
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ minHeight: 'var(--min-tap-height)', height: 'auto', padding: '0.35rem 0.7rem', fontSize: 'var(--text-caption)', whiteSpace: 'normal', maxWidth: '100%' }}
                      id={cookButtonId(trail.id)}
                      onClick={() => cookFromStory(trail.recipeId, trail.id)}
                    >
                      Cook<SrOnlyContext context={cookContext} separator=" " /> <ArrowRight size={designFoundations.icon.size.sm} aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Languages of the Ghana Table */}
        <section aria-labelledby="atlas-languages" style={{ marginTop: '4.25rem', paddingTop: '3rem', borderTop: '1px solid var(--border-subtle)' }}>
          <div className="section-header">
            <div>
              <h2 className="section-heading" id="atlas-languages">Languages of the Ghana table</h2>
              <p className="section-intro">
                Explore greetings and food words in Ewe, Twi, Ga, Hausa, and Fante. Audio, where available,
                is a generated pronunciation guide.
              </p>
            </div>
            <ToggleGroup
              className="segmented-control"
              optionClassName="segmented-option"
              ariaLabel="Filter glossary by language"
              value={selectedLanguage}
              onChange={setSelectedLanguage}
              options={LANGUAGES.map((lang) => ({
                value: lang,
                label: languageLabel(lang),
              }))}
            />
          </div>

          {/* Keep the overview out of filtered results so it cannot contradict them. */}
          {selectedLanguage === 'All' && !glossaryQuery.trim() && (
            <div className="atlas-welcome-deck" role="group" aria-label="Six languages to explore">
              {glossaryOpeners.map((phrase) => {
                const playing = speakingTerm === phrase.term;
                const contents = (
                  <>
                    <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                      <span style={{ fontSize: 'var(--text-caption)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--accent-on-forest)' }}>
                        {languageLabel(phrase.language)}
                      </span>
                      {phrase.pronunciation && <Volume2 size={designFoundations.icon.size.sm} color={playing ? 'var(--fresh-on-forest)' : 'var(--text-on-forest)'} aria-hidden="true" />}
                    </span>
                    <span style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--text-title)', fontWeight: 700, color: 'var(--text-on-forest)' }}>
                      {phrase.term}
                    </span>
                    <span style={{ fontSize: 'var(--text-caption)', color: 'var(--text-on-forest-muted)' }}>
                      “{phrase.meaning}” · {phrase.pronunciation ? <span className="phonetic-guide">{phrase.pronunciation}</span> : 'Audio not available'}
                    </span>
                  </>
                );
                return phrase.pronunciation ? (
                  <button
                    key={phrase.term}
                    type="button"
                    aria-pressed={playing}
                    className={`atlas-welcome-tile ${playing ? 'is-speaking' : ''}`}
                    onClick={() => handleSpeak(phrase.term, phrase.pronunciation)}
                  >
                    {contents}
                    <span className="sr-only">, listen to pronunciation</span>
                  </button>
                ) : (
                  <div key={phrase.term} className="atlas-welcome-tile" style={{ cursor: 'default' }}>
                    {contents}
                  </div>
                );
              })}
            </div>
          )}

          {/* Glossary Search Bar */}
          <div className="filter-bar" style={{ marginTop: '1.5rem' }}>
            <FormField
              label="Search Ghanaian culinary terms"
              id="glossary-search"
              hideLabel
              density="compact"
              leadingIcon={<Search size={designFoundations.icon.size.md} />}
              className="search-field"
            >
              <input
                type="search"
                className="search-input"
                placeholder="Search shito, akple, abenkwan, prekese, hwentia, waakye..."
                value={glossaryQuery}
                onChange={(e) => setGlossaryQuery(e.target.value)}
              />
            </FormField>
            <span className="meta-line tabular" aria-live="polite">
              {filteredGlossary.length} of {CULINARY_GLOSSARY.length} terms
            </span>
            {(Boolean(glossaryQuery.trim()) || selectedLanguage !== 'All') && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setGlossaryQuery('');
                  setSelectedLanguage('All');
                  document.getElementById('glossary-search')?.focus();
                }}
              >
                Clear filters
              </button>
            )}
          </div>

          {filteredGlossary.length === 0 && (
            <div className="atlas-glossary-empty">
              <p>No terms match. Try a different word or choose another language.</p>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setGlossaryQuery('');
                  setSelectedLanguage('All');
                  document.getElementById('glossary-search')?.focus();
                }}
              >
                Clear search and filters
              </button>
            </div>
          )}

          {/* Soundboard Cards Grid */}
          <div className="atlas-glossary-grid">
            {filteredGlossary.map((item) => {
              const relatedDish = item.relatedRecipeId ? RECIPE_SUMMARY_BY_ID[item.relatedRecipeId] : undefined;
              const playing = speakingTerm === item.term;
              return (
                <article
                  key={item.term}
                  className={`atlas-glossary-card ${playing ? 'is-speaking' : ''}`}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem' }}>
                    <div style={{ minWidth: 0, flex: '1 1 auto' }}>
                      <h3 className="subheading" style={{ fontSize: 'var(--text-body)', margin: 0, overflowWrap: 'anywhere' }}>
                        {item.term}
                      </h3>
                      <div className="meta-line" style={{ fontSize: 'var(--text-caption)', marginTop: '0.15rem', overflowWrap: 'anywhere' }}>
                        {item.pronunciation ? <span className="phonetic-guide">{item.pronunciation}</span> : 'Audio not available'}
                      </div>
                    </div>
                    {item.pronunciation && (
                      <PronounceButton
                        term={item.term}
                        playing={playing}
                        activeLabel="Stop"
                        className="icon-control"
                        iconSize={14}
                        style={{
                          padding: '0.3rem 0.65rem',
                          borderColor: playing ? 'var(--accent)' : undefined,
                          color: playing ? 'var(--accent)' : undefined,
                        }}
                        labelStyle={{ fontSize: 'var(--text-caption)' }}
                        onClick={() => handleSpeak(item.term, item.pronunciation)}
                      />
                    )}
                  </div>

                  <div style={{ fontSize: 'var(--text-sm)', color: 'var(--accent)', fontWeight: 600 }}>
                    {item.language} · {item.meaning}
                  </div>
                  <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    {item.culinaryContext}
                  </p>

                  {relatedDish && (
                    <div style={{ marginTop: 'auto', paddingTop: '0.5rem' }}>
                      <button
                        type="button"
                        id={cookButtonId('term-' + item.term)}
                        onClick={() => cookFromStory(relatedDish.id, 'term-' + item.term)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          minHeight: 'var(--min-tap-height)',
                          gap: '0.35rem',
                          border: 0,
                          background: 'transparent',
                          padding: '0.45rem 0',
                          color: 'var(--text-primary)',
                          fontWeight: 600,
                          fontSize: 'var(--text-sm)',
                          textDecoration: 'underline',
                          textAlign: 'left',
                          cursor: 'pointer',
                        }}
                      >
                        Cook {relatedDish.title} <ArrowRight size={designFoundations.icon.size.sm} />
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
