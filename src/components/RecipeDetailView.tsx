import { designFoundations } from '@va-dunu/core';
import { FoodSteam } from './FoodSteam';
import { DishImage } from './DishImage';
import './VoltaMagazine.css';
import { GHANA_TABLE_CHEF_NOTES, GHANA_TABLE_NOTE_STEPS } from '../data/ghanaTableIssues';
import './RecipeReading.css';
import { RecipeShareAction } from './RecipeShareAction';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { TOMATO_BASE_JUMP, tomatoBaseWay } from '../data/tomatoBaseWays';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  CalendarClock,
  Check,
  ChefHat,
  Clock,
  Flame,
  GlassWater,
  Package,
  Printer,
  ShoppingBag,
  Timer,
  Truck,
  X,
} from 'lucide-react';
import {
  COOK_TIME_ESTIMATE_NOTE,
  getRecipeStepSegments,
  otherFreshListRecipeBatchSizes,
  PRODUCT_BY_ID,
  recipeForTable,
  toFreshListItem,
  type GroceryListLine,
} from '@va-dunu/core';
import { RECIPE_BY_ID } from '../data/recipes';
import type {
  CartItem,
  CookLogEntry,
  GlobalHub,
  IngredientItem,
  Recipe,
  ShoppingItem,
} from '@va-dunu/core';
import {
  formatMinutesReadable,
  formatScaledAmount,
  makeDishClipId,
  speakPronunciation,
  splitLeadingQuantity,
  stopSpeech,
} from '@va-dunu/core';
import {
  getBatchBarGuide,
  getBatchMultiplierPresets,
  getPotentScalingWarning,
  getRecipeTimeBreakdown,
  getRecipeYieldUnit,
} from '@va-dunu/core';
import {
  loadValidatedJSON,
  PREP_CHECKS_STORAGE_KEY,
  readPrepChecks,
  safeSetStorageItem,
} from '../utils/storageGuards';
import {
  COOK_LOG_UNDO_WINDOW_MS,
  hasCookLogContent,
  isCookLogCooked,
  type CookLogRecipeSyncStatus,
} from '@va-dunu/core';
import type { GroceryOrderRequest } from './GroceryOrderModal';
import { useStatusAnnouncer } from '../utils/useStatusAnnouncer';
import { RollingNumber } from './MotionPrimitives';
import { PrekeseSubstitutions } from './PrekeseSubstitutions';
import { PronounceButton } from './PronounceButton';
import { QuantityStepper } from './QuantityStepper';
import { SrOnlyContext } from './SrOnlyContext';
import { ToggleGroup } from './ToggleGroup';

interface RecipeDetailViewProps {
  kitUnavailable?: boolean;
  focusStep?: typeof TOMATO_BASE_JUMP;
  recipeId: string;
  hub: GlobalHub;
  initialGuests?: number;
  initialPrepMode?: 'scratch' | 'kit';
  resumeCook?: { step: number; guests: number; onResume: (recipe: Recipe) => void };
  dishComplete?: boolean;
  onBack: () => void;
  onSelectRecipe: (id: string) => void;
  onLaunchCookMode: (
    recipe: Recipe,
    guests: number,
    unitSystem: 'us' | 'metric',
    prepMode: 'scratch' | 'kit'
  ) => void;
  onAddToDinnerClock?: (recipeId: string, guests: number, mode: 'kit' | 'scratch') => void;
  onStartTimer: (label: string, recipeTitle: string, minutes: number) => void;
  marketItems: readonly ShoppingItem[];
  onReviewRecipeGroceries: (items: Omit<ShoppingItem, 'id' | 'checked'>[]) => void;
  onAddToCart: (item: Omit<CartItem, 'id'>) => void;
  onOrderGroceries: (req: GroceryOrderRequest) => void;
  onSelectKit?: (kitId: string) => void;
  savedCookLog?: CookLogEntry;
  cookLogsEnabled?: boolean;
  cookLogSyncStatus?: CookLogRecipeSyncStatus;
  onSaveCookLog: (entry: CookLogEntry) => void;
  onRemoveCookLog?: (recipeId: string) => void;
  onRetryCookLogSync?: (recipeId: string) => void;
  storageWarning?: string | null;
  onDismissStorageWarning?: () => void;
  onStorageFailure?: (message: string) => void;
}

const REFERENCE_TABS = [
  ['failures', 'Failure modes and rescue'],
  ['storage', 'Storage, safety, and pairings'],
  ['research', 'Culinary rationale'],
] as const;
type ReferenceTab = (typeof REFERENCE_TABS)[number][0];

export function RecipeDetailView(props: RecipeDetailViewProps) {
  const baseRecipe = RECIPE_BY_ID[props.recipeId];
  if (!baseRecipe) return null;
  return <RecipeDetailContent {...props} recipe={baseRecipe} />;
}

