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
  CULINARY_GLOSSARY,
  GHANA_REGIONS,
  INGREDIENT_TRAILS,
  type IngredientOriginTrail,
} from '../data/atlasAndGlossary';
import { RECIPE_BY_ID } from '../data/recipes';
import type {
  GhanaRegionId,
  GlossaryTerm,
  RegionCityPin,
  RegionFlavorAxes,
  RegionProfile,
} from '../types/cookbook';
import { formatMinutesReadable, makePhraseClipId, speakPronunciation } from '../utils/formatters';
import { prefersReducedMotion } from '../utils/motion';

interface AtlasViewProps {
  onSelectRecipe: (id: string) => void;
  onOpenForgeShop?: (forgeSku?: string) => void;
}

type MapLens = 'regions' | 'trails' | 'flavor' | 'festivals';
type FlavorAxisKey = keyof RegionFlavorAxes;

const LANGUAGES: ('All' | GlossaryTerm['language'])[] = [
  'All',
  'Ewe',
  'Twi (Akan)',
  'Ga',
  'Hausa / Northern',
  'Fante',
];

const FLAVOR_AXES: { key: FlavorAxisKey; label: string; shortLabel: string; color: string }[] = [
  { key: 'smoke', label: 'Smoke & Fire', shortLabel: 'Smoke', color: '#E07A38' },
  { key: 'ferment', label: 'Ferment & Tang', shortLabel: 'Ferment', color: '#D4A23A' },
  { key: 'heat', label: 'Chile Heat', shortLabel: 'Heat', color: '#EB5430' },
  { key: 'umami', label: 'Coastal Umami', shortLabel: 'Umami', color: '#42A5C5' },
  { key: 'spice', label: 'Botanical Spice', shortLabel: 'Spice', color: '#45B37C' },
];

/** Anatomically faithful, edge-to-edge joined Ghana culinary region polygons (viewBox 0 0 420 530). */
const REGION_GEOMETRY: {
  id: Exclude<GhanaRegionId, 'global-hub' | 'national'>;
  path: string;
  labelX: number;
  labelY: number;
  lines: string[];
  festivalPin: [number, number];
}[] = [
  {
    id: 'northern-savannah',
    path: 'M 94 38 L 296 42 L 304 102 L 314 176 L 266 202 L 214 206 L 146 210 L 82 200 L 88 130 Z',
    labelX: 194,
    labelY: 96,
    lines: ['Northern &', 'Savannah'],
    festivalPin: [214, 124],
  },
  {
    id: 'forest-akan',
    path: 'M 82 200 L 146 210 L 214 206 L 266 202 L 264 268 L 258 346 L 222 362 L 154 358 L 96 346 L 66 318 L 68 256 Z',
    labelX: 162,
    labelY: 266,
    lines: ['Ashanti &', 'Forest Belt'],
    festivalPin: [168, 312],
  },
  {
    id: 'volta-ewe',
    path: 'M 266 202 L 314 176 L 328 248 L 336 316 L 338 386 L 304 398 L 288 358 L 258 346 L 264 268 Z',
    labelX: 300,
    labelY: 256,
    lines: ['Volta /', 'Ewe'],
    festivalPin: [326, 382],
  },
  {
    id: 'coastal-ga',
    path: 'M 222 362 L 258 346 L 288 358 L 304 398 L 272 408 L 222 424 L 214 392 Z',
    labelX: 256,
    labelY: 382,
    lines: ['Accra'],
    festivalPin: [254, 406],
  },
  {
    id: 'central-fante',
    path: 'M 66 318 L 96 346 L 154 358 L 222 362 L 214 392 L 222 424 L 180 442 L 138 456 L 114 468 L 64 432 L 58 372 Z',
    labelX: 136,
    labelY: 404,
    lines: ['Central &', 'Fante Coast'],
    festivalPin: [170, 438],
  },
];

const DIASPORA_ARCS: { city: string; hub: string; to: [number, number]; ctrl: [number, number] }[] = [
  { city: 'London', hub: 'UK', to: [212, 24], ctrl: [222, 180] },
  { city: 'Berlin', hub: 'EU', to: [386, 52], ctrl: [338, 195] },
  { city: 'Toronto', hub: 'CA', to: [28, 88], ctrl: [110, 210] },
  { city: 'Atlanta', hub: 'US', to: [22, 226], ctrl: [108, 306] },
  { city: 'Sydney', hub: 'AU', to: [392, 452], ctrl: [358, 428] },
];

const SHORT_REGION_NAMES: Record<GhanaRegionId, string> = {
  'northern-savannah': 'Northern',
  'forest-akan': 'Ashanti',
  'volta-ewe': 'Volta',
  'coastal-ga': 'Accra',
  'central-fante': 'Fante',
  'global-hub': 'Global Hubs',
  national: 'National',
};

const WELCOME_PHRASE_TERMS = new Set(['Va ɖu nu!', 'Eɖunu a?', 'Nuɖuɖu bi!', 'Woezor', 'Akwaaba']);

