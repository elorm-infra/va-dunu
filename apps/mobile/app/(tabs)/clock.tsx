import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Image, Platform, ScrollView, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useIsFocused, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  ALL_RECIPES,
  createDinnerClockSessionController,
  DINNER_DELAY_OPTIONS,
  buildRecipeSearchIndex,
  DINNER_PRESETS,
  dinnerRunOfShow,
  filterIndexedRecipes,
  type ClockSpeed,
  type CookingContextHandoff,
  type DinnerClock,
  type DinnerDelayMinutes,
  type OrchestratedDinnerPlan,
  type ScheduledPhase,
  formatClockFromOffset,
  formatMinutesReadable,
  formatShiftedServeTime,
  formatTimerSeconds,
  normalizeCookingContextHandoff,
  RECIPE_BY_ID,
  validateDinnerRecovery,
} from '@va-dunu/core';
import {
  AdaptiveBadge,
  AdaptiveButton,
  AdaptiveCard,
  AdaptiveField,
  AdaptivePressable,
  AdaptiveSectionHeader,
  AdaptiveSegmentedControl,
  AdaptiveSheet,
  AdaptiveStatus,
  AdaptiveStepper,
  AsankaGroovePattern,
  VaCulinaryProgressBar,
  VaText,
} from '@/src/components/NativePrimitives';
import { sharedNativeStyles, triggerHaptic } from '@/src/components/nativePrimitiveHelpers';
import { MobileStepTimerChip } from '@/src/components/MobileStepTimerChip';
import { resolveDishImage } from '@/src/assets/dishImages';
import { useMobileSpeech } from '@/src/hooks/useMobileSpeech';
import { useAppState, type PendingDinnerClockHandoff } from '@/src/state/appState';
import { BRAND_FONTS, IS_ANDROID, designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';
import {
  addDinnerDishSelection,
  buildDinnerFreshListItems,
  buildDinnerGroceryLines,
  findMatchingPresetId,
  getBuyableManifest,
  groupBuyableManifestBySection,
  MAX_DINNER_DISHES,
  MIN_DINNER_DISHES,
  removeDinnerDishSelection,
} from '@/src/utils/dinnerClockLineup';
import {
  useDinnerClockControls,
  useDinnerClockSession,
  useDinnerClockSnapshot,
} from '@/src/utils/useDinnerClock';

const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const LIVE_DINNER_STORAGE_KEY = 'va-dunu-mobile-live-dinner-v1';
const MOBILE_RECOVERY_PATH = 'mobile:clock';
const INDEXED_RECIPES = buildRecipeSearchIndex(ALL_RECIPES);

export default function DinnerClockTabScreen() {
  const router = useRouter();
  const isFocused = useIsFocused();
  const t = useVaDunuTheme();
  const {
    hub,
    startTimer,
    prepareGroceryRequest,
    addMarketItems,
    pendingDinnerClockHandoff,
    clearDinnerClockHandoff,
  } = useAppState();
  const { speak, stop } = useMobileSpeech();

  const [draftTime, setDraftTime] = useState('19:00');
  const validTime = CLOCK_TIME.test(draftTime);
  const [prepExpanded, setPrepExpanded] = useState(false);
  const [inspectedPhaseId, setInspectedPhaseId] = useState<string | null>(null);
  const [addDishOpen, setAddDishOpen] = useState(false);
  const [addDishQuery, setAddDishQuery] = useState('');
  const deferredAddDishQuery = useDeferredValue(addDishQuery);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [freshListSaved, setFreshListSaved] = useState<{ message: string; tableKey: string } | null>(null);
  const [liveHandoffConfirm, setLiveHandoffConfirm] = useState<PendingDinnerClockHandoff | null>(null);
  const [replacePromptDish, setReplacePromptDish] = useState<CookingContextHandoff | null>(null);
  const [handoffNotice, setHandoffNotice] = useState<string | null>(null);
  const lastHandledHandoffNonceRef = useRef<number | null>(null);

  const [controller] = useState(() =>
    createDinnerClockSessionController({
      initialSelections: DINNER_PRESETS[0].dishes,
      initialGuests: DINNER_PRESETS[0].defaultGuests,
      initialServeTime: '19:00',
      unitSystem: hub.defaultUnit,
      isActive: isFocused,
      getPath: () => MOBILE_RECOVERY_PATH,
      persistence: {
        load: async (path, now) => {
          const raw = await AsyncStorage.getItem(LIVE_DINNER_STORAGE_KEY);
          if (!raw) return null;
          const parsed: unknown = JSON.parse(raw);
          const valid = validateDinnerRecovery(
            parsed,
            path,
            now,
            (id) => Object.hasOwn(RECIPE_BY_ID, id)
          );
          if (!valid) {
            await AsyncStorage.removeItem(LIVE_DINNER_STORAGE_KEY);
          }
          return valid;
        },
        save: (payload) => {
          if (payload === null) {
            void AsyncStorage.removeItem(LIVE_DINNER_STORAGE_KEY).catch(() => {});
          } else {
            void AsyncStorage.setItem(LIVE_DINNER_STORAGE_KEY, JSON.stringify(payload)).catch(() => {});
          }
        },
      },
      alerts: {
        onFinish: () => {
          triggerHaptic('success');
        },
      },
      speech: {
        speak: (text, opts) => {
          speak(text, { ...opts, rate: 0.96 });
        },
        stop: () => stop(),
      },
      subscribeWake: (onWake) => {
        const sub = AppState.addEventListener('change', (nextState) => {
          if (nextState === 'active') onWake();
        });
        if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof window !== 'undefined') {
          const handleWebWake = () => {
            if (document.visibilityState === 'hidden') return;
            onWake();
          };
          document.addEventListener('visibilitychange', handleWebWake);
          window.addEventListener('pageshow', handleWebWake);
          return () => {
            sub.remove();
            document.removeEventListener('visibilitychange', handleWebWake);
            window.removeEventListener('pageshow', handleWebWake);
          };
        }
        return () => sub.remove();
      },
    })
  );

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
    totalClockSeconds: totalSeconds,
    clock,
    runStarted,
    delayOpen,
    delayMinutes,
    savedDinner,
    recoveryNotice,
    catchUpPhases,
    voiceEnabled: voiceOn,
  } = session;

  const { speed } = useDinnerClockControls(clock, isFocused);

  useEffect(() => {
    controller.connect();
    return () => {
      controller.dispose();
    };
  }, [controller]);

  useEffect(() => {
    if (isFocused) {
      clock.sync();
    }
    controller.setActive(isFocused);
  }, [controller, clock, isFocused]);

  useEffect(() => {
    controller.updateAdapters({
      speech: {
        speak: (text, opts) => {
          speak(text, { ...opts, rate: 0.96 });
        },
        stop: () => stop(),
      },
    });
  }, [controller, speak, stop]);

  useEffect(() => {
    controller.setUnitSystem(hub.defaultUnit);
  }, [controller, hub.defaultUnit]);

  const showLiveSummary = runStarted && speed === 1;

  const buyableManifest = useMemo(
    () => getBuyableManifest(plan.consolidatedIngredients),
    [plan.consolidatedIngredients]
  );

  const manifestGroups = useMemo(
    () => groupBuyableManifestBySection(plan.consolidatedIngredients),
    [plan.consolidatedIngredients]
  );

  const activePresetId = useMemo(
    () => findMatchingPresetId(selections, DINNER_PRESETS),
    [selections]
  );

  const selectedRecipeIds = useMemo(
    () => new Set(selections.map((s) => s.recipeId)),
    [selections]
  );

  const availableRecipes = useMemo(() => {
    const matched = filterIndexedRecipes(INDEXED_RECIPES, deferredAddDishQuery, ALL_RECIPES);
    return matched.filter((recipe) => !selectedRecipeIds.has(recipe.id));
  }, [deferredAddDishQuery, selectedRecipeIds]);

  const currentTableKey = useMemo(
    () =>
      `${guests}:${hub.defaultUnit}:${selections.map((s) => `${s.recipeId}:${s.mode}`).join(',')}`,
    [guests, hub.defaultUnit, selections]
  );

  const activeFreshListNotice =
    freshListSaved && freshListSaved.tableKey === currentTableKey ? freshListSaved.message : null;

  // Semantic, AA-safe Gantt lane palettes derived strictly from theme tokens (zero raw hexes)
  const lanePalettes = [
    { fill: t.accent, ink: t.accentInk },
    { fill: t.freshOnForest, ink: t.bgForest },
    { fill: t.gold, ink: t.mode === 'dark' ? t.bgForest : t.textOnForest },
    { fill: t.clay, ink: t.mode === 'dark' ? t.bgForest : t.textOnForest },
  ];

  const resetPlanClock = useCallback(() => {
    setInspectedPhaseId(null);
    setLiveHandoffConfirm(null);
    controller.resetClock({ stopSpeech: true });
  }, [controller]);

  const announceHandoff = useCallback((message: string) => {
    setHandoffNotice(message);
    if (Platform.OS !== 'web') {
      AccessibilityInfo.announceForAccessibility(message);
    }
  }, []);

  const applyDishWhenIdle = useCallback(
    (dish: CookingContextHandoff) => {
      const normalized = normalizeCookingContextHandoff(
        dish,
        (recipeId) => (Object.hasOwn(RECIPE_BY_ID, recipeId) ? RECIPE_BY_ID[recipeId] : undefined)
      );
      if (!normalized) return;
      const recipe = RECIPE_BY_ID[normalized.recipeId];
      if (!recipe) return;

      const current = controller.getSnapshot();
      const currentSelections = current.selections;
      const existing = currentSelections.find((item) => item.recipeId === recipe.id);
      if (existing) {
        setReplacePromptDish(null);
        const modeChanged = existing.mode !== normalized.mode;
        const guestsChanged = current.guests !== normalized.guests;
        if (modeChanged || guestsChanged) {
          resetPlanClock();
          if (modeChanged) {
            controller.setSelections(
              currentSelections.map((item) =>
                item.recipeId === recipe.id ? { ...item, mode: normalized.mode } : item
              )
            );
          }
          if (guestsChanged) {
            controller.setGuests(normalized.guests);
          }
          announceHandoff(
            `Updated ${recipe.title} to ${normalized.mode === 'kit' ? 'Box kit' : 'Scratch'} mode for ${normalized.guests} ${normalized.guests === 1 ? 'guest' : 'guests'}.`
          );
        } else {
          announceHandoff(
            `${recipe.title} is already in your dinner clock for ${normalized.guests} ${normalized.guests === 1 ? 'guest' : 'guests'}.`
          );
        }
        return;
      }

      if (currentSelections.length < MAX_DINNER_DISHES) {
        setReplacePromptDish(null);
        resetPlanClock();
        controller.setSelections([
          ...currentSelections,
          { recipeId: recipe.id, mode: normalized.mode },
        ]);
        controller.setGuests(normalized.guests);
        announceHandoff(
          `Added ${recipe.title} for ${normalized.guests} ${normalized.guests === 1 ? 'guest' : 'guests'} (${currentSelections.length + 1} of ${MAX_DINNER_DISHES} dishes).`
        );
        return;
      }

      setReplacePromptDish(normalized);
      announceHandoff(
        `Your dinner clock already has ${MAX_DINNER_DISHES} dishes. Choose a dish to replace with ${recipe.title}, or cancel.`
      );
    },
    [controller, resetPlanClock, announceHandoff]
  );

  useEffect(() => {
    if (!pendingDinnerClockHandoff) return;
    if (lastHandledHandoffNonceRef.current === pendingDinnerClockHandoff.nonce) return;
    lastHandledHandoffNonceRef.current = pendingDinnerClockHandoff.nonce;

    const normalized = normalizeCookingContextHandoff(
      pendingDinnerClockHandoff.dish,
      (recipeId) => (Object.hasOwn(RECIPE_BY_ID, recipeId) ? RECIPE_BY_ID[recipeId] : undefined)
    );
    clearDinnerClockHandoff(pendingDinnerClockHandoff.nonce);
    if (!normalized) return;

    const current = controller.getSnapshot();
    if (current.runStarted) {
      const recipe = RECIPE_BY_ID[normalized.recipeId];
      if (!recipe) return;
      setReplacePromptDish(null);
      setLiveHandoffConfirm({
        dish: normalized,
        nonce: pendingDinnerClockHandoff.nonce,
      });
      announceHandoff(
        `Your live dinner clock is still running. Confirm whether to stop it to add ${recipe.title}.`
      );
      return;
    }

    setLiveHandoffConfirm(null);
    applyDishWhenIdle(normalized);
  }, [pendingDinnerClockHandoff, controller, clearDinnerClockHandoff, applyDishWhenIdle, announceHandoff]);

  const handleDismissLiveHandoff = () => {
    setLiveHandoffConfirm(null);
    announceHandoff('Keeping your live dinner clock running.');
  };

  const handleConfirmLiveHandoff = () => {
    const pending = liveHandoffConfirm;
    if (!pending) return;
    triggerHaptic('light');
    setLiveHandoffConfirm(null);
    resetPlanClock();
    applyDishWhenIdle(pending.dish);
  };

  const handleReplaceDish = (targetRecipeId: string) => {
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
    const nextGuests = replacePromptDish.guests;
    triggerHaptic('light');
    setReplacePromptDish(null);
    resetPlanClock();
    controller.setSelections(nextSelections);
    controller.setGuests(nextGuests);
    announceHandoff(
      replacedRecipe
        ? `Replaced ${replacedRecipe.title} with ${incomingRecipe.title} for ${nextGuests} ${nextGuests === 1 ? 'guest' : 'guests'}.`
        : `Added ${incomingRecipe.title} for ${nextGuests} ${nextGuests === 1 ? 'guest' : 'guests'}.`
    );
  };

  const liveHandoffRecipe = liveHandoffConfirm ? RECIPE_BY_ID[liveHandoffConfirm.dish.recipeId] ?? null : null;
  const replaceIncomingRecipe = replacePromptDish ? RECIPE_BY_ID[replacePromptDish.recipeId] ?? null : null;

  function restoreSavedDinner() {
    void controller.restoreSavedDinner().then((result) => {
      if (result.ok) {
        setDraftTime(controller.getSnapshot().serveTime);
      }
    });
  }

  function toggleRun() {
    controller.toggleRun();
  }

  function applyDelay() {
    if (controller.applyDelay()) {
      triggerHaptic('light');
    }
  }

  const handleToggleDishMode = (recipeId: string) => {
    if (runStarted) return;
    if (controller.toggleDishMode(recipeId)) {
      triggerHaptic('light');
      setInspectedPhaseId(null);
    }
  };

  const handleRemoveDish = (recipeId: string) => {
    const next = removeDinnerDishSelection(selections, recipeId, runStarted);
    if (!next) return;
    triggerHaptic('light');
    resetPlanClock();
    controller.setSelections(next);
  };

  const handleAddDish = (recipeId: string) => {
    const next = addDinnerDishSelection(selections, recipeId, runStarted);
    if (!next) return;
    triggerHaptic('light');
    resetPlanClock();
    controller.setSelections(next);
    setAddDishOpen(false);
    setAddDishQuery('');
  };

  const handleToggleManifestSection = (section: string) => {
    triggerHaptic('light');
    setCollapsedSections((prev) => ({ ...prev, [section]: !prev[section] }));
  };

  const handleSaveToFreshList = () => {
    const items = buildDinnerFreshListItems(plan.consolidatedIngredients, guests);
    if (items.length === 0) return;
    addMarketItems(items);
    triggerHaptic('success');
    const message = `Saved ${items.length} ${items.length === 1 ? 'item' : 'items'} to your Fresh List.`;
    setFreshListSaved({ message, tableKey: currentTableKey });
    if (Platform.OS !== 'web') {
      AccessibilityInfo.announceForAccessibility(message);
    }
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: t.bgPage }}
      contentContainerStyle={{ padding: f.space.lg, gap: f.space.lg, paddingBottom: f.space.section }}
    >
      {/* Saved Live Dinner Recovery Banner */}
      {savedDinner && !runStarted && (
        <AdaptiveCard tone="paper" style={{ gap: f.space.sm }}>
          <VaText role="title" tone="primary">
            Continue your dinner
          </VaText>
          <VaText role="small" tone="muted">
            Restore the last live clock saved on this device, or start a new plan.
          </VaText>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            <AdaptiveButton
              style={{ flex: 1 }}
              label="Restore live dinner"
              iconName="play"
              onPress={restoreSavedDinner}
            />
            <AdaptiveButton
              variant="secondary"
              label="Start a new plan"
              onPress={resetPlanClock}
            />
          </View>
        </AdaptiveCard>
      )}

      {recoveryNotice !== '' && (
        <VaText role="caption" tone="muted" accessibilityLiveRegion="polite">
          {recoveryNotice}
        </VaText>
      )}

      {liveHandoffConfirm && runStarted && liveHandoffRecipe && (
        <AdaptiveCard tone="paper" style={{ gap: f.space.sm }}>
          <VaText role="title" tone="primary">
            {`Live clock running — add ${liveHandoffRecipe.title}?`}
          </VaText>
          <VaText role="small" tone="muted">
            {`Your dinner countdown is still ticking. Keep cooking as planned, or stop the live clock to update your table for ${liveHandoffConfirm.dish.guests} ${liveHandoffConfirm.dish.guests === 1 ? 'guest' : 'guests'}.`}
          </VaText>
          <View style={{ flexDirection: 'row', gap: f.space.sm, flexWrap: 'wrap' }}>
            <AdaptiveButton
              style={{ flex: 1 }}
              label="Keep live clock"
              onPress={handleDismissLiveHandoff}
            />
            <AdaptiveButton
              variant="secondary"
              style={{ flex: 1 }}
              label={`Stop clock and add ${liveHandoffRecipe.title}`}
              onPress={handleConfirmLiveHandoff}
            />
          </View>
        </AdaptiveCard>
      )}

      {replacePromptDish && !runStarted && replaceIncomingRecipe && (
        <AdaptiveCard tone="paper" style={{ gap: f.space.sm }}>
          <VaText role="title" tone="primary">
            {`Table lineup is full (${MAX_DINNER_DISHES} of ${MAX_DINNER_DISHES} dishes)`}
          </VaText>
          <VaText role="small" tone="muted">
            {`Choose a dish to replace with ${replaceIncomingRecipe.title} (${replacePromptDish.guests} ${replacePromptDish.guests === 1 ? 'guest' : 'guests'}), or cancel to keep your current four dishes.`}
          </VaText>
          <View style={{ gap: f.space.sm }}>
            {plan.dishes.map((entry) => (
              <AdaptiveButton
                key={entry.recipe.id}
                variant="secondary"
                fullWidth
                label={`Replace ${entry.recipe.title}`}
                onPress={() => handleReplaceDish(entry.recipe.id)}
              />
            ))}
            <AdaptiveButton
              fullWidth
              label="Cancel"
              onPress={() => {
                setReplacePromptDish(null);
                announceHandoff('Kept your current four dishes.');
              }}
            />
          </View>
        </AdaptiveCard>
      )}

      {handoffNotice && (
        <VaText role="caption" tone="muted" accessibilityLiveRegion="polite">
          {handoffNotice}
        </VaText>
      )}

      {/* Live Now / Next / Serve Summary */}
      {showLiveSummary && (
        <MobileLiveSummary
          clock={clock}
          isActive={isFocused}
          phases={plan.phases}
          serveTime={serveTime}
          serveShift={serveShift}
          serveLabel={serveLabel}
          delayOpen={delayOpen}
          delayMinutes={delayMinutes}
          onDelayOpenChange={(open) => controller.setDelayOpen(open)}
          onDelayMinutesChange={(mins) => controller.setDelayMinutes(mins)}
          onApplyDelay={applyDelay}
          onInspectPhase={setInspectedPhaseId}
        />
      )}

      {/* Curated Multi-Dish Blueprints */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {DINNER_PRESETS.map((p) => {
          const active = p.id === activePresetId;
          return (
            <AdaptivePressable
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={p.name}
              selected={active}
              disabled={runStarted}
              onPress={() => {
                if (runStarted) return;
                triggerHaptic('light');
                resetPlanClock();
                controller.setSelections(p.dishes);
                controller.setGuests(p.defaultGuests);
              }}
              style={{
                justifyContent: 'center',
                paddingHorizontal: 14,
                paddingVertical: 9,
                borderRadius: IS_ANDROID ? 20 : 10,
                backgroundColor: active ? t.bgForest : t.bgPaper,
                borderWidth: 1,
                borderColor: active ? t.bgForest : t.borderSubtle,
              }}
            >
              <VaText
                role="caption"
                tone={active ? 'onForest' : 'primary'}
                style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
              >
                {p.name}
              </VaText>
            </AdaptivePressable>
          );
        })}
      </ScrollView>

      {/* Compact Table & Service Settings */}
      <AdaptiveCard tone="paper" style={{ gap: f.space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ flex: 1, gap: 6 }}>
            <VaText role="caption" tone="muted" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
              Guests
            </VaText>
            <AdaptiveStepper
              value={guests}
              min={1}
              max={40}
              unitLabel="guest count"
              onChange={(value) => { resetPlanClock(); controller.setGuests(value); }}
              formatValue={(n) => String(n)}
            />
          </View>

          <View style={{ width: 98, gap: 6 }}>
            <VaText role="caption" tone="muted" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
              Serve hot
            </VaText>
            <AdaptiveField
              label="Serve hot"
              hideLabel
              accessibilityLabel="Serve time in 24-hour format"
              accessibilityHint={!validTime ? `Enter a valid time from 00:00 to 23:59. The plan still uses ${serveTime}.` : undefined}
              invalid={!validTime}
              value={draftTime}
              placeholder="19:00"
              maxLength={5}
              onChangeText={(value) => {
                setDraftTime(value);
                if (CLOCK_TIME.test(value)) controller.setServeTime(value);
              }}
              inputStyle={[
                sharedNativeStyles.tabular,
                {
                  paddingHorizontal: 10,
                  fontFamily: BRAND_FONTS.bodySemiBold,
                  textAlign: 'center',
                },
              ]}
            />
          </View>
        </View>
        {!validTime && (
          <VaText role="caption" tone="danger" accessibilityLiveRegion="polite">
            Error: Enter a valid time from 00:00 to 23:59. The plan still uses {serveTime}.
          </VaText>
        )}

        {/* Horizontal Photo-Led Dish Lineup Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 10, paddingTop: 2 }}
        >
          {plan.dishes.map((entry, idx) => {
            const lane = lanePalettes[idx % lanePalettes.length];
            const hasKit = Boolean(RECIPE_BY_ID[entry.recipe.id]?.kitMode);
            const finishOffset =
              entry.recipe.part === 'The Bar' || entry.recipe.part === 'Foundations' ? 12 : 0;
            const startAt = formatClockFromOffset(
              serveHour,
              serveMinute,
              -(entry.effectiveMinutes + finishOffset)
            );
            return (
              <View
                key={entry.recipe.id}
                style={{
                  width: 204,
                  padding: 10,
                  borderRadius: f.radius.md,
                  backgroundColor: t.surfaceTinted,
                  borderWidth: 1,
                  borderColor: t.borderHairline,
                  gap: 8,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: f.space.sm }}>
                  <View
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: f.radius.sm,
                      overflow: 'hidden',
                      backgroundColor: t.bgForest,
                    }}
                  >
                    <Image
                      source={resolveDishImage(entry.recipe.featuredImage)}
                      style={{ width: 42, height: 42 }}
                      resizeMode="cover"
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: f.space.xs }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: f.space.xs }}>
                      <View
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: f.radius.pill,
                          backgroundColor: lane.fill,
                        }}
                      />
                      <VaText role="caption" tone="primary" numberOfLines={1} style={{ flex: 1, fontFamily: BRAND_FONTS.bodySemiBold }}>
                        {entry.recipe.title}
                      </VaText>
                    </View>
                    <VaText role="caption" tone="muted" tabular>
                      Start {startAt} · {entry.effectiveMinutes}m
                    </VaText>
                  </View>
                  {selections.length > MIN_DINNER_DISHES && (
                    <AdaptivePressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${entry.recipe.title}`}
                      disabled={runStarted}
                      hitSlop={8}
                      onPress={() => handleRemoveDish(entry.recipe.id)}
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: f.radius.pill,
                        backgroundColor: t.bgPaper,
                        borderWidth: 1,
                        borderColor: t.borderSubtle,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons
                        name="close"
                        size={f.icon.size.sm}
                        color={t.textMuted}
                      />
                    </AdaptivePressable>
                  )}
                </View>

                {hasKit ? (
                  <AdaptivePressable
                    accessibilityRole="button"
                    accessibilityLabel={`${entry.recipe.title}: ${entry.mode === 'kit' ? 'Box kit mode' : 'From scratch'}. Tap to switch preparation mode.`}
                    disabled={runStarted}
                    onPress={() => handleToggleDishMode(entry.recipe.id)}
                    style={{
                      minHeight: t.minTapHeight,
                      paddingHorizontal: 10,
                      borderRadius: f.radius.sm,
                      backgroundColor: entry.mode === 'kit' ? t.bgForest : t.bgPaper,
                      borderWidth: 1,
                      borderColor: entry.mode === 'kit' ? t.bgForest : t.borderSubtle,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <VaText
                      role="caption"
                      tone={entry.mode === 'kit' ? 'onForest' : 'primary'}
                      style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
                    >
                      {entry.mode === 'kit' ? 'Box kit mode' : 'From scratch'}
                    </VaText>
                    <Ionicons
                      name="swap-horizontal"
                      size={f.icon.size.sm}
                      color={entry.mode === 'kit' ? t.accentOnForest : t.textMuted}
                    />
                  </AdaptivePressable>
                ) : (
                  <View style={{ minHeight: t.minTapHeight, justifyContent: 'center' }}>
                    <VaText role="caption" tone="muted">
                      Fresh prep track
                    </VaText>
                  </View>
                )}
              </View>
            );
          })}

          {selections.length < MAX_DINNER_DISHES && (
            <AdaptivePressable
              accessibilityRole="button"
              accessibilityLabel={`Add dish to table, ${selections.length} of ${MAX_DINNER_DISHES} dishes selected`}
              disabled={runStarted}
              onPress={() => {
                if (runStarted) return;
                triggerHaptic('light');
                setAddDishQuery('');
                setAddDishOpen(true);
              }}
              style={{
                width: 124,
                padding: f.space.md,
                borderRadius: f.radius.md,
                borderWidth: 1,
                borderStyle: 'dashed',
                borderColor: t.borderStrong,
                backgroundColor: t.surfaceTinted,
                alignItems: 'center',
                justifyContent: 'center',
                gap: f.space.sm,
              }}
            >
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: f.radius.pill,
                  backgroundColor: t.bgPaper,
                  borderWidth: 1,
                  borderColor: t.borderSubtle,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="add" size={f.icon.size.lg} color={t.accent} />
              </View>
              <View style={{ alignItems: 'center', gap: f.space.xs }}>
                <VaText role="label" tone="primary" align="center">
                  Add dish
                </VaText>
                <VaText role="caption" tone="muted" tabular align="center">
                  {`(${selections.length}/${MAX_DINNER_DISHES})`}
                </VaText>
              </View>
            </AdaptivePressable>
          )}
        </ScrollView>
      </AdaptiveCard>

      {/* Collapsible Before You Start Note (keeps Master Clock above the fold) */}
      {plan.preparedIngredients.length > 0 && (
        <AdaptivePressable
          accessibilityRole="button"
          accessibilityLabel={`Before you start, ${plan.preparedIngredients.length} ${plan.preparedIngredients.length === 1 ? 'base' : 'bases'} ready`}
          expanded={prepExpanded}
          onPress={() => {
            triggerHaptic('light');
            setPrepExpanded((v) => !v);
          }}
          style={{
            paddingHorizontal: f.space.md,
            paddingVertical: 11,
            borderRadius: f.radius.md,
            backgroundColor: t.surfaceTinted,
            borderWidth: 1,
            borderColor: t.borderHairline,
            borderLeftWidth: 3,
            borderLeftColor: t.clay,
            gap: 6,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <VaText role="label" tone="primary">
              Before you start ({plan.preparedIngredients.length} {plan.preparedIngredients.length === 1 ? 'base' : 'bases'} ready)
            </VaText>
            <Ionicons
              name={prepExpanded ? 'chevron-up' : 'chevron-down'}
              size={f.icon.size.md}
              color={t.textMuted}
            />
          </View>
          {prepExpanded && (
            <VaText role="caption" tone="muted">
              Have {plan.preparedIngredients.join(', ')} ready before starting the countdown.
            </VaText>
          )}
        </AdaptivePressable>
      )}

      {/* Live Master Dinner Clock Deck */}
      <MobileLiveClockDeck
        clock={clock}
        isActive={isFocused}
        plan={plan}
        totalSeconds={totalSeconds}
        serveHour={serveHour}
        serveMinute={serveMinute}
        serveLabel={serveLabel}
        validTime={validTime}
        runStarted={runStarted}
        voiceOn={voiceOn}
        inspectedPhaseId={inspectedPhaseId}
        catchUpPhases={catchUpPhases}
        lanePalettes={lanePalettes}
        onToggleRun={toggleRun}
        onReset={resetPlanClock}
        onSelectSpeed={(nextSpeed) => {
          if (runStarted) return;
          controller.setSpeed(nextSpeed);
        }}
        onDismissCatchUp={() => controller.dismissCatchUp()}
        onToggleVoice={() => {
          triggerHaptic('light');
          controller.toggleVoice();
        }}
        onSelectInspectedPhase={setInspectedPhaseId}
        onStartTimer={startTimer}
      />

      {/* Store-Ready Combined Grocery Manifest + One-Tap Grocer Delivery */}
      <AdaptiveCard tone="paper" style={{ gap: f.space.md }}>
        <AdaptiveSectionHeader
          title={`Store-ready grocery list (${guests} guests · ${buyableManifest.length} ${buyableManifest.length === 1 ? 'item' : 'items'})`}
          description={`Converted to real store pack sizes in ${hub.defaultUnit === 'metric' ? 'metric' : 'U.S.'} measures${
            plan.mergedLinesCount > 0 ? ` · ${plan.mergedLinesCount} shared lines totaled` : ''
          }.`}
        />

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: f.space.sm }}>
          <AdaptiveButton
            size="sm"
            style={{ flex: 1, minWidth: 148 }}
            label="Build grocery list"
            iconName="cart-outline"
            onPress={() => {
              const requestId = prepareGroceryRequest({
                mode: 'shopping_list',
                title: `Va Dunu Dinner Table (${selections.length} dishes · ${guests} guests)`,
                servings: guests,
                cookTimeMinutes: plan.totalLeadMinutes,
                defaultKitProductId: plan.recommendedKitProductIds[0],
                items: buildDinnerGroceryLines(plan.consolidatedIngredients, guests),
              });
              router.push({ pathname: '/grocery', params: { requestId } });
            }}
          />
          <AdaptiveButton
            size="sm"
            style={{ flex: 1, minWidth: 148 }}
            variant="secondary"
            label={activeFreshListNotice ? 'Saved to fresh list' : 'Save to fresh list'}
            iconName={activeFreshListNotice ? 'checkmark-circle-outline' : 'bookmark-outline'}
            onPress={handleSaveToFreshList}
          />
        </View>

        {activeFreshListNotice && (
          <View style={{ gap: f.space.sm }}>
            <AdaptiveStatus
              tone="success"
              title={activeFreshListNotice}
              detail="Review or check off items anytime in your Fresh List."
            />
            <AdaptiveButton
              variant="secondary"
              size="sm"
              label="View Fresh List"
              iconName="basket-outline"
              onPress={() => router.push({ pathname: '/bag', params: { tab: 'market' } })}
            />
          </View>
        )}

        <View style={{ gap: f.space.md }}>
          {manifestGroups.map((group) => {
            const isCollapsed = Boolean(collapsedSections[group.section]);
            const countLabel = `${group.items.length} ${group.items.length === 1 ? 'item' : 'items'}`;
            return (
              <View
                key={group.section}
                style={{
                  borderRadius: f.radius.md,
                  borderWidth: 1,
                  borderColor: t.borderHairline,
                  backgroundColor: t.surfaceTinted,
                  overflow: 'hidden',
                }}
              >
                <AdaptivePressable
                  accessibilityRole="button"
                  accessibilityLabel={`${group.section}, ${countLabel}`}
                  expanded={!isCollapsed}
                  onPress={() => handleToggleManifestSection(group.section)}
                  style={{
                    minHeight: t.minTapHeight,
                    paddingHorizontal: f.space.md,
                    paddingVertical: f.space.sm,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: f.space.sm,
                  }}
                >
                  <VaText role="label" tone="primary" style={{ flex: 1 }}>
                    {group.section}
                  </VaText>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: f.space.sm }}>
                    <VaText role="caption" tone="muted" tabular>
                      {countLabel}
                    </VaText>
                    <Ionicons
                      name={isCollapsed ? 'chevron-down' : 'chevron-up'}
                      size={f.icon.size.md}
                      color={t.textMuted}
                    />
                  </View>
                </AdaptivePressable>

                {!isCollapsed && (
                  <View
                    style={{
                      backgroundColor: t.bgPaper,
                      paddingHorizontal: f.space.md,
                      borderTopWidth: Math.max(t.separatorWidth, 1),
                      borderTopColor: t.borderHairline,
                    }}
                  >
                    {group.items.map((ing, idx) => (
                      <View
                        key={`${ing.marketSection}-${ing.name}`}
                        style={{
                          paddingVertical: f.space.sm,
                          borderBottomWidth:
                            idx < group.items.length - 1 ? Math.max(t.separatorWidth, 1) : 0,
                          borderBottomColor: t.borderHairline,
                          gap: f.space.xs,
                        }}
                      >
                        <View
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: f.space.sm,
                          }}
                        >
                          <VaText
                            role={ing.mergedAcrossDishes ? 'label' : 'small'}
                            tone="primary"
                            style={{ flex: 1 }}
                          >
                            {ing.retailPack.retailName}
                          </VaText>
                          <View
                            style={{
                              paddingHorizontal: f.space.sm,
                              paddingVertical: f.space.xs,
                              borderRadius: f.radius.sm,
                              backgroundColor: t.measureChangedBg,
                              borderWidth: 1,
                              borderColor: t.borderHairline,
                            }}
                          >
                            <VaText role="measure" tone="measure">
                              {ing.retailPack.retailSummary}
                            </VaText>
                          </View>
                        </View>
                        <VaText role="caption" tone="muted">
                          Recipe needs{' '}
                          <VaText
                            role="caption"
                            tone="measure"
                            tabular
                            style={{ fontFamily: BRAND_FONTS.bodyBold }}
                          >
                            {ing.amountSummary}
                          </VaText>{' '}
                          · {ing.sourceDishes.join(', ')}
                          {ing.retailPack.pantryStatus === 'pantry_staple' ? ' · Pantry staple' : ''}
                        </VaText>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      </AdaptiveCard>

      {/* Add Dish Recipe Picker Bottom Sheet */}
      {addDishOpen && !runStarted && (
        <AdaptiveSheet
          visible
          onClose={() => setAddDishOpen(false)}
          title={`Add dish to table (${selections.length}/${MAX_DINNER_DISHES})`}
          subtitle="Pick any recipe to synchronize on your Dinner Clock"
          closeAccessibilityLabel="Close add dish sheet"
        >
          <AdaptiveField
            label="Search recipes"
            hideLabel
            leadingIcon="search"
            clearable
            clearAccessibilityLabel="Clear recipe search"
            placeholder="Search Ghanaian recipes..."
            value={addDishQuery}
            onChangeText={setAddDishQuery}
          />

          {availableRecipes.length === 0 ? (
            <View style={{ paddingVertical: f.space.lg, alignItems: 'center', gap: f.space.xs }}>
              <VaText role="label" tone="primary">
                No matching recipes found
              </VaText>
              <VaText role="small" tone="muted" align="center">
                Try another search term or clear your query to browse all unselected dishes.
              </VaText>
            </View>
          ) : (
            <View>
              {availableRecipes.map((recipe, idx) => (
                <View
                  key={recipe.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: f.space.md,
                    paddingVertical: f.space.md,
                    borderBottomWidth:
                      idx < availableRecipes.length - 1 ? Math.max(t.separatorWidth, 1) : 0,
                    borderBottomColor: t.borderHairline,
                  }}
                >
                  <View
                    style={{
                      flex: 1,
                      minWidth: 0,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: f.space.md,
                    }}
                  >
                    <View
                      style={{
                        width: 56,
                        height: 56,
                        borderRadius: f.radius.sm,
                        overflow: 'hidden',
                        backgroundColor: t.bgForest,
                      }}
                    >
                      <Image
                        source={resolveDishImage(recipe.featuredImage)}
                        style={{ width: 56, height: 56 }}
                        resizeMode="cover"
                      />
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: f.space.xs }}>
                      <VaText role="bodyStrong" tone="primary" numberOfLines={1}>
                        {recipe.title}
                      </VaText>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: f.space.sm,
                        }}
                      >
                        <VaText role="caption" tone="muted" tabular>
                          {`${recipe.totalMinutes}m`}
                        </VaText>
                        <AdaptiveBadge
                          label={recipe.kitMode ? 'Kit available' : 'Fresh prep'}
                          tone={recipe.kitMode ? 'fresh' : 'neutral'}
                        />
                      </View>
                    </View>
                  </View>

                  <AdaptiveButton
                    variant="secondary"
                    size="sm"
                    label="+ Add"
                    accessibilityLabel={`Add ${recipe.title} to table`}
                    disabled={runStarted || selections.length >= MAX_DINNER_DISHES}
                    onPress={() => handleAddDish(recipe.id)}
                  />
                </View>
              ))}
            </View>
          )}
        </AdaptiveSheet>
      )}
    </ScrollView>
  );
}

