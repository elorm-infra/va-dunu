import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Flame,
  Package,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShoppingBag,
  Timer,
  Truck,
  Volume2,
  X,
} from 'lucide-react';
import { formatHubPrice, PRODUCT_BY_ID } from '../data/commerce';
import { getProvidersForHub } from '../data/groceryProviders';
import { ALL_RECIPES, RECIPE_BY_ID } from '../data/recipes';
import type { CartItem, GlobalHub, ShoppingItem } from '../types/cookbook';
import {
  formatClockFromOffset,
  formatMinutesReadable,
  formatTimerSeconds,
  makePhraseClipId,
  playTimerChime,
  speakPronunciation,
  stopSpeech,
} from '../utils/formatters';
import {
  buildOrchestratedDinnerPlan,
  DINNER_PRESETS,
  type DinnerDishSelection,
  type ScheduledPhase,
} from '../utils/orchestrator';
import type { GroceryOrderRequest } from './GroceryOrderModal';

import { DinnerClock } from '../../packages/core/src/utils/dinnerClock';

interface DinnerClockViewProps {
  hub: GlobalHub;
  isActive?: boolean;
  initialPresetId?: string;
  initialDish?: { recipeId: string; guests: number; mode: 'kit' | 'scratch' };
  onSelectRecipe: (recipeId: string, guests: number, mode: 'kit' | 'scratch') => void;
  onSelectKit?: (kitId: string) => void;
  onStartTimer: (label: string, recipeTitle: string, minutes: number) => void;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
  onAddItemsToMarket: (items: Omit<ShoppingItem, 'id' | 'checked'>[]) => void;
  onOrderGroceries: (req: GroceryOrderRequest) => void;
}

const LANE_COLORS = ['#d43e1c', '#2a8f63', '#c97a26', '#4a7ba7'];

