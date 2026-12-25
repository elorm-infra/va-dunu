import { memo, type ReactNode, type RefObject, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clock,
  Flame,
  Minus,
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
import { availablePrepMode, mealKitPreview } from '../utils/mealKitPreview';
import { formatHubPrice, PRODUCT_BY_ID } from '@va-dunu/core';
import { toFreshListItem, type GroceryListLine } from '@va-dunu/core';
import { ALL_RECIPES, RECIPE_BY_ID } from '../data/recipes';
import { DinnerNowNextServe } from './DinnerNowNextServe';
import { DishImage } from './DishImage';
import { MainLandmark } from './MainLandmark';
import { ScrollableRegion } from './ScrollableRegion';
import { SrOnlyContext } from './SrOnlyContext';
import { useStatusAnnouncer } from '../utils/useStatusAnnouncer';
import {
  computeRestoredRemainingSeconds,
  dinnerScheduleKey,
  keepDinnerRecovery,
  readDinnerRecovery,
} from '../utils/dinnerRecovery';
import { dinnerPhaseWindow, dinnerRunOfShow, formatShiftedServeTime } from '@va-dunu/core';
import { formatActivePhasesAnnouncement } from '../utils/statusAnnouncer';
import type { CartItem, GlobalHub, ShoppingItem } from '@va-dunu/core';
import {
  DINNER_SERVE_READY_CUE,
  formatClockFromOffset,
  formatMinutesReadable,
  formatTimelineScrubValueText,
  formatTimerSeconds,
  makePhraseClipId,
  playTimerChime,
  speakPronunciation,
  stopSpeech,
} from '@va-dunu/core';
import {
  buildOrchestratedDinnerPlan,
  DINNER_PRESETS,
  type DinnerDishSelection,
  type OrchestratedDinnerPlan,
  type ScheduledPhase,
} from '@va-dunu/core';
import type { GroceryOrderRequest } from './GroceryOrderModal';
import { QuantityStepper } from './QuantityStepper';
import { ToggleGroup } from './ToggleGroup';

import { DinnerClock } from '../../packages/core/src/utils/dinnerClock';
import { useDinnerClockControls, useDinnerClockSnapshot } from '../utils/useDinnerClock';
import { useListRemovalFocus } from '../utils/useListRemovalFocus';
import { designFoundations } from '../../packages/core/src/design/tokens';
import { canFocus } from '../utils/useModalFocus';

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

const recoveryPath = () => window.location.pathname + window.location.search + window.location.hash;
const currentRecovery = () => {
  const saved = readDinnerRecovery(recoveryPath(), Date.now(), id => Object.hasOwn(RECIPE_BY_ID, id));
  return !mealKitPreview && saved?.selections.some(dish => dish.mode === 'kit') ? null : saved;
};
const availableDishesForPlan = (dishes: DinnerDishSelection[]) =>
  mealKitPreview ? dishes : dishes.map(dish => ({ ...dish, mode: availablePrepMode(dish.mode) }));
const scheduleKey = dinnerScheduleKey;

const MIN_PHASE_BAR_WIDTH_PX = 25;

function GanttBarLane({
  dishTitle,
  minTrackWidthPx,
  children,
}: {
  dishTitle: string;
  minTrackWidthPx: number;
  children: ReactNode;
}) {
  const laneRef = useRef<HTMLDivElement>(null);
  const [isOverflowing, setIsOverflowing] = useState(false);

  useEffect(() => {
    const lane = laneRef.current;
    if (!lane) return;
    const updateOverflow = () => {
      setIsOverflowing(lane.scrollWidth > lane.clientWidth + 1);
    };
    updateOverflow();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateOverflow);
      observer.observe(lane);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateOverflow);
    return () => window.removeEventListener('resize', updateOverflow);
  }, [minTrackWidthPx]);

  return (
    <div
      ref={laneRef}
      className="gantt-bar-lane"
      tabIndex={isOverflowing ? 0 : undefined}
      role={isOverflowing ? 'region' : undefined}
      aria-label={isOverflowing ? `${dishTitle} timeline` : undefined}
    >
      <div
        className="gantt-bar-track"
        style={{
          width: minTrackWidthPx > 0 ? `max(100%, ${minTrackWidthPx}px)` : '100%',
        }}
      >
        {children}
      </div>
    </div>
  );
}

const LANE_TOKENS = [
  { bg: 'var(--clock-lane-1-bg)', ink: 'var(--clock-lane-1-ink)' },
  { bg: 'var(--clock-lane-2-bg)', ink: 'var(--clock-lane-2-ink)' },
  { bg: 'var(--clock-lane-3-bg)', ink: 'var(--clock-lane-3-ink)' },
  { bg: 'var(--clock-lane-4-bg)', ink: 'var(--clock-lane-4-ink)' },
];