interface MobileLiveSummaryProps {
  clock: DinnerClock;
  isActive: boolean;
  phases: ScheduledPhase[];
  serveTime: string;
  serveShift: number;
  serveLabel: string;
  delayOpen: boolean;
  delayMinutes: DinnerDelayMinutes;
  onDelayOpenChange: (open: boolean) => void;
  onDelayMinutesChange: (mins: DinnerDelayMinutes) => void;
  onApplyDelay: () => void;
  onInspectPhase: (phaseId: string) => void;
}

function MobileLiveSummary({
  clock,
  isActive,
  phases,
  serveTime,
  serveShift,
  serveLabel,
  delayOpen,
  delayMinutes,
  onDelayOpenChange,
  onDelayMinutesChange,
  onApplyDelay,
  onInspectPhase,
}: MobileLiveSummaryProps) {
  const t = useVaDunuTheme();
  const { remainingSeconds, running } = useDinnerClockSnapshot(clock, isActive);
  const flow = useMemo(() => dinnerRunOfShow(phases, remainingSeconds), [phases, remainingSeconds]);

  return (
    <View style={{ gap: f.space.md }}>
      <AdaptiveCard tone="paper" style={{ gap: f.space.sm, borderColor: t.borderStrong }}>
        <VaText role="title" tone="primary">
          Now
        </VaText>
        {remainingSeconds === 0 ? (
          <VaText role="small" tone="muted">
            The schedule has ended.
          </VaText>
        ) : flow.now.length === 0 ? (
          <VaText role="small" tone="muted">
            No step scheduled right now.
          </VaText>
        ) : (
          <View style={{ gap: f.space.sm }}>
            {flow.now.map((phase, idx) => (
              <View
                key={phase.id}
                style={{
                  gap: 3,
                  paddingTop: idx > 0 ? f.space.sm : 0,
                  borderTopWidth: idx > 0 ? Math.max(t.separatorWidth, 1) : 0,
                  borderTopColor: t.borderHairline,
                }}
              >
                <VaText role="caption" tone="muted">
                  {phase.recipeTitle}
                </VaText>
                <VaText role="label" tone="primary">
                  {phase.stepTitle}
                </VaText>
                <VaText role="small" tone="muted">
                  {phase.instruction}
                </VaText>
              </View>
            ))}
          </View>
        )}
      </AdaptiveCard>

      <AdaptiveCard tone="paper" style={{ gap: f.space.sm }}>
        <VaText role="title" tone="primary">
          Next
        </VaText>
        {remainingSeconds === 0 || flow.next.length === 0 ? (
          <VaText role="small" tone="muted">
            No upcoming steps.
          </VaText>
        ) : (
          <View style={{ gap: f.space.sm }}>
            {flow.next.map((phase) => (
              <AdaptivePressable
                key={phase.id}
                accessibilityRole="button"
                accessibilityLabel={`Inspect ${phase.stepTitle} for ${phase.recipeTitle}`}
                onPress={() => {
                  triggerHaptic('light');
                  onInspectPhase(phase.id);
                }}
                style={{
                  minHeight: t.minTapHeight,
                  paddingHorizontal: f.space.md,
                  paddingVertical: f.space.sm,
                  borderRadius: f.radius.md,
                  backgroundColor: t.surfaceTinted,
                  borderWidth: 1,
                  borderColor: t.borderHairline,
                  justifyContent: 'center',
                  gap: 2,
                }}
              >
                <VaText role="caption" tone="muted">
                  {phase.recipeTitle}
                </VaText>
                <VaText role="label" tone="primary">
                  {phase.stepTitle}
                </VaText>
              </AdaptivePressable>
            ))}
          </View>
        )}
      </AdaptiveCard>

      <AdaptiveCard tone="paper" style={{ gap: f.space.sm }}>
        <VaText role="title" tone="primary">
          Serve
        </VaText>
        <VaText role="small" tone="primary">
          Planned serve time:{' '}
          <VaText role="label" tone="primary" tabular>
            {serveLabel}
          </VaText>
        </VaText>
        {remainingSeconds === 0 ? (
          <VaText role="small" tone="muted" accessibilityLiveRegion="polite">
            The schedule has ended. Check each dish before serving.
          </VaText>
        ) : (
          <View style={{ gap: f.space.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: f.space.sm, flexWrap: 'wrap' }}>
              <VaText role="timerCompact" tone="primary">
                {formatTimerSeconds(Math.max(0, remainingSeconds))}
              </VaText>
              <VaText role="caption" tone="muted">
                {running ? 'until planned serve' : 'remaining · clock paused'}
              </VaText>
            </View>

            <AdaptiveButton
              variant="secondary"
              label={delayOpen ? 'Close delay options' : 'Running late?'}
              onPress={() => onDelayOpenChange(!delayOpen)}
            />

            {delayOpen && (
              <View
                style={{
                  gap: f.space.sm,
                  paddingTop: f.space.sm,
                  borderTopWidth: Math.max(t.separatorWidth, 1),
                  borderTopColor: t.borderHairline,
                }}
              >
                <VaText role="caption" tone="muted">
                  Delay serve time
                </VaText>
                <View style={{ flexDirection: 'row', gap: f.space.sm }}>
                  {DINNER_DELAY_OPTIONS.map((mins) => {
                    const selected = delayMinutes === mins;
                    return (
                      <AdaptivePressable
                        key={mins}
                        accessibilityRole="button"
                        accessibilityLabel={`Delay serve time by ${mins} minutes`}
                        selected={selected}
                        onPress={() => {
                          triggerHaptic('light');
                          onDelayMinutesChange(mins);
                        }}
                        style={{
                          flex: 1,
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: f.radius.md,
                          backgroundColor: selected ? t.bgForest : t.surfaceTinted,
                          borderWidth: 1,
                          borderColor: selected ? t.bgForest : t.borderSubtle,
                        }}
                      >
                        <VaText
                          role="label"
                          tone={selected ? 'onForest' : 'primary'}
                          tabular
                        >
                          +{mins}m
                        </VaText>
                      </AdaptivePressable>
                    );
                  })}
                </View>
                <VaText role="caption" tone="muted" tabular>
                  Current: {serveLabel} · Proposed: {formatShiftedServeTime(serveTime, serveShift + delayMinutes)}
                </VaText>
                <VaText role="caption" tone="muted">
                  Reminders pause until you resume. Time spent paused counts toward the new serve target.
                </VaText>
                <View style={{ flexDirection: 'row', gap: f.space.sm }}>
                  <AdaptiveButton
                    style={{ flex: 1 }}
                    label="Apply delay"
                    onPress={onApplyDelay}
                  />
                  <AdaptiveButton
                    variant="secondary"
                    label="Keep current plan"
                    onPress={() => onDelayOpenChange(false)}
                  />
                </View>
              </View>
            )}
          </View>
        )}
      </AdaptiveCard>
    </View>
  );
}

