import React, { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  COOK_TIME_ESTIMATE_NOTE,
  formatCompactTimerSeconds,
  formatHubPrice,
  formatMinutesReadable,
  formatScaledAmount,
  getBatchBarGuide,
  getBatchMultiplierPresets,
  getPotentScalingWarning,
  getRecipeStepSegments,
  getRecipeTimeBreakdown,
  getRecipeYieldUnit,
  makeDishClipId,
  otherFreshListRecipeBatchSizes,
  PANTRY_INGREDIENTS,
  PRODUCT_BY_ID,
  RECIPE_BY_ID,
  recipeForTable,
  splitLeadingQuantity,
  toFreshListItem,
  type GroceryListLine,
  type IngredientItem,
} from '@va-dunu/core';
import { resolveDishImage } from '@/src/assets/dishImages';
import {
  AdaptiveButton,
  AdaptiveCard,
  AdaptiveSegmentedControl,
  AdaptiveStepper,
  AsankaGroovePattern,
  VaGradientScrim,
  VaText,
} from '@/src/components/NativePrimitives';
import { useMobileSpeech } from '@/src/hooks/useMobileSpeech';
import { useAppState, useKitchenTimers } from '@/src/state/appState';
import { BRAND_FONTS, designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

import { MissingDestination } from '@/src/components/MissingDestination';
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
  const { hub, marketItems, addMarketItems, startTimer, prepareGroceryRequest } = useAppState();

  const baseRecipe = link.recipe;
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

  return (
    <>
      <Stack.Screen options={{ title: recipe.title }} />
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
              <Pressable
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
              </Pressable>
              {recipe.pronunciation ? (
                <VaText role="caption" tone="muted">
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
                  <Pressable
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
                  </Pressable>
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
            {isKit && recipe.kitMode
              ? [
                  ...recipe.kitMode.includedInBox.map((x) => ({ label: x, tag: 'In box' })),
                  ...recipe.kitMode.freshItemsNeeded.map((x) => ({ label: x, tag: 'Fresh' })),
                ].map((row, idx, arr) => {
                  const { quantity, rest } = splitLeadingQuantity(row.label);
                  return (
                    <View
                      key={row.label}
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'baseline',
                        gap: 10,
                        paddingVertical: 9,
                        borderBottomWidth: idx < arr.length - 1 ? Math.max(t.separatorWidth, 1) : 0,
                        borderBottomColor: t.borderHairline,
                      }}
                    >
                      <VaText role="small" tone="primary" style={{ flex: 1 }}>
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
                    </View>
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
                    return (
                      <View
                        key={`${ing.name}-${idx}`}
                        style={{
                          gap: f.space.xs,
                          paddingVertical: 9,
                          borderBottomWidth: showDivider ? Math.max(t.separatorWidth, 1) : 0,
                          borderBottomColor: t.borderHairline,
                        }}
                      >
                        <View
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            gap: 10,
                          }}
                        >
                          <View style={{ flex: 1, gap: 2 }}>
                            {dependencyRecipe ? (
                              <Pressable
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
                                  <VaText role="small" tone="accent" style={{ fontFamily: BRAND_FONTS.bodySemiBold, flexShrink: 1 }}>
                                    {ing.name}
                                    {ing.optional ? ' (optional)' : ''}
                                  </VaText>
                                  <Ionicons name="open-outline" size={f.icon.size.sm} color={t.accent} />
                                </View>
                                <VaText role="caption" tone="muted">
                                  Open base recipe
                                </VaText>
                              </Pressable>
                            ) : (
                              <VaText role="small" tone="primary">
                                {ing.name}
                                {ing.optional ? ' (optional)' : ''}
                                {ing.prep ? `, ${ing.prep}` : ''}
                              </VaText>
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
                            <Pressable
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
                            </Pressable>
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
                            <Pressable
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
                            </Pressable>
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
                <RecipeStepTimerChip
                  recipeTitle={recipe.title}
                  timerLabel={step.timerLabel || step.title}
                  timerMinutes={step.timerMinutes}
                  onStartTimer={startTimer}
                />
              )}
            </View>
          ))}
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

function RecipeStepTimerChip({
  recipeTitle,
  timerLabel,
  timerMinutes,
  onStartTimer,
}: {
  recipeTitle: string;
  timerLabel: string;
  timerMinutes: number;
  onStartTimer: (label: string, recipeTitle: string, minutes: number) => void;
}) {
  const t = useVaDunuTheme();
  const { timers, openTimerSheet } = useKitchenTimers();
  const activeTimer = timers.find(
    (item) => item.recipeTitle === recipeTitle && item.label === timerLabel
  );
  const isRunningOrDone = Boolean(activeTimer && (activeTimer.running || activeTimer.completed));
  const chipLabel = activeTimer
    ? activeTimer.completed
      ? 'Done · 0:00'
      : `${activeTimer.running ? 'Running' : 'Paused'} · ${formatCompactTimerSeconds(
          activeTimer.remainingSeconds
        )}`
    : `Start ${timerMinutes}m timer`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        activeTimer
          ? `${timerLabel} timer ${chipLabel}. Tap to manage active timers.`
          : `Start ${timerMinutes} minute timer for ${timerLabel}`
      }
      onPress={() => {
        if (activeTimer) {
          openTimerSheet();
        } else {
          onStartTimer(timerLabel, recipeTitle, timerMinutes);
        }
      }}
      style={({ pressed }) => ({
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 6,
        minHeight: t.minTapHeight,
        paddingHorizontal: f.space.md,
        borderRadius: f.radius.md,
        backgroundColor: isRunningOrDone ? t.accent : t.accentSoft,
        borderWidth: activeTimer && !isRunningOrDone ? 1 : 0,
        borderColor: t.accent,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <Ionicons
        name={activeTimer?.completed ? 'notifications' : 'timer-outline'}
        size={f.icon.size.md}
        color={isRunningOrDone ? t.accentInk : t.accent}
      />
      <VaText
        role="label"
        tone={isRunningOrDone ? 'accentInk' : 'accent'}
        tabular
      >
        {chipLabel}
      </VaText>
    </Pressable>
  );
}