/** 5-axis SVG Flavor Pentagon Radar with smooth vertex morphing across regions */
function FlavorPentagonRadar({
  profile,
  accentColor,
}: {
  profile: RegionFlavorAxes;
  accentColor: string;
}) {
  const cx = 110;
  const cy = 104;
  const maxR = 66;
  const pointFor = (idx: number, ratio: number): [number, number] => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / 5;
    return [cx + Math.cos(angle) * maxR * ratio, cy + Math.sin(angle) * maxR * ratio];
  };
  const polygonStr = (ratios: number[]) =>
    ratios.map((r, i) => pointFor(i, r).map((v) => v.toFixed(1)).join(',')).join(' ');

  const targetRatios = useMemo(
    () => FLAVOR_AXES.map((a) => (profile[a.key] ?? 50) / 100),
    [profile]
  );
  const [renderedRatios, setRenderedRatios] = useState<number[]>(targetRatios);
  const currentRef = useRef<number[]>(targetRatios);

  useEffect(() => {
    if (prefersReducedMotion()) {
      currentRef.current = targetRatios;
      setRenderedRatios(targetRatios);
      return;
    }
    const startRatios = [...currentRef.current];
    const startTime = performance.now();
    const duration = 380;
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = startRatios.map((s, i) => s + (targetRatios[i] - s) * eased);
      currentRef.current = next;
      setRenderedRatios(next);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [targetRatios]);

  return (
    <svg
      viewBox="0 0 220 206"
      role="img"
      aria-label="5-axis regional flavor fingerprint: smoke, ferment, heat, umami, and botanical spice"
      className="atlas-radar-svg"
    >
      {[0.33, 0.66, 1].map((ring) => (
        <polygon
          key={ring}
          points={polygonStr([ring, ring, ring, ring, ring])}
          fill="none"
          stroke="var(--border-subtle)"
          strokeWidth="1"
          strokeDasharray={ring < 1 ? '2 3' : undefined}
        />
      ))}
      {FLAVOR_AXES.map((axis, i) => {
        const [x, y] = pointFor(i, 1);
        const [lx, ly] = pointFor(i, 1.24);
        return (
          <g key={axis.key}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke="var(--border-subtle)" strokeWidth="1" />
            <text
              x={lx}
              y={ly + 3}
              textAnchor="middle"
              fontSize="10"
              fontWeight="600"
              fill="var(--text-muted)"
            >
              {axis.shortLabel}
            </text>
          </g>
        );
      })}
      <polygon
        points={polygonStr(renderedRatios)}
        fill={accentColor}
        fillOpacity="0.24"
        stroke={accentColor}
        strokeWidth="2.2"
        strokeLinejoin="round"
        style={{ transition: 'fill 320ms ease-out, stroke 320ms ease-out' }}
      />
      {renderedRatios.map((r, i) => {
        const [x, y] = pointFor(i, r);
        return (
          <circle
            key={FLAVOR_AXES[i].key}
            cx={x}
            cy={y}
            r="3.8"
            fill={accentColor}
            stroke="var(--bg-surface)"
            strokeWidth="1.5"
          />
        );
      })}
    </svg>
  );
}

