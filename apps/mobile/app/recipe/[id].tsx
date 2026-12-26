import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  COOK_LOG_UNDO_WINDOW_MS,
  COOK_TIME_ESTIMATE_NOTE,
  formatHubPrice,
  formatMinutesReadable,
  formatScaledAmount,
  getBatchBarGuide,
  getBatchMultiplierPresets,
  getPotentScalingWarning,
  getRecipeStepSegments,
  getRecipeTimeBreakdown,
  getRecipeYieldUnit,
  hasCookLogContent,
  isCookLogCooked,
  makeDishClipId,
  otherFreshListRecipeBatchSizes,
  PANTRY_INGREDIENTS,
  PRODUCT_BY_ID,
  RECIPE_BY_ID,
  recipeForTable,
  splitLeadingQuantity,
  toFreshListItem,
  type CookLogEntry,
  type GroceryListLine,
  type IngredientItem,
} from '@va-dunu/core';
import { resolveDishImage } from '@/src/assets/dishImages';
import { AdaptiveButton, AdaptiveCard, AdaptiveSegmentedControl, AdaptiveStepper, AsankaGroovePattern, VaGradientScrim, VaText, AdaptivePressable, AdaptiveField } from '@/src/components/NativePrimitives';
import { useMobileSpeech } from '@/src/hooks/useMobileSpeech';
import { useAppState, useCookSessions } from '@/src/state/appState';
import { BRAND_FONTS, designFoundations as f, getElevationStyle, useVaDunuTheme } from '@/src/theme/tokens';

import { MissingDestination } from '@/src/components/MissingDestination';
import { MobileStepTimerChip } from '@/src/components/MobileStepTimerChip';
import { RecipeReferenceSection } from '@/src/components/RecipeReferenceSection';
import { resolveRecipeLink, type RecipeLink } from '@/src/navigation/recipeLink';

const PREKESE_PANTRY_ITEM = PANTRY_INGREDIENTS.find((item) => item.id === 'VD-I005');

export default function RecipeDetailScreen() {
  const { id, guests, mode } = useLocalSearchParams();
  const link = resolveRecipeLink(id, guests, mode);
  if (!link) return <MissingDestination message="This recipe link is no longer available. Pick a dish in Cook." />;
  return <RecipeDetail key={[link.recipe.id, link.guests, link.mode].join(':')} link={link} />;
}