interface MobileLiveClockDeckProps {
  clock: DinnerClock;
  isActive: boolean;
  plan: OrchestratedDinnerPlan;
  totalSeconds: number;
  serveHour: number;
  serveMinute: number;
  serveLabel: string;
  validTime: boolean;
  runStarted: boolean;
  voiceOn: boolean;
  inspectedPhaseId: string | null;
  catchUpPhases: ScheduledPhase[];
  lanePalettes: Array<{ fill: string; ink: string }>;
  onToggleRun: () => void;
  onReset: () => void;
  onSelectSpeed: (speed: ClockSpeed) => void;
  onDismissCatchUp: () => void;
  onToggleVoice: () => void;
  onSelectInspectedPhase: (phaseId: string | null) => void;
  onStartTimer: (label: string, recipeTitle: string, minutes: number) => void;
}

function MobileLiveClockDeck({
  clock,
  isActive,
  plan,
  totalSeconds,
  serveHour,
  serveMinute,
  serveLabel,
  validTime,
  runStarted,
  voiceOn,
  inspectedPhaseId,
  catchUpPhases,
  lanePalettes,
  onToggleRun,
  onReset,
  onSelectSpeed,
  onDismissCatchUp,
  onToggleVoice,
  onSelectInspectedPhase,
  onStartTimer,
}: MobileLiveClockDeckProps) {
  const t = useVaDunuTheme();
  const { remainingSeconds, running, speed } = useDinnerClockSnapshot(clock, isActive);

  const minsBeforeServe = remainingSeconds / 60;
  const elapsedPct =
    totalSeconds > 0
      ? Math.min(100, Math.max(0, ((totalSeconds - remainingSeconds) / totalSeconds) * 100))
      : 0;

  const activePhases = useMemo(
    () =>
      plan.phases.filter(
        (p) => minsBeforeServe <= p.startBeforeServe + 0.01 && minsBeforeServe > p.endBeforeServe
      ),
    [plan.phases, minsBeforeServe]
  );

  const inspectedPhase = useMemo(() => {
    if (!inspectedPhaseId) return undefined;
    return plan.phases.find((p) => p.id === inspectedPhaseId);
  }, [inspectedPhaseId, plan.phases]);

  return (
    <AdaptiveCard
      forest
      elevation="floating"
      style={{ gap: f.space.md + 2, overflow: 'hidden', position: 'relative' }}
    >
      <AsankaGroovePattern opacity={0.08} align="right" />

      <View style={{ gap: 4 }}>
        <VaText role="caption" tone="onForestMuted" tabular>
          Start {formatClockFromOffset(serveHour, serveMinute, -plan.totalLeadMinutes)} · Serve hot{' '}
          {serveLabel}
        </VaText>
        <VaText role="timer" tone="onForest" tabular style={{ marginTop: 2 }}>
          {remainingSeconds === 0 ? 'T-0:00' : `T-${formatTimerSeconds(remainingSeconds)}`}
        </VaText>
        {remainingSeconds === 0 && (
          <VaText role="small" tone="onForest" accessibilityLiveRegion="polite">
            Planned serve time reached. Check each dish before serving.
          </VaText>
        )}
        {plan.minutesSavedByKits > 0 && (
          <VaText role="caption" tone="freshOnForest" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
            This plan estimates {formatMinutesReadable(plan.minutesSavedByKits)} less lead time than cooking from scratch
          </VaText>
        )}
      </View>

      <VaCulinaryProgressBar
        forest
        progress={elapsedPct / 100}
        accessibilityLabel={`Dinner schedule ${Math.round(elapsedPct)}% elapsed`}
      />

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <AdaptiveButton
          style={{ flex: 1 }}
          fullWidth
          label={
            running
              ? 'Pause clock'
              : runStarted && remainingSeconds > 0
                ? 'Resume clock'
                : speed === 1
                  ? 'Start dinner clock'
                  : 'Start rehearsal'
          }
          disabled={(!validTime && !running) || totalSeconds <= 0}
          iconName={running ? 'pause' : 'play'}
          onPress={onToggleRun}
        />
        <AdaptiveButton
          variant="secondary"
          label="Reset"
          onPress={onReset}
        />
      </View>

      <AdaptiveSegmentedControl
        inverted
        value={String(speed)}
        onChange={(value) => onSelectSpeed(Number(value) as ClockSpeed)}
        options={[
          { value: '1', label: 'Live · 1×' },
          { value: '30', label: 'Rehearse · 30×' },
          { value: '120', label: 'Rehearse · 120×' },
        ]}
      />

      {catchUpPhases.length > 0 && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: f.space.sm,
            paddingHorizontal: f.space.md,
            paddingVertical: f.space.sm,
            borderRadius: f.radius.md,
            backgroundColor: t.bgForestElevated,
            borderWidth: 1,
            borderColor: t.borderOnForest,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: f.space.sm, flex: 1 }}>
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: t.freshOnForest,
              }}
            />
            <View style={{ flex: 1, gap: 2 }}>
              <VaText role="caption" tone="onForest" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                Synced after sleep · {catchUpPhases.length}{' '}
                {catchUpPhases.length === 1 ? 'step' : 'steps'} started while away
              </VaText>
              <VaText role="caption" tone="onForestMuted">
                {catchUpPhases.map((p) => `${p.recipeTitle}: ${p.stepTitle}`).join(' · ')}
              </VaText>
            </View>
          </View>
          <AdaptivePressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss sync notice"
            onPress={onDismissCatchUp}
            style={{
              minWidth: t.minTapHeight,
              minHeight: t.minTapHeight,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="close" size={f.icon.size.lg} color={t.textOnForestMuted} />
          </AdaptivePressable>
        </View>
      )}

      <AdaptivePressable
        accessibilityRole="button"
        accessibilityLabel={voiceOn ? 'Mute dinner voice cues' : 'Enable dinner voice cues'}
        accessibilityState={{ selected: voiceOn }}
        onPress={onToggleVoice}
        style={{
          minHeight: t.minTapHeight,
          paddingHorizontal: 14,
          borderRadius: f.radius.sm,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          backgroundColor: t.bgForestElevated,
          borderWidth: 1,
          borderColor: voiceOn ? t.freshOnForest : t.borderOnForest,
        }}
      >
        <Ionicons
          name={voiceOn ? 'volume-high' : 'volume-mute'}
          size={f.icon.size.md}
          color={voiceOn ? t.freshOnForest : t.textOnForestMuted}
        />
        <VaText
          role="small"
          tone={voiceOn ? 'freshOnForest' : 'onForest'}
          style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
        >
          {voiceOn ? 'Voice cues on' : 'Voice cues off'}
        </VaText>
      </AdaptivePressable>

      {/* Spacious Tappable 36px Multi-Track Gantt Lanes */}
      <View style={{ gap: 12, paddingTop: 4 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <VaText role="caption" tone="onForestMuted" tabular>
            {formatClockFromOffset(serveHour, serveMinute, -plan.totalLeadMinutes)}
          </VaText>
          <VaText role="caption" tone="onForestMuted">
            Tap any block to inspect
          </VaText>
          <VaText role="caption" tone="accentOnForest" tabular style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
            {formatClockFromOffset(serveHour, serveMinute, 0)}
          </VaText>
        </View>

        {plan.dishes.map((entry, idx) => {
          const lanePhases = plan.phases.filter((p) => p.recipeId === entry.recipe.id);
          const lane = lanePalettes[idx % lanePalettes.length];
          return (
            <View key={entry.recipe.id} style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: lane.fill,
                    }}
                  />
                  <VaText role="label" tone="onForest" numberOfLines={1} style={{ flex: 1 }}>
                    {entry.recipe.title}
                  </VaText>
                </View>
                <VaText role="caption" tone="onForestMuted" tabular>
                  {entry.mode === 'kit' ? 'Box kit' : 'Scratch'} · {entry.effectiveMinutes}m
                </VaText>
              </View>

              <View
                style={{
                  height: 36,
                  borderRadius: f.radius.sm + 2,
                  backgroundColor: t.bgForestElevated,
                  borderWidth: 1,
                  borderColor: t.borderOnForest,
                  overflow: 'hidden',
                  position: 'relative',
                }}
              >
                {lanePhases.map((phase, pIdx) => {
                  const leftPct =
                    ((plan.totalLeadMinutes - phase.startBeforeServe) / plan.totalLeadMinutes) * 100;
                  const widthPct = (phase.durationMinutes / plan.totalLeadMinutes) * 100;
                  const isElapsed = minsBeforeServe <= phase.endBeforeServe;
                  const isSelected = inspectedPhase?.id === phase.id;
                  const isNarrow = widthPct < 14;
                  const stepNumber = pIdx + 1;
                  return (
                    <AdaptivePressable
                      key={phase.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Step ${stepNumber}, ${phase.recipeTitle}: ${phase.stepTitle} (${phase.durationMinutes} min)${isElapsed ? ' (scheduled time passed)' : ''}`}
                      onPress={() => {
                        triggerHaptic('light');
                        onSelectInspectedPhase(phase.id);
                      }}
                      style={{
                        position: 'absolute',
                        top: 3,
                        bottom: 3,
                        left: `${leftPct}%`,
                        width: `${widthPct}%`,
                        borderRadius: 6,
                        backgroundColor: isElapsed ? t.borderOnForest : lane.fill,
                        borderWidth: isSelected ? 2 : 0,
                        borderColor: t.textOnForest,
                        paddingHorizontal: isNarrow ? 0 : 6,
                        alignItems: isNarrow ? 'center' : 'flex-start',
                        justifyContent: 'center',
                      }}
                    >
                      <VaText
                        role="caption"
                        numberOfLines={1}
                        style={{
                          fontFamily: BRAND_FONTS.bodySemiBold,
                          color: isElapsed ? t.textOnForestMuted : lane.ink,
                        }}
                      >
                        {isNarrow ? String(stepNumber) : phase.stepTitle}
                      </VaText>
                    </AdaptivePressable>
                  );
                })}
                <View
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: `${elapsedPct}%`,
                    width: 2,
                    backgroundColor: t.textOnForest,
                  }}
                />
              </View>
            </View>
          );
        })}
      </View>

      {/* Unified Live Stage OR Inspected Step Detail */}
      {inspectedPhase ? (
        <View style={{ gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: t.borderOnForest }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <VaText role="label" tone="accentOnForest" style={{ flex: 1 }}>
              Inspecting · {inspectedPhase.recipeTitle}
            </VaText>
            <AdaptivePressable
              accessibilityRole="button"
              accessibilityLabel="Back to live"
              onPress={() => {
                triggerHaptic('light');
                onSelectInspectedPhase(null);
              }}
              style={{
                paddingHorizontal: 10,
                minHeight: t.minTapHeight,
                justifyContent: 'center',
                paddingVertical: 5,
                borderRadius: f.radius.pill,
                backgroundColor: t.bgForestElevated,
                borderWidth: 1,
                borderColor: t.borderOnForest,
              }}
            >
              <VaText role="caption" tone="onForest" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                Back to live
              </VaText>
            </AdaptivePressable>
          </View>
          <View
            style={{
              padding: f.space.md,
              borderRadius: f.radius.md,
              backgroundColor: t.bgForestElevated,
              borderWidth: 1,
              borderColor: t.borderOnForest,
              gap: 5,
            }}
          >
            <VaText role="caption" tone="freshOnForest" tabular style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
              {formatClockFromOffset(serveHour, serveMinute, -inspectedPhase.startBeforeServe)} to{' '}
              {formatClockFromOffset(serveHour, serveMinute, -inspectedPhase.endBeforeServe)} ·{' '}
              {inspectedPhase.durationMinutes} min
            </VaText>
            <VaText role="label" tone="onForest">
              {inspectedPhase.stepTitle}
            </VaText>
            <VaText role="small" tone="onForestMuted">
              {inspectedPhase.instruction}
            </VaText>
            {inspectedPhase.checkpoint && (
              <View style={{ paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: t.freshOnForest, marginTop: 4 }}>
                <VaText role="caption" tone="onForest">
                  {inspectedPhase.checkpoint}
                </VaText>
              </View>
            )}
            {inspectedPhase.timerMinutes && (
              <MobileStepTimerChip
                recipeTitle={inspectedPhase.recipeTitle}
                timerLabel={inspectedPhase.stepTitle}
                timerMinutes={inspectedPhase.timerMinutes}
                onStartTimer={onStartTimer}
                surface="forest"
              />
            )}
          </View>
        </View>
      ) : activePhases.length > 0 ? (
        <View style={{ gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: t.borderOnForest }}>
          <VaText role="label" tone="freshOnForest">
            {running ? 'Scheduled now' : 'At this point in the plan'} ({activePhases.length})
          </VaText>
          {activePhases.map((phase) => (
            <View
              key={phase.id}
              style={{
                padding: f.space.md,
                borderRadius: f.radius.md,
                backgroundColor: t.bgForestElevated,
                borderWidth: 1,
                borderColor: t.borderOnForest,
                gap: 5,
              }}
            >
              <VaText role="label" tone="onForest">
                {phase.recipeTitle}: {phase.stepTitle}
              </VaText>
              <VaText role="small" tone="onForestMuted">
                {phase.instruction}
              </VaText>
              {phase.checkpoint && (
                <View style={{ paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: t.freshOnForest, marginTop: 2 }}>
                  <VaText role="caption" tone="onForest">
                    {phase.checkpoint}
                  </VaText>
                </View>
              )}
              {phase.timerMinutes && (
                <MobileStepTimerChip
                  recipeTitle={phase.recipeTitle}
                  timerLabel={phase.stepTitle}
                  timerMinutes={phase.timerMinutes}
                  onStartTimer={onStartTimer}
                  surface="forest"
                />
              )}
            </View>
          ))}
        </View>
      ) : null}
    </AdaptiveCard>
  );
}
