import { designFoundations } from '@va-dunu/core';
import { memo, type ReactNode, type RefObject, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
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
import { ChoiceField } from './ui/ChoiceField';
import { FormField } from './ui/FormField';
import { StatusNotice } from './ui/StatusNotice';
import {
  DINNER_PRESETS,
  DinnerClock,
  dinnerPhaseWindow,
  dinnerRunOfShow,
  formatClockFromOffset,
  formatHubPrice,
  formatMinutesReadable,
  formatShiftedServeTime,
  formatTimelineScrubValueText,
  formatTimerSeconds,
  normalizeCookingContextHandoff,
  playTimerChime,
  PRODUCT_BY_ID,
  speakPronunciation,
  stopSpeech,
  toFreshListItem,
  type CartItem,
  type CookingContextHandoff,
  type DinnerDishSelection,
  type GlobalHub,
  type GroceryListLine,
  type OrchestratedDinnerPlan,
  type ScheduledPhase,
  type ShoppingItem,
} from '@va-dunu/core';
import { ALL_RECIPES, RECIPE_BY_ID } from '../data/recipes';
import { DinnerNowNextServe } from './DinnerNowNextServe';
import { DishImage } from './DishImage';
import { MainLandmark } from './MainLandmark';
import { ScrollableRegion } from './ScrollableRegion';
import { SrOnlyContext } from './SrOnlyContext';
import { useStatusAnnouncer } from '../utils/useStatusAnnouncer';
import {
  keepDinnerRecovery,
  readDinnerRecovery,
} from '../utils/dinnerRecovery';
import { formatActivePhasesAnnouncement } from '../utils/statusAnnouncer';
import type { GroceryOrderRequest } from './GroceryOrderModal';
import { QuantityStepper } from './QuantityStepper';
import { ToggleGroup } from './ToggleGroup';

import { createDinnerClockSessionController } from '@va-dunu/core';
import {
  useDinnerClockControls,
  useDinnerClockSession,
  useDinnerClockSnapshot,
} from '../utils/useDinnerClock';
import { useListRemovalFocus } from '../utils/useListRemovalFocus';
import { canFocus } from '../utils/useModalFocus';

export type DinnerClockHandoff =
  | {
      kind: 'dish';
      dish: CookingContextHandoff;
      nonce: number;
    }
  | {
      kind: 'preset';
      presetId: string;
      nonce: number;
    };

interface DinnerClockViewProps {
  hub: GlobalHub;
  isActive?: boolean;
  initialPresetId?: string;
  initialDish?: CookingContextHandoff;
  pendingHandoff?: DinnerClockHandoff | null;
  onSelectRecipe: (recipeId: string, guests: number, mode: 'kit' | 'scratch') => void;
  onSelectKit?: (kitId: string) => void;
  onStartTimer: (label: string, recipeTitle: string, minutes: number) => void;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
  onAddItemsToMarket: (items: Omit<ShoppingItem, 'id' | 'checked'>[]) => void;
  onOrderGroceries: (req: GroceryOrderRequest) => void;
}

const recoveryPath = () => window.location.pathname + window.location.search + window.location.hash;
const availableDishesForPlan = (dishes: DinnerDishSelection[]) =>
  mealKitPreview ? dishes : dishes.map(dish => ({ ...dish, mode: availablePrepMode(dish.mode) }));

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
  pendingHandoff,
  onSelectRecipe,
  onSelectKit,
  onStartTimer,
  onAddToCart,
  onAddItemsToMarket,
  onOrderGroceries,
}: DinnerClockViewProps) {
  const initialPreset =
    DINNER_PRESETS.find((p) => p.id === initialPresetId) || DINNER_PRESETS[0];

  const [preferredDishId, setPreferredDishId] = useState<string>('VD-026');
  const [inspectedPhaseId, setInspectedPhaseId] = useState<string | null>(null);
  const [marketExported, setMarketExported] = useState(false);
  const [kitsAdded, setKitsAdded] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [liveHandoffConfirm, setLiveHandoffConfirm] = useState<DinnerClockHandoff | null>(null);
  const [replacePromptDish, setReplacePromptDish] = useState<CookingContextHandoff | null>(null);
  const recoveryPanel = useRef<HTMLElement>(null);
  const handoffBannerRef = useRef<HTMLElement>(null);
  const replacePromptRef = useRef<HTMLElement>(null);
  const liveSummary = useRef<HTMLDivElement>(null);
  const dishGridRef = useRef<HTMLDivElement>(null);
  const inspectTriggerRef = useRef<HTMLElement | null>(null);
  const lastHandledHandoffNonceRef = useRef<number | null>(null);
  const { announce } = useStatusAnnouncer();

  const [controller] = useState(() => {
    const base = availableDishesForPlan(initialPreset.dishes);
    const normalizedInitialDish = initialDish
      ? normalizeCookingContextHandoff(
          initialDish,
          (id) => (Object.hasOwn(RECIPE_BY_ID, id) ? RECIPE_BY_ID[id] : undefined),
          { allowKitMode: mealKitPreview }
        )
      : null;
    const initialSelections = !normalizedInitialDish
      ? base
      : base.some((d) => d.recipeId === normalizedInitialDish.recipeId)
        ? base.map((d) =>
            d.recipeId === normalizedInitialDish.recipeId
              ? { ...d, mode: normalizedInitialDish.mode }
              : d
          )
        : [
            { recipeId: normalizedInitialDish.recipeId, mode: normalizedInitialDish.mode },
            ...base.slice(0, 3),
          ];

    return createDinnerClockSessionController({
      initialSelections,
      initialGuests: normalizedInitialDish?.guests || initialPreset.defaultGuests,
      initialServeTime: '19:00',
      unitSystem: hub.defaultUnit,
      isActive,
      getPath: recoveryPath,
      persistence: {
        load: (path, now) => {
          const saved = readDinnerRecovery(path, now, (id) => Object.hasOwn(RECIPE_BY_ID, id));
          return !mealKitPreview && saved?.selections.some((dish) => dish.mode === 'kit') ? null : saved;
        },
        save: (payload) => keepDinnerRecovery(payload),
      },
      alerts: {
        onFinish: (cue) => {
          playTimerChime();
          announce(cue, { dedupeKey: 'dinner-serving-window' });
        },
        onPhaseCrossed: (phases) => {
          playTimerChime();
          announce(formatActivePhasesAnnouncement(phases));
        },
      },
      speech: {
        speak: (text, opts) => speakPronunciation(text, opts),
        stop: () => stopSpeech(),
      },
      subscribeWake: (onWake) => {
        const handleWake = () => {
          if (document.visibilityState === 'hidden') return;
          onWake();
        };
        document.addEventListener('visibilitychange', handleWake);
        window.addEventListener('pageshow', handleWake);
        return () => {
          document.removeEventListener('visibilitychange', handleWake);
          window.removeEventListener('pageshow', handleWake);
        };
      },
    });
  });

  const session = useDinnerClockSession(controller);
  const {
    selections,
    guests,
    serveTime,
    serveHour,
    serveMinute,
    serveShift,
    serveLabel,
    plan,
    totalClockSeconds,
    clock,
    runStarted,
    checkedPrep,
    delayOpen,
    delayMinutes,
    savedDinner,
    recoveryNotice,
    catchUpPhases,
    voiceEnabled: voiceAnnouncements,
  } = session;

  const { speed: speedMultiplier } = useDinnerClockControls(clock, isActive);

  useEffect(() => {
    controller.connect();
    return () => {
      controller.dispose();
      stopSpeech();
    };
  }, [controller]);

  useEffect(() => {
    controller.updateAdapters({
      alerts: {
        onFinish: (cue) => {
          playTimerChime();
          announce(cue, { dedupeKey: 'dinner-serving-window' });
        },
        onPhaseCrossed: (phases) => {
          playTimerChime();
          announce(formatActivePhasesAnnouncement(phases));
        },
      },
    });
  }, [controller, announce]);

  useEffect(() => {
    controller.setActive(isActive);
  }, [controller, isActive]);

  useEffect(() => {
    controller.setUnitSystem(hub.defaultUnit);
  }, [controller, hub.defaultUnit]);

  const availableDishes = ALL_RECIPES.filter(recipe => !selections.some(s => s.recipeId === recipe.id));
  const addDishId = availableDishes.find(recipe => recipe.id === preferredDishId)?.id ?? availableDishes[0]?.id ?? '';

  const { prepareRemoval: prepareDishRemoval } = useListRemovalFocus({
    itemCount: plan.dishes.length,
    getItemTargets: () =>
      Array.from(dishGridRef.current?.querySelectorAll<HTMLElement>('button.clock-dish-remove') ?? []),
    getFallbackTargets: () => [
      dishGridRef.current?.querySelector<HTMLElement>('button.clock-dish-title-btn') ?? null,
      document.getElementById('add-dish-select'),
    ],
  });

  function resetClock() {
    inspectTriggerRef.current = null;
    setInspectedPhaseId(null);
    setConfirmReset(false);
    setLiveHandoffConfirm(null);
    controller.resetClock();
  }

  function applyDishWhenIdle(dish: CookingContextHandoff) {
    const normalized = normalizeCookingContextHandoff(
      dish,
      (id) => (Object.hasOwn(RECIPE_BY_ID, id) ? RECIPE_BY_ID[id] : undefined),
      { allowKitMode: mealKitPreview }
    );
    if (!normalized) return;
    const recipe = RECIPE_BY_ID[normalized.recipeId];
    if (!recipe) return;
    const current = controller.getSnapshot();
    const currentSelections = current.selections;
    const shouldApplyGuests = normalized.guestsExplicit !== false;
    const targetGuests = shouldApplyGuests ? normalized.guests : current.guests;
    const existing = currentSelections.find((item) => item.recipeId === recipe.id);
    if (existing) {
      setReplacePromptDish(null);
      const modeChanged = existing.mode !== normalized.mode;
      const guestsChanged = shouldApplyGuests && current.guests !== normalized.guests;
      if (modeChanged || guestsChanged) {
        resetClock();
        if (modeChanged) {
          controller.setSelections(
            currentSelections.map((item) =>
              item.recipeId === recipe.id ? { ...item, mode: normalized.mode } : item
            )
          );
        }
        if (guestsChanged) {
          controller.setGuests(normalized.guests, { clearCheckedPrep: true });
        }
        announce(
          `Updated ${recipe.title} to ${normalized.mode === 'kit' ? 'Box kit' : 'Scratch'} mode for ${targetGuests} ${targetGuests === 1 ? 'guest' : 'guests'} in your dinner clock.`
        );
      } else {
        announce(`${recipe.title} is already in your dinner clock for ${targetGuests} ${targetGuests === 1 ? 'guest' : 'guests'}.`);
      }
      return;
    }
    if (currentSelections.length < 4) {
      setReplacePromptDish(null);
      resetClock();
      controller.setSelections([
        ...currentSelections,
        { recipeId: recipe.id, mode: normalized.mode },
      ]);
      if (shouldApplyGuests && current.guests !== normalized.guests) {
        controller.setGuests(normalized.guests, { clearCheckedPrep: true });
      }
      announce(
        `Added ${recipe.title} for ${targetGuests} ${targetGuests === 1 ? 'guest' : 'guests'} to your dinner clock (${currentSelections.length + 1} of 4 dishes).`
      );
      return;
    }
    setReplacePromptDish(normalized);
    announce(`Your dinner clock already has 4 dishes. Choose a dish to replace with ${recipe.title}, or cancel.`);
  }

  useEffect(() => {
    if (!pendingHandoff) return;
    if (lastHandledHandoffNonceRef.current === pendingHandoff.nonce) return;
    lastHandledHandoffNonceRef.current = pendingHandoff.nonce;

    const current = controller.getSnapshot();
    if (current.runStarted) {
      setReplacePromptDish(null);
      if (pendingHandoff.kind === 'dish') {
        const normalizedDish = normalizeCookingContextHandoff(
          pendingHandoff.dish,
          (id) => (Object.hasOwn(RECIPE_BY_ID, id) ? RECIPE_BY_ID[id] : undefined),
          { allowKitMode: mealKitPreview }
        );
        if (!normalizedDish) return;
        const recipe = RECIPE_BY_ID[normalizedDish.recipeId];
        if (!recipe) return;
        setLiveHandoffConfirm({ ...pendingHandoff, dish: normalizedDish });
        announce(`Your live dinner clock is still running. Confirm whether to stop it to add ${recipe.title}.`);
      } else {
        const preset = DINNER_PRESETS.find((p) => p.id === pendingHandoff.presetId);
        if (!preset) return;
        setLiveHandoffConfirm(pendingHandoff);
        announce(`Your live dinner clock is still running. Confirm whether to stop it to load ${preset.name}.`);
      }
      return;
    }

    setLiveHandoffConfirm(null);
    if (pendingHandoff.kind === 'preset') {
      const preset = DINNER_PRESETS.find((p) => p.id === pendingHandoff.presetId);
      if (!preset) return;
      setReplacePromptDish(null);
      resetClock();
      controller.setSelections(availableDishesForPlan(preset.dishes));
      controller.setGuests(preset.defaultGuests);
      announce(`Loaded ${preset.name}.`);
      return;
    }

    applyDishWhenIdle(pendingHandoff.dish);
  }, [pendingHandoff, controller, announce]);

  useEffect(() => {
    if (!isActive || !liveHandoffConfirm) return;
    const frame = requestAnimationFrame(() => {
      handoffBannerRef.current?.focus({ preventScroll: true });
      handoffBannerRef.current?.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [isActive, liveHandoffConfirm]);

  useEffect(() => {
    if (!isActive || !replacePromptDish) return;
    const frame = requestAnimationFrame(() => {
      replacePromptRef.current?.focus({ preventScroll: true });
      replacePromptRef.current?.scrollIntoView({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [isActive, replacePromptDish]);

  function handleDismissLiveHandoff() {
    setLiveHandoffConfirm(null);
    announce('Keeping your live dinner clock running.');
  }

  function handleConfirmLiveHandoff() {
    const pending = liveHandoffConfirm;
    if (!pending) return;
    setLiveHandoffConfirm(null);
    resetClock();
    if (pending.kind === 'preset') {
      const preset = DINNER_PRESETS.find((p) => p.id === pending.presetId);
      if (!preset) return;
      setReplacePromptDish(null);
      controller.setSelections(availableDishesForPlan(preset.dishes));
      controller.setGuests(preset.defaultGuests);
      announce(`Stopped live clock and loaded ${preset.name}.`);
      return;
    }
    applyDishWhenIdle(pending.dish);
  }

  function handleReplaceDish(targetRecipeId: string) {
    if (!replacePromptDish || runStarted) return;
    const incomingRecipe = RECIPE_BY_ID[replacePromptDish.recipeId];
    const replacedRecipe = RECIPE_BY_ID[targetRecipeId];
    if (!incomingRecipe) {
      setReplacePromptDish(null);
      return;
    }
    const nextSelections = selections.map((item) =>
      item.recipeId === targetRecipeId
        ? { recipeId: incomingRecipe.id, mode: replacePromptDish.mode }
        : item
    );
    const current = controller.getSnapshot();
    const shouldApplyGuests = replacePromptDish.guestsExplicit !== false;
    const nextGuests = shouldApplyGuests ? replacePromptDish.guests : current.guests;
    setReplacePromptDish(null);
    resetClock();
    controller.setSelections(nextSelections);
    if (shouldApplyGuests && current.guests !== replacePromptDish.guests) {
      controller.setGuests(nextGuests, { clearCheckedPrep: true });
    }
    announce(
      replacedRecipe
        ? `Replaced ${replacedRecipe.title} with ${incomingRecipe.title} for ${nextGuests} ${nextGuests === 1 ? 'guest' : 'guests'} in your dinner clock.`
        : `Added ${incomingRecipe.title} for ${nextGuests} ${nextGuests === 1 ? 'guest' : 'guests'} to your dinner clock.`
    );
  }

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
    void controller.restoreSavedDinner();
  }

  useEffect(() => {
    if (recoveryNotice) {
      announce(`Dinner clock: ${recoveryNotice}`, { dedupeKey: `dinner-recovery:${recoveryNotice}` });
    }
  }, [recoveryNotice, announce]);

  const showLiveSummary = runStarted && speedMultiplier === 1;

  useEffect(() => {
    if (!showLiveSummary || !isActive) return;
    const frame = requestAnimationFrame(() => {
      liveSummary.current?.focus({ preventScroll: true });
      liveSummary.current?.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [showLiveSummary, isActive]);

  function toggleRun() {
    setReplacePromptDish(null);
    controller.toggleRun();
  }

  function applyDelay() {
    controller.applyDelay();
  }

  function handleScrub(elapsed: number) {
    controller.scrub(elapsed);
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
    setReplacePromptDish(null);
    resetClock();
    controller.setSelections(availableDishesForPlan(found.dishes));
    controller.setGuests(found.defaultGuests);
  };

  const toggleDishMode = (recipeId: string) => {
    if (controller.toggleDishMode(recipeId)) {
      setInspectedPhaseId(null);
      setConfirmReset(false);
    }
  };

  const removeDish = (recipeId: string, index: number, scope?: HTMLElement | null) => {
    if (runStarted) return;
    if (selections.length <= 1) return;
    setReplacePromptDish(null);
    prepareDishRemoval(index, scope);
    resetClock();
    controller.setSelections(selections.filter((s) => s.recipeId !== recipeId));
  };

  const addDish = () => {
    if (runStarted) return;
    if (selections.length >= 4 || selections.some((s) => s.recipeId === addDishId)) return;
    const recipe = RECIPE_BY_ID[addDishId];
    if (!recipe) return;
    resetClock();
    controller.setSelections([
      ...selections,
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

  const liveHandoffRecipe = liveHandoffConfirm?.kind === 'dish' ? RECIPE_BY_ID[liveHandoffConfirm.dish.recipeId] : null;
  const liveHandoffPreset = liveHandoffConfirm?.kind === 'preset'
    ? DINNER_PRESETS.find((p) => p.id === liveHandoffConfirm.presetId) ?? null
    : null;
  const replaceIncomingRecipe = replacePromptDish ? RECIPE_BY_ID[replacePromptDish.recipeId] : null;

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
      {liveHandoffConfirm && runStarted && (liveHandoffRecipe || liveHandoffPreset) && (
        <section
          ref={handoffBannerRef}
          tabIndex={-1}
          className="container clock-handoff-banner"
          aria-label="Live dinner clock change confirmation"
        >
          <div className="clock-handoff-card">
            <h2 className="clock-handoff-title">
              {liveHandoffRecipe
                ? `Live clock running — add ${liveHandoffRecipe.title}?`
                : `Live clock running — load ${liveHandoffPreset?.name}?`}
            </h2>
            <p className="clock-handoff-copy">
              {liveHandoffRecipe
                ? `Your dinner countdown is still ticking. Dismiss to keep cooking as planned, or stop the live clock to update your lineup with ${liveHandoffRecipe.title}.`
                : `Your dinner countdown is still ticking. Dismiss to keep cooking as planned, or stop the live clock to switch to ${liveHandoffPreset?.name}.`}
            </p>
            <div className="clock-handoff-actions">
              <button type="button" className="btn-primary" onClick={handleDismissLiveHandoff}>
                Keep live clock
              </button>
              <button type="button" className="btn-secondary" onClick={handleConfirmLiveHandoff}>
                {liveHandoffRecipe ? `Stop clock and add ${liveHandoffRecipe.title}` : 'Stop clock and load preset'}
              </button>
            </div>
          </div>
        </section>
      )}
      {replacePromptDish && !runStarted && replaceIncomingRecipe && (
        <section
          ref={replacePromptRef}
          tabIndex={-1}
          className="container clock-handoff-banner"
          aria-label="Replace a dish in your dinner clock"
        >
          <div className="clock-handoff-card">
            <h2 className="clock-handoff-title">
              Table lineup is full (4 of 4 dishes)
            </h2>
            <p className="clock-handoff-copy">
              Choose a dish to replace with <strong>{replaceIncomingRecipe.title}</strong>, or cancel to keep your current four dishes.
            </p>
            <div className="clock-handoff-actions">
              {plan.dishes.map((entry) => (
                <button
                  key={entry.recipe.id}
                  type="button"
                  className="btn-secondary"
                  onClick={() => handleReplaceDish(entry.recipe.id)}
                >
                  Replace {entry.recipe.title}
                </button>
              ))}
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  setReplacePromptDish(null);
                  announce('Kept your current four dishes.');
                }}
              >
                Cancel
              </button>
            </div>
          </div>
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
          onDelayMinutesChange={(mins) => controller.setDelayMinutes(mins)}
          onOpenDelay={() => controller.setDelayOpen(true)}
          onCancelDelay={() => controller.setDelayOpen(false)}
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

          <ToggleGroup
            className="clock-blueprint-strip"
            optionClassName="clock-blueprint-pill"
            activeClassName="is-active"
            ariaLabel="Curated multi-dish dinner tables"
            value={
              DINNER_PRESETS.find(
                (preset) =>
                  preset.dishes.length === selections.length &&
                  preset.dishes.every((d, i) => selections[i]?.recipeId === d.recipeId)
              )?.id ?? null
            }
            onChange={loadPreset}
            options={DINNER_PRESETS.map((preset) => ({
              value: preset.id,
              label: preset.name,
              disabled: runStarted,
            }))}
          />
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
                  onChange={(nextGuests) =>
                    controller.setGuests(nextGuests, { clearCheckedPrep: true })
                  }
                  decrementLabel="Fewer guests"
                  incrementLabel="More guests"
                  decrementIcon={<Minus size={designFoundations.icon.size.sm} />}
                  incrementIcon={<Plus size={designFoundations.icon.size.sm} />}
                  formatAnnouncement={(nextValue) => `${nextValue} guests`}
                />
              </div>

              <FormField label="Serve hot at" density="compact" className="clock-control-group">
                <input
                  type="time"
                  className="clock-time-input tabular"
                  value={serveTime}
                  disabled={runStarted}
                  onChange={(e) => controller.setServeTime(e.target.value)}
                />
              </FormField>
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
                        <X size={designFoundations.icon.size.sm} />
                      </button>
                    )}
                  </div>

                  <div className="clock-dish-footer">
                    {mealKitPreview && entry.recipe.kitMode ? (
                      <ToggleGroup<'kit' | 'scratch'>
                        className="clock-mode-toggle"
                        optionClassName="clock-mode-btn"
                        activeClassName="is-active"
                        ariaLabel={`Preparation mode for ${entry.recipe.title}`}
                        value={entry.mode}
                        onChange={(nextMode) => {
                          if (entry.mode !== nextMode) toggleDishMode(entry.recipe.id);
                        }}
                        options={[
                          {
                            value: 'kit',
                            label: (
                              <>
                                Box kit<SrOnlyContext context={entry.recipe.title} separator=" for " />
                              </>
                            ),
                            disabled: runStarted,
                          },
                          {
                            value: 'scratch',
                            label: (
                              <>
                                Scratch<SrOnlyContext context={entry.recipe.title} separator=" for " />
                              </>
                            ),
                            disabled: runStarted,
                          },
                        ]}
                      />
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
                <span className="clock-control-label" aria-hidden="true">
                  Add another dish ({selections.length}/4)
                </span>
                <div className="clock-add-row">
                  <FormField label={`Add another dish (${selections.length}/4)`} id="add-dish-select" hideLabel density="compact" className="clock-add-field">
                    <select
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
                  </FormField>
                  <button type="button" className="btn-secondary" onClick={addDish} disabled={runStarted || !addDishId}>
                    <Plus size={designFoundations.icon.size.sm} /> Add
                  </button>
                </div>
              </div>
            )}
          </div>

          {plan.collisions.length > 0 && (
            <StatusNotice tone="warning" role="status" className="clock-callout clock-callout-warn">
              {plan.collisions.map((warning) => (
                <div key={warning} className="clock-callout-row">
                  <span>{warning}</span>
                </div>
              ))}
            </StatusNotice>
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
                    <ChoiceField
                      variant="inline"
                      label={ingredient}
                      checked={checkedPrep.includes(ingredient)}
                      onChange={event => {
                        controller.toggleCheckedPrepItem(ingredient, event.currentTarget.checked);
                      }}
                    />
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
          onToggleVoice={() => controller.toggleVoice()}
          onSelectSpeed={(spd) => controller.setSpeed(spd)}
          onDismissCatchUp={() => controller.dismissCatchUp()}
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
                            <Package size={designFoundations.icon.size.sm} className="text-accent" />
                            {product.name}
                          </button>
                        ) : (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600 }}>
                            <Package size={designFoundations.icon.size.sm} className="text-accent" />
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
                  <Truck size={designFoundations.icon.size.sm} />
                  Build grocery list
                </button>
                <button type="button" className="btn-secondary" onClick={handleExportMergedMarket}>
                  {marketExported ? <Check size={designFoundations.icon.size.sm} /> : <Clock size={designFoundations.icon.size.sm} />}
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
          <div className={remainingSeconds === 0 ? 'live-clock-readout' : 'live-clock-readout timer-type'}>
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
            <RotateCcw size={designFoundations.icon.size.sm} /> Reset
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
            <Volume2 size={designFoundations.icon.size.sm} />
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
        <StatusNotice
          tone="warning"
          compact
          role="status"
          ariaLive="polite"
          className="clock-wake-sync-strip"
          title={
            <>
              Synced after sleep · {catchUpPhases.length}{' '}
              {catchUpPhases.length === 1 ? 'step' : 'steps'} started while away
            </>
          }
          detail={catchUpPhases.map((phase) => `${phase.recipeTitle}: ${phase.stepTitle}`).join(' · ')}
          action={
            <button
              type="button"
              className="clock-wake-sync-dismiss"
              aria-label="Dismiss sync notice"
              onClick={onDismissCatchUp}
            >
              <X size={designFoundations.icon.size.md} aria-hidden="true" />
            </button>
          }
        />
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