export function AtlasView({ onSelectRecipe, onOpenForgeShop }: AtlasViewProps) {
  const [selectedRegion, setSelectedRegion] = useState<GhanaRegionId>('volta-ewe');
  const [mapLens, setMapLens] = useState<MapLens>('regions');
  const [flavorAxis, setFlavorAxis] = useState<FlavorAxisKey>('umami');
  const [activeTrailId, setActiveTrailId] = useState<string>(INGREDIENT_TRAILS[2].id);
  const [hoveredCity, setHoveredCity] = useState<RegionCityPin | null>(null);
  const [selectedLanguage, setSelectedLanguage] = useState<'All' | GlossaryTerm['language']>('All');
  const [glossaryQuery, setGlossaryQuery] = useState('');
  const [speakingTerm, setSpeakingTerm] = useState<string | null>(null);

  const regionById = useMemo(
    () => Object.fromEntries(GHANA_REGIONS.map((r) => [r.id, r])) as Record<GhanaRegionId, RegionProfile>,
    []
  );

  const activeProfile = regionById[selectedRegion] || GHANA_REGIONS[0];
  const activeTrail =
    INGREDIENT_TRAILS.find((t) => t.id === activeTrailId) || INGREDIENT_TRAILS[0];

  const welcomeTerms = useMemo(
    () => CULINARY_GLOSSARY.filter((item) => WELCOME_PHRASE_TERMS.has(item.term)),
    []
  );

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
    setSpeakingTerm(phrase);
    speakPronunciation(phrase, {
      clipId: makePhraseClipId(phrase),
      pronunciationHint,
      isShortPhrase: true,
      onEnd: () => {
        setSpeakingTerm((cur) => (cur === phrase ? null : cur));
      },
    });
    window.setTimeout(() => {
      setSpeakingTerm((cur) => (cur === phrase ? null : cur));
    }, 3200);
  };

  const selectTrail = (trail: IngredientOriginTrail) => {
    setActiveTrailId(trail.id);
    setSelectedRegion(trail.originRegionId);
    setMapLens('trails');
  };

  const regionFill = (id: GhanaRegionId): string => {
    const profile = regionById[id];
    if (!profile) return '#153127';

    if (mapLens === 'flavor' && profile.flavorProfile) {
      const score = profile.flavorProfile[flavorAxis];
      const axisMeta = FLAVOR_AXES.find((a) => a.key === flavorAxis)!;
      const alpha = (0.18 + (score / 100) * 0.78).toFixed(2);
      return selectedRegion === id ? axisMeta.color : `${axisMeta.color}${Math.round(Number(alpha) * 255).toString(16).padStart(2, '0')}`;
    }

    if (selectedRegion === id) return profile.accentColor;
    if (selectedRegion === 'global-hub') return 'rgba(246, 246, 242, 0.1)';
    return '#153429';
  };

  const regionStroke = (id: GhanaRegionId): string =>
    selectedRegion === id ? '#F6F6F2' : 'rgba(246, 246, 242, 0.28)';

  const allGhanaCities = useMemo(
    () =>
      GHANA_REGIONS.filter((r) => r.id !== 'global-hub').flatMap((r) =>
        (r.cities || []).map((c) => ({ ...c, regionId: r.id, color: r.accentColor }))
      ),
    []
  );

  const activeFlavorMeta = FLAVOR_AXES.find((a) => a.key === flavorAxis)!;

  return (
    <main className="page-top-offset">
      <div className="container" style={{ paddingBottom: '5rem' }}>
        {/* Editorial Header */}
        <header style={{ marginBottom: '2rem' }}>
          <h1 className="section-heading" style={{ fontSize: 'clamp(2.25rem, 4.4vw, 3.6rem)' }}>
            Culinary atlas of Ghana
          </h1>
          <p className="section-intro">
            From Tamale’s smoky savannah fires and Kumasi’s prekese rainforest to Kpando’s clay
            asanka kilns, Accra’s Prime Meridian chop bars, and diaspora kitchens worldwide. Switch
            map lenses to trace ingredients, compare 5-axis flavor fingerprints, and hear the
            languages of the table.
          </p>
        </header>

        {/* Primary Interactive Atlas Stage */}
        <section className="atlas-stage-grid" aria-label="Interactive culinary map and regional dossier">
          {/* LEFT: Museum-Grade Dark Botanical Cartography Plate */}
          <div className="atlas-map-plate">
            {/* Map Lens Switcher */}
            <div className="atlas-plate-toolbar">
              <div className="atlas-lens-strip" role="tablist" aria-label="Map cartography lens">
                {(
                  [
                    { id: 'regions', label: 'Regions', icon: MapPin },
                    { id: 'trails', label: 'Spice Trails', icon: Route },
                    { id: 'flavor', label: 'Flavor Heat', icon: Flame },
                    { id: 'festivals', label: 'Festivals', icon: Calendar },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={mapLens === id}
                    className={`atlas-lens-btn ${mapLens === id ? 'active' : ''}`}
                    onClick={() => setMapLens(id)}
                  >
                    <Icon size={13} />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                className={`atlas-diaspora-btn ${selectedRegion === 'global-hub' ? 'active' : ''}`}
                onClick={() =>
                  setSelectedRegion(selectedRegion === 'global-hub' ? 'volta-ewe' : 'global-hub')
                }
              >
                <Globe2 size={14} />
                <span>{selectedRegion === 'global-hub' ? 'Back to Ghana' : 'Diaspora Bridge'}</span>
              </button>
            </div>

            {/* Flavor Heat Axis Sub-Controls */}
            {mapLens === 'flavor' && (
              <div className="atlas-flavor-axis-bar" role="group" aria-label="Select flavor heat dimension">
                {FLAVOR_AXES.map((axis) => (
                  <button
                    key={axis.key}
                    type="button"
                    className={`atlas-axis-chip ${flavorAxis === axis.key ? 'active' : ''}`}
                    style={
                      flavorAxis === axis.key
                        ? { backgroundColor: axis.color, borderColor: axis.color, color: '#ffffff' }
                        : undefined
                    }
                    onClick={() => setFlavorAxis(axis.key)}
                  >
                    {axis.shortLabel}
                  </button>
                ))}
              </div>
            )}

            {/* Topographic SVG Map of Ghana */}
            <div className="atlas-svg-wrap">
              <svg
                viewBox="0 0 420 530"
                role="img"
                aria-label="Interactive topographic culinary map of Ghana showing five culinary regions, Lake Volta, the 0 degree Prime Meridian, culinary cities, and spice trade routes"
                className="atlas-svg"
              >
                <defs>
                  {/* Subtle savannah & ocean textures */}
                  <pattern id="atlas-ocean-waves" width="32" height="14" patternUnits="userSpaceOnUse">
                    <path
                      d="M 0 7 Q 8 3 16 7 T 32 7"
                      fill="none"
                      stroke="rgba(116, 189, 214, 0.08)"
                      strokeWidth="1"
                    />
                  </pattern>
                  <pattern id="atlas-grid-dots" width="18" height="18" patternUnits="userSpaceOnUse">
                    <circle cx="2" cy="2" r="0.8" fill="rgba(246, 246, 242, 0.08)" />
                  </pattern>
                  <linearGradient id="lake-volta-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4CB3D4" stopOpacity="0.82" />
                    <stop offset="100%" stopColor="#26738F" stopOpacity="0.92" />
                  </linearGradient>
                  <filter id="atlas-glow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="3.5" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* Cartography backdrop + Ocean contour wash */}
                <rect x="0" y="0" width="420" height="530" fill="url(#atlas-grid-dots)" />
                <path
                  d="M 0 386 Q 110 478 220 428 Q 315 392 420 368 L 420 530 L 0 530 Z"
                  fill="url(#atlas-ocean-waves)"
                />

                {/* Latitude graticule lines */}
                {[
                  { y: 58, label: '11°N' },
                  { y: 168, label: '9°N' },
                  { y: 294, label: '7°N' },
                  { y: 424, label: '5°N' },
                ].map((lat) => (
                  <g key={lat.label} style={{ pointerEvents: 'none' }}>
                    <line
                      x1="16"
                      y1={lat.y}
                      x2="404"
                      y2={lat.y}
                      stroke="rgba(246, 246, 242, 0.07)"
                      strokeDasharray="3 6"
                    />
                    <text x="16" y={lat.y - 4} fontSize="8.5" fill="rgba(246, 246, 242, 0.36)" fontFamily="Plus Jakarta Sans, sans-serif">
                      {lat.label}
                    </text>
                  </g>
                ))}

                {/* 0° Greenwich Prime Meridian running through Tema & Lake Volta */}
                <g style={{ pointerEvents: 'none' }}>
                  <line
                    x1="272"
                    y1="18"
                    x2="272"
                    y2="508"
                    stroke="rgba(229, 173, 74, 0.38)"
                    strokeWidth="1.2"
                    strokeDasharray="5 5"
                  />
                  <text
                    x="277"
                    y="28"
                    fontSize="8.5"
                    fontWeight="700"
                    letterSpacing="0.8"
                    fill="rgba(229, 173, 74, 0.78)"
                  >
                    0° PRIME MERIDIAN
                  </text>
                </g>

                {/* Five Anatomically Joined Ghana Culinary Regions */}
                {REGION_GEOMETRY.map((reg) => {
                  const isSelected = selectedRegion === reg.id;
                  const profile = regionById[reg.id];
                  const score = profile?.flavorProfile?.[flavorAxis];
                  return (
                    <g key={reg.id}>
                      <path
                        role="button"
                        tabIndex={0}
                        aria-label={`Select ${profile?.name || reg.id}`}
                        aria-pressed={isSelected}
                        className={`atlas-region-poly ${isSelected ? 'is-selected' : ''}`}
                        d={reg.path}
                        fill={regionFill(reg.id)}
                        stroke={regionStroke(reg.id)}
                        strokeWidth={isSelected ? 2.4 : 1.3}
                        onClick={() => setSelectedRegion(reg.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedRegion(reg.id);
                          }
                        }}
                      />
                      <text
                        x={reg.labelX}
                        y={reg.labelY}
                        textAnchor="middle"
                        fill={isSelected ? '#FFFFFF' : 'rgba(246, 246, 242, 0.88)'}
                        fontSize={reg.id === 'coastal-ga' ? '10.5' : '11.5'}
                        fontWeight="700"
                        style={{ pointerEvents: 'none', textShadow: '0 1px 3px rgba(0,0,0,0.45)' }}
                      >
                        {reg.lines.map((line, idx) => (
                          <tspan key={line} x={reg.labelX} dy={idx === 0 ? 0 : 13}>
                            {line}
                          </tspan>
                        ))}
                        {mapLens === 'flavor' && score !== undefined && (
                          <tspan
                            x={reg.labelX}
                            dy="14"
                            fontSize="10"
                            fill="#F6F6F2"
                            fontWeight="700"
                          >
                            {score}/100
                          </tspan>
                        )}
                      </text>
                    </g>
                  );
                })}

                {/* Lake Volta Reservoir & Volta River System */}
                <g style={{ pointerEvents: 'none' }}>
                  {/* White Volta & Black Volta upper feeders */}
                  <path
                    d="M 206 72 C 216 112 222 152 246 196 M 114 156 C 154 172 192 184 242 200 M 298 134 C 288 164 274 186 264 206"
                    fill="none"
                    stroke="rgba(76, 179, 212, 0.52)"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  {/* Main Lake Volta body */}
                  <path
                    d="M 244 196 C 254 208 264 218 268 238 C 272 260 264 282 272 308 C 278 326 282 340 286 356 C 294 374 300 386 304 398"
                    fill="none"
                    stroke="url(#lake-volta-grad)"
                    strokeWidth="7.5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 248 202 C 258 214 266 232 268 258 C 270 284 276 312 284 344"
                    fill="none"
                    stroke="rgba(220, 246, 255, 0.55)"
                    strokeWidth="1.6"
                    strokeDasharray="4 6"
                    className="atlas-flow-dash"
                  />
                  <text
                    x="248"
                    y="292"
                    textAnchor="end"
                    fontSize="8.5"
                    fontStyle="italic"
                    fill="rgba(164, 224, 242, 0.84)"
                  >
                    Lake Volta
                  </text>
                </g>

                {/* LENS: Ingredient Trade Trails */}
                {mapLens === 'trails' && (
                  <g>
                    {INGREDIENT_TRAILS.map((trail) => {
                      const isCurrent = trail.id === activeTrail.id;
                      const mx = (trail.from[0] + trail.to[0]) / 2 + (trail.from[0] < 220 ? -24 : 26);
                      const my = (trail.from[1] + trail.to[1]) / 2 - 14;
                      const dPath = `M ${trail.from[0]} ${trail.from[1]} Q ${mx} ${my} ${trail.to[0]} ${trail.to[1]}`;
                      return (
                        <g
                          key={trail.id}
                          style={{ cursor: 'pointer' }}
                          onClick={() => selectTrail(trail)}
                        >
                          {isCurrent && (
                            <path
                              key={`draw-${trail.id}`}
                              d={dPath}
                              pathLength={100}
                              fill="none"
                              stroke={trail.color}
                              strokeWidth="5.5"
                              strokeOpacity="0.26"
                              strokeLinecap="round"
                              className="atlas-trail-draw"
                            />
                          )}
                          <path
                            d={dPath}
                            fill="none"
                            stroke={trail.color}
                            strokeWidth={isCurrent ? 3.2 : 1.6}
                            strokeDasharray="6 5"
                            opacity={isCurrent ? 1 : 0.4}
                            className={isCurrent ? 'atlas-flow-dash' : undefined}
                            filter={isCurrent ? 'url(#atlas-glow)' : undefined}
                          />
                          {isCurrent && (
                            <circle r="4.2" fill="#FFF4DE" stroke={trail.color} strokeWidth="1.5" filter="url(#atlas-glow)">
                              <animateMotion dur="2.4s" repeatCount="indefinite" path={dPath} />
                            </circle>
                          )}
                          <circle
                            cx={trail.from[0]}
                            cy={trail.from[1]}
                            r={isCurrent ? 6 : 4}
                            fill={trail.color}
                            stroke="#FFFFFF"
                            strokeWidth="1.5"
                          />
                          <circle
                            cx={trail.to[0]}
                            cy={trail.to[1]}
                            r={isCurrent ? 4.5 : 3}
                            fill="#F6F6F2"
                            stroke={trail.color}
                            strokeWidth="1.5"
                          />
                        </g>
                      );
                    })}
                  </g>
                )}

                {/* LENS: Festivals Calendar Pins */}
                {mapLens === 'festivals' && (
                  <g>
                    {REGION_GEOMETRY.map((reg) => {
                      const profile = regionById[reg.id];
                      const isSelected = selectedRegion === reg.id;
                      if (!profile?.festival) return null;
                      const [fx, fy] = reg.festivalPin;
                      return (
                        <g
                          key={`fest-${reg.id}`}
                          style={{ cursor: 'pointer' }}
                          onClick={() => setSelectedRegion(reg.id)}
                        >
                          {isSelected && (
                            <circle cx={fx} cy={fy} r="13" fill="rgba(243, 154, 130, 0.28)" className="atlas-pulse" />
                          )}
                          <circle
                            cx={fx}
                            cy={fy}
                            r="6.5"
                            fill="#D43E1C"
                            stroke="#F6F6F2"
                            strokeWidth="1.8"
                          />
                          <text
                            x={fx}
                            y={fy - 11}
                            textAnchor="middle"
                            fontSize="9.5"
                            fontWeight="700"
                            fill="#F6F6F2"
                            style={{ textShadow: '0 1px 4px rgba(0,0,0,0.85)' }}
                          >
                            {profile.festival.name.split(' ')[0]}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                )}

                {/* LENS: Culinary City Pins (shown cleanly on Regions lens) */}
                {mapLens === 'regions' && selectedRegion !== 'global-hub' && (
                  <g>
                    {allGhanaCities.map((city) => {
                      const inSelected = city.regionId === selectedRegion;
                      const isHovered = hoveredCity?.name === city.name;
                      return (
                        <g
                          key={city.name}
                          style={{ cursor: 'pointer' }}
                          onMouseEnter={() => setHoveredCity(city)}
                          onMouseLeave={() => setHoveredCity(null)}
                          onClick={() => {
                            setSelectedRegion(city.regionId);
                            setHoveredCity(city);
                          }}
                        >
                          {inSelected && (
                            <circle
                              cx={city.x}
                              cy={city.y}
                              r={isHovered ? 11 : 8}
                              fill="rgba(246, 246, 242, 0.22)"
                            />
                          )}
                          <circle
                            cx={city.x}
                            cy={city.y}
                            r={inSelected ? 4.2 : 2.8}
                            fill={inSelected ? '#F6F6F2' : 'rgba(246, 246, 242, 0.6)'}
                            stroke="#0D241C"
                            strokeWidth="1.2"
                          />
                          {(inSelected || isHovered) && (
                            <text
                              x={city.x + (city.x > 295 ? -7 : 7)}
                              y={city.y + 3}
                              textAnchor={city.x > 295 ? 'end' : 'start'}
                              fontSize="9.5"
                              fontWeight="600"
                              fill="#F6F6F2"
                              style={{ pointerEvents: 'none', textShadow: '0 1px 3px rgba(0,0,0,0.85)' }}
                            >
                              {city.name}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </g>
                )}

                {/* GLOBAL DIASPORA BRIDGE OVERLAY */}
                {selectedRegion === 'global-hub' && (
                  <g style={{ pointerEvents: 'none' }}>
                    {DIASPORA_ARCS.map((arc) => {
                      const alignEnd = arc.to[0] > 200;
                      return (
                        <g key={arc.city}>
                          <path
                            d={`M 256 404 Q ${arc.ctrl[0]} ${arc.ctrl[1]} ${arc.to[0]} ${arc.to[1]}`}
                            fill="none"
                            stroke="#E5AD4A"
                            strokeWidth="2.2"
                            strokeDasharray="5 5"
                            className="atlas-flow-dash"
                            filter="url(#atlas-glow)"
                          />
                          <circle cx={arc.to[0]} cy={arc.to[1]} r="5" fill="#D43E1C" stroke="#F6F6F2" strokeWidth="1.6" />
                          <text
                            x={arc.to[0] + (alignEnd ? -9 : 9)}
                            y={arc.to[1] + 4}
                            textAnchor={alignEnd ? 'end' : 'start'}
                            fontSize="10.5"
                            fontWeight="700"
                            fill="#F6F6F2"
                            style={{ textShadow: '0 1px 4px rgba(0,0,0,0.85)' }}
                          >
                            {arc.city} ({arc.hub})
                          </text>
                        </g>
                      );
                    })}
                    <circle cx="256" cy="404" r="10" fill="rgba(229, 173, 74, 0.3)" className="atlas-pulse" />
                    <circle cx="256" cy="404" r="5" fill="#E5AD4A" stroke="#0D241C" strokeWidth="1.5" />
                  </g>
                )}

                {/* Compass Rose, Ocean Label & Scale Bar */}
                <g style={{ pointerEvents: 'none' }}>
                  <text
                    x="196"
                    y="494"
                    textAnchor="middle"
                    fontSize="10"
                    letterSpacing="2"
                    fontWeight="600"
                    fill="rgba(164, 224, 242, 0.62)"
                  >
                    GULF OF GUINEA · ATLANTIC
                  </text>
                  {/* Minimal Compass Rose (bottom left) */}
                  <g transform="translate(46, 488)">
                    <circle cx="0" cy="0" r="15" fill="none" stroke="rgba(246,246,242,0.22)" strokeWidth="1" />
                    <path d="M 0 -13 L 3.5 -2 L 0 -5 L -3.5 -2 Z" fill="#F39A82" />
                    <path d="M 0 13 L 3.5 2 L 0 5 L -3.5 2 Z" fill="rgba(246,246,242,0.45)" />
                    <text x="0" y="-18" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#F6F6F2">
                      N
                    </text>
                  </g>
                  {/* Scale bar (bottom right) */}
                  <g transform="translate(328, 514)">
                    <line x1="0" y1="0" x2="72" y2="0" stroke="rgba(246,246,242,0.5)" strokeWidth="1.5" />
                    <line x1="0" y1="-3" x2="0" y2="3" stroke="rgba(246,246,242,0.5)" strokeWidth="1.5" />
                    <line x1="72" y1="-3" x2="72" y2="3" stroke="rgba(246,246,242,0.5)" strokeWidth="1.5" />
                    <text x="36" y="-6" textAnchor="middle" fontSize="8.5" fill="rgba(246,246,242,0.62)">
                      0 to 150 km
                    </text>
                  </g>
                </g>
              </svg>
            </div>

            {/* Live Map Footer Caption (City Pin Tooltip / Active Trail / Flavor Legend) */}
            <div className="atlas-map-caption">
              {mapLens === 'trails' ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, color: activeTrail.color }}>
                      Active spice route · {activeTrail.originLabel} → {activeTrail.destinationLabel}
                    </div>
                    <div style={{ fontSize: '0.875rem', color: '#F6F6F2', marginTop: '0.15rem' }}>
                      {activeTrail.name} ({activeTrail.localName})
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ height: '32px', padding: '0 0.75rem', fontSize: '0.82rem', borderColor: 'var(--border-on-forest)', color: '#F6F6F2' }}
                    onClick={() => onSelectRecipe(activeTrail.recipeId)}
                  >
                    Cook dish <ArrowRight size={13} />
                  </button>
                </div>
              ) : mapLens === 'flavor' ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.84rem', color: 'var(--text-on-forest-muted)' }}>
                    Choropleth intensity: <strong style={{ color: '#F6F6F2' }}>{activeFlavorMeta.label}</strong>
                  </span>
                  <span className="tabular" style={{ fontSize: '0.84rem', fontWeight: 700, color: activeFlavorMeta.color }}>
                    {activeProfile.name.split(' ')[0]}: {activeProfile.flavorProfile?.[flavorAxis] ?? 75}/100
                  </span>
                </div>
              ) : hoveredCity ? (
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#F39A82' }}>
                    Culinary pin · {hoveredCity.name}
                  </div>
                  <div style={{ fontSize: '0.875rem', color: '#F6F6F2', marginTop: '0.1rem' }}>
                    {hoveredCity.culinaryRole}
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: '0.84rem', color: 'var(--text-on-forest-muted)' }}>
                  <strong style={{ color: '#F6F6F2' }}>{activeProfile.biomeLabel}</strong>:{' '}
                  {activeProfile.tradeHighlight || 'Tap any region or city pin to explore its pantry and signature dishes.'}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Editorial Regional Field Dossier */}
          <div className="atlas-dossier">
            {/* Region Quick Switcher */}
            <div className="segmented-control" role="tablist" aria-label="Regions quick switch">
              {GHANA_REGIONS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  role="tab"
                  aria-selected={selectedRegion === r.id}
                  className={`segmented-option ${selectedRegion === r.id ? 'active' : ''}`}
                  onClick={() => setSelectedRegion(r.id)}
                >
                  {SHORT_REGION_NAMES[r.id]}
                </button>
              ))}
            </div>

            {/* Hero Photo Banner + Spoken Greeting */}
            <div className="atlas-hero-card">
              {activeProfile.heroImage && (
                <img
                  src={activeProfile.heroImage}
                  alt={activeProfile.name}
                  className="atlas-hero-img"
                />
              )}
              <div className="atlas-hero-scrim" />
              <div className="atlas-hero-overlay">
                <h2 className="section-heading" style={{ color: '#FFFFFF', fontSize: 'clamp(1.65rem, 2.8vw, 2.25rem)', margin: 0 }}>
                  {activeProfile.name}
                </h2>
                <div style={{ fontSize: '0.875rem', color: 'rgba(246, 246, 242, 0.92)', fontWeight: 500 }}>
                  {activeProfile.biomeLabel || 'Ghana Culinary Region'} · {activeProfile.peoples}
                </div>

                {activeProfile.greeting && (
                  <button
                    type="button"
                    className={`atlas-greeting-btn ${speakingTerm === activeProfile.greeting.phrase ? 'is-speaking' : ''}`}
                    onClick={() =>
                      handleSpeak(activeProfile.greeting!.phrase, activeProfile.greeting!.pronunciation)
                    }
                  >
                    <Volume2 size={15} />
                    <span>
                      <strong>“{activeProfile.greeting.phrase}”</strong> · {activeProfile.greeting.translation}{' '}
                      <span style={{ opacity: 0.78 }}>({activeProfile.greeting.language})</span>
                    </span>
                  </button>
                )}
              </div>
            </div>

            <p className="prose" style={{ margin: 0 }}>
              {activeProfile.geography}
            </p>

            {/* 5-Axis Flavor Fingerprint + Flavor Signature */}
            {activeProfile.flavorProfile && (
              <div className="atlas-sensory-panel">
                <FlavorPentagonRadar
                  profile={activeProfile.flavorProfile}
                  accentColor={activeProfile.accentColor}
                />
                <div style={{ display: 'grid', gap: '0.6rem', alignContent: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <h3 className="subheading" style={{ margin: 0 }}>
                      5-Axis flavor fingerprint
                    </h3>
                    <span className="meta-line" style={{ fontSize: '0.82rem' }}>
                      Tap bar to map
                    </span>
                  </div>
                  {FLAVOR_AXES.map((axis) => {
                    const val = activeProfile.flavorProfile![axis.key];
                    return (
                      <button
                        key={axis.key}
                        type="button"
                        className="atlas-meter-row"
                        onClick={() => {
                          setFlavorAxis(axis.key);
                          setMapLens('flavor');
                        }}
                      >
                        <span className="atlas-meter-label">{axis.label}</span>
                        <span className="atlas-meter-track">
                          <span
                            className="atlas-meter-fill"
                            style={{ width: `${val}%`, backgroundColor: axis.color }}
                          />
                        </span>
                        <span className="atlas-meter-val tabular">{val}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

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
                  <HeartHandshake size={14} color="var(--accent)" />
                  Table hospitality
                </div>
                <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)', lineHeight: 1.55 }}>
                  {activeProfile.hospitalityNote}
                </p>
              </div>

              {activeProfile.festival && (
                <div className="atlas-culture-card">
                  <div className="atlas-culture-kicker">
                    <Calendar size={14} color="var(--accent)" />
                    {activeProfile.festival.name}
                  </div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    {activeProfile.festival.timing} · {activeProfile.festival.ceremonialDish}
                  </div>
                  <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    {activeProfile.festival.note}
                  </p>
                </div>
              )}
            </div>

            {/* Signature Va Dunu Forge Vessel Bridge */}
            {activeProfile.signatureVessel && (
              <div className="atlas-vessel-strip">
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#F39A82' }}>
                    Regional cookware match
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.96rem', color: '#F6F6F2', marginTop: '0.1rem' }}>
                    {activeProfile.signatureVessel.name}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-on-forest-muted)', marginTop: '0.15rem' }}>
                    {activeProfile.signatureVessel.note}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                  onClick={() => {
                    if (onOpenForgeShop) {
                      onOpenForgeShop(activeProfile.signatureVessel?.forgeSku);
                    } else {
                      window.location.hash = activeProfile.signatureVessel?.forgeSku
                        ? `#/shop/${activeProfile.signatureVessel.forgeSku}`
                        : '#/shop';
                    }
                  }}
                >
                  Explore Forge <ArrowRight size={14} />
                </button>
              </div>
            )}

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
                  const dish = RECIPE_BY_ID[id];
                  if (!dish) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      className="atlas-dish-card"
                      onClick={() => onSelectRecipe(dish.id)}
                    >
                      {dish.featuredImage && (
                        <img src={dish.featuredImage} alt="" className="atlas-dish-thumb" />
                      )}
                      <div style={{ minWidth: 0, textAlign: 'left', flex: 1 }}>
                        <div className="atlas-dish-title">{dish.title}</div>
                        <div className="atlas-dish-meta tabular">
                          {formatMinutesReadable(dish.totalMinutes)} · {dish.heat}
                        </div>
                      </div>
                      <ArrowRight size={14} style={{ flexShrink: 0, color: 'var(--text-muted)' }} />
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
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: 'var(--accent)', fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                <Sparkles size={14} />
                From harvest to pot
              </div>
              <h2 className="section-heading" style={{ marginTop: '0.2rem' }}>
                Five iconic Ghanaian ingredient trails
              </h2>
            </div>
            <span className="meta-line">Click any trail to illuminate its route on the map above</span>
          </div>

          <div className="atlas-trails-grid">
            {INGREDIENT_TRAILS.map((trail) => {
              const isSelected = mapLens === 'trails' && activeTrail.id === trail.id;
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
                    <span className="meta-line" style={{ fontSize: '0.75rem', flex: 1 }}>
                      {trail.originLabel} → {trail.destinationLabel}
                    </span>
                  </div>
                  <div>
                    <h3 className="subheading" style={{ fontSize: '1.05rem', margin: 0 }}>
                      {trail.name}
                    </h3>
                    <div style={{ fontSize: '0.8rem', color: 'var(--accent)', fontWeight: 600 }}>
                      {trail.localName}
                    </div>
                  </div>
                  <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    {trail.note}
                  </p>
                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: 'auto', paddingTop: '0.45rem' }}>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ height: '32px', padding: '0 0.7rem', fontSize: '0.8rem', flex: 1 }}
                      onClick={() => {
                        selectTrail(trail);
                        window.scrollTo({ top: 140, behavior: 'smooth' });
                      }}
                    >
                      Trace on map
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ height: '32px', padding: '0 0.7rem', fontSize: '0.8rem' }}
                      onClick={() => onSelectRecipe(trail.recipeId)}
                    >
                      Cook <ArrowRight size={13} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Languages of the Ghana Table — Welcome Soundboard + Searchable Living Glossary */}
        <section style={{ marginTop: '4.25rem', paddingTop: '3rem', borderTop: '1px solid var(--border-subtle)' }}>
          <div className="section-header">
            <div>
              <h2 className="section-heading">Languages of the Ghana table</h2>
              <p className="section-intro">
                Ewe, Twi, Ga, Fante, and Hausa culinary vocabulary with live audio pronunciation
                and direct links to each dish.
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

          {/* Host's Welcome Audio Deck */}
          <div className="atlas-welcome-deck" aria-label="Hospitality phrases audio deck">
            {welcomeTerms.map((phrase) => {
              const playing = speakingTerm === phrase.term;
              return (
                <button
                  key={phrase.term}
                  type="button"
                  className={`atlas-welcome-tile ${playing ? 'is-speaking' : ''}`}
                  onClick={() => handleSpeak(phrase.term, phrase.pronunciation)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#F39A82' }}>
                      {phrase.language}
                    </span>
                    <Volume2 size={15} color={playing ? '#45B37C' : '#F6F6F2'} />
                  </div>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.2rem', fontWeight: 700, color: '#F6F6F2' }}>
                    {phrase.term}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-on-forest-muted)' }}>
                    “{phrase.meaning}” · {phrase.pronunciation}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Glossary Search Bar */}
          <div className="filter-bar" style={{ marginTop: '1.5rem' }}>
            <div className="search-field">
              <Search size={16} />
              <label htmlFor="glossary-search" className="sr-only">
                Search Ghanaian culinary terms
              </label>
              <input
                id="glossary-search"
                type="search"
                className="search-input"
                placeholder="Search shito, akple, abenkwan, prekese, hwentia, waakye..."
                value={glossaryQuery}
                onChange={(e) => setGlossaryQuery(e.target.value)}
              />
            </div>
            <span className="meta-line tabular">
              {filteredGlossary.length} of {CULINARY_GLOSSARY.length} terms
            </span>
          </div>

          {/* Soundboard Cards Grid */}
          <div className="atlas-glossary-grid">
            {filteredGlossary.map((item) => {
              const relatedDish = item.relatedRecipeId ? RECIPE_BY_ID[item.relatedRecipeId] : undefined;
              const playing = speakingTerm === item.term;
              return (
                <article
                  key={item.term}
                  className={`atlas-glossary-card ${playing ? 'is-speaking' : ''}`}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem' }}>
                    <div>
                      <h3 className="subheading" style={{ fontSize: '1.1rem', margin: 0 }}>
                        {item.term}
                      </h3>
                      <div className="meta-line" style={{ fontSize: '0.82rem', marginTop: '0.15rem' }}>
                        {item.pronunciation}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="icon-control"
                      style={{
                        height: '32px',
                        padding: '0 0.65rem',
                        borderColor: playing ? 'var(--accent)' : undefined,
                        color: playing ? 'var(--accent)' : undefined,
                      }}
                      onClick={() => handleSpeak(item.term, item.pronunciation)}
                      aria-label={`Pronounce ${item.term}`}
                    >
                      <Volume2 size={14} />
                      <span style={{ fontSize: '0.78rem' }}>{playing ? 'Speaking' : 'Listen'}</span>
                    </button>
                  </div>

                  <div style={{ fontSize: 'var(--text-sm)', color: 'var(--accent)', fontWeight: 600 }}>
                    {item.language} · {item.meaning}
                  </div>
                  <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    {item.culinaryContext}
                  </p>

                  {relatedDish && (
                    <div style={{ marginTop: 'auto', paddingTop: '0.5rem' }}>
                      <button
                        type="button"
                        onClick={() => onSelectRecipe(relatedDish.id)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          border: 0,
                          background: 'transparent',
                          padding: 0,
                          color: 'var(--text-primary)',
                          fontWeight: 600,
                          fontSize: '0.84rem',
                          textDecoration: 'underline',
                          cursor: 'pointer',
                        }}
                      >
                        Cook {relatedDish.title} <ArrowRight size={13} />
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