export function DinnerClockView({
  hub,
  isActive = true,
  initialPresetId,
  initialDish,
  onSelectRecipe,
  onSelectKit,
  onStartTimer,
  onAddToCart,
  onAddItemsToMarket,
  onOrderGroceries,
}: DinnerClockViewProps) {
  const initialPreset =
    DINNER_PRESETS.find((p) => p.id === initialPresetId) || DINNER_PRESETS[0];

  const [selections, setSelections] = useState<DinnerDishSelection[]>(() => {
    if (!initialDish) return initialPreset.dishes;
    const base = initialPreset.dishes;
    if (base.some((d) => d.recipeId === initialDish.recipeId)) {
      return base.map((d) =>
        d.recipeId === initialDish.recipeId ? { ...d, mode: initialDish.mode } : d
      );
    }
    return [
      { recipeId: initialDish.recipeId, mode: initialDish.mode },
      ...base.slice(0, 3),
    ];
  });
  const [guests, setGuests] = useState<number>(initialDish?.guests || initialPreset.defaultGuests);
  const [serveTime, setServeTime] = useState<string>('19:00');
  const [addDishId, setAddDishId] = useState<string>('VD-026');
  const [selectedPhaseId, setSelectedPhaseId] = useState<string | null>(null);
  const [marketExported, setMarketExported] = useState(false);
  const [kitsAdded, setKitsAdded] = useState(false);

  const [voiceAnnouncements, setVoiceAnnouncements] = useState(false);

  const plan = useMemo(
    () => buildOrchestratedDinnerPlan(selections, guests, hub.defaultUnit),
    [selections, guests, hub.defaultUnit]
  );

  const totalClockSeconds = plan.totalLeadMinutes * 60;
  const clock = useMemo(() => new DinnerClock(totalClockSeconds), [totalClockSeconds]);
  const { remainingSeconds, running: clockRunning, speed: speedMultiplier } = useSyncExternalStore(clock.subscribe, clock.getSnapshot);
  const announcedIdsRef = useRef<Set<string>>(new Set());
  const finished = useRef(false);

  function resetClock() {
    announcedIdsRef.current.clear();
    clock.reset();
  }

  useEffect(() => {
    if (remainingSeconds === 0 && !finished.current) {
      playTimerChime();
      if (voiceAnnouncements) {
        speakPronunciation('Dinner is ready to serve.', {
          clipId: makePhraseClipId('Dinner is ready to serve.'),
        });
      }
    }
    finished.current = remainingSeconds === 0;
  }, [remainingSeconds, voiceAnnouncements]);

  useEffect(() => () => stopSpeech(), []);

  const currentMinutesBeforeServe = remainingSeconds / 60;

  // Fire alerts as new parallel phases activate
  useEffect(() => {
    if (!clockRunning) return;
    const newlyActive = plan.phases.filter(
      (phase) =>
        currentMinutesBeforeServe <= phase.startBeforeServe &&
        currentMinutesBeforeServe > phase.endBeforeServe &&
        !announcedIdsRef.current.has(phase.id)
    );
    if (newlyActive.length > 0) {
      newlyActive.forEach((p) => announcedIdsRef.current.add(p.id));
      playTimerChime();
      if (voiceAnnouncements) {
        const first = newlyActive[0];
        speakPronunciation(`Now starting ${first.recipeTitle}: ${first.stepTitle}`);
      }
    }
  }, [clockRunning, currentMinutesBeforeServe, plan.phases, voiceAnnouncements]);

  const [serveHour, serveMinute] = useMemo(() => {
    const [h, m] = serveTime.split(':').map(Number);
    return [Number.isFinite(h) ? h : 19, Number.isFinite(m) ? m : 0];
  }, [serveTime]);

  const activePhases = useMemo(
    () =>
      plan.phases.filter(
        (p) =>
          currentMinutesBeforeServe <= p.startBeforeServe + 0.01 &&
          currentMinutesBeforeServe > p.endBeforeServe
      ),
    [plan.phases, currentMinutesBeforeServe]
  );

  const upNextPhases = useMemo(
    () =>
      plan.phases
        .filter((p) => p.startBeforeServe < currentMinutesBeforeServe)
        .slice(0, 4),
    [plan.phases, currentMinutesBeforeServe]
  );

  const selectedPhase: ScheduledPhase | undefined =
    plan.phases.find((p) => p.id === selectedPhaseId) || activePhases[0] || plan.phases[0];

  const bundleProducts = useMemo(
    () =>
      plan.recommendedKitProductIds
        .map((id) => PRODUCT_BY_ID[id])
        .filter(Boolean),
    [plan.recommendedKitProductIds]
  );
  const bundleTotalUsd = bundleProducts.reduce((sum, p) => sum + p.priceUsd, 0);

  const loadPreset = (presetId: string) => {
    const found = DINNER_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    resetClock();
    setSelections(found.dishes);
    setGuests(found.defaultGuests);
    setSelectedPhaseId(null);
  };

  const toggleDishMode = (recipeId: string) => {
    resetClock();
    setSelections((prev) =>
      prev.map((sel) => {
        if (sel.recipeId !== recipeId) return sel;
        const hasKit = Boolean(RECIPE_BY_ID[recipeId]?.kitMode);
        if (!hasKit) return sel;
        return { ...sel, mode: sel.mode === 'kit' ? 'scratch' : 'kit' };
      })
    );
  };

  const removeDish = (recipeId: string) => {
    if (selections.length <= 1) return;
    resetClock();
    setSelections((prev) => prev.filter((s) => s.recipeId !== recipeId));
  };

  const addDish = () => {
    if (selections.length >= 4 || selections.some((s) => s.recipeId === addDishId)) return;
    const recipe = RECIPE_BY_ID[addDishId];
    if (!recipe) return;
    resetClock();
    setSelections((prev) => [
      ...prev,
      { recipeId: recipe.id, mode: 'scratch' },
    ]);
  };

  const handleOrderBundleKits = () => {
    bundleProducts.forEach((product) => {
      onAddToCart({
        productId: product.id,
        name: product.name,
        category: product.category,
        variantLabel: `${product.servingsOrSize} · Dinner Clock bundle`,
        unitPriceUsd: product.priceUsd,
        quantity: 1,
        image: product.image,
      });
    });
    setKitsAdded(true);
    setTimeout(() => setKitsAdded(false), 2200);
  };

  const handleExportMergedMarket = () => {
    const items: Omit<ShoppingItem, 'id' | 'checked'>[] = plan.consolidatedIngredients.map((ing) => ({
      name: ing.name,
      amountLabel: ing.amountSummary,
      marketSection: ing.marketSection,
      sourceLabel: `${ing.sourceDishes.join(' + ')} (${guests} guests)`,
    }));
    onAddItemsToMarket(items);
    setMarketExported(true);
    setTimeout(() => setMarketExported(false), 2200);
  };

  const elapsedPct =
    totalClockSeconds > 0
      ? Math.min(100, Math.max(0, ((totalClockSeconds - remainingSeconds) / totalClockSeconds) * 100))
      : 0;

  const Wrapper = isActive ? 'main' : 'div';

  return (
    <Wrapper className="page-top-offset">
      <div className="container" style={{ paddingBottom: '5rem' }}>
        <header style={{ marginBottom: '2rem' }}>
          <h1 className="section-heading" style={{ fontSize: 'clamp(2.2rem, 4vw, 3.4rem)' }}>
            Synchronized dinner clock
          </h1>
          <p className="section-intro">
            Cook two to four Ghanaian dishes in parallel so Jollof, grilled skewers, plantain, and
            chilled sobolo land hot together on one master clock. Toggle Va Dunu box kits per dish
            to compress hours off your lead time.
          </p>
        </header>

        {/* Quick Curated Table Blueprints */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '0.65rem',
            marginBottom: '1.5rem',
          }}
        >
          <span className="meta-line" style={{ fontWeight: 600 }}>
            Load table blueprint:
          </span>
          <div className="segmented-control" role="group" aria-label="Curated multi-dish dinner tables">
            {DINNER_PRESETS.map((preset) => {
              const isMatch =
                preset.dishes.length === selections.length &&
                preset.dishes.every((d, i) => selections[i]?.recipeId === d.recipeId);
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={`segmented-option ${isMatch ? 'active' : ''}`}
                  onClick={() => loadPreset(preset.id)}
                >
                  {preset.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Dish Lineup + Target Time Controls */}
        <section className="orchestrator-setup">
          <div style={{ display: 'grid', gap: '1rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
              <h2 className="subheading" style={{ fontSize: '1.15rem' }}>
                Table lineup ({selections.length} of 4 dishes)
              </h2>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '1rem' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontSize: 'var(--text-sm)', fontWeight: 600 }}>
                  Guests
                  <div className="segmented-control">
                    <button
                      type="button"
                      className="segmented-option"
                      onClick={() => setGuests((g) => Math.max(2, g - 2))}
                    >
                      -
                    </button>
                    <span className="tabular" style={{ padding: '0.45rem 0.85rem', fontSize: 'var(--text-sm)', fontWeight: 700 }}>
                      {guests}
                    </span>
                    <button
                      type="button"
                      className="segmented-option"
                      onClick={() => setGuests((g) => Math.min(30, g + 2))}
                    >
                      +
                    </button>
                  </div>
                </label>

                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontSize: 'var(--text-sm)', fontWeight: 600 }}>
                  Serve hot at
                  <input
                    type="time"
                    className="search-input"
                    style={{ width: 'auto', paddingLeft: '0.75rem', height: '38px' }}
                    value={serveTime}
                    onChange={(e) => setServeTime(e.target.value)}
                  />
                </label>
              </div>
            </div>

            <div className="orchestrator-dish-grid">
              {plan.dishes.map((entry, idx) => (
                <div
                  key={entry.recipe.id}
                  className="orchestrator-dish-card"
                  style={{ borderTop: `3px solid ${LANE_COLORS[idx % LANE_COLORS.length]}` }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'flex-start' }}>
                    <button
                      type="button"
                      onClick={() => onSelectRecipe(entry.recipe.id, guests, entry.mode)}
                      style={{
                        border: 0,
                        background: 'transparent',
                        padding: 0,
                        textAlign: 'left',
                      }}
                    >
                      <div className="subheading">{entry.recipe.title}</div>
                      <div className="meta-line tabular">
                        {formatMinutesReadable(entry.effectiveMinutes)} · Start{' '}
                        {formatClockFromOffset(
                          serveHour,
                          serveMinute,
                          -(entry.effectiveMinutes + (entry.recipe.part === 'The Bar' || entry.recipe.part === 'Foundations' ? 12 : 0))
                        )}
                      </div>
                    </button>
                    {selections.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeDish(entry.recipe.id)}
                        aria-label={`Remove ${entry.recipe.title}`}
                        style={{ border: 0, background: 'transparent', color: 'var(--text-muted)', padding: '0.15rem' }}
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginTop: '0.75rem' }}>
                    {entry.recipe.kitMode ? (
                      <div className="segmented-control">
                        <button
                          type="button"
                          className={`segmented-option ${entry.mode === 'kit' ? 'active' : ''}`}
                          style={{ padding: '0.3rem 0.65rem' }}
                          onClick={() => entry.mode !== 'kit' && toggleDishMode(entry.recipe.id)}
                        >
                          Box kit
                        </button>
                        <button
                          type="button"
                          className={`segmented-option ${entry.mode === 'scratch' ? 'active' : ''}`}
                          style={{ padding: '0.3rem 0.65rem' }}
                          onClick={() => entry.mode !== 'scratch' && toggleDishMode(entry.recipe.id)}
                        >
                          Scratch
                        </button>
                      </div>
                    ) : (
                      <span className="meta-line">Fresh prep track</span>
                    )}

                    {entry.recipe.liveFire && (
                      <span className="meta-line text-fire" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontWeight: 600 }}>
                        <Flame size={13} /> Fire
                      </span>
                    )}
                  </div>
                </div>
              ))}

              {selections.length < 4 && (
                <div className="orchestrator-dish-card" style={{ justifyContent: 'center', borderStyle: 'dashed' }}>
                  <label htmlFor="add-dish-select" className="meta-line" style={{ fontWeight: 600, marginBottom: '0.45rem' }}>
                    Add another dish
                  </label>
                  <div style={{ display: 'flex', gap: '0.45rem' }}>
                    <select
                      id="add-dish-select"
                      className="select-control"
                      style={{ flex: 1, height: '38px' }}
                      value={addDishId}
                      onChange={(e) => setAddDishId(e.target.value)}
                    >
                      {ALL_RECIPES.filter((r) => !selections.some((s) => s.recipeId === r.id)).map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.title} {r.kitMode ? '(Kit)' : ''}
                        </option>
                      ))}
                    </select>
                    <button type="button" className="btn-secondary" style={{ height: '38px' }} onClick={addDish}>
                      <Plus size={15} /> Add
                    </button>
                  </div>
                </div>
              )}
            </div>

            {plan.collisions.length > 0 && (
              <div
                style={{
                  padding: '0.9rem 1.15rem',
                  borderRadius: 'var(--radius-sm)',
                  borderLeft: '3px solid var(--accent)',
                  backgroundColor: 'var(--bg-elevated)',
                  display: 'grid',
                  gap: '0.35rem',
                }}
              >
                {plan.collisions.map((warning) => (
                  <div key={warning} style={{ display: 'flex', gap: '0.55rem', alignItems: 'flex-start', fontSize: 'var(--text-sm)' }}>
                    <AlertTriangle size={16} className="text-accent" style={{ flexShrink: 0, marginTop: '0.15rem' }} />
                    <span>{warning}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {plan.preparedIngredients.length > 0 && (
          <p className="prose" style={{ marginBottom: '1rem' }}>
            <strong>Before starting the clock</strong> · Have {plan.preparedIngredients.join(', ')} ready.
            Their preparation time is outside this schedule.
          </p>
        )}

        {/* Live Synchronized Master Clock Console (Deep Volta Forest Command Deck) */}
        <section className="live-clock-deck" aria-label="Live synchronized multi-dish kitchen clock">
          <div className="live-clock-top">
            <div>
              <div className="meta-line" style={{ color: 'var(--text-on-forest-muted)' }}>
                Master kitchen countdown · Start cooking at{' '}
                <strong style={{ color: '#f6f6f2' }}>
                  {formatClockFromOffset(serveHour, serveMinute, -plan.totalLeadMinutes)}
                </strong>{' '}
                for{' '}
                <strong style={{ color: '#f6f6f2' }}>
                  {formatClockFromOffset(serveHour, serveMinute, 0)}
                </strong>{' '}
                service
              </div>
              <div className="live-clock-readout tabular">
                {remainingSeconds === 0 ? 'SERVE HOT' : `T-${formatTimerSeconds(remainingSeconds)}`}
              </div>
              {plan.minutesSavedByKits > 0 && (
                <div style={{ fontSize: 'var(--text-sm)', color: '#45b37c', fontWeight: 600, marginTop: '0.2rem' }}>
                  Va Dunu Box Kits cut {formatMinutesReadable(plan.minutesSavedByKits)} off your total kitchen lead time
                </div>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center' }}>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  if (remainingSeconds === 0) {
                    announcedIdsRef.current.clear();
                  }
                  clock.toggle();
                }}
              >
                {clockRunning ? <Pause size={16} /> : <Play size={16} />}
                {clockRunning ? 'Pause dinner clock' : remainingSeconds > 0 && remainingSeconds < totalClockSeconds ? 'Resume clock' : speedMultiplier === 1 ? 'Start live dinner clock' : 'Start rehearsal'}
              </button>

              <button
                type="button"
                className="btn-secondary"
                style={{ borderColor: 'var(--border-on-forest)', color: 'var(--text-on-forest)' }}
                onClick={resetClock}
              >
                <RotateCcw size={15} /> Reset
              </button>

              <button
                type="button"
                className="btn-secondary"
                style={{
                  borderColor: 'var(--border-on-forest)',
                  color: voiceAnnouncements ? '#ffffff' : 'var(--text-on-forest)',
                  backgroundColor: voiceAnnouncements ? 'var(--bg-forest-elevated)' : 'transparent',
                }}
                onClick={() => setVoiceAnnouncements((v) => !v)}
              >
                <Volume2 size={15} />
                {voiceAnnouncements ? 'Voice cues on' : 'Voice cues'}
              </button>

              <div className="segmented-control" style={{ borderColor: 'var(--border-on-forest)', backgroundColor: 'rgba(246, 246, 242, 0.08)' }}>
                {([1, 30, 120] as const).map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    className={`segmented-option ${speedMultiplier === spd ? 'active' : ''}`}
                    style={{
                      color: speedMultiplier === spd ? '#ffffff' : 'var(--text-on-forest-muted)',
                      backgroundColor: speedMultiplier === spd ? 'var(--accent)' : 'transparent',
                      borderRightColor: 'var(--border-on-forest)',
                      padding: '0.45rem 0.65rem',
                    }}
                    onClick={() => clock.setSpeed(spd)}
                    title={spd === 1 ? 'Real-time kitchen clock' : `Fast-forward simulation (${spd}x)`}
                  >
                    {spd === 1 ? 'Live · 1×' : `Rehearse · ${spd}×`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Synchronized Horizontal Multi-Track Gantt Timeline */}
          <div className="gantt-shell">
            <div className="gantt-axis tabular">
              <span>{formatClockFromOffset(serveHour, serveMinute, -plan.totalLeadMinutes)} (Start)</span>
              <span>
                {formatClockFromOffset(serveHour, serveMinute, -Math.round(plan.totalLeadMinutes / 2))}
              </span>
              <span style={{ color: '#f39a82', fontWeight: 700 }}>
                {formatClockFromOffset(serveHour, serveMinute, 0)} (Serve hot)
              </span>
            </div>

            <div className="gantt-tracks">
              {plan.dishes.map((entry, laneIdx) => {
                const lanePhases = plan.phases.filter((p) => p.recipeId === entry.recipe.id);
                const color = LANE_COLORS[laneIdx % LANE_COLORS.length];
                return (
                  <div key={entry.recipe.id} className="gantt-row">
                    <div className="gantt-row-label">
                      <span style={{ fontWeight: 600, color: '#f6f6f2' }}>{entry.recipe.title}</span>
                      <span className="tabular" style={{ fontSize: '0.8125rem', color: 'var(--text-on-forest-muted)' }}>
                        {entry.mode === 'kit' ? 'Box kit' : 'Scratch'} · {entry.effectiveMinutes} min
                      </span>
                    </div>

                    <div className="gantt-bar-lane">
                      <div className="gantt-lane-playhead" style={{ left: `${elapsedPct}%` }} />
                      {lanePhases.map((phase, pIdx) => {
                        const leftPct =
                          ((plan.totalLeadMinutes - phase.startBeforeServe) / plan.totalLeadMinutes) * 100;
                        const widthPct = (phase.durationMinutes / plan.totalLeadMinutes) * 100;
                        const isActive =
                          currentMinutesBeforeServe <= phase.startBeforeServe + 0.01 &&
                          currentMinutesBeforeServe > phase.endBeforeServe;
                        const isUpcoming =
                          !isActive &&
                          currentMinutesBeforeServe > phase.startBeforeServe &&
                          currentMinutesBeforeServe - phase.startBeforeServe <= 5;
                        const isDone = currentMinutesBeforeServe <= phase.endBeforeServe;
                        const isSelected = selectedPhase?.id === phase.id;

                        return (
                          <button
                            key={`${plan.totalLeadMinutes}-${phase.id}`}
                            type="button"
                            className={`gantt-phase-bar ${isActive ? 'is-active' : ''} ${isUpcoming ? 'is-upcoming' : ''} ${isSelected ? 'is-selected' : ''}`}
                            style={{
                              left: `${leftPct}%`,
                              width: `${widthPct}%`,
                              backgroundColor: isDone ? 'rgba(246, 246, 242, 0.16)' : color,
                              opacity: isDone ? 0.55 : isActive ? 1 : isUpcoming ? 0.94 : 0.78,
                              animationDelay: `${laneIdx * 55 + pIdx * 35}ms`,
                            }}
                            onClick={() => setSelectedPhaseId(phase.id)}
                            title={`${formatClockFromOffset(serveHour, serveMinute, -phase.startBeforeServe)}–${formatClockFromOffset(serveHour, serveMinute, -phase.endBeforeServe)} · ${phase.recipeTitle}: ${phase.stepTitle} (${phase.durationMinutes} min)`}
                          >
                            <span className="gantt-bar-text">{phase.stepTitle}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Interactive Scrub Bar */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginTop: '0.75rem' }}>
              <span style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)', whiteSpace: 'nowrap' }}>
                Scrub timeline
              </span>
              <input
                type="range"
                aria-label="Scrub synchronized dinner timeline"
                min={0}
                max={totalClockSeconds}
                step={30}
                value={totalClockSeconds - remainingSeconds}
                onChange={(e) => {
                  const elapsed = Number(e.target.value);
                  announcedIdsRef.current.clear();
                  clock.seek(totalClockSeconds - elapsed);
                }}
                style={{ width: '100%', accentColor: 'var(--accent)' }}
              />
            </div>

            {/* Compact Numbered Chronological Step List (ensures narrow Gantt blocks are always readable on mobile & desktop) */}
            <div className="gantt-step-ledger" aria-label="Full chronological dinner steps">
              <div className="gantt-step-ledger-head">
                <span>Chronological step guide ({plan.phases.length} blocks)</span>
                <span>Tap any step to inspect</span>
              </div>
              <ol className="gantt-step-list">
                {plan.phases.map((phase, idx) => {
                  const color = LANE_COLORS[phase.laneIndex % LANE_COLORS.length];
                  const isActive =
                    currentMinutesBeforeServe <= phase.startBeforeServe + 0.01 &&
                    currentMinutesBeforeServe > phase.endBeforeServe;
                  const isDone = currentMinutesBeforeServe <= phase.endBeforeServe;
                  const isSelected = selectedPhase?.id === phase.id;
                  const startClock = formatClockFromOffset(serveHour, serveMinute, -phase.startBeforeServe);
                  return (
                    <li key={`legend-${phase.id}`}>
                      <button
                        type="button"
                        className={`gantt-step-item ${isActive ? 'is-active' : ''} ${isSelected ? 'is-selected' : ''} ${isDone ? 'is-done' : ''}`}
                        onClick={() => setSelectedPhaseId(phase.id)}
                      >
                        <span className="gantt-step-num tabular">{idx + 1}</span>
                        <span className="gantt-step-dot" style={{ backgroundColor: color }} aria-hidden="true" />
                        <span className="gantt-step-clock tabular">{startClock}</span>
                        <span className="gantt-step-copy">
                          <strong>{phase.recipeTitle}</strong> · {phase.stepTitle}
                        </span>
                        <span className="gantt-step-dur tabular">{phase.durationMinutes} min</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>

          {/* Active Parallel Burners + Selected Phase Detail */}
          <div className="orchestrator-live-grid">
            <div>
              <h3 className="subheading" style={{ color: '#f6f6f2', marginBottom: '0.75rem' }}>
                Active right now ({activePhases.length} {activePhases.length === 1 ? 'pot' : 'pots'} in motion)
              </h3>
              {activePhases.length === 0 ? (
                <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
                  {remainingSeconds === 0
                    ? 'Service window reached. Plate hot dishes with black and green shito.'
                    : 'Press Start live dinner clock or scrub the timeline to step through parallel tasks.'}
                </p>
              ) : (
                <div style={{ display: 'grid', gap: '0.65rem' }}>
                  {activePhases.map((phase) => (
                    <div key={phase.id} className="active-burner-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', alignItems: 'baseline' }}>
                        <strong style={{ color: '#f6f6f2' }}>
                          {phase.recipeTitle}: {phase.stepTitle}
                        </strong>
                        <span className="tabular" style={{ fontSize: 'var(--text-sm)', color: '#f39a82', fontWeight: 600 }}>
                          {phase.durationMinutes} min block
                        </span>
                      </div>
                      <p style={{ margin: '0.35rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
                        {phase.instruction}
                      </p>
                      {phase.timerMinutes && (
                        <button
                          type="button"
                          className="btn-secondary"
                          style={{
                            marginTop: '0.65rem',
                            height: '32px',
                            borderColor: 'var(--border-on-forest)',
                            color: '#f6f6f2',
                          }}
                          onClick={() =>
                            onStartTimer(phase.stepTitle, phase.recipeTitle, phase.timerMinutes!)
                          }
                        >
                          <Timer size={14} /> Start {phase.timerMinutes}m timer
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="subheading" style={{ color: '#f6f6f2', marginBottom: '0.75rem' }}>
                {selectedPhase ? `Inspecting: ${selectedPhase.recipeTitle}` : 'Upcoming handoffs'}
              </h3>
              {selectedPhase && (
                <div className="active-burner-card" style={{ marginBottom: '0.85rem' }}>
                  <div className="tabular" style={{ fontSize: 'var(--text-sm)', color: '#45b37c', fontWeight: 600 }}>
                    {formatClockFromOffset(serveHour, serveMinute, -selectedPhase.startBeforeServe)} to{' '}
                    {formatClockFromOffset(serveHour, serveMinute, -selectedPhase.endBeforeServe)}
                  </div>
                  <div style={{ fontWeight: 700, color: '#f6f6f2', marginTop: '0.25rem' }}>
                    {selectedPhase.stepTitle}
                  </div>
                  <p style={{ margin: '0.35rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
                    {selectedPhase.instruction}
                  </p>
                  {selectedPhase.checkpoint && (
                    <div style={{ marginTop: '0.55rem', paddingLeft: '0.75rem', borderLeft: '2px solid #45b37c', fontSize: 'var(--text-sm)', color: '#f6f6f2' }}>
                      Checkpoint: {selectedPhase.checkpoint}
                    </div>
                  )}
                </div>
              )}

              {upNextPhases.length > 0 && (
                <div style={{ display: 'grid', gap: '0.35rem' }}>
                  <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)', fontWeight: 600 }}>
                    Up next on the clock
                  </div>
                  {upNextPhases.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPhaseId(p.id)}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        border: 0,
                        borderBottom: '1px solid var(--border-on-forest)',
                        background: 'transparent',
                        padding: '0.45rem 0',
                        textAlign: 'left',
                        color: 'var(--text-on-forest)',
                        fontSize: 'var(--text-sm)',
                      }}
                    >
                      <span>
                        <strong>{p.recipeTitle}</strong> · {p.stepTitle}
                      </span>
                      <span className="tabular" style={{ color: '#f39a82' }}>
                        {formatClockFromOffset(serveHour, serveMinute, -p.startBeforeServe)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Bottom Split: Consolidated Box Kit Bundle + Unified Deduplicated Grocery Manifest */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: '2.5rem',
            marginTop: '3rem',
          }}
        >
          <section>
            <h2 className="section-heading" style={{ fontSize: '1.65rem' }}>
              Box kits powering this table
            </h2>
            <p className="meta-line" style={{ marginTop: '0.35rem' }}>
              Shipped from our {hub.name} hub ({hub.leadTimeLabel}).
            </p>

            {bundleProducts.length === 0 ? (
              <p className="prose-muted" style={{ marginTop: '1rem' }}>
                All dishes are currently set to From Scratch mode. Switch Jollof, Waakye, Banku,
                Chichinga, or Red Red to Box Kit above to compress prep time automatically.
              </p>
            ) : (
              <>
                <ul className="ingredient-list">
                  {bundleProducts.map((product) => (
                    <li key={product.id} className="ingredient-row">
                      <div className="ingredient-main">
                        {onSelectKit && product.category === 'Meal Kits' ? (
                          <button
                            type="button"
                            onClick={() => onSelectKit(product.id)}
                            style={{
                              border: 0,
                              background: 'transparent',
                              padding: 0,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.45rem',
                              fontWeight: 600,
                              color: 'var(--text-primary)',
                              textDecoration: 'underline',
                              textUnderlineOffset: '3px',
                              textDecorationColor: 'var(--border-strong)',
                            }}
                          >
                            <Package size={15} className="text-accent" />
                            {product.name}
                          </button>
                        ) : (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600 }}>
                            <Package size={15} className="text-accent" />
                            {product.name}
                          </span>
                        )}
                        <span className="product-price">{formatHubPrice(product.priceUsd, hub)}</span>
                      </div>
                      <span className="meta-line">{product.timeSavedLabel || product.servingsOrSize}</span>
                    </li>
                  ))}
                </ul>

                <div style={{ marginTop: '1.25rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div className="tabular" style={{ fontWeight: 700, fontSize: '1.1rem' }}>
                    Bundle total: {formatHubPrice(bundleTotalUsd, hub)}
                  </div>
                  <button type="button" className="btn-primary" onClick={handleOrderBundleKits}>
                    {kitsAdded ? <Check size={16} /> : <ShoppingBag size={16} />}
                    {kitsAdded ? 'Added kit bundle to bag' : `Order ${bundleProducts.length} kits for this dinner`}
                  </button>
                </div>
              </>
            )}
          </section>

          <section>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
              <div>
                <h2 className="section-heading" style={{ fontSize: '1.65rem' }}>
                  Combined grocery list ({guests} guests)
                </h2>
                <p className="meta-line" style={{ marginTop: '0.35rem', marginBottom: 0 }}>
                  Shared ingredients automatically combined across {selections.length} dishes (
                  {hub.defaultUnit === 'metric' ? 'metric' : 'U.S.'} measures
                  {plan.mergedLinesCount > 0
                    ? ` · ${plan.mergedLinesCount} shared ${plan.mergedLinesCount === 1 ? 'item' : 'items'} totaled`
                    : ''}).
                </p>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem' }}>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ height: '40px', fontSize: 'var(--text-sm)' }}
                  onClick={() =>
                    onOrderGroceries({
                      mode: 'shopping_list',
                      title: `Va Dunu Dinner Table (${selections.length} dishes · ${guests} guests)`,
                      servings: guests,
                      cookTimeMinutes: plan.totalLeadMinutes,
                      defaultKitProductId: plan.recommendedKitProductIds[0],
                      items: plan.consolidatedIngredients.map((ing) => ({
                        name: ing.name,
                        quantity: 1,
                        unit: 'each',
                        displayAmount: ing.amountSummary,
                        marketSection: ing.marketSection,
                        sourceLabel: ing.sourceDishes.join(' + '),
                      })),
                    })
                  }
                >
                  <Truck size={15} />
                  Order via {getProvidersForHub(hub.id)[0].name}
                </button>
                <button type="button" className="btn-secondary" onClick={handleExportMergedMarket}>
                  {marketExported ? <Check size={15} /> : <Clock size={15} />}
                  {marketExported ? 'Sent to fresh list' : 'Save to fresh list'}
                </button>
              </div>
            </div>

            <ul className="ingredient-list" style={{ maxHeight: '380px', overflowY: 'auto', paddingRight: '0.35rem' }}>
              {plan.consolidatedIngredients.map((ing) => (
                <li key={`${ing.marketSection}-${ing.name}`} className="ingredient-row">
                  <div className="ingredient-main">
                    <span style={{ fontWeight: ing.mergedAcrossDishes ? 600 : 500 }}>
                      {ing.name}
                    </span>
                    <span className="ingredient-qty">{ing.amountSummary}</span>
                  </div>
                  <span className="meta-line">
                    {ing.marketSection} · {ing.sourceDishes.join(', ')}
                    {ing.mergedAcrossDishes && ing.breakdownNote ? ` · Summed (${ing.breakdownNote})` : ''}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </Wrapper>
  );
}
