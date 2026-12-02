import React, { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  formatHubPrice,
  formatMinutesReadable,
  formatScaledAmount,
  getProvidersForHub,
  PRODUCT_BY_ID,
  recipeForTable,
  RECIPE_BY_ID,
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
import { useAppState } from '@/src/state/AppStateContext';
import { BRAND_FONTS, designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

export default function RecipeDetailScreen() {
  const { id, guests: guestsParam, mode: modeParam } = useLocalSearchParams<{
    id: string;
    guests?: string;
    mode?: string;
  }>();
  const router = useRouter();
  const t = useVaDunuTheme();
  const { hub, addMarketItems, startTimer, setPendingGroceryRequest } = useAppState();

  const baseRecipe = (id && RECIPE_BY_ID[id]) || RECIPE_BY_ID['VD-009'];
  const hasKit = Boolean(baseRecipe.kitMode);

  const [guests, setGuests] = useState(
    guestsParam ? Math.max(1, Number(guestsParam) || baseRecipe.baseServings) : baseRecipe.baseServings
  );
  const [prepMode, setPrepMode] = useState<'kit' | 'scratch'>(
    modeParam === 'kit' && hasKit ? 'kit' : 'scratch'
  );

  const isKit = prepMode === 'kit' && Boolean(baseRecipe.kitMode);
  const recipe = useMemo(() => recipeForTable(baseRecipe, guests, hub.defaultUnit), [baseRecipe, guests, hub.defaultUnit]);
  const scale = guests / recipe.baseServings;
  const activeSteps = isKit && recipe.kitMode ? recipe.kitMode.expressSteps : recipe.method;
  const displayMinutes = isKit && recipe.kitMode ? recipe.kitMode.expressMinutes : recipe.totalMinutes;
  const kitProduct = recipe.kitMode ? PRODUCT_BY_ID[recipe.kitMode.kitProductId] : undefined;
  const primaryGrocer = useMemo(() => getProvidersForHub(hub.id)[0], [hub.id]);

  const handleOrderViaGrocer = () => {
    const items =
      isKit && recipe.kitMode
        ? recipe.kitMode.freshItemsNeeded.map((fresh) => ({
            name: fresh,
            quantity: 1,
            unit: 'each',
            displayAmount: `For ${guests} guests`,
            marketSection: 'Produce' as const,
            sourceLabel: `${recipe.title} (Box Kit Fresh)`,
          }))
        : recipe.ingredients.map((ing) => {
            const rawAmt = hub.defaultUnit === 'us' ? ing.usAmount : ing.metricAmount;
            const rawUnit = hub.defaultUnit === 'us' ? ing.usUnit : ing.metricUnit;
            return {
              name: ing.name,
              quantity: rawAmt !== null ? Number((rawAmt * scale).toFixed(2)) : 1,
              unit: rawUnit,
              displayAmount: formatScaledAmount(rawAmt, rawUnit, scale),
              marketSection: ing.marketSection,
              sourceLabel: `${recipe.title} (${guests} guests)`,
            };
          });

    setPendingGroceryRequest({
      mode: 'recipe',
      title: `${recipe.title} (${guests} guests)`,
      servings: guests,
      cookTimeMinutes: displayMinutes,
      instructions: activeSteps.map((s) => `${s.title}: ${s.instruction}`),
      defaultKitProductId: recipe.kitMode?.kitProductId,
      items,
    });
    router.push('/grocery');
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
          <VaText role="body" tone="primary" style={{ marginTop: 4 }}>
            {recipe.promise}
          </VaText>
        </View>

        {/* Primary Cook Step-by-Step CTA + Grocer Order */}
        <View style={{ gap: 10 }}>
          <AdaptiveButton
            fullWidth
            iconName="play"
            label={`Cook step-by-step (${formatMinutesReadable(displayMinutes)})`}
            onPress={() =>
              router.push({
                pathname: '/cook/[id]',
                params: { id: recipe.id, guests: String(guests), mode: isKit ? 'kit' : 'scratch' },
              })
            }
          />

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <AdaptiveButton
              variant="secondary"
              style={{ flex: 1 }}
              fullWidth
              iconName="cart-outline"
              label={`Order via ${primaryGrocer.name}`}
              onPress={handleOrderViaGrocer}
            />
            <AdaptiveButton
              variant="secondary"
              label="Save list"
              onPress={() => {
                const list =
                  isKit && recipe.kitMode
                    ? recipe.kitMode.freshItemsNeeded.map((name) => ({
                        name,
                        amountLabel: `For ${guests} guests`,
                        marketSection: 'Produce' as const,
                        sourceLabel: `${recipe.title} (Box Kit Fresh)`,
                      }))
                    : recipe.ingredients.map((ing) => ({
                        name: ing.name,
                        amountLabel:
                          hub.defaultUnit === 'us'
                            ? formatScaledAmount(ing.usAmount, ing.usUnit, scale)
                            : formatScaledAmount(ing.metricAmount, ing.metricUnit, scale),
                        marketSection: ing.marketSection,
                        sourceLabel: `${recipe.title} (${guests})`,
                      }));
                addMarketItems(list);
              }}
            />
          </View>
        </View>

        {/* Box Kit Companion Banner */}
        {kitProduct && recipe.kitMode && (
          <AdaptiveCard
            forest
            style={{ gap: 10, overflow: 'hidden', position: 'relative' }}
          >
            <AsankaGroovePattern opacity={0.08} align="right" />
            <VaText role="title" tone="onForest">
              Cook {recipe.title} in {recipe.kitMode.expressMinutes} min with {kitProduct.name}
            </VaText>
            <VaText role="small" tone="onForestMuted">
              {kitProduct.servingsOrSize} · {kitProduct.whatsInside.length} pre-measured items inside · Saves{' '}
              {formatMinutesReadable(recipe.kitMode.timeSavedMinutes)}
            </VaText>
            <AdaptiveButton
              fullWidth
              label={`See what’s inside (${formatHubPrice(kitProduct.priceUsd, hub)})`}
              onPress={() => router.push({ pathname: '/kit/[id]', params: { id: kitProduct.id } })}
            />
          </AdaptiveCard>
        )}

        {/* Guest Stepper + Track Toggle */}
        <AdaptiveCard tone="paper" style={{ gap: f.space.md }}>
          <AdaptiveStepper
            label={`Scale for guests (${hub.defaultUnit === 'metric' ? 'Metric' : 'U.S.'})`}
            unitLabel="guests"
            value={guests}
            min={1}
            max={40}
            onChange={setGuests}
            formatValue={(n) => `${n} ${n === 1 ? 'guest' : 'guests'}`}
          />

          {hasKit && (
            <AdaptiveSegmentedControl
              value={prepMode}
              onChange={setPrepMode}
              options={[
                { value: 'kit', label: `Box kit (${recipe.kitMode!.expressMinutes} min)` },
                { value: 'scratch', label: `From scratch (${formatMinutesReadable(recipe.totalMinutes)})` },
              ]}
            />
          )}

          {/* Scaled Ingredients */}
          <View style={{ paddingTop: 4 }}>
            {isKit && recipe.kitMode
              ? [
                  ...recipe.kitMode.includedInBox.map((x) => ({ label: x, tag: 'In box' })),
                  ...recipe.kitMode.freshItemsNeeded.map((x) => ({ label: x, tag: 'Fresh' })),
                ].map((row, idx, arr) => (
                  <View
                    key={row.label}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      gap: 10,
                      paddingVertical: 9,
                      borderBottomWidth: idx < arr.length - 1 ? Math.max(t.separatorWidth, 1) : 0,
                      borderBottomColor: t.borderHairline,
                    }}
                  >
                    <VaText role="small" tone="primary" style={{ flex: 1 }}>
                      {row.label}
                    </VaText>
                    <VaText role="caption" tone={row.tag === 'In box' ? 'fresh' : 'accent'} style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                      {row.tag}
                    </VaText>
                  </View>
                ))
              : recipe.ingredients.map((ing, idx) => (
                  <View
                    key={ing.name}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      gap: 10,
                      paddingVertical: 9,
                      borderBottomWidth: idx < recipe.ingredients.length - 1 ? Math.max(t.separatorWidth, 1) : 0,
                      borderBottomColor: t.borderHairline,
                    }}
                  >
                    <VaText role="small" tone="primary" style={{ flex: 1 }}>
                      {ing.name}
                      {ing.prep ? `, ${ing.prep}` : ''}
                    </VaText>
                    <VaText role="label" tone="accent" tabular>
                      {hub.defaultUnit === 'us'
                        ? formatScaledAmount(ing.usAmount, ing.usUnit, scale)
                        : formatScaledAmount(ing.metricAmount, ing.metricUnit, scale)}
                    </VaText>
                  </View>
                ))}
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
                {step.instruction}
              </VaText>
              {step.checkpoint && (
                <VaText role="caption" tone="fresh" style={{ marginTop: 2 }}>
                  Sensory cue: {step.checkpoint}
                </VaText>
              )}
              {step.timerMinutes && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => startTimer(step.timerLabel || step.title, recipe.title, step.timerMinutes!)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, minHeight: 36 }}
                >
                  <Ionicons name="timer-outline" size={16} color={t.accent} />
                  <VaText role="caption" tone="accent" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                    Start {step.timerMinutes}m timer
                  </VaText>
                </Pressable>
              )}
            </View>
          ))}
        </AdaptiveCard>
      </ScrollView>
    </>
  );
}
