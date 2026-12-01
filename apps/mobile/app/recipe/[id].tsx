import React, { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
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
  sharedNativeStyles,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import { useAppState } from '@/src/state/AppStateContext';
import { BRAND_FONTS, useVaDunuTheme } from '@/src/theme/tokens';

export default function RecipeDetailScreen() {
  const { id, guests: guestsParam, mode: modeParam } = useLocalSearchParams<{
    id: string;
    guests?: string;
    mode?: string;
  }>();
  const router = useRouter();
  const t = useVaDunuTheme();
  const { hub, addToCart, addMarketItems, startTimer, setPendingGroceryRequest } = useAppState();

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
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }}
      >
        <Image
          source={resolveDishImage(recipe.featuredImage)}
          style={{ width: '100%', height: 220, borderRadius: t.cardRadius }}
          resizeMode="cover"
        />

        <View style={{ gap: 6 }}>
          <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 30, color: t.textPrimary, letterSpacing: -0.6 }}>
            {recipe.title}
          </Text>
          <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 13.5, color: t.textMuted }}>
            {recipe.id} · {recipe.family} · {recipe.regionLabel}
            {recipe.localName ? ` · ${recipe.localName}` : ''}
          </Text>
          <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 15, color: t.textPrimary, lineHeight: 22, marginTop: 4 }}>
            {recipe.promise}
          </Text>
        </View>

        {/* Primary "Start Workout-Grade Cook OS" CTA + Instacart Order */}
        <View style={{ gap: 10 }}>
          <AdaptiveButton
            fullWidth
            label={`Start guided cook OS (${formatMinutesReadable(displayMinutes)})`}
            onPress={() =>
              router.push({
                pathname: '/cook/[id]',
                params: { id: recipe.id, guests: String(guests), mode: isKit ? 'kit' : 'scratch' },
              })
            }
            icon={<Ionicons name="play" size={17} color="#FFFFFF" />}
          />

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <AdaptiveButton
              variant="secondary"
              style={{ flex: 1 }}
              fullWidth
              label={`Order via ${primaryGrocer.name}`}
              onPress={handleOrderViaGrocer}
              icon={<Ionicons name="cart-outline" size={16} color={t.textPrimary} />}
            />
            <AdaptiveButton
              variant="secondary"
              label="Save list"
              onPress={() => {
                const list = isKit && recipe.kitMode
                  ? recipe.kitMode.freshItemsNeeded.map(name => ({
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

        {/* Box Kit Upsell Banner */}
        {kitProduct && recipe.kitMode && (
          <AdaptiveCard forest style={{ gap: 10 }}>
            <Text style={{ fontFamily: BRAND_FONTS.displaySemiBold, fontSize: 17, color: '#F6F6F2' }}>
              Cook {recipe.title} in {recipe.kitMode.expressMinutes} min with {kitProduct.name}
            </Text>
            <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13.5, color: t.textOnForestMuted }}>
              Saves {formatMinutesReadable(recipe.kitMode.timeSavedMinutes)} · Ships from {hub.name} ({hub.leadTimeLabel})
            </Text>
            <AdaptiveButton
              fullWidth
              label={`Order box kit (${formatHubPrice(kitProduct.priceUsd, hub)})`}
              onPress={() =>
                addToCart({
                  productId: kitProduct.id,
                  name: kitProduct.name,
                  category: kitProduct.category,
                  variantLabel: kitProduct.servingsOrSize,
                  unitPriceUsd: kitProduct.priceUsd,
                  quantity: 1,
                  image: kitProduct.image,
                })
              }
            />
          </AdaptiveCard>
        )}

        {/* Guest Stepper + Track Toggle */}
        <AdaptiveCard style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 15, color: t.textPrimary }}>
              Scale for guests ({hub.defaultUnit === 'metric' ? 'Metric' : 'U.S.'})
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Pressable
                onPress={() => {
                  triggerHaptic('light');
                  setGuests((g) => Math.max(1, g - 1));
                }}
                style={{ padding: 7, borderRadius: 8, backgroundColor: t.bgElevated }}
              >
                <Ionicons name="remove" size={18} color={t.textPrimary} />
              </Pressable>
              <Text style={[{ fontFamily: BRAND_FONTS.displayBold, fontSize: 17, color: t.textPrimary }, sharedNativeStyles.tabular]}>
                {guests}
              </Text>
              <Pressable
                onPress={() => {
                  triggerHaptic('light');
                  setGuests((g) => Math.min(40, g + 1));
                }}
                style={{ padding: 7, borderRadius: 8, backgroundColor: t.bgElevated }}
              >
                <Ionicons name="add" size={18} color={t.textPrimary} />
              </Pressable>
            </View>
          </View>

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
                      paddingVertical: 8,
                      borderBottomWidth: idx < arr.length - 1 ? t.separatorWidth : 0,
                      borderBottomColor: t.borderSubtle,
                    }}
                  >
                    <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 14, color: t.textPrimary, flex: 1 }}>
                      {row.label}
                    </Text>
                    <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 12.5, color: row.tag === 'In box' ? t.fresh : t.accent }}>
                      {row.tag}
                    </Text>
                  </View>
                ))
              : recipe.ingredients.map((ing, idx) => (
                  <View
                    key={ing.name}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      gap: 10,
                      paddingVertical: 8,
                      borderBottomWidth: idx < recipe.ingredients.length - 1 ? t.separatorWidth : 0,
                      borderBottomColor: t.borderSubtle,
                    }}
                  >
                    <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 14, color: t.textPrimary, flex: 1 }}>
                      {ing.name}
                      {ing.prep ? `, ${ing.prep}` : ''}
                    </Text>
                    <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 14, color: t.accent }, sharedNativeStyles.tabular]}>
                      {hub.defaultUnit === 'us'
                        ? formatScaledAmount(ing.usAmount, ing.usUnit, scale)
                        : formatScaledAmount(ing.metricAmount, ing.metricUnit, scale)}
                    </Text>
                  </View>
                ))}
          </View>
        </AdaptiveCard>

        {/* Method Steps with 1-Tap Timers */}
        <AdaptiveCard style={{ gap: 14 }}>
          <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 19, color: t.textPrimary }}>
            Method ({activeSteps.length} steps)
          </Text>
          {activeSteps.map((step, idx) => (
            <View
              key={step.title}
              style={{
                gap: 5,
                paddingBottom: 14,
                borderBottomWidth: idx < activeSteps.length - 1 ? t.separatorWidth : 0,
                borderBottomColor: t.borderSubtle,
              }}
            >
              <Text style={{ fontFamily: BRAND_FONTS.displaySemiBold, fontSize: 15.5, color: t.textPrimary }}>
                {idx + 1}. {step.title}
              </Text>
              <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 14, color: t.textMuted, lineHeight: 21 }}>
                {step.instruction}
              </Text>
              {step.checkpoint && (
                <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 13, color: t.fresh, marginTop: 2 }}>
                  Sensory cue: {step.checkpoint}
                </Text>
              )}
              {step.timerMinutes && (
                <Pressable
                  onPress={() => startTimer(step.timerLabel || step.title, recipe.title, step.timerMinutes!)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 }}
                >
                  <Ionicons name="timer-outline" size={15} color={t.accent} />
                  <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13, color: t.accent }}>
                    Start {step.timerMinutes}m timer
                  </Text>
                </Pressable>
              )}
            </View>
          ))}
        </AdaptiveCard>
      </ScrollView>
    </>
  );
}