function RecipeDetail({ link }: { link: RecipeLink }) {
  const router = useRouter();
  const t = useVaDunuTheme();
  const {
    hub,
    marketItems,
    addMarketItems,
    startTimer,
    prepareGroceryRequest,
    cookLogs,
    cookLogsEnabled,
    cookLogSyncStatus,
    saveCookLog,
    removeCookLog,
    retryCookLogSync,
    prepChecksByRecipe,
    togglePrepCheck,
    clearPrepChecks,
    storageWarning,
    dismissStorageWarning,
  } = useAppState();
  const { getSessionsForRecipe, discardSession } = useCookSessions();

  const baseRecipe = link.recipe;
  const savedRecipeSessions = getSessionsForRecipe(baseRecipe.id);
  const hasKit = Boolean(baseRecipe.kitMode);

  const [guests, setGuests] = useState(link.guests);
  const [prepMode, setPrepMode] = useState<'kit' | 'scratch'>(link.mode);
  const [barServiceMode, setBarServiceMode] = useState<'prebatched' | 'spirit-on-side'>('prebatched');
  const [kitBoxes, setKitBoxes] = useState(() => {
    if (baseRecipe.kitMode && link.mode === 'kit') {
      return Math.max(1, Math.min(6, Math.round(link.guests / baseRecipe.kitMode.baseBoxServings)));
    }
    return 1;
  });
  const [speakingDish, setSpeakingDish] = useState(false);
  const { speak, stop } = useMobileSpeech();
  const [expandedSubIdx, setExpandedSubIdx] = useState<number | null>(null);
  const [prekeseOpen, setPrekeseOpen] = useState(false);
  const [draftNotes, setDraftNotes] = useState<string | null>(null);
  const [draftRating, setDraftRating] = useState<number | null>(null);
  const [draftVerdict, setDraftVerdict] = useState<CookLogEntry['verdict'] | null>(null);
  const [journalSavedNotice, setJournalSavedNotice] = useState(false);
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

  useEffect(() => () => {
    if (cookLogUndoTimerRef.current !== null) {
      clearTimeout(cookLogUndoTimerRef.current);
      cookLogUndoTimerRef.current = null;
    }
    clearedCookLogSnapshotRef.current = null;
  }, [baseRecipe.id]);

  const isKit = prepMode === 'kit' && Boolean(baseRecipe.kitMode);
  const effectiveGuests = isKit && baseRecipe.kitMode ? kitBoxes * baseRecipe.kitMode.baseBoxServings : guests;
  const recipe = useMemo(
    () => recipeForTable(baseRecipe, effectiveGuests, hub.defaultUnit, isKit ? kitBoxes : undefined),
    [baseRecipe, effectiveGuests, hub.defaultUnit, isKit, kitBoxes]
  );
  const scale = effectiveGuests / recipe.baseServings;
  const activeSteps = isKit && recipe.kitMode ? recipe.kitMode.expressSteps : recipe.method;
  const timeBreakdown = useMemo(() => getRecipeTimeBreakdown(recipe, isKit), [recipe, isKit]);
  const displayMinutes = timeBreakdown.totalMinutes;
  const yieldUnit = useMemo(() => getRecipeYieldUnit(recipe), [recipe]);
  const batchPresets = useMemo(() => getBatchMultiplierPresets(recipe.baseServings), [recipe.baseServings]);
  const batchBarGuide = useMemo(
    () => getBatchBarGuide(recipe, guests, hub.defaultUnit),
    [recipe, guests, hub.defaultUnit]
  );
  const isSpiritOnSide =
    !isKit && Boolean(batchBarGuide?.supportsSpiritOnSide) && barServiceMode === 'spirit-on-side';
  const spiritPerGlassByIndex = useMemo(() => {
    const map = new Map<number, string>();
    if (!batchBarGuide) return map;
    for (const item of batchBarGuide.spiritPerGlass) {
      map.set(item.index, item.perGlassLabel);
    }
    return map;
  }, [batchBarGuide]);
  const kitProduct = recipe.kitMode ? PRODUCT_BY_ID[recipe.kitMode.kitProductId] : undefined;

  const handleSpeakDishName = () => {
    if (speakingDish) {
      stop();
      setSpeakingDish(false);
      return;
    }
    const phrase = recipe.localName || recipe.title;
    setSpeakingDish(true);
    speak(phrase, {
      clipId: makeDishClipId(recipe.id),
      pronunciationHint: recipe.pronunciation,
      isShortPhrase: true,
      rate: 0.92,
      pitch: 1.0,
      onEnd: () => setSpeakingDish(false),
    });
  };

  const groceryLines = useMemo<GroceryListLine[]>(() => {
    const sourceLabel = isKit
      ? `${recipe.title} (${kitBoxes} ${kitBoxes === 1 ? 'box' : 'boxes'}, ${effectiveGuests} guests)`
      : `${recipe.title} (${effectiveGuests} guests, scratch)`;
    // Express recipe copy can include compound quantities or alternatives. Keep the authored
    // wording rather than inventing a pack. The Kit screen has separate structured additions.
    if (isKit && recipe.kitMode) {
      return recipe.kitMode.freshItemsNeeded.map((fresh, index) => ({
        sourceRowKey: `recipe:${recipe.id}:${effectiveGuests}:kit:${index}`,
        name: fresh, quantity: null, unit: '', displayAmount: '',
        marketSection: 'Produce', sourceLabel, quantityNeedsReview: true,
      }));
    }
    return recipe.ingredients.map((ing, index) => {
      const amount = hub.defaultUnit === 'us' ? ing.usAmount : ing.metricAmount;
      const unit = hub.defaultUnit === 'us' ? ing.usUnit : ing.metricUnit;
      return {
        sourceRowKey: `recipe:${recipe.id}:${effectiveGuests}:scratch:${index}`,
        name: ing.name, quantity: amount === null ? null : amount * scale, unit,
        displayAmount: formatScaledAmount(amount, unit, scale),
        marketSection: ing.marketSection, sourceLabel,
        quantityNeedsReview: amount === null || !Number.isFinite(amount) || amount <= 0,
      };
    });
  }, [recipe, effectiveGuests, kitBoxes, isKit, hub.defaultUnit, scale]);

  const savedSizes = otherFreshListRecipeBatchSizes(marketItems, recipe.id, isKit ? 'kit' : 'scratch', effectiveGuests);
  const openFreshList = () => router.push({ pathname: '/bag', params: { tab: 'market' } });
  const handleSaveAndReviewGroceries = () => {
    addMarketItems(groceryLines.map(toFreshListItem));
    openFreshList();
  };

  const handleOrderViaGrocer = () => {
    const requestId = prepareGroceryRequest({
      mode: 'recipe',
      title: isKit
        ? `${recipe.title} (${kitBoxes} ${kitBoxes === 1 ? 'box' : 'boxes'} · ${effectiveGuests} guests)`
        : `${recipe.title} (${effectiveGuests} guests)`,
      servings: effectiveGuests,
      cookTimeMinutes: displayMinutes,
      instructions: activeSteps.map((s) => `${s.title}: ${s.instruction}`),
      defaultKitProductId: isKit ? recipe.kitMode?.kitProductId : undefined,
      items: groceryLines,
    });
    router.push({ pathname: '/grocery', params: { requestId } });
  };

  const savedCookLog = cookLogs[recipe.id];
  const syncStatus = cookLogSyncStatus[recipe.id];
  const isCooked = isCookLogCooked(savedCookLog);
  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10));
  const journalNotes = draftNotes ?? savedCookLog?.notes ?? '';
  const journalRating = draftRating ?? savedCookLog?.rating ?? 5;
  const journalVerdict = draftVerdict ?? savedCookLog?.verdict ?? 'Saved';
  const savedJournalNotes = savedCookLog?.notes ?? '';
  const savedJournalRating = savedCookLog?.rating ?? 5;
  const savedJournalVerdict = savedCookLog?.verdict ?? 'Saved';
  const isJournalDirty =
    journalNotes !== savedJournalNotes ||
    journalRating !== savedJournalRating ||
    journalVerdict !== savedJournalVerdict;
  const visibleClearedCookLogSnapshot =
    clearedCookLogSnapshot?.recipeId === recipe.id ? clearedCookLogSnapshot : null;

  const checkedSet = useMemo(
    () => new Set(prepChecksByRecipe[recipe.id] ?? []),
    [prepChecksByRecipe, recipe.id]
  );
  const checkedIngredientCount = recipe.ingredients.reduce(
    (count, ing) => (checkedSet.has(ing.name) ? count + 1 : count),
    0
  );

  const handleShareRecipe = async () => {
    try {
      await Share.share({
        title: recipe.title,
        message: `${recipe.title} — ${recipe.promise} (Va Dunu Ghanaian Cookbook)`,
      });
    } catch {
      // Ignore user cancellation or unavailable native share sheet
    }
  };

  const persistMobileCookLog = (overrides?: {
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
    saveCookLog({
      recipeId: recipe.id,
      date: nextDate,
      cookModeUsed: isKit ? 'kit' : 'scratch',
      guestsCookedFor: guests,
      rating: overrides?.rating ?? journalRating,
      notes: (overrides?.notes ?? journalNotes).trim(),
      verdict: overrides?.verdict ?? journalVerdict,
      cooked: nextCooked,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleCooked = () => {
    dismissClearedCookLogUndo();
    if (!isCooked) {
      persistMobileCookLog({ cooked: true, date: new Date().toISOString().slice(0, 10) });
      return;
    }
    if (hasCookLogContent(savedCookLog)) {
      persistMobileCookLog({
        cooked: false,
        date: '',
        notes: savedCookLog?.notes ?? '',
        rating: savedCookLog?.rating ?? 5,
        verdict: savedCookLog?.verdict ?? 'Saved',
      });
      return;
    }
    removeCookLog(recipe.id);
  };

  const handleSaveJournal = () => {
    dismissClearedCookLogUndo();
    persistMobileCookLog({ cooked: isCooked });
    setDraftNotes(null);
    setDraftRating(null);
    setDraftVerdict(null);
    setJournalSavedNotice(true);
    setTimeout(() => setJournalSavedNotice(false), 2200);
  };

  const handleCancelJournalDraft = () => {
    if (!isJournalDirty) return;
    setDraftNotes(null);
    setDraftRating(null);
    setDraftVerdict(null);
  };

  const handleClearCookLog = () => {
    if (!savedCookLog) return;
    clearCookLogUndoTimer();
    const snapshot = {
      recipeId: recipe.id,
      entry: { ...savedCookLog },
      draftNotes,
      draftRating,
      draftVerdict,
    };
    clearedCookLogSnapshotRef.current = snapshot;
    setClearedCookLogSnapshot(snapshot);
    removeCookLog(recipe.id);
    setDraftNotes(null);
    setDraftRating(null);
    setDraftVerdict(null);
    setJournalSavedNotice(false);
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
    saveCookLog({
      ...snapshot.entry,
      updatedAt: new Date().toISOString(),
    });
    setDraftNotes(snapshot.draftNotes);
    setDraftRating(snapshot.draftRating);
    setDraftVerdict(snapshot.draftVerdict);
  };

  const handleDraftNotesChange = (value: string) => {
    dismissClearedCookLogUndo();
    setDraftNotes(value);
  };

  const handleDraftRatingChange = (value: number) => {
    dismissClearedCookLogUndo();
    setDraftRating(value);
  };

  const handleDraftVerdictChange = (value: CookLogEntry['verdict']) => {
    dismissClearedCookLogUndo();
    setDraftVerdict(value);
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: recipe.title,
          headerRight: () => (
            <AdaptivePressable
              accessibilityRole="button"
              accessibilityLabel={`Share ${recipe.title}`}
              onPress={() => void handleShareRecipe()}
              style={({ pressed }) => ({
                minHeight: t.minTapHeight,
                minWidth: t.minTapHeight,
                paddingHorizontal: f.space.sm,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: f.space.xs,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Ionicons name="share-outline" size={f.icon.size.lg} color={t.textPrimary} />
              <VaText role="caption" tone="primary" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                Share
              </VaText>
            </AdaptivePressable>
          ),
        }}
      />
      <ScrollView
        style={{ flex: 1, backgroundColor: t.bgPage }}
        contentContainerStyle={{ padding: f.space.lg, gap: f.space.lg, paddingBottom: f.space.section }}
      >
        <View
          style={{
            width: '100%',
            height: 230,
            borderRadius: t.cardRadius + 2,
            overflow: 'hidden',
            position: 'relative',
          }}
        >
          <Image
            source={resolveDishImage(recipe.featuredImage)}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
          />
          <VaGradientScrim fromOpacity={0} midOpacity={0.1} toOpacity={0.44} />
        </View>

        <View style={{ gap: 6 }}>
          <VaText role="hero" tone="primary" accessibilityRole="header">
            {recipe.title}
          </VaText>
          <VaText role="small" tone="muted" style={{ fontFamily: BRAND_FONTS.bodyMedium }}>
            {recipe.family} · {recipe.regionLabel}
            {recipe.localName ? ` · ${recipe.localName}` : ''}
          </VaText>
          {(recipe.localName || recipe.pronunciation) && (
            <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 2 }}>
              <AdaptivePressable
                accessibilityRole="button"
                accessibilityLabel={`Hear pronunciation of ${recipe.localName || recipe.title}`}
                accessibilityState={{ selected: speakingDish }}
                onPress={handleSpeakDishName}
                style={{
                  minHeight: t.minTapHeight,
                  paddingHorizontal: 14,
                  borderRadius: f.radius.sm,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: speakingDish ? t.bgForest : t.surfaceTinted,
                  borderWidth: 1,
                  borderColor: speakingDish ? t.bgForest : t.borderSubtle,
                }}
              >
                <Ionicons
                  name={speakingDish ? 'volume-high' : 'volume-medium-outline'}
                  size={f.icon.size.md}
                  color={speakingDish ? t.textOnForest : t.textPrimary}
                />
                <VaText role="label" tone={speakingDish ? 'onForest' : 'primary'}>
                  {speakingDish ? 'Stop' : 'Listen'}
                </VaText>
              </AdaptivePressable>
              {recipe.pronunciation ? (
                <VaText role="phonetic" tone="muted">
                  {recipe.language ? `${recipe.language} · ` : ''}{recipe.pronunciation}
                </VaText>
              ) : null}
            </View>
          )}
          <VaText role="body" tone="primary" style={{ marginTop: 4 }}>
            {recipe.promise}
          </VaText>
          {!isKit && timeBreakdown.passiveMinutes > 0 && (
            <VaText role="caption" tone="muted">
              {`${formatMinutesReadable(timeBreakdown.activeMinutes)} active · ${formatMinutesReadable(timeBreakdown.passiveMinutes)} ${timeBreakdown.passiveLabel.toLowerCase()}`}
            </VaText>
          )}
          {recipe.makeAhead ? (
            <VaText role="caption" tone="muted">
              {`Make ahead: ${recipe.makeAhead}`}
            </VaText>
          ) : null}
        </View>

        {/* Active Saved Cook Session Recovery Card */}
        {savedRecipeSessions.length > 0 && (
          <AdaptiveCard tone="tinted" style={{ gap: f.space.md }}>
            <VaText role="title" tone="primary" accessibilityRole="header">
              Continue cooking
            </VaText>
            {savedRecipeSessions.map((session, idx) => {
              const trackLabel = session.mode === 'kit' ? 'Box kit' : 'From scratch';
              return (
                <View
                  key={session.sessionKey}
                  style={{
                    gap: f.space.sm,
                    paddingTop: idx > 0 ? f.space.md : 0,
                    borderTopWidth: idx > 0 ? Math.max(t.separatorWidth, 1) : 0,
                    borderTopColor: t.borderHairline,
                  }}
                >
                  <VaText role="small" tone="primary" tabular>
                    {`Saved at Step ${session.step + 1} of ${session.totalSteps} · ${session.guests} guests · ${trackLabel}`}
                  </VaText>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                    <AdaptiveButton
                      size="sm"
                      iconName="play"
                      label="Resume"
                      accessibilityLabel={`Resume ${recipe.title} for ${session.guests} guests`}
                      onPress={() =>
                        router.push({
                          pathname: '/cook/[id]',
                          params: {
                            id: session.recipeId,
                            guests: String(session.guests),
                            mode: session.mode,
                          },
                        })
                      }
                      style={{ flex: 1 }}
                    />
                    <AdaptiveButton
                      variant="secondary"
                      size="sm"
                      label="Start fresh"
                      accessibilityLabel={`Discard saved ${recipe.title} session and start fresh`}
                      onPress={() => discardSession(session.sessionKey)}
                    />
                  </View>
                </View>
              );
            })}
          </AdaptiveCard>
        )}

        {/* Primary Cook Step-by-Step CTA + Grocer Order */}
        <View style={{ gap: 10 }}>
          <AdaptiveButton
            fullWidth
            iconName="play"
            label={`Cook step-by-step (est. ${formatMinutesReadable(displayMinutes)})`}
            onPress={() =>
              router.push({
                pathname: '/cook/[id]',
                params: { id: recipe.id, guests: String(effectiveGuests), mode: isKit ? 'kit' : 'scratch' },
              })
            }
          />

          <VaText role="caption" tone="muted">{COOK_TIME_ESTIMATE_NOTE}</VaText>
          {savedSizes.length > 0 && (
            <>
              <VaText role="caption" tone="muted">
                {`The Fresh list already has this recipe for ${savedSizes.join(', ')} servings. Add ${effectiveGuests} only if you’re shopping for another batch.`}
              </VaText>
              <AdaptiveButton variant="secondary" fullWidth label="View saved list" onPress={openFreshList} />
            </>
          )}
          <AdaptiveButton
            variant="secondary"
            fullWidth
            iconName="list-outline"
            label={savedSizes.length ? `Add a separate batch for ${effectiveGuests}` : isKit ? 'Add fresh items & view list' : 'Add ingredients & view list'}
            onPress={handleSaveAndReviewGroceries}
          />
          <AdaptiveButton
            variant="ghost"
            fullWidth
            iconName="cart-outline"
            label="Build grocery list"
            onPress={handleOrderViaGrocer}
          />
        </View>

        {/* Box Kit Companion Banner */}
        {kitProduct && recipe.kitMode && (
          <AdaptiveCard
            forest
            style={{ gap: 10, overflow: 'hidden', position: 'relative' }}
          >
            <AsankaGroovePattern opacity={0.08} align="right" />
            <VaText role="title" tone="onForest">
              Cook {recipe.title} with {kitProduct.name}
            </VaText>
            <VaText role="small" tone="onForestMuted">
              <VaText role="small" tone="measureOnForest" tabular style={{ fontFamily: BRAND_FONTS.bodyBold }}>{kitProduct.servingsOrSize}</VaText> · Est. {recipe.kitMode.expressMinutes} min
            </VaText>
            <AdaptiveButton
              fullWidth
              label={`See what’s inside (${formatHubPrice(kitProduct.priceUsd, hub)})`}
              onPress={() => router.push({ pathname: '/kit/[id]', params: { id: kitProduct.id } })}
            />
          </AdaptiveCard>
        )}

        {batchBarGuide && !isKit && (
          <AdaptiveCard tone="tinted" style={{ gap: f.space.sm }}>
            <VaText role="caption" tone="clay" style={{ fontFamily: BRAND_FONTS.bodyBold }}>
              {batchBarGuide.supportsSpiritOnSide ? 'The Bar · Batch & hosting guide' : 'The Bar · Batch guide'}
            </VaText>
            <VaText role="title" tone="primary" accessibilityRole="header">
              {isSpiritOnSide ? 'Zero-proof pitcher + spirit on the side' : 'Pitcher sizing & pre-dilution'}
            </VaText>
            <VaText role="small" tone="primary">
              {isSpiritOnSide ? batchBarGuide.zeroProofVolumeLabel : batchBarGuide.estimatedVolumeLabel}
              {' · '}
              {isSpiritOnSide ? batchBarGuide.zeroProofVesselRecommendation : batchBarGuide.vesselRecommendation}
            </VaText>
            <VaText role="caption" tone="muted">{batchBarGuide.dilutionGuidance}</VaText>
            {batchBarGuide.supportsSpiritOnSide && (
              <AdaptiveSegmentedControl
                value={barServiceMode}
                onChange={setBarServiceMode}
                options={[
                  { value: 'prebatched', label: 'Pre-batched' },
                  { value: 'spirit-on-side', label: 'Spirit on the side' },
                ]}
              />
            )}
            {isSpiritOnSide && (
              <VaText role="caption" tone="muted">{batchBarGuide.spiritOnSideGuidance}</VaText>
            )}
          </AdaptiveCard>
        )}

        {/* Yield Stepper / Box Count Multiplier + Multiplier Chips + Track Toggle */}
        <AdaptiveCard tone="paper" style={{ gap: f.space.md }}>
          {isKit && recipe.kitMode ? (
            <AdaptiveStepper
              label={`Box count (${hub.defaultUnit === 'metric' ? 'Metric' : 'U.S.'})`}
              unitLabel="boxes"
              value={kitBoxes}
              min={1}
              max={6}
              onChange={setKitBoxes}
              formatValue={(n) => `${n} ${n === 1 ? 'box' : 'boxes'} · ${n * recipe.kitMode!.baseBoxServings} people`}
            />
          ) : (
            <AdaptiveStepper
              label={`Scale for ${yieldUnit.plural} (${hub.defaultUnit === 'metric' ? 'Metric' : 'U.S.'})`}
              unitLabel={yieldUnit.plural}
              value={guests}
              min={1}
              max={40}
              onChange={setGuests}
              formatValue={(n) => `${n} ${n === 1 ? yieldUnit.singular : yieldUnit.plural}`}
            />
          )}

          {!isKit && batchPresets.length > 1 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: f.space.sm }}>
              {batchPresets.map((preset) => {
                const active = guests === preset.servings;
                return (
                  <AdaptivePressable
                    key={preset.label}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`${preset.label} batch (${preset.servings} ${preset.servings === 1 ? yieldUnit.singular : yieldUnit.plural})`}
                    onPress={() => setGuests(preset.servings)}
                    style={{
                      minHeight: t.minTapHeight,
                      minWidth: t.minTapHeight,
                      paddingHorizontal: f.space.md,
                      borderRadius: f.radius.sm,
                      borderWidth: 1,
                      backgroundColor: active ? t.bgForest : t.surfaceTinted,
                      borderColor: active ? t.bgForest : t.borderSubtle,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <VaText role="caption" tone={active ? 'onForest' : 'primary'} tabular>
                      {preset.label}
                    </VaText>
                  </AdaptivePressable>
                );
              })}
            </View>
          )}

          {hasKit && (
            <AdaptiveSegmentedControl
              value={prepMode}
              onChange={setPrepMode}
              options={[
                { value: 'kit', label: `Box kit (est. ${recipe.kitMode!.expressMinutes} min)` },
                { value: 'scratch', label: `From scratch (${formatMinutesReadable(recipe.totalMinutes)})` },
              ]}
            />
          )}

          {/* Scaled Ingredients */}
          <View style={{ paddingTop: f.space.xs }}>
            {!isKit && checkedIngredientCount > 0 && (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: f.space.sm,
                  paddingBottom: f.space.sm,
                }}
              >
                <VaText role="caption" tone="fresh" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                  {checkedIngredientCount} of {recipe.ingredients.length} prepped
                </VaText>
                <AdaptivePressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear checked ingredients"
                  onPress={() => clearPrepChecks(recipe.id)}
                  style={{
                    minHeight: t.minTapHeight,
                    justifyContent: 'center',
                    paddingHorizontal: f.space.sm,
                  }}
                >
                  <VaText role="caption" tone="accent" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                    Clear checked
                  </VaText>
                </AdaptivePressable>
              </View>
            )}
            {isKit && recipe.kitMode
              ? [
                  ...recipe.kitMode.includedInBox.map((x) => ({ label: x, tag: 'In box' })),
                  ...recipe.kitMode.freshItemsNeeded.map((x) => ({ label: x, tag: 'Fresh' })),
                ].map((row, idx, arr) => {
                  const { quantity, rest } = splitLeadingQuantity(row.label);
                  const checked = checkedSet.has(row.label);
                  return (
                    <AdaptivePressable
                      key={row.label}
                      accessibilityRole="checkbox"
                      accessibilityLabel={`Mark ${row.label} as prepped`}
                      accessibilityState={{ checked }}
                      onPress={() => togglePrepCheck(recipe.id, row.label)}
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                        minHeight: t.minTapHeight,
                        paddingVertical: f.space.sm,
                        borderBottomWidth: idx < arr.length - 1 ? Math.max(t.separatorWidth, 1) : 0,
                        borderBottomColor: t.borderHairline,
                      }}
                    >
                      <Ionicons
                        name={checked ? 'checkbox' : 'square-outline'}
                        size={f.icon.size.lg}
                        color={checked ? t.fresh : t.textMuted}
                      />
                      <VaText
                        role="small"
                        tone={checked ? 'muted' : 'primary'}
                        style={{ flex: 1, textDecorationLine: checked ? 'line-through' : 'none' }}
                      >
                        {quantity ? (
                          <>
                            <VaText
                              role="measure"
                              tone="measure"
                              style={
                                kitBoxes > 1
                                  ? {
                                      backgroundColor: t.measureChangedBg,
                                    }
                                  : undefined
                              }
                            >
                              {quantity}
                            </VaText>{' '}
                            {rest}
                          </>
                        ) : (
                          row.label
                        )}
                      </VaText>
                      <VaText role="caption" tone={row.tag === 'In box' ? 'fresh' : 'accent'} style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                        {row.tag}
                      </VaText>
                    </AdaptivePressable>
                  );
                })
              : (() => {
                  const renderMobileIngredient = (ing: IngredientItem, idx: number, showDivider: boolean) => {
                    const dependencyRecipe =
                      ing.dependencyRecipeId && Object.hasOwn(RECIPE_BY_ID, ing.dependencyRecipeId)
                        ? RECIPE_BY_ID[ing.dependencyRecipeId]
                        : undefined;
                    const potentWarning = getPotentScalingWarning(ing, scale);
                    const perGlassLabel = isSpiritOnSide ? spiritPerGlassByIndex.get(idx) : undefined;
                    const showPrekeseHelp =
                      recipe.id === 'VD-023' && ing.pantryId === 'VD-I005' && Boolean(PREKESE_PANTRY_ITEM);
                    const isSubOpen = expandedSubIdx === idx;
                    const checked = checkedSet.has(ing.name);
                    return (
                      <View
                        key={`${ing.name}-${idx}`}
                        style={{
                          gap: f.space.xs,
                          paddingVertical: f.space.xs,
                          borderBottomWidth: showDivider ? Math.max(t.separatorWidth, 1) : 0,
                          borderBottomColor: t.borderHairline,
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
                          <AdaptivePressable
                            accessibilityRole="checkbox"
                            accessibilityLabel={`Mark ${ing.name} as prepped`}
                            accessibilityState={{ checked }}
                            onPress={() => togglePrepCheck(recipe.id, ing.name)}
                            style={{
                              minHeight: t.minTapHeight,
                              minWidth: t.minTapHeight,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Ionicons
                              name={checked ? 'checkbox' : 'square-outline'}
                              size={f.icon.size.xl}
                              color={checked ? t.fresh : t.textMuted}
                            />
                          </AdaptivePressable>
                          <View style={{ flex: 1, gap: 2 }}>
                            {dependencyRecipe ? (
                              <AdaptivePressable
                                accessibilityRole="link"
                                accessibilityLabel={`${ing.name}, open base recipe ${dependencyRecipe.title}`}
                                onPress={() =>
                                  router.push({ pathname: '/recipe/[id]', params: { id: dependencyRecipe.id } })
                                }
                                style={{
                                  minHeight: t.minTapHeight,
                                  justifyContent: 'center',
                                  gap: 2,
                                }}
                              >
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: f.space.xs }}>
                                  <VaText
                                    role="small"
                                    tone={checked ? 'muted' : 'accent'}
                                    style={{
                                      fontFamily: BRAND_FONTS.bodySemiBold,
                                      flexShrink: 1,
                                      textDecorationLine: checked ? 'line-through' : 'none',
                                    }}
                                  >
                                    {ing.name}
                                    {ing.optional ? ' (optional)' : ''}
                                  </VaText>
                                  <Ionicons name="open-outline" size={f.icon.size.sm} color={t.accent} />
                                </View>
                                <VaText role="caption" tone="muted">
                                  Open base recipe
                                </VaText>
                              </AdaptivePressable>
                            ) : (
                              <AdaptivePressable
                                accessibilityRole="checkbox"
                                accessibilityLabel={`${ing.name}, toggle prepped`}
                                accessibilityState={{ checked }}
                                onPress={() => togglePrepCheck(recipe.id, ing.name)}
                                style={{
                                  minHeight: t.minTapHeight,
                                  justifyContent: 'center',
                                }}
                              >
                                <VaText
                                  role="small"
                                  tone={checked ? 'muted' : 'primary'}
                                  style={{ textDecorationLine: checked ? 'line-through' : 'none' }}
                                >
                                  {ing.name}
                                  {ing.optional ? ' (optional)' : ''}
                                  {ing.prep ? `, ${ing.prep}` : ''}
                                </VaText>
                              </AdaptivePressable>
                            )}
                            {dependencyRecipe && ing.prep ? (
                              <VaText role="caption" tone="muted">{ing.prep}</VaText>
                            ) : null}
                          </View>
                          <View
                            style={[
                              { flexShrink: 0 },
                              scale !== 1
                                ? {
                                    backgroundColor: t.measureChangedBg,
                                    paddingHorizontal: f.space.sm,
                                    paddingVertical: 2,
                                    borderRadius: f.radius.sm,
                                  }
                                : undefined,
                            ]}
                          >
                            <VaText role="measure" tone="measure">
                              {hub.defaultUnit === 'us'
                                ? formatScaledAmount(ing.usAmount, ing.usUnit, scale)
                                : formatScaledAmount(ing.metricAmount, ing.metricUnit, scale)}
                            </VaText>
                          </View>
                        </View>
                        {perGlassLabel && (
                          <VaText role="caption" tone="measure">
                            {`Per glass: ${perGlassLabel}`}
                          </VaText>
                        )}
                        {potentWarning && (
                          <VaText role="caption" tone="fire">
                            {potentWarning}
                          </VaText>
                        )}
                        {showPrekeseHelp && PREKESE_PANTRY_ITEM && (
                          <View style={{ gap: f.space.xs }}>
                            <AdaptivePressable
                              accessibilityRole="button"
                              accessibilityLabel={prekeseOpen ? 'Hide prekese substitutions' : "Can't find prekese?"}
                              accessibilityState={{ expanded: prekeseOpen }}
                              onPress={() => setPrekeseOpen((prev) => !prev)}
                              style={{
                                minHeight: t.minTapHeight,
                                justifyContent: 'center',
                                alignSelf: 'flex-start',
                              }}
                            >
                              <VaText
                                role="label"
                                tone="accent"
                                style={{ textDecorationLine: 'underline' }}
                              >
                                {prekeseOpen ? 'Hide prekese substitutions' : "Can't find prekese?"}
                              </VaText>
                            </AdaptivePressable>
                            {prekeseOpen && (
                              <View
                                style={{
                                  borderLeftWidth: 2,
                                  borderLeftColor: t.accent,
                                  backgroundColor: t.surfaceTinted,
                                  paddingHorizontal: f.space.md,
                                  paddingVertical: f.space.sm,
                                  borderTopRightRadius: f.radius.md,
                                  borderBottomRightRadius: f.radius.md,
                                  gap: 6,
                                }}
                              >
                                <VaText role="caption" tone="muted">
                                  Prekese is optional in this Light Soup. These are Pantry suggestions; your recipe and grocery list stay as they are.
                                </VaText>
                                <VaText role="caption" tone="primary">
                                  <VaText role="caption" tone="primary" style={{ fontFamily: BRAND_FONTS.bodyBold }}>
                                    Preferred:{' '}
                                  </VaText>
                                  {PREKESE_PANTRY_ITEM.substitutions.preferred}
                                </VaText>
                                <VaText role="caption" tone="primary">
                                  <VaText role="caption" tone="primary" style={{ fontFamily: BRAND_FONTS.bodyBold }}>
                                    Closest substitute:{' '}
                                  </VaText>
                                  {PREKESE_PANTRY_ITEM.substitutions.acceptable}
                                </VaText>
                                <VaText role="caption" tone="primary">
                                  <VaText role="caption" tone="primary" style={{ fontFamily: BRAND_FONTS.bodyBold }}>
                                    Flavor echo only:{' '}
                                  </VaText>
                                  {PREKESE_PANTRY_ITEM.substitutions.emergency}
                                </VaText>
                                <VaText role="caption" tone="muted">
                                  <VaText role="caption" tone="primary" style={{ fontFamily: BRAND_FONTS.bodyBold }}>
                                    Using the whole pod:{' '}
                                  </VaText>
                                  {PREKESE_PANTRY_ITEM.workingNote}
                                </VaText>
                              </View>
                            )}
                          </View>
                        )}
                        {!showPrekeseHelp && ing.substitution && (
                          <View style={{ gap: f.space.xs }}>
                            <AdaptivePressable
                              accessibilityRole="button"
                              accessibilityLabel={
                                isSubOpen
                                  ? `Hide local substitutions for ${ing.name}`
                                  : `Local substitutions (${hub.name}) for ${ing.name}`
                              }
                              accessibilityState={{ expanded: isSubOpen }}
                              onPress={() => setExpandedSubIdx(isSubOpen ? null : idx)}
                              style={{
                                minHeight: t.minTapHeight,
                                justifyContent: 'center',
                                alignSelf: 'flex-start',
                              }}
                            >
                              <VaText
                                role="label"
                                tone="accent"
                                style={{ textDecorationLine: 'underline' }}
                              >
                                {isSubOpen ? 'Hide local substitutions' : `Local substitutions (${hub.name})`}
                              </VaText>
                            </AdaptivePressable>
                            {isSubOpen && (
                              <View
                                style={{
                                  borderLeftWidth: 2,
                                  borderLeftColor: t.accent,
                                  backgroundColor: t.surfaceTinted,
                                  paddingHorizontal: f.space.md,
                                  paddingVertical: f.space.sm,
                                  borderTopRightRadius: f.radius.md,
                                  borderBottomRightRadius: f.radius.md,
                                  gap: 6,
                                }}
                              >
                                <VaText role="caption" tone="primary">
                                  <VaText role="caption" tone="primary" style={{ fontFamily: BRAND_FONTS.bodyBold }}>
                                    Preferred:{' '}
                                  </VaText>
                                  {ing.substitution.preferred}
                                </VaText>
                                <VaText role="caption" tone="primary">
                                  <VaText role="caption" tone="primary" style={{ fontFamily: BRAND_FONTS.bodyBold }}>
                                    Acceptable:{' '}
                                  </VaText>
                                  {ing.substitution.acceptable}
                                </VaText>
                                <VaText role="caption" tone="primary">
                                  <VaText role="caption" tone="primary" style={{ fontFamily: BRAND_FONTS.bodyBold }}>
                                    Emergency:{' '}
                                  </VaText>
                                  {ing.substitution.emergency}
                                </VaText>
                                <VaText role="caption" tone="muted">
                                  <VaText role="caption" tone="primary" style={{ fontFamily: BRAND_FONTS.bodyBold }}>
                                    Flavor note:{' '}
                                  </VaText>
                                  {ing.substitution.impact}
                                </VaText>
                              </View>
                            )}
                          </View>
                        )}
                      </View>
                    );
                  };

                  if (isSpiritOnSide && batchBarGuide) {
                    return (
                      <View style={{ gap: f.space.md }}>
                        <View>
                          <VaText role="bodyStrong" tone="primary" style={{ marginBottom: f.space.xs }}>
                            Zero-proof pitcher base
                          </VaText>
                          {batchBarGuide.baseIndices.map((idx, pos, arr) =>
                            renderMobileIngredient(recipe.ingredients[idx], idx, pos < arr.length - 1)
                          )}
                        </View>
                        <View>
                          <VaText role="bodyStrong" tone="primary" style={{ marginBottom: f.space.xs }}>
                            Spirit station on the side
                          </VaText>
                          {batchBarGuide.spiritIndices.map((idx, pos, arr) =>
                            renderMobileIngredient(recipe.ingredients[idx], idx, pos < arr.length - 1)
                          )}
                        </View>
                      </View>
                    );
                  }

                  return recipe.ingredients.map((ing, idx) =>
                    renderMobileIngredient(ing, idx, idx < recipe.ingredients.length - 1)
                  );
                })()}
          </View>
        </AdaptiveCard>

        {/* Method Steps with 1-Tap Timers */}
        <AdaptiveCard tone="paper" style={{ gap: 14 }}>
          <VaText role="title" tone="primary" accessibilityRole="header">
            Method ({activeSteps.length} steps)
          </VaText>
          {activeSteps.map((step, idx) => (
            <View
              key={step.title}
              style={{
                gap: 5,
                paddingBottom: 14,
                borderBottomWidth: idx < activeSteps.length - 1 ? Math.max(t.separatorWidth, 1) : 0,
                borderBottomColor: t.borderHairline,
              }}
            >
              <VaText role="bodyStrong" tone="primary" style={{ fontFamily: BRAND_FONTS.displaySemiBold }}>
                {idx + 1}. {step.title}
              </VaText>
              <VaText role="small" tone="muted">
                {getRecipeStepSegments(
                  baseRecipe,
                  idx,
                  isKit ? 'kit' : 'scratch',
                  effectiveGuests,
                  hub.defaultUnit,
                  isKit ? kitBoxes : undefined
                ).map((segment, segIdx) =>
                  segment.isScaledAmount ? (
                    <VaText
                      key={segIdx}
                      role="small"
                      tone="measure"
                      tabular
                      style={{
                        fontFamily: BRAND_FONTS.bodyBold,
                        backgroundColor: t.measureChangedBg,
                      }}
                    >
                      {segment.text}
                    </VaText>
                  ) : (
                    segment.text
                  )
                )}
              </VaText>
              {step.checkpoint && (
                <VaText role="caption" tone="fresh" style={{ marginTop: 2 }}>
                  Sensory cue: {step.checkpoint}
                </VaText>
              )}
              {step.timerMinutes && (
                <MobileStepTimerChip
                  recipeTitle={recipe.title}
                  timerLabel={step.timerLabel || step.title}
                  timerMinutes={step.timerMinutes}
                  onStartTimer={startTimer}
                  surface="paper"
                />
              )}
            </View>
          ))}
        </AdaptiveCard>

        {/* Kitchen Journal: Cooked toggle, Private Notes, Score & Verdict */}
        <AdaptiveCard tone="tinted" style={{ gap: f.space.md }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: f.space.sm,
            }}
          >
            <View style={{ flex: 1, gap: f.space.xs }}>
              <VaText role="title" tone="primary" accessibilityRole="header">
                Kitchen journal
              </VaText>
              <VaText role="caption" tone="muted">
                {isCooked
                  ? savedCookLog?.date === todayIso
                    ? 'Cooked today'
                    : `Cooked ${savedCookLog?.date || todayIso}`
                  : hasCookLogContent(savedCookLog)
                    ? 'Not cooked yet · Entry saved'
                    : 'Not cooked yet'}
                {syncStatus?.state === 'syncing'
                  ? ' · Syncing…'
                  : syncStatus?.state === 'error'
                    ? ' · Sync failed'
                    : cookLogsEnabled
                      ? ' · Synced'
                      : ' · Saved on device'}
                {journalSavedNotice ? ' · Saved' : ''}
              </VaText>
            </View>
            <AdaptivePressable
              accessibilityRole="button"
              accessibilityLabel={isCooked ? 'Unmark as cooked' : 'Mark as cooked'}
              accessibilityState={{ selected: isCooked }}
              onPress={handleToggleCooked}
              style={{
                minHeight: t.minTapHeight,
                paddingHorizontal: f.space.md,
                borderRadius: f.radius.sm,
                borderWidth: 1,
                borderColor: isCooked ? t.accent : t.borderSubtle,
                backgroundColor: isCooked ? t.accentSoft : t.bgPaper,
                flexDirection: 'row',
                alignItems: 'center',
                gap: f.space.xs,
              }}
            >
              {isCooked && <Ionicons name="checkmark" size={f.icon.size.md} color={t.accent} />}
              <VaText
                role="caption"
                tone={isCooked ? 'accent' : 'primary'}
                style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
              >
                {isCooked ? 'Cooked' : 'Mark as cooked'}
              </VaText>
            </AdaptivePressable>
          </View>

          {syncStatus?.state === 'error' && (
            <View
              style={{
                padding: f.space.md,
                borderRadius: f.radius.sm,
                borderWidth: 1,
                borderColor: t.danger,
                backgroundColor: t.dangerSoft,
                gap: f.space.sm,
              }}
            >
              <VaText role="caption" tone="danger">
                {syncStatus.error || 'Could not sync your kitchen journal.'}
              </VaText>
              <AdaptiveButton
                label="Retry sync"
                variant="secondary"
                onPress={() => retryCookLogSync(recipe.id)}
              />
            </View>
          )}

          {storageWarning && (
            <View
              style={{
                padding: f.space.md,
                borderRadius: f.radius.sm,
                borderWidth: 1,
                borderColor: t.fire,
                backgroundColor: t.fireSoft,
                gap: f.space.sm,
              }}
            >
              <VaText role="caption" tone="fire">
                {storageWarning}
              </VaText>
              <AdaptiveButton
                label="Dismiss"
                variant="secondary"
                onPress={dismissStorageWarning}
              />
            </View>
          )}

          <View style={{ gap: f.space.xs }}>
            <VaText role="caption" tone="primary" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
              Private kitchen note
            </VaText>
            <AdaptiveField
              label="Private kitchen note"
              hideLabel
              multiline
              numberOfLines={3}
              value={journalNotes}
              onChangeText={handleDraftNotesChange}
              placeholder="Spice level, local brands, or timing tweaks for next time."
              inputStyle={{
                minHeight: 84,
                textAlignVertical: 'top',
              }}
            />
          </View>

          <View style={{ gap: f.space.sm }}>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: f.space.sm,
              }}
            >
              <VaText role="caption" tone="primary" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                Overall cook score
              </VaText>
              <AdaptiveStepper
                value={journalRating}
                min={1}
                max={5}
                label={`${journalRating} / 5`}
                onChange={handleDraftRatingChange}
              />
            </View>

            <AdaptiveSegmentedControl
              value={journalVerdict}
              onChange={(val) => handleDraftVerdictChange(val as CookLogEntry['verdict'])}
              options={[
                { value: 'Retest', label: 'Retest' },
                { value: 'Saved', label: 'Saved' },
                { value: 'House Favorite', label: 'House Favorite' },
              ]}
            />
          </View>

          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: f.space.sm,
            }}
          >
            <View style={{ flexDirection: 'row', gap: f.space.sm, flexWrap: 'wrap' }}>
              <AdaptiveButton
                label={journalSavedNotice ? 'Saved' : 'Save entry'}
                variant="primary"
                onPress={handleSaveJournal}
              />
              <AdaptiveButton
                label="Cancel"
                variant="secondary"
                disabled={!isJournalDirty}
                onPress={handleCancelJournalDraft}
              />
            </View>
            {savedCookLog && (
              <AdaptivePressable
                accessibilityRole="button"
                accessibilityLabel="Clear cook log"
                onPress={handleClearCookLog}
                style={{
                  minHeight: t.minTapHeight,
                  justifyContent: 'center',
                  paddingHorizontal: f.space.xs,
                }}
              >
                <VaText
                  role="caption"
                  tone="muted"
                  style={{ textDecorationLine: 'underline' }}
                >
                  Clear cook log
                </VaText>
              </AdaptivePressable>
            )}
          </View>

          {visibleClearedCookLogSnapshot && (
            <View
              accessibilityLiveRegion="polite"
              style={[
                {
                  backgroundColor: t.bgForest,
                  borderColor: t.borderOnForest,
                  borderWidth: 1,
                  borderRadius: t.cardRadius,
                  paddingHorizontal: f.space.md,
                  paddingVertical: f.space.sm,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: f.space.sm,
                },
                getElevationStyle('floating', t.mode),
              ]}
            >
              <VaText role="small" tone="onForest" style={{ flex: 1 }}>
                Cook log cleared
              </VaText>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: f.space.xs }}>
                <AdaptivePressable
                  accessibilityRole="button"
                  accessibilityLabel="Undo clear cook log"
                  onPress={handleUndoClearCookLog}
                  style={{
                    minHeight: t.minTapHeight,
                    minWidth: t.minTapHeight,
                    paddingHorizontal: f.space.md,
                    borderRadius: t.buttonRadius,
                    borderWidth: 1,
                    borderColor: t.borderControlOnForest,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <VaText role="label" tone="onForest">
                    Undo
                  </VaText>
                </AdaptivePressable>

                <AdaptivePressable
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss notification"
                  onPress={dismissClearedCookLogUndo}
                  style={{
                    width: t.minTapHeight,
                    height: t.minTapHeight,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="close" size={f.icon.size.lg} color={t.textOnForestMuted} />
                </AdaptivePressable>
              </View>
            </View>
          )}
        </AdaptiveCard>

        {/* Kitchen Reference: Storage, Pairings, Rescue & Research Notes */}
        <RecipeReferenceSection
          recipe={recipe}
          onSelectRecipe={(nextId) => router.push({ pathname: '/recipe/[id]', params: { id: nextId } })}
        />
      </ScrollView>
    </>
  );
}