function RecipeDetailContent({
  recipe: baseRecipe,
  hub,
  initialGuests,
  initialPrepMode,
  focusStep,
  kitUnavailable,
  resumeCook,
  dishComplete,
  onBack,
  onSelectRecipe,
  onLaunchCookMode,
  onAddToDinnerClock,
  onStartTimer,
  marketItems,
  onReviewRecipeGroceries,
  onAddToCart,
  onOrderGroceries,
  onSelectKit,
  savedCookLog,
  cookLogsEnabled = false,
  cookLogSyncStatus,
  onSaveCookLog,
  onRemoveCookLog,
  onRetryCookLogSync,
  storageWarning,
  onDismissStorageWarning,
  onStorageFailure,
}: Omit<RecipeDetailViewProps, 'recipeId'> & { recipe: Recipe }) {
  const hasKit = Boolean(baseRecipe.kitMode);
  const { announce } = useStatusAnnouncer();
  const [guests, setGuests] = useState<number>(initialGuests || baseRecipe.baseServings);
  const [unitSystem, setUnitSystem] = useState<'us' | 'metric'>(hub.defaultUnit);
  const prepModeScopeKey = `${baseRecipe.id}:${focusStep ?? ''}`;
  const [prepModeOverride, setPrepModeOverride] = useState<{
    scope: string;
    mode: 'scratch' | 'kit';
  } | null>(null);
  const defaultPrepMode: 'scratch' | 'kit' = focusStep
    ? 'scratch'
    : initialPrepMode === 'kit' && hasKit
      ? 'kit'
      : 'scratch';
  const prepMode: 'scratch' | 'kit' =
    prepModeOverride?.scope === prepModeScopeKey ? prepModeOverride.mode : defaultPrepMode;
  const setPrepMode = (mode: 'scratch' | 'kit') =>
    setPrepModeOverride({ scope: prepModeScopeKey, mode });
  const [kitBoxes, setKitBoxes] = useState<number>(() => {
    if (baseRecipe.kitMode && initialPrepMode === 'kit' && initialGuests) {
      return Math.max(1, Math.min(6, Math.round(initialGuests / baseRecipe.kitMode.baseBoxServings)));
    }
    return 1;
  });
  const isKitMode = prepMode === 'kit' && Boolean(baseRecipe.kitMode);
  const effectiveGuests =
    isKitMode && baseRecipe.kitMode ? kitBoxes * baseRecipe.kitMode.baseBoxServings : guests;
  const recipe = useMemo(
    () => recipeForTable(baseRecipe, effectiveGuests, unitSystem, isKitMode ? kitBoxes : undefined),
    [baseRecipe, effectiveGuests, unitSystem, isKitMode, kitBoxes]
  );
  const [expandedSubIdx, setExpandedSubIdx] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<ReferenceTab>('failures');
  const [activeStepState, setActiveStepState] = useState<{ scope: string; index: number } | null>(null);
  const [barServiceMode, setBarServiceMode] = useState<'prebatched' | 'spirit-on-side'>('prebatched');
  const [speakingRecipeId, setSpeakingRecipeId] = useState<string | null>(null);
  const isSpeakingDish = speakingRecipeId === recipe.id;
  const [localStorageWarning, setLocalStorageWarning] = useState<string | null>(null);
  const [prepChecksByRecipe, setPrepChecksByRecipe] = useState<Record<string, string[]>>(() =>
    loadValidatedJSON(PREP_CHECKS_STORAGE_KEY, {}, readPrepChecks)
  );
  const referenceId = useId();
  const referenceButtons = useRef<Partial<Record<ReferenceTab, HTMLButtonElement | null>>>({});
  function navigateReference(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const count = REFERENCE_TABS.length;
    const nextIndex = event.key === 'ArrowRight' ? (index + 1) % count
      : event.key === 'ArrowLeft' ? (index + count - 1) % count
        : event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : -1;
    if (nextIndex < 0) return;
    event.preventDefault();
    const [next] = REFERENCE_TABS[nextIndex];
    setActiveTab(next);
    referenceButtons.current[next]?.focus();
  }
  function referencePanel(tab: ReferenceTab) {
    return {
      id: `${referenceId}-panel-${tab}`,
      role: 'tabpanel',
      'aria-labelledby': `${referenceId}-tab-${tab}`,
      hidden: activeTab !== tab,
      tabIndex: 0,
    };
  }

  // Personal cook log state (draft overrides async server-hydrated savedCookLog seamlessly)
  const [cookLogDraft, setCookLogDraft] = useState<{
    recipeId: string;
    rating: number | null;
    notes: string | null;
    verdict: CookLogEntry['verdict'] | null;
    logSaved: boolean;
  } | null>(null);
  const logSavedTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeDraft = cookLogDraft?.recipeId === recipe.id ? cookLogDraft : null;

  const rating = activeDraft?.rating ?? savedCookLog?.rating ?? 5;
  const notes = activeDraft?.notes ?? savedCookLog?.notes ?? '';
  const verdict = activeDraft?.verdict ?? savedCookLog?.verdict ?? 'Saved';
  const logSaved = activeDraft?.logSaved ?? false;

  const savedNotes = savedCookLog?.notes ?? '';
  const savedRating = savedCookLog?.rating ?? 5;
  const savedVerdict = savedCookLog?.verdict ?? 'Saved';
  const isDirty = notes !== savedNotes || rating !== savedRating || verdict !== savedVerdict;

  const updateCookLogDraft = (patch: {
    rating?: number | null;
    notes?: string | null;
    verdict?: CookLogEntry['verdict'] | null;
    logSaved?: boolean;
  }) => {
    const targetRecipeId = recipe.id;
    setCookLogDraft((current) => {
      const base =
        current?.recipeId === targetRecipeId
          ? current
          : {
              recipeId: targetRecipeId,
              rating: null,
              notes: null,
              verdict: null,
              logSaved: false,
            };
      return { ...base, ...patch };
    });
  };

  const [clearedCookLogSnapshot, setClearedCookLogSnapshot] = useState<{
    recipeId: string;
    entry: CookLogEntry;
    draftNotes: string | null;
    draftRating: number | null;
    draftVerdict: CookLogEntry['verdict'] | null;
  } | null>(null);
  const clearedCookLogSnapshotRef = useRef<{
    recipeId: string;
    entry: CookLogEntry;
    draftNotes: string | null;
    draftRating: number | null;
    draftVerdict: CookLogEntry['verdict'] | null;
  } | null>(null);
  const cookLogUndoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cookLogUndoButtonRef = useRef<HTMLButtonElement>(null);

  const clearCookLogUndoTimer = useCallback(() => {
    if (cookLogUndoTimerRef.current !== null) {
      clearTimeout(cookLogUndoTimerRef.current);
      cookLogUndoTimerRef.current = null;
    }
  }, []);

  const dismissClearedCookLogUndo = useCallback(() => {
    clearCookLogUndoTimer();
    if (!clearedCookLogSnapshotRef.current) return;
    clearedCookLogSnapshotRef.current = null;
    setClearedCookLogSnapshot(null);
  }, [clearCookLogUndoTimer]);

  const visibleClearedCookLogSnapshot =
    clearedCookLogSnapshot?.recipeId === recipe.id ? clearedCookLogSnapshot : null;

  const ingredientsHeading = useRef<HTMLHeadingElement>(null);
  const firstIngredientCheckRef = useRef<HTMLButtonElement>(null);
  const methodHeading = useRef<HTMLHeadingElement>(null);
  const tomatoBaseHeading = useRef<HTMLHeadingElement>(null);
  const baseWay = tomatoBaseWay(recipe.id);
  useEffect(() => {
    return () => {
      if (cookLogUndoTimerRef.current !== null) {
        clearTimeout(cookLogUndoTimerRef.current);
        cookLogUndoTimerRef.current = null;
      }
      clearedCookLogSnapshotRef.current = null;
    };
  }, [recipe.id]);
  useEffect(() => {
    return () => {
      if (logSavedTimeoutRef.current !== null) {
        clearTimeout(logSavedTimeoutRef.current);
      }
    };
  }, []);
  useLayoutEffect(() => {
    if (visibleClearedCookLogSnapshot) {
      cookLogUndoButtonRef.current?.focus({ preventScroll: true });
    }
  }, [visibleClearedCookLogSnapshot]);
  useEffect(() => {
    if (!focusStep) return;
    const frame = requestAnimationFrame(() => {
      const heading = tomatoBaseHeading.current;
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusStep, recipe.id]);
  useEffect(() => {
    stopSpeech();
    return () => {
      stopSpeech();
    };
  }, [recipe.id]);

  const handleToggleDishPronunciation = () => {
    if (isSpeakingDish) {
      stopSpeech();
      setSpeakingRecipeId(null);
      return;
    }
    const targetRecipeId = recipe.id;
    setSpeakingRecipeId(targetRecipeId);
    speakPronunciation(recipe.localName || recipe.title, {
      clipId: makeDishClipId(targetRecipeId),
      pronunciationHint: recipe.pronunciation,
      isShortPhrase: true,
      onEnd: () => {
        setSpeakingRecipeId((current) => (current === targetRecipeId ? null : current));
      },
    });
  };

  const jumpToReading = (heading: HTMLHeadingElement | null) => {
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: 'start' });
  };

  const scale = useMemo(() => effectiveGuests / recipe.baseServings, [effectiveGuests, recipe.baseServings]);
  const isScaled = isKitMode ? kitBoxes > 1 : scale !== 1;
  const activeSteps = isKitMode && recipe.kitMode ? recipe.kitMode.expressSteps : recipe.method;
  const timeBreakdown = useMemo(
    () => getRecipeTimeBreakdown(recipe, isKitMode),
    [recipe, isKitMode]
  );
  const displayTime = timeBreakdown.totalMinutes;
  const yieldUnit = useMemo(() => getRecipeYieldUnit(recipe), [recipe]);
  const batchPresets = useMemo(
    () => getBatchMultiplierPresets(recipe.baseServings),
    [recipe.baseServings]
  );
  const batchBarGuide = useMemo(
    () => getBatchBarGuide(recipe, guests, unitSystem),
    [recipe, guests, unitSystem]
  );
  const isSpiritOnSide =
    !isKitMode && Boolean(batchBarGuide?.supportsSpiritOnSide) && barServiceMode === 'spirit-on-side';
  const spiritPerGlassByIndex = useMemo(() => {
    const map = new Map<number, string>();
    if (!batchBarGuide) return map;
    for (const item of batchBarGuide.spiritPerGlass) {
      map.set(item.index, item.perGlassLabel);
    }
    return map;
  }, [batchBarGuide]);

  const stepScopeKey = `${recipe.id}:${prepMode}`;
  const activeStepIndex = activeStepState?.scope === stepScopeKey ? activeStepState.index : null;
  const toggleActiveStep = (idx: number) =>
    setActiveStepState((current) =>
      current?.scope === stepScopeKey && current.index === idx
        ? null
        : { scope: stepScopeKey, index: idx }
    );

  const checkedSet = useMemo(
    () => new Set(prepChecksByRecipe[recipe.id] ?? []),
    [prepChecksByRecipe, recipe.id]
  );
  const checkedIngredientCount = recipe.ingredients.reduce(
    (count, ing) => (checkedSet.has(ing.name) ? count + 1 : count),
    0
  );
  const persistPrepChecks = (next: Record<string, string[]>) => {
    const ok = safeSetStorageItem(PREP_CHECKS_STORAGE_KEY, JSON.stringify(next));
    if (!ok) {
      const msg =
        'Browser storage is full or unavailable. Ingredient prep checkmarks stay active in this session, but may not persist after reload.';
      setLocalStorageWarning(msg);
      onStorageFailure?.(msg);
    }
  };
  const toggleIngredientCheck = (name: string) => {
    const current = prepChecksByRecipe[recipe.id] || [];
    const nextList = current.includes(name)
      ? current.filter((item) => item !== name)
      : [...current, name];
    let next: Record<string, string[]>;
    if (nextList.length === 0) {
      next = { ...prepChecksByRecipe };
      delete next[recipe.id];
    } else {
      next = { ...prepChecksByRecipe, [recipe.id]: nextList };
    }
    setPrepChecksByRecipe(next);
    persistPrepChecks(next);
  };
  const clearIngredientChecks = () => {
    if (recipe.id in prepChecksByRecipe) {
      const next = { ...prepChecksByRecipe };
      delete next[recipe.id];
      setPrepChecksByRecipe(next);
      persistPrepChecks(next);
    }
    if (firstIngredientCheckRef.current) {
      firstIngredientCheckRef.current.focus();
    } else {
      ingredientsHeading.current?.focus();
    }
  };

  const recommendedProducts = useMemo(
    () =>
      (recipe.recommendedProductIds || [])
        .map((id) => PRODUCT_BY_ID[id])
        .filter(product => product && product.category !== 'Cookware'),
    [recipe.recommendedProductIds]
  );

  const kitProduct = recipe.kitMode ? PRODUCT_BY_ID[recipe.kitMode.kitProductId] : undefined;

  const savedSizes = otherFreshListRecipeBatchSizes(marketItems, recipe.id, isKitMode ? 'kit' : 'scratch', effectiveGuests);
  const groceryChoiceId = useId();
  const groceryLines = (): GroceryListLine[] => {
    if (isKitMode && recipe.kitMode) {
      return recipe.kitMode.freshItemsNeeded.map((fresh, index) => ({
        name: fresh,
        sourceRowKey: `recipe:${recipe.id}:kit:${effectiveGuests}:${index}`,
        quantity: null,
        unit: '',
        displayAmount: 'Use the amount shown in the recipe',
        marketSection: 'Produce',
        sourceLabel: `${recipe.title} (${kitBoxes} ${kitBoxes === 1 ? 'box' : 'boxes'}, ${effectiveGuests} guests)`,
        quantityNeedsReview: true,
      }));
    }
    return recipe.ingredients.map((ing, index) => {
      const baseAmount = unitSystem === 'us' ? ing.usAmount : ing.metricAmount;
      const unit = unitSystem === 'us' ? ing.usUnit : ing.metricUnit;
      const quantity = baseAmount === null ? null : baseAmount * scale;
      const compoundUnit = /[+/,]|\bor\b|\s+each\b/i.test(unit);
      const quantityNeedsReview = quantity === null || !Number.isFinite(quantity) || quantity <= 0 || compoundUnit;
      return {
        name: ing.name,
        sourceRowKey: `recipe:${recipe.id}:scratch:${effectiveGuests}:${index}`,
        quantity: quantityNeedsReview ? null : quantity,
        unit,
        displayAmount: formatScaledAmount(baseAmount, unit, scale),
        marketSection: ing.marketSection,
        sourceLabel: `${recipe.title} (scratch, ${effectiveGuests} guests)`,
        quantityNeedsReview,
      };
    });
  };

  const isCooked = isCookLogCooked(savedCookLog);
  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10));
  const activeStorageWarning = storageWarning || localStorageWarning;

  const persistCookLog = (overrides?: {
    cooked?: boolean;
    date?: string;
    notes?: string;
    rating?: number;
    verdict?: CookLogEntry['verdict'];
  }) => {
    const currentDateIso = new Date().toISOString().slice(0, 10);
    const nextCooked = overrides?.cooked ?? isCooked;
    const nextDate = nextCooked
      ? overrides?.date ?? (savedCookLog?.date?.trim() || currentDateIso)
      : '';
    const nextNotes = (overrides?.notes ?? notes).trim();
    const nextRating = overrides?.rating ?? rating;
    const nextVerdict = overrides?.verdict ?? verdict;
    onSaveCookLog({
      recipeId: recipe.id,
      date: nextDate,
      cookModeUsed: isKitMode ? 'kit' : 'scratch',
      guestsCookedFor: effectiveGuests,
      rating: nextRating,
      notes: nextNotes,
      verdict: nextVerdict,
      cooked: nextCooked,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleCooked = () => {
    dismissClearedCookLogUndo();
    if (!isCooked) {
      persistCookLog({ cooked: true, date: new Date().toISOString().slice(0, 10) });
      announce('Marked as cooked.');
      return;
    }
    if (hasCookLogContent(savedCookLog)) {
      persistCookLog({
        cooked: false,
        date: '',
        notes: savedCookLog?.notes ?? '',
        rating: savedCookLog?.rating ?? 5,
        verdict: savedCookLog?.verdict ?? 'Saved',
      });
      announce(
        savedCookLog?.notes?.trim()
          ? 'Unmarked as cooked. Private note kept.'
          : 'Unmarked as cooked. Journal entry kept.'
      );
      return;
    }
    if (onRemoveCookLog) {
      onRemoveCookLog(recipe.id);
      announce('Cook log cleared.');
    }
  };

  const handleSaveJournal = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    dismissClearedCookLogUndo();
    const targetRecipeId = recipe.id;
    persistCookLog({ cooked: isCooked });
    setCookLogDraft({
      recipeId: targetRecipeId,
      rating: null,
      notes: null,
      verdict: null,
      logSaved: true,
    });
    announce('Cook log saved.');
    if (logSavedTimeoutRef.current !== null) {
      clearTimeout(logSavedTimeoutRef.current);
    }
    logSavedTimeoutRef.current = setTimeout(() => {
      logSavedTimeoutRef.current = null;
      setCookLogDraft((current) =>
        current?.recipeId === targetRecipeId
          ? { ...current, logSaved: false }
          : current
      );
    }, 2200);
  };

  const handleCancelDraft = () => {
    if (!isDirty) return;
    setCookLogDraft(null);
    announce('Draft changes discarded.');
  };

  const handleClearCookLog = () => {
    if (!savedCookLog || !onRemoveCookLog) return;
    clearCookLogUndoTimer();
    const snapshot = {
      recipeId: recipe.id,
      entry: { ...savedCookLog },
      draftNotes: activeDraft?.notes ?? null,
      draftRating: activeDraft?.rating ?? null,
      draftVerdict: activeDraft?.verdict ?? null,
    };
    clearedCookLogSnapshotRef.current = snapshot;
    setClearedCookLogSnapshot(snapshot);
    onRemoveCookLog(recipe.id);
    if (logSavedTimeoutRef.current !== null) {
      clearTimeout(logSavedTimeoutRef.current);
      logSavedTimeoutRef.current = null;
    }
    setCookLogDraft(null);
    announce('Cook log cleared. Undo available for 8 seconds.');
    cookLogUndoTimerRef.current = setTimeout(() => {
      cookLogUndoTimerRef.current = null;
      if (clearedCookLogSnapshotRef.current !== snapshot) return;
      clearedCookLogSnapshotRef.current = null;
      setClearedCookLogSnapshot(null);
    }, COOK_LOG_UNDO_WINDOW_MS);
  };

  const handleUndoClearCookLog = () => {
    const snapshot = clearedCookLogSnapshotRef.current;
    if (!snapshot || snapshot.recipeId !== recipe.id) return;
    clearCookLogUndoTimer();
    clearedCookLogSnapshotRef.current = null;
    setClearedCookLogSnapshot(null);
    onSaveCookLog({
      ...snapshot.entry,
      updatedAt: new Date().toISOString(),
    });
    if (
      snapshot.draftNotes !== null ||
      snapshot.draftRating !== null ||
      snapshot.draftVerdict !== null
    ) {
      setCookLogDraft({
        recipeId: snapshot.recipeId,
        notes: snapshot.draftNotes,
        rating: snapshot.draftRating,
        verdict: snapshot.draftVerdict,
        logSaved: false,
      });
    } else {
      setCookLogDraft(null);
    }
    announce('Cook log restored.');
  };

  const handleDraftNotesChange = (value: string) => {
    dismissClearedCookLogUndo();
    updateCookLogDraft({ notes: value });
  };

  const handleDraftRatingChange = (value: number) => {
    dismissClearedCookLogUndo();
    updateCookLogDraft({ rating: value });
  };

  const handleDraftVerdictChange = (value: CookLogEntry['verdict']) => {
    dismissClearedCookLogUndo();
    updateCookLogDraft({ verdict: value });
  };

  const toolbarSyncLabel = (() => {
    if (cookLogSyncStatus?.state === 'syncing') return 'Syncing…';
    if (cookLogSyncStatus?.state === 'error') return 'Sync failed';
    if (cookLogsEnabled && (savedCookLog || cookLogSyncStatus?.state === 'synced')) return 'Synced';
    if (savedCookLog) return 'Saved on device';
    return null;
  })();

  const journalSubtitle = (() => {
    const cookedPart = isCooked
      ? savedCookLog?.date === todayIso
        ? 'Cooked today'
        : `Cooked ${savedCookLog?.date || todayIso}`
      : hasCookLogContent(savedCookLog)
        ? 'Not cooked yet · Entry saved'
        : 'Not cooked yet';
    if (cookLogSyncStatus?.state === 'syncing') return `${cookedPart} · Syncing…`;
    if (cookLogSyncStatus?.state === 'error') return `${cookedPart} · Sync failed`;
    if (cookLogsEnabled) return `${cookedPart} · Synced across web and mobile`;
    return `${cookedPart} · Saved privately on this device`;
  })();

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className={`page-top-offset recipe-reading${(GHANA_TABLE_NOTE_STEPS[recipe.id] || GHANA_TABLE_CHEF_NOTES[recipe.id]) ? ' volta-recipe-spread' : ''}`}
    >
      <div className="container" style={{ paddingBottom: '5rem' }}>
        <div className="recipe-opening-back recipe-opening-toolbar" role="group" aria-label="Recipe navigation and sharing">
          <button type="button" className="recipe-opening-utility recipe-opening-return" onClick={onBack}>
            <ArrowLeft size={designFoundations.icon.size.md} aria-hidden="true" />
            Back to recipes
          </button>
          <div className="recipe-opening-actions">
            <div className="recipe-cooked-status-group">
              <button
                type="button"
                className={`recipe-opening-utility recipe-cooked-toggle${isCooked ? ' is-cooked' : ''}`}
                aria-pressed={isCooked}
                onClick={handleToggleCooked}
              >
                {isCooked && <Check size={designFoundations.icon.size.sm} aria-hidden="true" />}
                {isCooked ? 'Cooked' : 'Mark as cooked'}
              </button>
              {toolbarSyncLabel && (
                <span
                  className={`recipe-sync-status${cookLogSyncStatus?.state === 'error' ? ' is-error' : ''}`}
                >
                  {toolbarSyncLabel}
                </span>
              )}
            </div>
            <RecipeShareAction key={recipe.id} id={recipe.id} title={recipe.title} />
          </div>
        </div>

        {/* Hero Split */}
        <header className="recipe-detail-hero">
          <div className="recipe-reading-intro">
            <p className="recipe-reading-kicker">{recipe.part} · {recipe.regionLabel}</p>
            <h1>{recipe.title}</h1>
            {kitUnavailable && <p role="status" className="meta-line">This kit isn’t available right now. You can cook the recipe from scratch.</p>}

            {recipe.localName && (
              <div className="recipe-opening-language">
                <span className="meta-line">
                  {recipe.language}: <strong>{recipe.localName}</strong>
                  {recipe.pronunciation && <> <span className="phonetic-guide">({recipe.pronunciation})</span></>}
                </span>
                {recipe.pronunciation && (
                  <PronounceButton
                    term={recipe.localName || recipe.title}
                    playing={isSpeakingDish}
                    activeLabel="Stop"
                    className="icon-control"
                    iconSize={14}
                    style={{
                      padding: '0 0.75rem',
                      borderColor: isSpeakingDish ? 'var(--accent)' : undefined,
                      backgroundColor: isSpeakingDish ? 'var(--accent-soft)' : undefined,
                      color: isSpeakingDish ? 'var(--accent)' : undefined,
                    }}
                    onClick={handleToggleDishPronunciation}
                  />
                )}
              </div>
            )}

            <p className="recipe-reading-dek">
              {recipe.promise}
            </p>

            {dishComplete && <p className="meta-line" role="status">Dish complete. You can add a note in your cook log below.</p>}
            {resumeCook && (
              <div aria-label="Saved cook progress" style={{ marginBottom: '0.85rem' }}>
                <p className="meta-line">Saved here · Step {resumeCook.step} · {resumeCook.guests} {resumeCook.guests === 1 ? 'guest' : 'guests'}</p>
                <button type="button" className="btn-secondary" onClick={() => resumeCook.onResume(baseRecipe)}>Resume saved cook</button>
              </div>
            )}
            <div className="recipe-reading-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => onLaunchCookMode(recipe, effectiveGuests, unitSystem, isKitMode ? 'kit' : 'scratch')}
              >
                <ChefHat size={designFoundations.icon.size.lg} />
                Cook step-by-step
              </button>

              <div role="group" aria-label="Read the recipe" className="recipe-reading-jumps">
                <button type="button" onClick={() => jumpToReading(ingredientsHeading.current)}>Jump to ingredients</button>
                <button type="button" onClick={() => jumpToReading(methodHeading.current)}>Read the method</button>
              </div>
            </div>
            <details className="recipe-reading-more">
              <summary>More recipe actions</summary>
              <div className="recipe-reading-tools">
                {onAddToDinnerClock && (
                  <button type="button" className="btn-secondary"
                    onClick={() => onAddToDinnerClock(recipe.id, effectiveGuests, isKitMode ? 'kit' : 'scratch')}>
                    <Clock size={designFoundations.icon.size.sm} aria-hidden="true" /> Add to dinner clock
                  </button>
                )}
                <button type="button" className="btn-secondary" onClick={() => window.print()}>
                  <Printer size={designFoundations.icon.size.sm} aria-hidden="true" /> Print
                </button>
              </div>
            </details>
          </div>

          {recipe.featuredImage && (
            <div
              className="recipe-detail-media"
              style={{ viewTransitionName: `recipe-hero-${recipe.id}` }}
            >
              <DishImage
                src={recipe.featuredImage}
                alt={recipe.title}
                variant="detail"
                loading="eager"
                fetchPriority="high"
              />
              {recipe.id === 'VD-009' && <FoodSteam scene="jollof" />}
              {recipe.id === 'VD-029' && <FoodSteam scene="kelewele" />}
            </div>
          )}
        </header>

        {/* Live Specs Line */}
        <section className="recipe-specs-grid" aria-label="Dish timing and table details">
          <div>
            <div className="spec-label">Estimated time ({isKitMode ? 'Meal Kit' : 'Scratch'})</div>
            <div className="spec-value">
              {formatMinutesReadable(displayTime)}
            </div>
            {!isKitMode && timeBreakdown.passiveMinutes > 0 && (
              <div className="spec-subvalue">
                {formatMinutesReadable(timeBreakdown.activeMinutes)} active · {formatMinutesReadable(timeBreakdown.passiveMinutes)} {timeBreakdown.passiveLabel.toLowerCase()}
              </div>
            )}
          </div>
          <div>
            <div className="spec-label">Scaled for</div>
            <div className={`spec-value measure-inline tabular${isScaled ? ' ingredient-qty is-scaled' : ''}`}>
              {isKitMode ? (
                <>
                  <RollingNumber value={kitBoxes} /> {kitBoxes === 1 ? 'box' : 'boxes'} · <RollingNumber value={effectiveGuests} /> people
                </>
              ) : (
                <>
                  <RollingNumber value={guests} /> {guests === 1 ? yieldUnit.singular : yieldUnit.plural}
                </>
              )}
            </div>
            {scale === 1 && recipe.yieldText && (
              <div className="spec-subvalue">{recipe.yieldText}</div>
            )}
          </div>
          <div>
            <div className="spec-label">Heat and allergens</div>
            <div className="spec-value">
              {recipe.heat} · {recipe.allergens}
            </div>
          </div>
          <div>
            <div className="spec-label">Region &amp; units</div>
            <div className="spec-value">
              {hub.name} ({unitSystem === 'metric' ? 'Metric' : 'U.S.'})
            </div>
          </div>
          {recipe.makeAhead && (
            <div className="recipe-make-ahead-strip">
              <CalendarClock size={designFoundations.icon.size.sm} aria-hidden="true" />
              <span>
                <strong>Make ahead:</strong> {recipe.makeAhead}
              </span>
            </div>
          )}
          <p className="recipe-timing-note">{COOK_TIME_ESTIMATE_NOTE}</p>
        </section>

        {/* Unified Kitchen Journal */}
        <section
          aria-labelledby={`${referenceId}-kitchen-journal-heading`}
          className="recipe-kitchen-journal-card"
        >
          <div className="recipe-kitchen-journal-head">
            <div>
              <h2
                id={`${referenceId}-kitchen-journal-heading`}
                className="subheading"
                style={{ margin: 0 }}
              >
                Kitchen journal
              </h2>
              <p className="meta-line" style={{ margin: 'var(--space-xs) 0 0' }}>
                {journalSubtitle}
                {logSaved ? ' · Saved' : ''}
              </p>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={handleToggleCooked}
            >
              {isCooked ? 'Unmark cooked' : 'Mark as cooked'}
            </button>
          </div>

          {cookLogSyncStatus?.state === 'error' && (
            <div className="recipe-kitchen-journal-notice is-error" role="alert">
              <AlertTriangle size={designFoundations.icon.size.md} aria-hidden="true" />
              <span>{cookLogSyncStatus.error || 'Sync failed. Your changes remain on this device.'}</span>
              {onRetryCookLogSync && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => onRetryCookLogSync(recipe.id)}
                >
                  Retry
                </button>
              )}
            </div>
          )}

          {activeStorageWarning && (
            <div className="recipe-kitchen-journal-notice is-warning" role="status">
              <AlertTriangle size={designFoundations.icon.size.md} aria-hidden="true" />
              <span>{activeStorageWarning}</span>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setLocalStorageWarning(null);
                  onDismissStorageWarning?.();
                }}
              >
                Dismiss
              </button>
            </div>
          )}

          <form className="recipe-kitchen-journal-grid" onSubmit={handleSaveJournal}>
            <div className="recipe-kitchen-journal-note-col">
              <label
                htmlFor={`${referenceId}-private-note`}
                className="recipe-kitchen-journal-label"
              >
                Private kitchen note
              </label>
              <textarea
                id={`${referenceId}-private-note`}
                rows={3}
                className="search-input"
                value={notes}
                onChange={(e) => handleDraftNotesChange(e.target.value)}
                placeholder="Adjustments, salt level, preferred brands, or timing tweaks for next time."
              />
              <div className="recipe-private-notes-actions">
                <button type="submit" className="btn-primary">
                  {logSaved ? 'Saved' : 'Save entry'}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={!isDirty}
                  onClick={handleCancelDraft}
                >
                  Cancel
                </button>
              </div>
            </div>

            <div className="recipe-kitchen-journal-score-col">
              <div className="recipe-kitchen-journal-score-group">
                <div className="recipe-kitchen-journal-score-head">
                  <label
                    htmlFor={`${referenceId}-cook-score`}
                    className="recipe-kitchen-journal-label"
                  >
                    Overall cook score
                  </label>
                  <strong className="tabular">{rating} / 5</strong>
                </div>
                <input
                  id={`${referenceId}-cook-score`}
                  type="range"
                  min={1}
                  max={5}
                  value={rating}
                  onChange={(e) => handleDraftRatingChange(Number(e.target.value))}
                  style={{ accentColor: 'var(--accent)', width: '100%' }}
                />
                <ToggleGroup<CookLogEntry['verdict']>
                  className="segmented-control"
                  optionClassName="segmented-option"
                  ariaLabel="Cook log verdict"
                  value={verdict}
                  onChange={handleDraftVerdictChange}
                  options={(['Retest', 'Saved', 'House Favorite'] as const).map((v) => ({
                    value: v,
                    label: v,
                  }))}
                />
              </div>
              {savedCookLog && onRemoveCookLog && (
                <div className="recipe-kitchen-journal-clear-row">
                  <button
                    type="button"
                    className="recipe-kitchen-journal-clear"
                    onClick={handleClearCookLog}
                  >
                    Clear cook log
                  </button>
                </div>
              )}
            </div>
          </form>

          {visibleClearedCookLogSnapshot && (
            <div className="recipe-kitchen-journal-undo-bar">
              <span className="recipe-kitchen-journal-undo-message">
                Cook log cleared
              </span>
              <div className="recipe-kitchen-journal-undo-actions">
                <button
                  ref={cookLogUndoButtonRef}
                  type="button"
                  className="recipe-kitchen-journal-undo-btn"
                  onClick={handleUndoClearCookLog}
                >
                  Undo
                </button>
                <button
                  type="button"
                  className="recipe-kitchen-journal-undo-dismiss"
                  onClick={dismissClearedCookLogUndo}
                  aria-label="Dismiss notification"
                >
                  <X size={designFoundations.icon.size.md} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </section>

        {batchBarGuide && !isKitMode && (
          <section className="recipe-bar-host-card" aria-label="Large-batch bar guide">
            <div className="recipe-bar-host-header">
              <div>
                <p className="recipe-bar-host-kicker">
                  <GlassWater size={designFoundations.icon.size.sm} aria-hidden="true" />
                  {batchBarGuide.supportsSpiritOnSide ? 'The Bar · Batch & hosting guide' : 'The Bar · Batch guide'}
                </p>
                <h2 className="recipe-bar-host-title">
                  {isSpiritOnSide ? 'Zero-proof pitcher + spirit on the side' : 'Pitcher sizing & pre-dilution'}
                </h2>
              </div>
              {batchBarGuide.supportsSpiritOnSide && (
                <ToggleGroup<'prebatched' | 'spirit-on-side'>
                  className="segmented-control recipe-bar-spirit-toggle"
                  optionClassName="segmented-option"
                  ariaLabel="Cocktail service style"
                  value={isSpiritOnSide ? 'spirit-on-side' : 'prebatched'}
                  onChange={setBarServiceMode}
                  options={[
                    { value: 'prebatched', label: 'Pre-batched cocktail' },
                    { value: 'spirit-on-side', label: 'Zero-proof base + spirit on the side' },
                  ]}
                />
              )}
            </div>

            <div className="recipe-bar-host-metrics">
              <div>
                <div className="spec-label">
                  {isSpiritOnSide ? 'Zero-proof pitcher volume' : 'Estimated batch volume'}
                </div>
                <div className="spec-value measure-inline tabular">
                  {isSpiritOnSide ? batchBarGuide.zeroProofVolumeLabel : batchBarGuide.estimatedVolumeLabel}
                </div>
              </div>
              <div>
                <div className="spec-label">Recommended vessel</div>
                <div className="spec-value">
                  {isSpiritOnSide ? batchBarGuide.zeroProofVesselRecommendation : batchBarGuide.vesselRecommendation}
                </div>
              </div>
            </div>

            <p className="recipe-bar-host-note">{batchBarGuide.dilutionGuidance}</p>
            {isSpiritOnSide && (
              <p className="recipe-bar-host-note">
                <strong>Mixed-age hosting:</strong> {batchBarGuide.spiritOnSideGuidance}
              </p>
            )}
          </section>
        )}

        {/* Main Workbench: Live Scaled Ingredients + Guided Timed Steps */}
        <section className="recipe-workbench">
          {/* Left Column: Guest Scaler, Mode Switch & Ingredients */}
          <div>
            <div className="recipe-reading-ingredient-controls" style={{ display: 'grid', gap: '0.9rem', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                <h2 ref={ingredientsHeading} tabIndex={-1} className="recipe-reading-section-title">
                  Ingredients
                </h2>
                <ToggleGroup<'us' | 'metric'>
                  className="segmented-control"
                  optionClassName="segmented-option"
                  ariaLabel="Unit system"
                  value={unitSystem}
                  onChange={setUnitSystem}
                  options={[
                    { value: 'us', label: 'U.S.' },
                    { value: 'metric', label: 'Metric' },
                  ]}
                />
              </div>

              {/* Exact Yield Stepper (Scratch) or Box Count Multiplier (Box Kit Express) */}
              {isKitMode && recipe.kitMode ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-md)' }}>
                  <span className="meta-line">Box count:</span>
                  <QuantityStepper
                    className="segmented-control"
                    buttonClassName="segmented-option"
                    valueClassName="measure-inline tabular"
                    valueStyle={{ padding: 'var(--space-sm) var(--space-md)' }}
                    ariaLabel="Adjust box count"
                    value={kitBoxes}
                    min={1}
                    max={6}
                    onChange={setKitBoxes}
                    decrementLabel="Fewer boxes"
                    incrementLabel="More boxes"
                    renderValue={(val) => `${val} ${val === 1 ? 'box' : 'boxes'} · ${val * recipe.kitMode!.baseBoxServings} people`}
                    formatAnnouncement={(nextValue) =>
                      `${nextValue} ${nextValue === 1 ? 'box' : 'boxes'}, ${nextValue * recipe.kitMode!.baseBoxServings} people`
                    }
                  />
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--space-md)' }}>
                  <span className="meta-line">{yieldUnit.controlVerb}</span>
                  <QuantityStepper
                    className="segmented-control"
                    buttonClassName="segmented-option"
                    valueClassName="measure-inline tabular"
                    valueStyle={{ padding: 'var(--space-sm) var(--space-md)' }}
                    ariaLabel="Adjust guest count"
                    value={guests}
                    min={1}
                    max={40}
                    onChange={setGuests}
                    decrementLabel={yieldUnit.plural === 'people' ? 'Fewer people' : `Fewer ${yieldUnit.plural}`}
                    incrementLabel={yieldUnit.plural === 'people' ? 'More people' : `More ${yieldUnit.plural}`}
                    renderValue={(val) => `${val} ${val === 1 ? yieldUnit.singular : yieldUnit.plural}`}
                    formatAnnouncement={(nextValue) =>
                      `${nextValue} ${nextValue === 1 ? yieldUnit.singular : yieldUnit.plural}`
                    }
                  />
                </div>
              )}

              {!isKitMode && batchPresets.length > 1 && (
                <div className="recipe-batch-presets-row">
                  <span className="meta-line">Batch preset:</span>
                  <ToggleGroup<number>
                    className="recipe-batch-presets"
                    optionClassName="recipe-batch-preset-btn"
                    ariaLabel="Quick batch size"
                    value={guests}
                    onChange={setGuests}
                    options={batchPresets.map((preset) => ({
                      value: preset.servings,
                      label: preset.label,
                      ariaLabel: `${preset.label} batch (${preset.servings} ${preset.servings === 1 ? yieldUnit.singular : yieldUnit.plural})`,
                    }))}
                  />
                </div>
              )}

              {hasKit && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
                  <span className="meta-line">Prep track:</span>
                  <ToggleGroup<'scratch' | 'kit'>
                    className="segmented-control"
                    optionClassName="segmented-option"
                    ariaLabel="Scratch or Box Kit"
                    value={isKitMode ? 'kit' : 'scratch'}
                    onChange={setPrepMode}
                    options={[
                      { value: 'scratch', label: 'From scratch' },
                      { value: 'kit', label: 'Box kit express' },
                    ]}
                  />
                </div>
              )}
            </div>
            <div className="recipe-reading-tools recipe-ingredient-tools" role="group" aria-label="Grocery tools">
              {savedSizes.length > 0 && (
                <p className="meta-line recipe-fresh-list-note" id={groceryChoiceId}>
                  The Fresh list already has this recipe for {savedSizes.join(', ')} servings. Add {effectiveGuests} only if you’re shopping for another batch.
                </p>
              )}

              {savedSizes.length > 0 ? (
                <>
                  <button
                    type="button"
                    className="btn-primary"
                    aria-haspopup="dialog"
                    aria-describedby={groceryChoiceId}
                    onClick={() => onReviewRecipeGroceries([])}
                  >
                    <ShoppingBag size={designFoundations.icon.size.sm} aria-hidden="true" />
                    View saved Fresh list
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    aria-haspopup="dialog"
                    aria-describedby={groceryChoiceId}
                    onClick={() => onReviewRecipeGroceries(groceryLines().map(toFreshListItem))}
                  >
                    Add a separate batch for {effectiveGuests}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn-primary"
                  aria-haspopup="dialog"
                  onClick={() => onReviewRecipeGroceries(groceryLines().map(toFreshListItem))}
                >
                  <ShoppingBag size={designFoundations.icon.size.sm} aria-hidden="true" />
                  {isKitMode ? 'Add fresh items to Fresh list' : 'Add to Fresh list'}
                </button>
              )}

              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  onOrderGroceries({
                    mode: 'recipe',
                    title: isKitMode
                      ? `${recipe.title} (${kitBoxes} ${kitBoxes === 1 ? 'box' : 'boxes'} · ${effectiveGuests} guests)`
                      : `${recipe.title} (${effectiveGuests} guests)`,
                    servings: effectiveGuests,
                    cookTimeMinutes: displayTime,
                    imageUrl: recipe.featuredImage
                      ? `https://elorm-infra.github.io/va-dunu/${recipe.featuredImage.replace(/^\.\//, '')}`
                      : undefined,
                    instructions: activeSteps.map((s) => `${s.title}: ${s.instruction}`),
                    defaultKitProductId: recipe.kitMode?.kitProductId,
                    items: groceryLines(),
                  });
                }}
              >
                <Truck size={designFoundations.icon.size.sm} aria-hidden="true" />
                Plan store packs
              </button>
            </div>

            {isKitMode && recipe.kitMode ? (
              <div style={{ display: 'grid', gap: '1.5rem' }}>
                <div>
                  <h3 className="subheading text-fresh" style={{ marginBottom: '0.45rem' }}>
                    Included in {recipe.kitMode.kitName}{kitBoxes > 1 ? ` (${kitBoxes} boxes)` : ''}
                  </h3>
                  <ul className="ingredient-list" style={{ marginTop: 0 }}>
                    {recipe.kitMode.includedInBox.map((item) => {
                      const { quantity, rest } = splitLeadingQuantity(item);
                      return (
                        <li key={item} className="ingredient-row">
                          <div className="ingredient-main">
                            <span>{quantity ? rest : item}</span>
                            {quantity && (
                              <span className={`ingredient-qty${kitBoxes > 1 ? ' is-scaled' : ''}`}>
                                {quantity}
                              </span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div>
                  <h3 className="subheading" style={{ marginBottom: '0.45rem' }}>
                    Fresh items to pick up ({hub.name})
                  </h3>
                  <ul className="ingredient-list" style={{ marginTop: 0 }}>
                    {recipe.kitMode.freshItemsNeeded.map((item) => {
                      const { quantity, rest } = splitLeadingQuantity(item);
                      return (
                        <li key={item} className="ingredient-row">
                          <div className="ingredient-main">
                            <span>{quantity ? rest : item}</span>
                            {quantity && (
                              <span className={`ingredient-qty${kitBoxes > 1 ? ' is-scaled' : ''}`}>
                                {quantity}
                              </span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <p className="meta-line" style={{ marginTop: '0.65rem' }}>
                    {hub.localGrocersNote}
                  </p>
                </div>
              </div>
            ) : (
              (() => {
                const firstRenderedIngredientIdx =
                  isSpiritOnSide && batchBarGuide
                    ? (batchBarGuide.baseIndices[0] ?? batchBarGuide.spiritIndices[0] ?? 0)
                    : 0;
                const renderScratchIngredient = (ing: IngredientItem, idx: number) => {
                  const qty =
                    unitSystem === 'us'
                      ? formatScaledAmount(ing.usAmount, ing.usUnit, scale)
                      : formatScaledAmount(ing.metricAmount, ing.metricUnit, scale);
                  const isSubOpen = expandedSubIdx === idx;
                  const subPanelId = `${referenceId}-sub-${idx}`;
                  const showPrekeseHelp = recipe.id === 'VD-023' && ing.pantryId === 'VD-I005';
                  const isChecked = checkedSet.has(ing.name);
                  const potentWarning = getPotentScalingWarning(ing, scale);
                  const perGlassLabel = isSpiritOnSide ? spiritPerGlassByIndex.get(idx) : undefined;
                  const dependencyRecipe =
                    ing.dependencyRecipeId ? RECIPE_BY_ID[ing.dependencyRecipeId] : undefined;
                  const dependencySrText = dependencyRecipe
                    ? dependencyRecipe.title.trim().toLowerCase() === ing.name.trim().toLowerCase()
                      ? ' (open base recipe)'
                      : ` (open base recipe: ${dependencyRecipe.title})`
                    : '';
                  return (
                    <li key={ing.name} className={`ingredient-row${isChecked ? ' is-checked' : ''}`}>
                      <div className="ingredient-row-head">
                        <button
                          ref={idx === firstRenderedIngredientIdx ? firstIngredientCheckRef : undefined}
                          type="button"
                          className="ingredient-check-btn"
                          aria-pressed={isChecked}
                          aria-label={`${isChecked ? 'Uncheck' : 'Check off'} ${ing.name}`}
                          onClick={() => toggleIngredientCheck(ing.name)}
                        >
                          <span className="ingredient-check-box" aria-hidden="true">
                            {isChecked && <Check size={designFoundations.icon.size.sm} strokeWidth={designFoundations.icon.stroke.emphasis} />}
                          </span>
                        </button>
                        <div className="ingredient-main">
                          <span>
                            {dependencyRecipe ? (
                              <>
                                <span className="recipe-print-only recipe-print-ingredient-name">{ing.name}</span>
                                <a
                                  className="ingredient-dependency-link"
                                  href={`#/recipe/${encodeURIComponent(dependencyRecipe.id)}`}
                                  onClick={(event) => {
                                    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                                    event.preventDefault();
                                    onSelectRecipe(dependencyRecipe.id);
                                  }}
                                >
                                  {ing.name}
                                  <span className="sr-only">{dependencySrText}</span>
                                  <ArrowUpRight size={designFoundations.icon.size.sm} aria-hidden="true" />
                                </a>
                              </>
                            ) : (
                              ing.name
                            )}
                            {ing.optional ? ' (optional)' : ''}
                          </span>
                          <span className={`ingredient-qty${scale !== 1 ? ' is-scaled' : ''}`}>{qty}</span>
                        </div>
                      </div>

                      {perGlassLabel && (
                        <div className="ingredient-pour-note">Per glass: {perGlassLabel}</div>
                      )}

                      {potentWarning && (
                        <div className="ingredient-scale-caution">
                          <AlertTriangle size={designFoundations.icon.size.sm} aria-hidden="true" />
                          <span>{potentWarning}</span>
                        </div>
                      )}

                      {ing.prep && <div className="meta-line">{ing.prep}</div>}

                      {showPrekeseHelp && <PrekeseSubstitutions />}

                      {!showPrekeseHelp && ing.substitution && (
                        <div>
                          <button
                            type="button"
                            aria-expanded={isSubOpen}
                            aria-controls={subPanelId}
                            onClick={() => setExpandedSubIdx(isSubOpen ? null : idx)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              minHeight: 'var(--min-tap-height)',
                              border: 0,
                              background: 'transparent',
                              padding: '0.25rem 0',
                              color: 'var(--accent)',
                              fontSize: 'var(--text-sm)',
                              fontWeight: 600,
                            }}
                          >
                            {isSubOpen ? 'Hide local substitutions' : `Local substitutions (${hub.name})`}
                            <SrOnlyContext context={ing.name} separator=" for " />
                          </button>
                          {isSubOpen && (
                            <div
                              id={subPanelId}
                              style={{
                                marginTop: '0.4rem',
                                paddingLeft: '0.85rem',
                                borderLeft: '2px solid var(--border-strong)',
                                fontSize: 'var(--text-sm)',
                                color: 'var(--text-muted)',
                                display: 'grid',
                                gap: '0.25rem',
                              }}
                            >
                              <div>
                                <strong>Preferred:</strong> {ing.substitution.preferred}
                              </div>
                              <div>
                                <strong>Acceptable:</strong> {ing.substitution.acceptable}
                              </div>
                              <div>
                                <strong>Emergency:</strong> {ing.substitution.emergency}
                              </div>
                              <div>
                                <strong>Flavor note:</strong> {ing.substitution.impact}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  );
                };

                return (
                  <>
                    <div className="recipe-prep-status">
                      <span className="meta-line" role="status">
                        {checkedIngredientCount > 0
                          ? `${checkedIngredientCount} of ${recipe.ingredients.length} prepped`
                          : 'Tap items to check off while prepping'}
                      </span>
                      {checkedIngredientCount > 0 && (
                        <button
                          type="button"
                          className="recipe-prep-clear-btn"
                          onClick={clearIngredientChecks}
                        >
                          Clear checked
                        </button>
                      )}
                    </div>

                    {isSpiritOnSide && batchBarGuide ? (
                      <>
                        <h3 className="subheading recipe-ingredient-group-title">Zero-proof pitcher base</h3>
                        <ul className="ingredient-list" style={{ marginTop: 0 }}>
                          {batchBarGuide.baseIndices.map((idx) =>
                            renderScratchIngredient(recipe.ingredients[idx], idx)
                          )}
                        </ul>
                        <h3 className="subheading recipe-ingredient-group-title">Spirit station on the side</h3>
                        <ul className="ingredient-list" style={{ marginTop: 0 }}>
                          {batchBarGuide.spiritIndices.map((idx) =>
                            renderScratchIngredient(recipe.ingredients[idx], idx)
                          )}
                        </ul>
                      </>
                    ) : (
                      <ul className="ingredient-list">
                        {recipe.ingredients.map((ing, idx) => renderScratchIngredient(ing, idx))}
                      </ul>
                    )}
                  </>
                );
              })()
            )}

            {/* Cross-Merchandised Recommended Gear & Pantry */}
            {recommendedProducts.length > 0 && (
              <div className="recipe-reading-recommendations" style={{ marginTop: '2.25rem', paddingTop: '1.5rem', borderTop: '1px solid var(--border-subtle)' }}>
                <h3 className="subheading" style={{ marginBottom: '0.85rem' }}>
                  Matched kits and pantry bases
                </h3>
                <div style={{ display: 'grid', gap: '0.9rem' }}>
                  {recommendedProducts.map((prod) => {
                    const isKit = prod.category === 'Meal Kits';
                    return (
                      <div
                        key={prod.id}
                        className="recipe-recommended-row"
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '0.75rem',
                          paddingBottom: '0.85rem',
                          borderBottom: '1px solid var(--border-subtle)',
                        }}
                      >
                        <div>
                          <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>{prod.name}</div>
                          <div className="meta-line">
                            {prod.category} concept
                          </div>
                        </div>
                        <div className="recipe-recommended-actions" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', maxWidth: '100%' }}>
                          {isKit && onSelectKit && (
                            <button
                              type="button"
                              className="btn-secondary"
                              style={{ padding: '0.35rem 0.75rem' }}
                              onClick={() => onSelectKit(prod.id)}
                            >
                              Unbox<SrOnlyContext context={prod.name} separator=" " />
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ padding: '0.35rem 0.8rem' }}
                            onClick={() => {
                              const quantity =
                                isKitMode && recipe.kitMode && prod.id === recipe.kitMode.kitProductId
                                  ? kitBoxes
                                  : 1;
                              onAddToCart({
                                productId: prod.id,
                                name: prod.name,
                                category: prod.category,
                                variantLabel: prod.servingsOrSize,
                                unitPriceUsd: prod.priceUsd,
                                quantity,
                                image: prod.image,
                              });
                            }}
                          >
                            {isKitMode && recipe.kitMode && prod.id === recipe.kitMode.kitProductId && kitBoxes > 1
                              ? `Save ${kitBoxes} boxes to preview bag`
                              : 'Save to preview bag'}
                            <SrOnlyContext context={prod.name} separator=": " />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Guided Method + Live Timers */}
          <div>
            <h2 ref={methodHeading} tabIndex={-1} className="recipe-reading-section-title">
              {isKitMode ? 'Express box kit walkthrough' : 'Step-by-step method'}
            </h2>
            <p className="meta-line" style={{ marginTop: 0 }}>
              Time is guidance; color, aroma, texture, and sound determine readiness.
            </p>

            <ol className="method-list">
              {activeSteps.map((step, idx) => {
                const featureNote = !isKitMode && Boolean(step.checkpoint) && step.title === GHANA_TABLE_NOTE_STEPS[recipe.id];
                const chefNote = !isKitMode && GHANA_TABLE_CHEF_NOTES[recipe.id]?.find(note => note.step === step.title);
                const pantryNote = !isKitMode && baseWay?.step === step.title ? baseWay : undefined;
                const isActiveStep = activeStepIndex === idx;
                return (
                  <li
                    key={step.title}
                    className={`method-step${featureNote || chefNote ? ' volta-note-step' : ''}${isActiveStep ? ' is-active-step' : ''}`}
                    onClick={(event) => {
                      const target = event.target as HTMLElement | null;
                      if (target?.closest('button, a, summary, input, textarea')) return;
                      toggleActiveStep(idx);
                    }}
                  >
                    <div className="step-header">
                      <h3 className="step-title" ref={pantryNote ? tomatoBaseHeading : undefined}
                        tabIndex={pantryNote ? -1 : undefined} id={pantryNote ? 'tomato-base-method-step' : undefined}>
                        {idx + 1}. {step.title}
                      </h3>
                      {step.timerMinutes && (
                        <span className="recipe-print-only">{step.timerMinutes} min</span>
                      )}
                      <div className="recipe-step-actions">
                        <button
                          type="button"
                          className="recipe-step-pin"
                          aria-pressed={isActiveStep}
                          aria-label={isActiveStep ? `Current step, step ${idx + 1}: ${step.title}` : `Focus step ${idx + 1}: ${step.title}`}
                          onClick={() => toggleActiveStep(idx)}
                        >
                          {isActiveStep ? 'Current step' : 'Focus step'}
                        </button>
                        {step.timerMinutes && (
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ padding: '0 0.8rem' }}
                            onClick={() =>
                              onStartTimer(
                                step.timerLabel || step.title,
                                recipe.title,
                                step.timerMinutes!
                              )
                            }
                          >
                            <Timer size={designFoundations.icon.size.sm} aria-hidden="true" />
                            Start {step.timerMinutes} min timer<SrOnlyContext context={step.title} separator=" for " />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="prose" style={{ margin: 0 }}>
                      {getRecipeStepSegments(
                        baseRecipe,
                        idx,
                        isKitMode ? 'kit' : 'scratch',
                        effectiveGuests,
                        unitSystem,
                        isKitMode ? kitBoxes : undefined
                      ).map((segment, segIdx) =>
                        segment.isScaledAmount ? (
                          <span key={segIdx} className="step-scaled-qty">
                            {segment.text}
                          </span>
                        ) : (
                          segment.text
                        )
                      )}
                    </p>
                    {pantryNote && (
                      <aside className="volta-recipe-note ghana-chef-note" aria-label="Pantry note: tomato stew base">
                        <span>Pantry / One base, three ways</span>
                        <p>{pantryNote.character}</p>
                        <a href="#/recipe/VD-003">Make the tomato stew base</a>
                      </aside>
                    )}
                    {chefNote && (
                      <aside className="volta-recipe-note ghana-chef-note" aria-label={`Chef’s note: ${chefNote.title}`}>
                        <span>The Ghana Table / Optional scratch technique</span>
                        <h4>{chefNote.title}</h4>
                        <p>{chefNote.text}</p>
                        {chefNote.link && <a href={chefNote.link.href}>{chefNote.link.label}</a>}
                      </aside>
                    )}
                    {step.checkpoint && (featureNote ? (
                      <aside className="volta-recipe-note" aria-label="Cook’s margin note">
                        <span>The Ghana Table / Cook’s note</span>
                        <p>{step.checkpoint}</p>
                      </aside>
                    ) : (
                      <div className="step-checkpoint">
                        <strong>Sensory checkpoint:</strong> {step.checkpoint}
                      </div>
                    ))}
                  </li>
                );
              })}
            </ol>

            {/* Overall Success Checkpoints */}
            <div
              style={{
                marginTop: '2rem',
                padding: '1.4rem',
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
              }}
            >
              <h3 className="subheading text-fresh" style={{ marginBottom: '0.65rem' }}>
                Success checkpoints
              </h3>
              <ul style={{ margin: 0, paddingLeft: '1.25rem', display: 'grid', gap: '0.4rem' }}>
                {recipe.checkpoints.map((cp) => (
                  <li key={cp} className="prose">
                    {cp}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Meal Kit Shortcut */}
        {kitProduct && recipe.kitMode && (
          <section className="kit-upsell-strip" aria-label="Va Dunu Meal Kit shortcut">
            <div style={{ maxWidth: '640px' }}>
              <div className="subheading" style={{ color: 'var(--text-on-forest)', fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Package size={designFoundations.icon.size.lg} className="text-accent" />
                See the box-kit preview
              </div>
              <p style={{ margin: '0.35rem 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-on-forest-muted)' }}>
                <span className="measure-inline-subtle-on-forest">{kitProduct.servingsOrSize}</span> · {kitProduct.whatsInside.length} proposed pantry items · Not available to buy.
              </p>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
              {onSelectKit && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => onSelectKit(kitProduct.id)}
                >
                  <Package size={designFoundations.icon.size.sm} />
                  See what’s inside
                </button>
              )}
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setPrepMode(isKitMode ? 'scratch' : 'kit')}
              >
                {isKitMode ? 'Switch to from scratch' : 'Preview box kit steps'}
              </button>
            </div>
          </section>
        )}

        <section className="recipe-print-only recipe-print-storage">
          <h2>Holding and food safety</h2>
          <p>{recipe.holdingAndStorage}</p>
          <p>Make-ahead window: {recipe.makeAhead}</p>
        </section>

        {/* Bottom Operations Sheet */}
        <section className="recipe-screen-reference" style={{ marginTop: '3.5rem', paddingTop: '2rem', borderTop: '1px solid var(--border-subtle)' }}>
          <div className="recipe-reference-tabs tab-strip" role="tablist" aria-label="Kitchen reference">
            {REFERENCE_TABS.map(([tab, label], index) => (
              <button
                key={tab}
                ref={button => { referenceButtons.current[tab] = button; }}
                id={`${referenceId}-tab-${tab}`}
                type="button"
                role="tab"
                aria-selected={activeTab === tab}
                aria-controls={`${referenceId}-panel-${tab}`}
                tabIndex={activeTab === tab ? 0 : -1}
                className={`tab-item ${activeTab === tab ? 'active' : ''}`}
                onClick={() => setActiveTab(tab)}
                onKeyDown={event => navigateReference(event, index)}
              >
                {label}
              </button>
            ))}
          </div>

          <div {...referencePanel('failures')}>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>If this happens</th>
                    <th>Likely cause</th>
                    <th>Immediate rescue</th>
                  </tr>
                </thead>
                <tbody>
                  {recipe.failureModes.map((fm) => (
                    <tr key={fm.failure}>
                      <td>
                        <strong>{fm.failure}</strong>
                      </td>
                      <td>{fm.cause}</td>
                      <td>{fm.countermeasure}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div {...referencePanel('storage')}>
            <div style={{ display: 'grid', gap: '1.5rem', maxWidth: '760px' }}>
              <div>
                <h3 className="subheading" style={{ marginBottom: '0.4rem' }}>
                  Holding and conservative food safety
                </h3>
                <p className="prose" style={{ margin: 0 }}>
                  {recipe.holdingAndStorage}
                </p>
                <p className="meta-line" style={{ marginTop: '0.5rem' }}>
                  Make-ahead window: {recipe.makeAhead}
                </p>
              </div>
              {recipe.pairings && recipe.pairings.length > 0 && (
                <div>
                  <h3 className="subheading" style={{ marginBottom: '0.6rem' }}>
                    Complete the table with
                  </h3>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
                    {recipe.pairings.map((pairId) => {
                      const paired = RECIPE_BY_ID[pairId];
                      if (!paired) return null;
                      return (
                        <button
                          key={pairId}
                          type="button"
                          className="btn-secondary"
                          onClick={() => onSelectRecipe(paired.id)}
                        >
                          {paired.liveFire && <Flame size={designFoundations.icon.size.sm} className="text-fire" />}
                          {paired.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div {...referencePanel('research')}>
            <div style={{ display: 'grid', gap: '1.1rem', maxWidth: '760px' }}>
              <div>
                <h3 className="subheading">Culinary consensus</h3>
                <p className="prose-muted" style={{ marginTop: '0.25rem' }}>
                  {recipe.research.agreement}
                </p>
              </div>
              <div>
                <h3 className="subheading">Regional and household variations</h3>
                <p className="prose-muted" style={{ marginTop: '0.25rem' }}>
                  {recipe.research.variations}
                </p>
              </div>
              <div>
                <h3 className="subheading">Va Dunu standard</h3>
                <p className="prose-muted" style={{ marginTop: '0.25rem' }}>
                  {recipe.research.vaDunuChoice}
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