export const DinnerClockView = memo(function DinnerClockView({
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
    const base = availableDishesForPlan(initialPreset.dishes);
    if (!initialDish) return base;
    if (base.some((d) => d.recipeId === initialDish.recipeId)) {
      return base.map((d) =>
        d.recipeId === initialDish.recipeId ? { ...d, mode: availablePrepMode(initialDish.mode) } : d
      );
    }
    return [
      { recipeId: initialDish.recipeId, mode: availablePrepMode(initialDish.mode) },
      ...base.slice(0, 3),
    ];
  });
  const [guests, setGuests] = useState<number>(initialDish?.guests || initialPreset.defaultGuests);
  const [serveTime, setServeTime] = useState<string>('19:00');
  const [preferredDishId, setPreferredDishId] = useState<string>('VD-026');
  const availableDishes = ALL_RECIPES.filter(recipe => !selections.some(s => s.recipeId === recipe.id));
  const addDishId = availableDishes.find(recipe => recipe.id === preferredDishId)?.id ?? availableDishes[0]?.id ?? '';
  const [inspectedPhaseId, setInspectedPhaseId] = useState<string | null>(null);
  const [marketExported, setMarketExported] = useState(false);
  const [kitsAdded, setKitsAdded] = useState(false);
  const [voiceAnnouncements, setVoiceAnnouncements] = useState(false);
  const [runStarted, setRunStarted] = useState(false);
  const [checkedPrep, setCheckedPrep] = useState<string[]>([]);
  const [delayOpen, setDelayOpen] = useState(false);
  const [delayMinutes, setDelayMinutes] = useState<5 | 10 | 15>(5);
  const [serveShift, setServeShift] = useState(0);
  const [delayedDeadline, setDelayedDeadline] = useState<number | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [livePath, setLivePath] = useState('');
  const [savedDinner, setSavedDinner] = useState(() => isActive ? currentRecovery() : null);
  const [checkpoint, setCheckpoint] = useState<{ seconds: number; running: boolean } | null>(null);
  const [recoveryNotice, setRecoveryNotice] = useState('');
  const [catchUpPhases, setCatchUpPhases] = useState<ScheduledPhase[]>([]);
  const recoveryPanel = useRef<HTMLElement>(null);
  const liveSummary = useRef<HTMLDivElement>(null);
  const dishGridRef = useRef<HTMLDivElement>(null);
  const inspectTriggerRef = useRef<HTMLElement | null>(null);
  const { announce } = useStatusAnnouncer();

  const plan = useMemo(
    () => buildOrchestratedDinnerPlan(selections, guests, hub.defaultUnit),
    [selections, guests, hub.defaultUnit]
  );

  const { prepareRemoval: prepareDishRemoval } = useListRemovalFocus({
    itemCount: plan.dishes.length,
    getItemTargets: () =>
      Array.from(dishGridRef.current?.querySelectorAll<HTMLElement>('button.clock-dish-remove') ?? []),
    getFallbackTargets: () => [
      dishGridRef.current?.querySelector<HTMLElement>('button.clock-dish-title-btn') ?? null,
      document.getElementById('add-dish-select'),
    ],
  });

  const totalClockSeconds = (plan.totalLeadMinutes + serveShift) * 60;
  const clock = useMemo(() => {
    const timer = new DinnerClock(totalClockSeconds);
    if (checkpoint) {
      timer.seek(checkpoint.seconds);
      if (checkpoint.running && checkpoint.seconds > 0) timer.toggle();
    }
    return timer;
  }, [totalClockSeconds, checkpoint]);
  const {
    running: clockRunning,
    speed: speedMultiplier,
  } = useDinnerClockControls(clock, isActive);
  const announcedIdsRef = useRef<Set<string>>(new Set());
  const finished = useRef(false);
  const prevMinutesRef = useRef<number | null>(null);
  const wasRunningRef = useRef(false);
  const wakeSyncRef = useRef(false);
  const voiceAnnouncementsRef = useRef(voiceAnnouncements);

  useEffect(() => {
    voiceAnnouncementsRef.current = voiceAnnouncements;
  }, [voiceAnnouncements]);

  function resetClock() {
    if (isActive && (runStarted || savedDinner)) {
      const cleared = keepDinnerRecovery(null);
      setSavedDinner(null);
      setRecoveryNotice(cleared ? '' : 'This browser could not clear the saved clock.');
    }
    setLivePath('');
    setCheckpoint(null);
    announcedIdsRef.current.clear();
    finished.current = false;
    prevMinutesRef.current = null;
    wasRunningRef.current = false;
    wakeSyncRef.current = false;
    setCatchUpPhases([]);
    inspectTriggerRef.current = null;
    setInspectedPhaseId(null);
    setRunStarted(false);
    setCheckedPrep([]);
    setServeShift(0);
    setDelayedDeadline(null);
    setDelayOpen(false);
    setConfirmReset(false);
    clock.reset();
  }

  useEffect(() => {
    if (!isActive || !runStarted || speedMultiplier !== 1 || recoveryPath() !== livePath) return;
    // Save only on a live state transition, not on every countdown tick.
    const seconds = clock.getSnapshot().remainingSeconds;
    const stored = keepDinnerRecovery({
      path: recoveryPath(), savedAt: Date.now(), remainingSeconds: seconds, running: clockRunning,
      guests, serveTime: serveTime || '19:00', serveShift, selections, schedule: scheduleKey(plan.phases),
      checkedPrep, ...(delayedDeadline === null ? {} : { delayedDeadline }),
    });
    setRecoveryNotice(stored ? '' : 'This browser could not save the live clock. Keep this tab open.');
  }, [isActive, runStarted, speedMultiplier, clock, clockRunning, guests, serveTime, serveShift, selections, plan.phases, livePath, checkedPrep, delayedDeadline]);

  useEffect(() => {
    if (!isActive || !savedDinner || runStarted) return;
    const show = () => {
      recoveryPanel.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    };
    const frame = requestAnimationFrame(show);
    window.addEventListener('pageshow', show);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pageshow', show);
    };
  }, [isActive, savedDinner, runStarted]);

  function restoreDinner() {
    const saved = currentRecovery();
    if (!saved) {
      setSavedDinner(null);
      setRecoveryNotice('That saved clock is no longer available. Review your plan before starting.');
      return;
    }
    const restored = buildOrchestratedDinnerPlan(saved.selections, saved.guests, hub.defaultUnit);
    if (scheduleKey(restored.phases) !== saved.schedule || saved.remainingSeconds > (restored.totalLeadMinutes + saved.serveShift) * 60) {
      keepDinnerRecovery(null);
      setSavedDinner(null);
      setRecoveryNotice('The saved schedule has changed. Review your plan before starting.');
      return;
    }
    const seconds = computeRestoredRemainingSeconds(saved, Date.now());
    // No old step alerts or finish chime on restoration.
    announcedIdsRef.current = new Set(restored.phases
      .filter(p => seconds / 60 <= p.startBeforeServe).map(p => p.id));
    prevMinutesRef.current = seconds / 60;
    wasRunningRef.current = saved.running;
    wakeSyncRef.current = false;
    setCatchUpPhases([]);
    finished.current = seconds === 0;
    setSelections(saved.selections);
    setGuests(saved.guests);
    setCheckedPrep(restored.preparedIngredients.filter(item => saved.checkedPrep?.includes(item)));
    setServeTime(saved.serveTime);
    setServeShift(saved.serveShift);
    setDelayedDeadline(saved.delayedDeadline ?? null);
    setLivePath(saved.path);
    setCheckpoint({ seconds, running: saved.running });
    setSavedDinner(null);
    setRecoveryNotice('');
    setRunStarted(true);
  }

  useEffect(() => {
    if (recoveryNotice) {
      announce(`Dinner clock: ${recoveryNotice}`, { dedupeKey: `dinner-recovery:${recoveryNotice}` });
    }
  }, [recoveryNotice, announce]);

  // Resync immediately on browser visibilitychange or pageshow after background/sleep
  useEffect(() => {
    const handleWake = () => {
      if (document.visibilityState === 'hidden') return;
      wakeSyncRef.current = true;
      clock.sync();
    };
    document.addEventListener('visibilitychange', handleWake);
    window.addEventListener('pageshow', handleWake);
    return () => {
      document.removeEventListener('visibilitychange', handleWake);
      window.removeEventListener('pageshow', handleWake);
    };
  }, [clock]);

  // Fire finish and phase-activation alerts imperatively so ticks never trigger root React renders
  useEffect(() => {
    const handleClockUpdate = () => {
      const { remainingSeconds, running, speed } = clock.getSnapshot();
      if (remainingSeconds === 0 && !finished.current) {
        playTimerChime();
        announce(DINNER_SERVE_READY_CUE, { dedupeKey: 'dinner-serving-window' });
        if (voiceAnnouncementsRef.current) {
          speakPronunciation(DINNER_SERVE_READY_CUE, {
            clipId: makePhraseClipId(DINNER_SERVE_READY_CUE),
          });
        }
      }
      finished.current = remainingSeconds === 0;

      const isTickingOrJustFinished = running || (wasRunningRef.current && remainingSeconds === 0);
      const currentMinutesBeforeServe = remainingSeconds / 60;
      const prevMinutes = prevMinutesRef.current;
      prevMinutesRef.current = currentMinutesBeforeServe;
      wasRunningRef.current = running;
      if (!isTickingOrJustFinished) return;

      const newlyCrossed = plan.phases.filter(
        (phase) =>
          currentMinutesBeforeServe <= phase.startBeforeServe &&
          !announcedIdsRef.current.has(phase.id)
      );
      if (newlyCrossed.length === 0) {
        wakeSyncRef.current = false;
        return;
      }

      newlyCrossed.forEach((p) => announcedIdsRef.current.add(p.id));
      const missedFinished = newlyCrossed.filter(
        (phase) => currentMinutesBeforeServe <= phase.endBeforeServe
      );
      const jumpedWhileAway =
        speed === 1 &&
        (missedFinished.length > 0 ||
          wakeSyncRef.current ||
          (prevMinutes !== null && prevMinutes - currentMinutesBeforeServe >= 0.5));
      wakeSyncRef.current = false;

      if (jumpedWhileAway) {
        setCatchUpPhases((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          const additions = newlyCrossed.filter((p) => !seen.has(p.id));
          return additions.length > 0 ? [...prev, ...additions] : prev;
        });
      }

      playTimerChime();
      announce(formatActivePhasesAnnouncement(newlyCrossed));
      if (voiceAnnouncementsRef.current) {
        if (jumpedWhileAway) {
          const summary =
            newlyCrossed.length === 1
              ? `Synced after sleep. ${newlyCrossed[0].recipeTitle}: ${newlyCrossed[0].stepTitle}.`
              : `Synced after sleep. ${newlyCrossed.length} steps started while away: ${newlyCrossed
                  .slice(0, 3)
                  .map((p) => `${p.recipeTitle} ${p.stepTitle}`)
                  .join(', ')}.`;
          speakPronunciation(summary);
        } else {
          const first = newlyCrossed[0];
          speakPronunciation(`Now starting ${first.recipeTitle}: ${first.stepTitle}`);
        }
      }
    };

    handleClockUpdate();
    return clock.subscribe(handleClockUpdate);
  }, [clock, plan.phases, announce]);

  useEffect(() => () => stopSpeech(), []);

  const [serveHour, serveMinute] = useMemo(() => {
    const [h, m] = serveTime.split(':').map(Number);
    const baseMinutes = (Number.isFinite(h) && serveTime ? h : 19) * 60 + (Number.isFinite(m) ? m : 0) + serveShift;
    return [Math.floor(baseMinutes / 60), baseMinutes % 60];
  }, [serveTime, serveShift]);

  const showLiveSummary = runStarted && speedMultiplier === 1;
  const serveLabel = formatShiftedServeTime(serveTime, serveShift);

  useEffect(() => {
    if (!showLiveSummary || !isActive) return;
    const frame = requestAnimationFrame(() => {
      liveSummary.current?.focus({ preventScroll: true });
      liveSummary.current?.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [showLiveSummary, isActive]);

  function toggleRun() {
    if (clock.getSnapshot().remainingSeconds > 0 && totalClockSeconds > 0) {
      if (!runStarted) {
        if (savedDinner && !keepDinnerRecovery(null)) {
          setRecoveryNotice('This browser could not clear the saved clock.');
        }
        setLivePath(recoveryPath());
        setSavedDinner(null);
        setRunStarted(true);
      }
      if (delayedDeadline !== null) {
        const seconds = Math.max(0, Math.ceil((delayedDeadline - Date.now()) / 1000));
        setDelayedDeadline(null);
        clock.seek(seconds);
        if (seconds === 0) return;
      }
      clock.toggle();
    }
  }

  function applyDelay() {
    if (!runStarted || clock.getSnapshot().remainingSeconds <= 0 || !delayOpen) return;
    if (clock.getSnapshot().running) clock.toggle();
    const now = Date.now();
    const deadline = (delayedDeadline ?? now + clock.getSnapshot().remainingSeconds * 1000) + delayMinutes * 60000;
    const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
    setCheckpoint({ seconds, running: false });
    setDelayedDeadline(seconds > 0 ? deadline : null);
    setServeShift((shift) => shift + delayMinutes);
    setDelayOpen(false);
  }

  function handleScrub(elapsed: number) {
    announcedIdsRef.current.clear();
    prevMinutesRef.current = (totalClockSeconds - elapsed) / 60;
    wakeSyncRef.current = false;
    setCatchUpPhases([]);
    clock.seek(totalClockSeconds - elapsed);
  }

  const prepFieldsetKey = useMemo(
    () => JSON.stringify([selections, guests, plan.preparedIngredients]),
    [selections, guests, plan.preparedIngredients]
  );

  const bundleProducts = useMemo(
    () =>
      plan.recommendedKitProductIds
        .map((id) => PRODUCT_BY_ID[id])
        .filter(Boolean),
    [plan.recommendedKitProductIds]
  );
  const bundleTotalUsd = bundleProducts.reduce((sum, p) => sum + p.priceUsd, 0);

  const loadPreset = (presetId: string) => {
    if (runStarted) return;
    const found = DINNER_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    resetClock();
    setSelections(availableDishesForPlan(found.dishes));
    setGuests(found.defaultGuests);
  };

  const toggleDishMode = (recipeId: string) => {
    if (runStarted) return;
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

  const removeDish = (recipeId: string, index: number, scope?: HTMLElement | null) => {
    if (runStarted) return;
    if (selections.length <= 1) return;
    prepareDishRemoval(index, scope);
    resetClock();
    setSelections((prev) => prev.filter((s) => s.recipeId !== recipeId));
  };

  const addDish = () => {
    if (runStarted) return;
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
    announce('Kits saved to preview bag.');
    setTimeout(() => setKitsAdded(false), 2200);
  };

  const dinnerGroceryLines = (): GroceryListLine[] => plan.consolidatedIngredients.map((ingredient) => ({
    name: ingredient.name,
    quantity: ingredient.countAmount ?? null,
    unit: ingredient.countUnit ?? '',
    displayAmount: ingredient.amountSummary,
    marketSection: ingredient.marketSection,
    sourceLabel: `${ingredient.sourceDishes.join(' + ')} (${guests} guests)`,
    weightGrams: ingredient.weightGrams,
    volumeMl: ingredient.volumeMl,
    countAmount: ingredient.countAmount,
    countUnit: ingredient.countUnit,
    // A retail size cannot safely treat grams plus liquid or count as one pack.
    quantityNeedsReview: [ingredient.weightGrams, ingredient.volumeMl, ingredient.countAmount]
      .filter((amount) => typeof amount === 'number' && amount > 0).length !== 1,
  }));

  const handleExportMergedMarket = () => {
    const ingredients = plan.consolidatedIngredients;
    const items = dinnerGroceryLines()
      .filter((_, index) => ingredients[index].retailPack.pantryStatus !== 'tap_water')
      .map(toFreshListItem);
    onAddItemsToMarket(items);
    setMarketExported(true);
    announce('Saved to fresh list.');
    setTimeout(() => setMarketExported(false), 2200);
  };

  const handleOpenGrocerModal = () => {
    onOrderGroceries({
      mode: 'shopping_list',
      title: `Va Dunu Dinner Table (${selections.length} dishes · ${guests} guests)`,
      servings: guests,
      cookTimeMinutes: plan.totalLeadMinutes,
      defaultKitProductId: plan.recommendedKitProductIds[0],
      items: dinnerGroceryLines(),
    });
  };

  const buyableManifestItems = useMemo(
    () => plan.consolidatedIngredients.filter((ing) => ing.retailPack.pantryStatus !== 'tap_water'),
    [plan.consolidatedIngredients]
  );

  return (
    <MainLandmark
      active={isActive}
      className="page-top-offset clock-page"
    >
      {savedDinner && !runStarted && (
        <section ref={recoveryPanel} tabIndex={-1} className="container" aria-label="Saved dinner clock">
          <h2>Continue your dinner</h2>
          <p>Restore the last live clock from this tab, or start a new plan.</p>
          <button className="btn-primary" type="button" onClick={restoreDinner}>Restore live dinner</button>
          <button className="btn-secondary" type="button" onClick={resetClock}>Start a new plan</button>
        </section>
      )}
      {recoveryNotice && <p className="container">{recoveryNotice}</p>}
      {showLiveSummary && (
        <DinnerLiveSummary
          clock={clock}
          isActive={isActive}
          phases={plan.phases}
          serveTime={serveTime}
          serveShift={serveShift}
          serveLabel={serveLabel}
          delayOpen={delayOpen}
          delayMinutes={delayMinutes}
          liveSummaryRef={liveSummary}
          onDelayMinutesChange={setDelayMinutes}
          onOpenDelay={() => setDelayOpen(true)}
          onCancelDelay={() => setDelayOpen(false)}
          onConfirmDelay={applyDelay}
          onToggleRun={toggleRun}
          onInspect={(phase) => {
            const active = document.activeElement;
            inspectTriggerRef.current =
              active instanceof HTMLElement && active !== document.body ? active : null;
            setInspectedPhaseId(phase.id);
            requestAnimationFrame(() => document.getElementById('dinner-clock-inspector')?.scrollIntoView({ block: 'center' }));
          }}
        />
      )}
      {/* Volta Forest Editorial Masthead */}
      <section className="clock-hero-band">
        <svg
          className="clock-asanka-grooves"
          viewBox="0 0 420 260"
          fill="none"
          aria-hidden="true"
        >
          <path d="M 110 260 C 175 180, 260 118, 420 72" stroke="currentColor" strokeOpacity="0.09" strokeWidth="1.25" />
          <path d="M 145 260 C 208 190, 286 136, 420 98" stroke="currentColor" strokeOpacity="0.09" strokeWidth="1.25" />
          <path d="M 180 260 C 242 202, 314 156, 420 124" stroke="currentColor" strokeOpacity="0.09" strokeWidth="1.25" />
          <path d="M 218 260 C 276 212, 342 174, 420 150" stroke="currentColor" strokeOpacity="0.09" strokeWidth="1.25" />
          <path d="M 258 260 C 310 222, 368 192, 420 176" stroke="currentColor" strokeOpacity="0.09" strokeWidth="1.25" />
        </svg>

        <div className="container clock-hero-inner">
          <div className="clock-hero-copy">
            <p className="clock-hero-kicker">Kitchen orchestrator</p>
            <h1 className="clock-hero-title">Synchronized dinner clock</h1>
            <p className="clock-hero-lead">
              Cook up to four Ghanaian dishes together so Jollof, charred skewers, crisp plantain,
              and chilled sobolo land on one master timeline.{mealKitPreview && ' Switch a kit-ready dish to Box Kit to see how prep changes.'}
            </p>
            <p className="clock-mobile-lead">Choose a menu and a serve time. The Clock works backward so up to four dishes finish together.</p>
          </div>

          <div className="clock-blueprint-strip" role="group" aria-label="Curated multi-dish dinner tables">
            {DINNER_PRESETS.map((preset) => {
              const isMatch =
                preset.dishes.length === selections.length &&
                preset.dishes.every((d, i) => selections[i]?.recipeId === d.recipeId);
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={isMatch}
                  className={`clock-blueprint-pill ${isMatch ? 'is-active' : ''}`}
                  disabled={runStarted}
                  onClick={() => loadPreset(preset.id)}
                >
                  {preset.name}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <div className="container clock-workbench">
        {/* Breathable Dish Lineup Section (no outer cage) */}
        <section className="clock-lineup-section" aria-label="Table lineup and service settings">
          <div className="clock-lineup-head">
            <div>
              <h2 className="clock-section-title">
                Table lineup ({selections.length} of 4 dishes)
              </h2>
              <p className="clock-section-sub">
                Start cooking at{' '}
                <strong className="tabular">
                  {formatClockFromOffset(serveHour, serveMinute, -plan.totalLeadMinutes)}
                </strong>{' '}
                so everything lands hot at{' '}
                <strong className="tabular">
                  {serveLabel}
                </strong>
                .
              </p>
            </div>

            <div className="clock-service-controls">
              <div className="clock-control-group">
                <span className="clock-control-label">Guests</span>
                <QuantityStepper
                  className="clock-stepper"
                  buttonClassName="clock-stepper-btn"
                  valueClassName="clock-stepper-val tabular"
                  ariaLabel="Adjust guest count"
                  value={guests}
                  min={2}
                  max={30}
                  step={2}
                  disabled={runStarted}
                  onChange={(nextGuests) => {
                    setCheckedPrep([]);
                    setGuests(nextGuests);
                  }}
                  decrementLabel="Fewer guests"
                  incrementLabel="More guests"
                  decrementIcon={<Minus size={designFoundations.icon.size.sm} />}
                  incrementIcon={<Plus size={designFoundations.icon.size.sm} />}
                  formatAnnouncement={(nextValue) => `${nextValue} guests`}
                />
              </div>

              <label className="clock-control-group">
                <span className="clock-control-label">Serve hot at</span>
                <input
                  type="time"
                  className="clock-time-input tabular"
                  value={serveTime}
                  disabled={runStarted}
                  onChange={(e) => setServeTime(e.target.value)}
                />
              </label>
            </div>
          </div>

          <div className="clock-dish-grid" ref={dishGridRef}>
            {plan.dishes.map((entry, idx) => {
              const lane = LANE_TOKENS[idx % LANE_TOKENS.length];
              const finishOffset =
                entry.recipe.part === 'The Bar' || entry.recipe.part === 'Foundations' ? 12 : 0;
              const startClock = formatClockFromOffset(
                serveHour,
                serveMinute,
                -(entry.effectiveMinutes + finishOffset)
              );

              return (
                <article key={entry.recipe.id} className="clock-dish-card">
                  <div className="clock-dish-top">
                    <div className="clock-dish-thumb">
                      <DishImage
                        src={entry.recipe.featuredImage || './images/hero-ghana-table.jpg'}
                        alt={entry.recipe.title}
                        variant="thumb"
                        width={54}
                        height={54}
                        loading="lazy"
                      />
                    </div>

                    <button
                      type="button"
                      className="clock-dish-title-btn"
                      onClick={() => onSelectRecipe(entry.recipe.id, guests, entry.mode)}
                    >
                      <span className="clock-dish-name-row">
                        <span
                          className="clock-lane-dot"
                          style={{ backgroundColor: lane.bg }}
                          aria-hidden="true"
                        />
                        <span className="clock-dish-name">{entry.recipe.title}</span>
                      </span>
                      <span className="clock-dish-meta tabular">
                        {formatMinutesReadable(entry.effectiveMinutes)} · Start {startClock}
                      </span>
                    </button>

                    {selections.length > 1 && (
                      <button
                        type="button"
                        className="clock-dish-remove"
                        disabled={runStarted}
                        onClick={(event) =>
                          removeDish(
                            entry.recipe.id,
                            idx,
                            event.currentTarget.closest<HTMLElement>('.clock-dish-card') ?? event.currentTarget
                          )
                        }
                        aria-label={`Remove ${entry.recipe.title}`}
                      >
                        <X size={designFoundations.icon.size.md} />
                      </button>
                    )}
                  </div>

                  <div className="clock-dish-footer">
                    {mealKitPreview && entry.recipe.kitMode ? (
                      <div className="clock-mode-toggle" role="group" aria-label={`Preparation mode for ${entry.recipe.title}`}>
                        <button
                          type="button"
                          className={`clock-mode-btn ${entry.mode === 'kit' ? 'is-active' : ''}`}
                          disabled={runStarted}
                          aria-pressed={entry.mode === 'kit'}
                          onClick={() => entry.mode !== 'kit' && toggleDishMode(entry.recipe.id)}
                        >
                          Box kit<SrOnlyContext context={entry.recipe.title} separator=" for " />
                        </button>
                        <button
                          type="button"
                          className={`clock-mode-btn ${entry.mode === 'scratch' ? 'is-active' : ''}`}
                          disabled={runStarted}
                          aria-pressed={entry.mode === 'scratch'}
                          onClick={() => entry.mode !== 'scratch' && toggleDishMode(entry.recipe.id)}
                        >
                          Scratch<SrOnlyContext context={entry.recipe.title} separator=" for " />
                        </button>
                      </div>
                    ) : (
                      <span className="clock-track-tag">Fresh prep track</span>
                    )}

                    {entry.recipe.liveFire && (
                      <span className="clock-fire-tag">
                        <Flame size={designFoundations.icon.size.sm} /> Live fire
                      </span>
                    )}
                  </div>
                </article>
              );
            })}

            {selections.length < 4 && (
              <div className="clock-dish-card clock-dish-add-card">
                <label htmlFor="add-dish-select" className="clock-control-label">
                  Add another dish ({selections.length}/4)
                </label>
                <div className="clock-add-row">
                  <select
                    id="add-dish-select"
                    className="select-control"
                    style={{ flex: 1 }}
                    value={addDishId}
                    disabled={runStarted}
                    onChange={(e) => setPreferredDishId(e.target.value)}
                  >
                    {availableDishes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title} {r.kitMode ? '(Kit)' : ''}
                      </option>
                    ))}
                  </select>
                  <button type="button" className="btn-secondary" onClick={addDish} disabled={runStarted || !addDishId}>
                    <Plus size={designFoundations.icon.size.md} /> Add
                  </button>
                </div>
              </div>
            )}
          </div>

          {plan.collisions.length > 0 && (
            <div className="clock-callout clock-callout-warn" role="status">
              {plan.collisions.map((warning) => (
                <div key={warning} className="clock-callout-row">
                  <AlertTriangle size={designFoundations.icon.size.md} className="text-accent" style={{ marginTop: '0.15rem' }} />
                  <span>{warning}</span>
                </div>
              ))}
            </div>
          )}

          {plan.preparedIngredients.length > 0 && (
            <fieldset
              key={prepFieldsetKey}
              className="clock-callout clock-callout-prep"
              aria-describedby="dinner-prep-explanation"
            >
              <legend>Before starting the clock</legend>
              <p id="dinner-prep-explanation">Have these ready. Their prep time is not included in the countdown.</p>
              <ul className="clock-prep-list">
                {plan.preparedIngredients.map((ingredient) => (
                  <li key={ingredient}>
                    <label>
                      <input type="checkbox" checked={checkedPrep.includes(ingredient)}
                      onChange={event => {
                        const checked = event.currentTarget.checked;
                        setCheckedPrep(current => checked
                          ? [...current.filter(item => item !== ingredient), ingredient]
                          : current.filter(item => item !== ingredient));
                      }} />
                      <span>{ingredient}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          )}
        </section>

        {/* Live Synchronized Master Clock Console (Deep Volta Forest Command Deck) */}
        <DinnerLiveClockDeck
          clock={clock}
          isActive={isActive}
          plan={plan}
          totalClockSeconds={totalClockSeconds}
          serveHour={serveHour}
          serveMinute={serveMinute}
          serveLabel={serveLabel}
          runStarted={runStarted}
          showLiveSummary={showLiveSummary}
          confirmReset={confirmReset}
          voiceAnnouncements={voiceAnnouncements}
          inspectedPhaseId={inspectedPhaseId}
          inspectTriggerRef={inspectTriggerRef}
          catchUpPhases={catchUpPhases}
          onToggleRun={toggleRun}
          onRequestReset={() => (runStarted ? setConfirmReset(true) : resetClock())}
          onConfirmReset={resetClock}
          onCancelReset={() => setConfirmReset(false)}
          onToggleVoice={() => setVoiceAnnouncements((v) => !v)}
          onSelectSpeed={(spd) => clock.setSpeed(spd)}
          onDismissCatchUp={() => setCatchUpPhases([])}
          onInspectPhase={setInspectedPhaseId}
          onScrub={handleScrub}
          onStartTimer={onStartTimer}
        />

        {/* Bottom Split: Warm Paper Box Kits Panel + Store-Ready Combined Grocery Manifest */}
        <div className={mealKitPreview ? "clock-bottom-split" : undefined}>
          {mealKitPreview && <section className="clock-paper-panel">
            <h2 className="clock-section-title">Box kits powering this table</h2>
            <p className="clock-section-sub">
              Kit concepts for this menu. Ordering is not open.
            </p>

            {bundleProducts.length === 0 ? (
              <p className="prose-muted" style={{ marginTop: '1rem', marginBottom: 0 }}>
                All dishes are currently set to From Scratch mode. Switch any kit-ready dish above
                to Box Kit to compress prep time automatically.
              </p>
            ) : (
              <>
                <ul className="ingredient-list" style={{ marginTop: '1rem' }}>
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
                            <Package size={designFoundations.icon.size.md} className="text-accent" />
                            {product.name}
                          </button>
                        ) : (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600 }}>
                            <Package size={designFoundations.icon.size.md} className="text-accent" />
                            {product.name}
                          </span>
                        )}
                        <span className="product-price tabular">{formatHubPrice(product.priceUsd, hub)}</span>
                      </div>
                      <span className="meta-line measure-inline-subtle">{product.servingsOrSize}</span>
                    </li>
                  ))}
                </ul>

                <div className="clock-bundle-footer">
                  <div className="tabular" style={{ fontWeight: 700, fontSize: '1.1rem' }}>
                    Example total: {formatHubPrice(bundleTotalUsd, hub)}
                  </div>
                  <button type="button" className="btn-primary" onClick={handleOrderBundleKits}>
                    {kitsAdded ? <Check size={designFoundations.icon.size.md} /> : <ShoppingBag size={designFoundations.icon.size.md} />}
                    {kitsAdded ? 'Kits saved to preview bag' : `Save ${bundleProducts.length} kits to preview bag`}
                  </button>
                </div>
              </>
            )}
          </section>}

          <section className="clock-paper-panel">
            <div className="clock-grocery-head">
              <div>
                <h2 className="clock-section-title">
                  Store-ready grocery list ({guests} guests)
                </h2>
                <p className="clock-section-sub">
                  Combined across {selections.length} dishes and converted to real store pack sizes
                  {plan.mergedLinesCount > 0
                    ? ` · ${plan.mergedLinesCount} shared ${plan.mergedLinesCount === 1 ? 'item' : 'items'} totaled`
                    : ''}.
                </p>
              </div>
              <div className="clock-grocery-actions">
                <button
                  type="button"
                  className="btn-primary"
                  style={{ fontSize: 'var(--text-sm)' }}
                  onClick={handleOpenGrocerModal}
                >
                  <Truck size={designFoundations.icon.size.md} />
                  Build grocery list
                </button>
                <button type="button" className="btn-secondary" onClick={handleExportMergedMarket}>
                  {marketExported ? <Check size={designFoundations.icon.size.md} /> : <Clock size={designFoundations.icon.size.md} />}
                  {marketExported ? 'Saved to list' : 'Save to fresh list'}
                </button>
              </div>
            </div>

            <ScrollableRegion
              label="Combined grocery manifest"
              className="clock-manifest-scroll"
            >
              <ul className="clock-manifest-list">
                {buyableManifestItems.map((ing) => (
                  <li key={`${ing.marketSection}-${ing.name}`} className="clock-manifest-row">
                    <div className="clock-manifest-main">
                      <div className="clock-manifest-title-col">
                        <span className="clock-manifest-name">
                          {ing.retailPack.retailName}
                        </span>
                        <span className="clock-manifest-sub">
                          Recipe needs <span className="measure-inline-subtle">{ing.amountSummary}</span> · {ing.sourceDishes.join(', ')}
                          {ing.retailPack.pantryStatus === 'pantry_staple' ? ' · Pantry staple' : ''}
                        </span>
                      </div>
                      <span className="clock-manifest-pack tabular">
                        {ing.retailPack.retailSummary}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </ScrollableRegion>
          </section>
        </div>
      </div>
    </MainLandmark>
  );
});

interface DinnerLiveSummaryProps {
  clock: DinnerClock;
  isActive: boolean;
  phases: ScheduledPhase[];
  serveTime: string;
  serveShift: number;
  serveLabel: string;
  delayOpen: boolean;
  delayMinutes: 5 | 10 | 15;
  liveSummaryRef: RefObject<HTMLDivElement | null>;
  onDelayMinutesChange: (mins: 5 | 10 | 15) => void;
  onOpenDelay: () => void;
  onCancelDelay: () => void;
  onConfirmDelay: () => void;
  onToggleRun: () => void;
  onInspect: (phase: ScheduledPhase) => void;
}

function DinnerLiveSummary({
  clock,
  isActive,
  phases,
  serveTime,
  serveShift,
  serveLabel,
  delayOpen,
  delayMinutes,
  liveSummaryRef,
  onDelayMinutesChange,
  onOpenDelay,
  onCancelDelay,
  onConfirmDelay,
  onToggleRun,
  onInspect,
}: DinnerLiveSummaryProps) {
  const { remainingSeconds, running: clockRunning } = useDinnerClockSnapshot(clock, isActive);
  const flow = useMemo(() => dinnerRunOfShow(phases, remainingSeconds), [phases, remainingSeconds]);

  return (
    <div className="container" tabIndex={-1} ref={liveSummaryRef} style={{ scrollMarginTop: '6rem', paddingBlock: '1rem' }}>
      <DinnerNowNextServe
        now={flow.now}
        next={flow.next}
        status={remainingSeconds === 0 ? 'finished' : clockRunning ? 'running' : 'paused'}
        remainingSeconds={remainingSeconds}
        serveLabel={serveLabel}
        proposedServeLabel={delayOpen && remainingSeconds > 0 ? formatShiftedServeTime(serveTime, serveShift + delayMinutes) : null}
        delayMinutes={delayMinutes}
        onDelayMinutesChange={onDelayMinutesChange}
        onOpenDelay={onOpenDelay}
        onCancelDelay={onCancelDelay}
        onConfirmDelay={onConfirmDelay}
        announceCompletion={false}
        onInspect={onInspect}
      />
      {remainingSeconds > 0 && (
        <button type="button" className="btn-primary" style={{ minHeight: 44, marginBlockStart: '0.75rem' }} onClick={onToggleRun}>
          {clockRunning ? <Pause size={designFoundations.icon.size.md} /> : <Play size={designFoundations.icon.size.md} />}
          {clockRunning ? 'Pause clock' : 'Resume clock'}
        </button>
      )}
    </div>
  );
}

interface DinnerLiveClockDeckProps {
  clock: DinnerClock;
  isActive: boolean;
  plan: OrchestratedDinnerPlan;
  totalClockSeconds: number;
  serveHour: number;
  serveMinute: number;
  serveLabel: string;
  runStarted: boolean;
  showLiveSummary: boolean;
  confirmReset: boolean;
  voiceAnnouncements: boolean;
  inspectedPhaseId: string | null;
  inspectTriggerRef: RefObject<HTMLElement | null>;
  catchUpPhases: ScheduledPhase[];
  onToggleRun: () => void;
  onRequestReset: () => void;
  onConfirmReset: () => void;
  onCancelReset: () => void;
  onToggleVoice: () => void;
  onSelectSpeed: (speed: 1 | 30 | 120) => void;
  onDismissCatchUp: () => void;
  onInspectPhase: (phaseId: string | null) => void;
  onScrub: (elapsed: number) => void;
  onStartTimer: (label: string, recipeTitle: string, minutes: number) => void;
}

function DinnerLiveClockDeck({
  clock,
  isActive,
  plan,
  totalClockSeconds,
  serveHour,
  serveMinute,
  serveLabel,
  runStarted,
  showLiveSummary,
  confirmReset,
  voiceAnnouncements,
  inspectedPhaseId,
  inspectTriggerRef,
  catchUpPhases,
  onToggleRun,
  onRequestReset,
  onConfirmReset,
  onCancelReset,
  onToggleVoice,
  onSelectSpeed,
  onDismissCatchUp,
  onInspectPhase,
  onScrub,
  onStartTimer,
}: DinnerLiveClockDeckProps) {
  const {
    remainingSeconds,
    running: clockRunning,
    speed: speedMultiplier,
  } = useDinnerClockSnapshot(clock, isActive);

  const resetConfirmId = useId();
  const resetButtonRef = useRef<HTMLButtonElement>(null);
  const playPauseButtonRef = useRef<HTMLButtonElement>(null);
  const scrubSliderRef = useRef<HTMLInputElement>(null);
  const activeStageHeadingRef = useRef<HTMLHeadingElement>(null);
  const pendingResetFocusRef = useRef(false);
  const pendingInspectExitFocusRef = useRef(false);

  const currentMinutesBeforeServe = remainingSeconds / 60;

  const activePhases = useMemo(
    () =>
      plan.phases.filter(
        (p) =>
          currentMinutesBeforeServe <= p.startBeforeServe + 0.01 &&
          currentMinutesBeforeServe > p.endBeforeServe
      ),
    [plan.phases, currentMinutesBeforeServe]
  );

  const inspectedPhase: ScheduledPhase | undefined = useMemo(() => {
    if (!inspectedPhaseId) return undefined;
    return plan.phases.find((p) => p.id === inspectedPhaseId);
  }, [inspectedPhaseId, plan.phases]);

  useLayoutEffect(() => {
    if (confirmReset || !pendingResetFocusRef.current) return;
    pendingResetFocusRef.current = false;
    if (canFocus(resetButtonRef.current)) {
      resetButtonRef.current.focus({ preventScroll: true });
    }
  }, [confirmReset]);

  useLayoutEffect(() => {
    if (inspectedPhase || !pendingInspectExitFocusRef.current) return;
    pendingInspectExitFocusRef.current = false;
    const savedTrigger = inspectTriggerRef.current;
    inspectTriggerRef.current = null;
    const target = [
      savedTrigger,
      scrubSliderRef.current,
      activeStageHeadingRef.current,
      playPauseButtonRef.current,
    ].find(canFocus);
    target?.focus({ preventScroll: true });
  }, [inspectedPhase, inspectTriggerRef]);

  function handleConfirmReset() {
    pendingResetFocusRef.current = true;
    onConfirmReset();
  }

  function handleCancelReset() {
    pendingResetFocusRef.current = true;
    onCancelReset();
  }

  function handleInspectFromTrigger(phaseId: string, trigger: HTMLElement) {
    inspectTriggerRef.current = trigger;
    onInspectPhase(phaseId);
  }

  function handleExitInspection() {
    pendingInspectExitFocusRef.current = true;
    onInspectPhase(null);
  }

  const phaseWindowNote = (state: ReturnType<typeof dinnerPhaseWindow>) => !runStarted ? 'Planned step, clock not started.'
    : state === 'elapsed' ? 'Planned window passed. Check the dish.'
    : state === 'scheduled' ? 'Scheduled at this point in the plan.'
    : state === 'upcoming' ? 'Upcoming planned step.' : 'Planned timing unavailable.';

  const elapsedPct =
    totalClockSeconds > 0
      ? Math.min(100, Math.max(0, ((totalClockSeconds - remainingSeconds) / totalClockSeconds) * 100))
      : 0;

  return (
    <section className="live-clock-deck" aria-label="Live synchronized multi-dish kitchen clock">
      <div className="live-clock-top">
        <div className="live-clock-headline">
          <div className="live-clock-caption tabular">
            Start cooking at{' '}
            <strong>{formatClockFromOffset(serveHour, serveMinute, -plan.totalLeadMinutes)}</strong>{' '}
            · Serve hot at{' '}
            <strong>{serveLabel}</strong>
          </div>
          <div className="live-clock-readout tabular">
            {remainingSeconds === 0 ? 'SERVING WINDOW' : `T-${formatTimerSeconds(remainingSeconds)}`}
          </div>
          {plan.minutesSavedByKits > 0 && (
            <div className="live-clock-savings">
              This plan estimates {formatMinutesReadable(plan.minutesSavedByKits)} less lead time than the same menu from scratch
            </div>
          )}
        </div>

        <div className="live-clock-actions">
          {!showLiveSummary && (
            <button
              ref={playPauseButtonRef}
              type="button"
              className="btn-primary"
              onClick={onToggleRun}
              disabled={remainingSeconds === 0}
            >
              {clockRunning ? <Pause size={designFoundations.icon.size.md} /> : <Play size={designFoundations.icon.size.md} />}
              {clockRunning ? 'Pause clock' : runStarted ? 'Resume clock' : speedMultiplier === 1
                ? 'Start live dinner clock' : 'Start rehearsal'}
            </button>
          )}

          <button
            ref={resetButtonRef}
            type="button"
            className="btn-secondary clock-deck-secondary-btn"
            aria-expanded={confirmReset}
            aria-controls={confirmReset ? resetConfirmId : undefined}
            onClick={onRequestReset}
          >
            <RotateCcw size={designFoundations.icon.size.md} /> Reset
          </button>
          {confirmReset && (
            <div id={resetConfirmId} role="group" aria-label="Confirm reset" style={{ display: 'grid', gap: '0.5rem' }}>
              <p>Reset the schedule and return to planning? Individual timers you started stay in the Kitchen Dock.</p>
              <button type="button" className="btn-secondary" onClick={handleConfirmReset}>Reset dinner plan</button>
              <button type="button" className="btn-secondary" onClick={handleCancelReset}>Keep dinner plan</button>
            </div>
          )}

          <button
            type="button"
            className={`btn-secondary clock-deck-secondary-btn ${voiceAnnouncements ? 'is-on' : ''}`}
            aria-pressed={voiceAnnouncements}
            onClick={onToggleVoice}
          >
            <Volume2 size={designFoundations.icon.size.md} />
            {voiceAnnouncements ? 'Voice cues on' : 'Voice cues'}
          </button>

          <ToggleGroup<1 | 30 | 120>
            className="clock-speed-group"
            optionClassName="clock-speed-btn"
            activeClassName="is-active"
            ariaLabel="Clock rehearsal speed"
            value={speedMultiplier}
            onChange={onSelectSpeed}
            options={([1, 30, 120] as const).map((spd) => ({
              value: spd,
              label: spd === 1 ? 'Live 1×' : `${spd}×`,
              disabled: runStarted,
              title: spd === 1 ? 'Real-time kitchen clock' : `Fast-forward rehearsal (${spd}x)`,
            }))}
          />
        </div>
      </div>

      {catchUpPhases.length > 0 && (
        <div className="clock-wake-sync-strip" role="status" aria-live="polite">
          <div className="clock-wake-sync-copy">
            <span className="clock-wake-sync-dot" aria-hidden="true" />
            <div className="clock-wake-sync-text">
              <strong>
                Synced after sleep · {catchUpPhases.length}{' '}
                {catchUpPhases.length === 1 ? 'step' : 'steps'} started while away
              </strong>
              <span className="clock-wake-sync-list">
                {catchUpPhases.map((phase) => `${phase.recipeTitle}: ${phase.stepTitle}`).join(' · ')}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="clock-wake-sync-dismiss"
            aria-label="Dismiss sync notice"
            onClick={onDismissCatchUp}
          >
            <X size={designFoundations.icon.size.md} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Spacious Synchronized Horizontal Multi-Track Gantt Timeline */}
      <div className={runStarted ? "gantt-shell" : "gantt-shell is-planning"}>
        <div className="gantt-axis tabular">
          <span>{formatClockFromOffset(serveHour, serveMinute, -plan.totalLeadMinutes)} · Start</span>
          <span>
            {formatClockFromOffset(serveHour, serveMinute, -Math.round(plan.totalLeadMinutes * 0.5))}
          </span>
          <span className="gantt-axis-serve">
            {serveLabel} · Target
          </span>
        </div>

        <div className="gantt-tracks">
          {plan.dishes.map((entry, laneIdx) => {
            const lanePhases = plan.phases.filter((p) => p.recipeId === entry.recipe.id);
            const lane = LANE_TOKENS[laneIdx % LANE_TOKENS.length];
            const shortestPhaseMinutes = lanePhases.reduce(
              (min, phase) => (phase.durationMinutes > 0 ? Math.min(min, phase.durationMinutes) : min),
              Number.POSITIVE_INFINITY
            );
            const minTrackWidthPx =
              Number.isFinite(shortestPhaseMinutes) && plan.totalLeadMinutes > 0
                ? Math.ceil((MIN_PHASE_BAR_WIDTH_PX * plan.totalLeadMinutes) / shortestPhaseMinutes)
                : 0;
            return (
              <div key={entry.recipe.id} className="gantt-row">
                <div className="gantt-row-label">
                  <span className="gantt-row-title">
                    <span className="clock-lane-dot" style={{ backgroundColor: lane.bg }} aria-hidden="true" />
                    {entry.recipe.title}
                  </span>
                  <span className="tabular gantt-row-meta">
                    {entry.mode === 'kit' ? 'Box kit' : 'Scratch'} · {entry.effectiveMinutes} min
                  </span>
                </div>

                <GanttBarLane dishTitle={entry.recipe.title} minTrackWidthPx={minTrackWidthPx}>
                  <div className="gantt-lane-playhead" style={{ left: `${elapsedPct}%` }} />
                  {lanePhases.map((phase, pIdx) => {
                    const leftPct =
                      ((plan.totalLeadMinutes - phase.startBeforeServe) / plan.totalLeadMinutes) * 100;
                    const widthPct = (phase.durationMinutes / plan.totalLeadMinutes) * 100;
                    const windowState = dinnerPhaseWindow(phase, remainingSeconds);
                    const isActive = windowState === 'scheduled';
                    const isUpcoming = windowState === 'upcoming' &&
                      currentMinutesBeforeServe - phase.startBeforeServe <= 5;
                    const isElapsed = runStarted && windowState === 'elapsed';
                    const isSelected = inspectedPhase?.id === phase.id;
                    const isNarrow = widthPct < 14;
                    const isNarrowMobile = widthPct < 24;
                    const stepNumber = pIdx + 1;

                    return (
                      <button
                        key={`${plan.totalLeadMinutes}-${phase.id}`}
                        type="button"
                        className={`gantt-phase-bar ${isNarrow ? 'is-narrow' : ''} ${isNarrowMobile ? 'is-narrow-mobile' : ''} ${isActive ? 'is-active' : ''} ${isUpcoming ? 'is-upcoming' : ''} ${isSelected ? 'is-selected' : ''} ${isElapsed ? 'is-elapsed' : ''}`}
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          backgroundColor: isElapsed ? undefined : lane.bg,
                          color: isElapsed ? undefined : lane.ink,
                          animationDelay: isUpcoming ? '0ms' : `${laneIdx * 55 + pIdx * 35}ms`,
                        }}
                        onClick={(event) => handleInspectFromTrigger(phase.id, event.currentTarget)}
                        aria-pressed={isSelected}
                        aria-label={`Step ${stepNumber}, ${phase.recipeTitle}: ${phase.stepTitle} (${phase.durationMinutes} min)`}
                        aria-description={phaseWindowNote(windowState)}
                        title={`${phaseWindowNote(windowState)} ${formatClockFromOffset(serveHour, serveMinute, -phase.startBeforeServe)} to ${formatClockFromOffset(serveHour, serveMinute, -phase.endBeforeServe)} · ${phase.recipeTitle}: ${phase.stepTitle} (${phase.durationMinutes} min)`}
                      >
                        {isNarrowMobile && (
                          <span className="gantt-bar-badge" aria-hidden="true">
                            {stepNumber}
                          </span>
                        )}
                        <span className="gantt-bar-text">{phase.stepTitle}</span>
                      </button>
                    );
                  })}
                </GanttBarLane>
                {!runStarted && (
                  <details className="gantt-mobile-schedule">
                    <summary aria-label={`Step times for ${entry.recipe.title}`}>Step times <span>({lanePhases.length})</span></summary>
                    <ol>
                      {lanePhases.map((phase) => (
                        <li key={phase.id}>
                          <strong>{phase.stepTitle}</strong>
                          <span className="tabular">
                            {formatClockFromOffset(serveHour, serveMinute, -phase.startBeforeServe)} to{' '}
                            {formatClockFromOffset(serveHour, serveMinute, -phase.endBeforeServe)} ·{' '}
                            {phase.durationMinutes} min
                          </span>
                        </li>
                      ))}
                    </ol>
                  </details>
                )}
              </div>
            );
          })}
        </div>

        {/* Interactive Scrub Bar */}
        <div className="gantt-scrub-row">
          <span className="gantt-scrub-label">Scrub timeline</span>
          <input
            ref={scrubSliderRef}
            type="range"
            aria-label="Scrub synchronized dinner timeline"
            aria-valuetext={formatTimelineScrubValueText(remainingSeconds, serveHour, serveMinute)}
            min={0}
            max={totalClockSeconds}
            step={30}
            disabled={showLiveSummary}
            value={totalClockSeconds - remainingSeconds}
            onChange={(e) => onScrub(Number(e.target.value))}
            className="gantt-scrub-slider"
          />
        </div>
      </div>

      {/* Unified 60/40 Focus Split: Live Stage OR Step Inspector on Left, Calm Run-of-Show Timeline on Right */}
      <div className="clock-focus-split">
        <div className="clock-stage-panel" id="dinner-clock-inspector">
          {inspectedPhase ? (
            <>
              <div className="clock-stage-head">
                <h3 className="clock-stage-heading">
                  Inspecting step · {inspectedPhase.recipeTitle}
                </h3>
                <button
                  type="button"
                  className="clock-back-live-btn"
                  onClick={handleExitInspection}
                >
                  <ArrowLeft size={designFoundations.icon.size.sm} /> Back to live
                </button>
              </div>
              <div className="active-burner-card clock-stage-card">
                <div className="clock-stage-meta-row">
                  <span className="clock-stage-window tabular">
                    {formatClockFromOffset(serveHour, serveMinute, -inspectedPhase.startBeforeServe)} to{' '}
                    {formatClockFromOffset(serveHour, serveMinute, -inspectedPhase.endBeforeServe)}
                  </span>
                  <span className="clock-stage-dur tabular">
                    {inspectedPhase.durationMinutes} min block
                  </span>
                </div>
                <p className="clock-stage-window-note">{phaseWindowNote(dinnerPhaseWindow(inspectedPhase, remainingSeconds))}</p>
                <div className="clock-stage-step-title">{inspectedPhase.stepTitle}</div>
                <p className="clock-stage-instruction">{inspectedPhase.instruction}</p>
                {inspectedPhase.checkpoint && (
                  <div className="clock-stage-checkpoint">
                    <strong>Sensory cue:</strong> {inspectedPhase.checkpoint}
                  </div>
                )}
                {inspectedPhase.timerMinutes && (
                  <button
                    type="button"
                    className="btn-secondary clock-deck-secondary-btn"
                    style={{ marginTop: '0.85rem' }}
                    onClick={() =>
                      onStartTimer(
                        inspectedPhase.stepTitle,
                        inspectedPhase.recipeTitle,
                        inspectedPhase.timerMinutes!
                      )
                    }
                  >
                    <Timer size={designFoundations.icon.size.sm} aria-hidden="true" /> Start {inspectedPhase.timerMinutes}m timer
                    <SrOnlyContext
                      context={`${inspectedPhase.recipeTitle}: ${inspectedPhase.stepTitle}`}
                      separator=" for "
                    />
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="clock-stage-head">
                <h3 ref={activeStageHeadingRef} tabIndex={-1} className="clock-stage-heading">
                  Active right now ({activePhases.length}{' '}
                  {activePhases.length === 1 ? 'burner' : 'burners'})
                </h3>
              </div>

              {activePhases.length === 0 ? (
                <div className="active-burner-card clock-stage-card">
                  <p className="clock-stage-instruction" style={{ margin: 0 }}>
                    {remainingSeconds === 0
                      ? 'Planned service window reached. Check each dish before serving.'
                      : 'Press Start live dinner clock or tap any timeline block to inspect a step.'}
                  </p>
                </div>
              ) : (
                <div className="clock-stage-list">
                  {activePhases.map((phase) => {
                    const lane = LANE_TOKENS[phase.laneIndex % LANE_TOKENS.length];
                    return (
                      <div key={phase.id} className="active-burner-card clock-stage-card">
                        <div className="clock-stage-meta-row">
                          <span className="clock-stage-dish">
                            <span
                              className="clock-lane-dot"
                              style={{ backgroundColor: lane.bg }}
                              aria-hidden="true"
                            />
                            {phase.recipeTitle}
                          </span>
                          <span className="clock-stage-dur tabular">
                            {phase.durationMinutes} min block
                          </span>
                        </div>
                        <div className="clock-stage-step-title">{phase.stepTitle}</div>
                        <p className="clock-stage-instruction">{phase.instruction}</p>
                        {phase.checkpoint && (
                          <div className="clock-stage-checkpoint">
                            <strong>Sensory cue:</strong> {phase.checkpoint}
                          </div>
                        )}
                        {phase.timerMinutes && (
                          <button
                            type="button"
                            className="btn-secondary clock-deck-secondary-btn"
                            style={{ marginTop: '0.85rem' }}
                            onClick={() =>
                              onStartTimer(phase.stepTitle, phase.recipeTitle, phase.timerMinutes!)
                            }
                          >
                            <Timer size={designFoundations.icon.size.sm} aria-hidden="true" /> Start {phase.timerMinutes}m timer
                            <SrOnlyContext
                              context={`${phase.recipeTitle}: ${phase.stepTitle}`}
                              separator=" for "
                            />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        <section className="clock-run-of-show" aria-label="Chronological dinner run of show">
          <div className="clock-stage-head">
            <h3 className="clock-stage-heading">Run of show ({plan.phases.length} steps)</h3>
            <span className="clock-ros-hint">Planned timing, not step completion</span>
          </div>

          <ol className="clock-ros-list">
            {plan.phases.map((phase) => {
              const lane = LANE_TOKENS[phase.laneIndex % LANE_TOKENS.length];
              const windowState = dinnerPhaseWindow(phase, remainingSeconds);
              const isActive = windowState === 'scheduled';
              const isElapsed = runStarted && windowState === 'elapsed';
              const isSelected = inspectedPhase?.id === phase.id;
              const startClock = formatClockFromOffset(serveHour, serveMinute, -phase.startBeforeServe);

              return (
                <li key={`ros-${phase.id}`} className="clock-ros-li">
                  <button
                    type="button"
                    className={`clock-ros-row ${isActive ? 'is-active' : ''} ${isSelected ? 'is-selected' : ''} ${isElapsed ? 'is-elapsed' : ''}`}
                    aria-pressed={isSelected}
                    aria-description={phaseWindowNote(windowState)}
                    onClick={(event) => handleInspectFromTrigger(phase.id, event.currentTarget)}
                  >
                    <span className="clock-ros-time tabular">{startClock}</span>
                    <span
                      className="clock-lane-dot"
                      style={{ backgroundColor: lane.bg }}
                      aria-hidden="true"
                    />
                    <span className="clock-ros-copy">
                      <strong>{phase.recipeTitle}</strong>
                      <span>{phase.stepTitle}</span>
                      {isElapsed && <span className="clock-ros-status" aria-hidden="true">{phaseWindowNote(windowState)}</span>}
                    </span>
                    <span className="clock-ros-dur tabular">{phase.durationMinutes}m</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </section>
  );
}
