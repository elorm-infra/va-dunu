import React, { useMemo, useState } from 'react';
import { Image, ScrollView, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  computeFreshEstimateUsd,
  computeKitPriceUsd,
  computePerPlateUsd,
  formatHubExactPrice,
  formatHubPrice,
  getKitTier,
  kitFreshGroceryLine,
  toFreshListItem,
  getScaledKitComponents,
  PRODUCT_BY_ID,
  type KitBoxSizeId,
  type KitPurchaseCadence,
} from '@va-dunu/core';
import { resolveDishImage } from '@/src/assets/dishImages';
import {
  AdaptiveButton,
  AdaptiveCard,
  AdaptiveSegmentedControl,
  AsankaGroovePattern,
  VaGradientScrim,
  VaText,
} from '@/src/components/NativePrimitives';
import { sharedNativeStyles, triggerHaptic } from '@/src/components/nativePrimitiveUtils';
import { useAppState } from '@/src/state/appStateStore';
import { BRAND_FONTS, designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

import { MissingDestination } from '@/src/components/MissingDestination';

export default function KitDetailScreen() {
  const { id } = useLocalSearchParams();
  const product = typeof id === 'string' && Object.hasOwn(PRODUCT_BY_ID, id) ? PRODUCT_BY_ID[id] : undefined;
  if (!product?.kitDetails) return <MissingDestination message="This kit link is no longer available. Return to Cook to find a recipe." />;
  return <KitDetail key={product.id} product={product} />;
}

function KitDetail({ product }: { product: (typeof PRODUCT_BY_ID)[string] }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const t = useVaDunuTheme();
  const { hub, addToCart, addMarketItems, prepareGroceryRequest } = useAppState();

  const details = product.kitDetails;
  const isJollof = product.id === 'KIT-JOLLOF';

  const [sizeId, setSizeId] = useState<KitBoxSizeId>('table');
  const [heatPref, setHeatPref] = useState<'Mild' | 'House Medium' | 'Accra Fire'>('House Medium');
  const [cadence, setCadence] = useState<KitPurchaseCadence>('once');
  const [addedToast, setAddedToast] = useState<string | null>(null);

  const tier = useMemo(() => getKitTier(product, sizeId), [product, sizeId]);
  const scaledComponents = useMemo(
    () => getScaledKitComponents(product, sizeId),
    [product, sizeId]
  );

  const unitPriceUsd = computeKitPriceUsd(tier.priceUsd, cadence);
  const perPlateUsd = computePerPlateUsd(unitPriceUsd, tier);
  const freshEstimateUsd = computeFreshEstimateUsd(product, sizeId);
  const totalBoxWeight =
    hub.defaultUnit === 'metric' ? tier.totalWeightMetric : tier.totalWeightUs;

  const flashToast = (msg: string) => {
    setAddedToast(msg);
    setTimeout(() => setAddedToast(null), 2400);
  };

  const handleAddBox = () => {
    triggerHaptic('success');
    const cadenceLabel =
      cadence === 'monthly'
        ? 'Monthly estimate'
        : 'One-Time Box';
    addToCart({
      productId: `${product.id}-${sizeId}-${cadence}-${heatPref.toLowerCase().replace(/\s+/g, '')}`,
      name: `${product.name} (${tier.label} · ${tier.feedsLabel})`,
      category: 'Meal Kits',
      variantLabel: `${heatPref} · ${cadenceLabel} · ${scaledComponents.length} items`,
      unitPriceUsd,
      quantity: 1,
      image: product.image,
    });
    flashToast(`Saved ${tier.label} to this device`);
  };

  const freshLines = useMemo(() => (details?.freshAdditions ?? []).map((item, index) => ({
    ...kitFreshGroceryLine(item, tier.componentMultiplier, hub.defaultUnit, `${product.name} (${tier.label})`),
    sourceRowKey: `kit:${product.id}:${sizeId}:${index}`,
  })), [details, hub.defaultUnit, product.id, product.name, sizeId, tier.componentMultiplier, tier.label]);

  const handleAddFreshItems = () => {
    if (!freshLines.length) return;
    triggerHaptic('success');
    addMarketItems(freshLines.map(toFreshListItem));
    flashToast('Fresh items saved to your Fresh List');
  };

  const handleOrderFreshGroceries = () => {
    if (!freshLines.length) return;
    triggerHaptic('light');
    const requestId = prepareGroceryRequest({
      mode: 'shopping_list',
      title: `Fresh Additions · ${product.name}`,
      servings: tier.feedsMax,
      cookTimeMinutes: 45,
      defaultKitProductId: product.id,
      items: freshLines,
    });
    router.push({ pathname: '/grocery', params: { requestId } });
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bgPage }}>
      <Stack.Screen options={{ title: product.name }} />

      <ScrollView
        contentContainerStyle={{ paddingBottom: 118 + insets.bottom }}
        showsVerticalScrollIndicator={false}
      >
        {/* Full-Bleed Dish Hero */}
        <View style={{ position: 'relative', overflow: 'hidden', height: 245, justifyContent: 'flex-end' }}>
          <Image
            source={resolveDishImage(product.image)}
            style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, width: '100%', height: '100%' }}
            resizeMode="cover"
          />
          <VaGradientScrim fromOpacity={0} midOpacity={0.28} toOpacity={0.86} />
          <View
            style={{
              paddingHorizontal: 16,
              paddingBottom: 14,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <VaText role="caption" tone="measureOnForest" tabular style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
              {tier.feedsLabel}
            </VaText>
            <VaText role="caption" tone="onForestMuted" tabular>
              {scaledComponents.length} items · <VaText role="caption" tone="measureOnForest" tabular style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>{totalBoxWeight}</VaText>
            </VaText>
          </View>
        </View>

        <View style={{ padding: 16, gap: 16 }}>
          {addedToast && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                paddingHorizontal: 13,
                paddingVertical: 10,
                borderRadius: 10,
                backgroundColor: t.bgForest,
              }}
            >
              <Ionicons name="checkmark-circle" size={18} color={t.freshOnForest} />
              <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13, color: t.textOnForest }}>
                {addedToast}
              </Text>
            </View>
          )}

          {/* Header & Value Anchor */}
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 12.5, color: t.fresh }}>
                {isJollof ? 'Meal kit preview' : `Est. ${product.prepTimeLabel}`}
              </Text>
            </View>

            <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 24, color: t.textPrimary }}>
              {product.name}
            </Text>
            <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 14.5, color: t.textMuted, lineHeight: 21 }}>
              {isJollof ? 'A proposed kit for separate-grain Ghanaian jollof, built around a slow-reduced tomato base.' : product.tagline}
            </Text>
            {details?.allergensLabel && (
              <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, color: t.textPrimary, lineHeight: 19 }}>
                <Text style={{ fontFamily: BRAND_FONTS.bodyBold }}>Ingredient note: </Text>{details.allergensLabel}
              </Text>
            )}
          </View>

          {/* Transparent Per-Plate Value Banner */}
          <AdaptiveCard forest style={{ gap: 6, overflow: 'hidden', position: 'relative' }}>
            <AsankaGroovePattern opacity={0.08} align="right" />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12.5, color: t.textOnForestMuted }}>
                {tier.label} · {tier.feedsLabel}
              </Text>
              <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 13.5, color: t.accentOnForest }, sharedNativeStyles.tabular]}>
                ~{formatHubExactPrice(perPlateUsd, hub)} / plate
              </Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <Text style={[{ fontFamily: BRAND_FONTS.displayBold, fontSize: 28, color: t.textOnForest }, sharedNativeStyles.tabular]}>
                  {formatHubPrice(unitPriceUsd, hub)}
                </Text>
                {cadence === 'monthly' && (
                  <Text
                    style={[
                      {
                        fontFamily: BRAND_FONTS.bodyRegular,
                        fontSize: 15,
                        color: t.textOnForestMuted,
                        textDecorationLine: 'line-through',
                      },
                      sharedNativeStyles.tabular,
                    ]}
                  >
                    {formatHubPrice(tier.priceUsd, hub)}
                  </Text>
                )}
              </View>
              <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 12.5, color: t.freshOnForest }}>
                Preview pricing. No checkout or subscription is available.
              </Text>
            </View>
          </AdaptiveCard>

          {/* Box Size, Heat & Cadence Controls */}
          <AdaptiveCard style={{ gap: 13 }}>
            <View style={{ gap: 6 }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 13.5, color: t.textPrimary }}>
                1. Box size (live-scales contents below)
              </Text>
              <AdaptiveSegmentedControl
                value={sizeId}
                onChange={setSizeId}
                options={(details?.tiers || []).map((opt) => ({
                  value: opt.id,
                  label: `${opt.id === 'gathering' ? 'Gather' : opt.label.replace(' Box', '')} ${opt.feedsMin}–${opt.feedsMax}`,
                }))}
              />
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 13.5, color: t.textPrimary }}>
                2. Spice level
              </Text>
              <AdaptiveSegmentedControl
                value={heatPref}
                onChange={setHeatPref}
                options={[
                  { value: 'Mild', label: 'Mild' },
                  { value: 'House Medium', label: 'Medium' },
                  { value: 'Accra Fire', label: 'Accra Fire' },
                ]}
              />
              {details && (
                <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12.5, color: t.textMuted }}>
                  {isJollof ? 'Compare heat options for the proposed separate Black Shito finish.' : details.heatControlNote}
                </Text>
              )}
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 13.5, color: t.textPrimary }}>
                3. Compare preview prices
              </Text>
              <AdaptiveSegmentedControl
                value={cadence}
                onChange={setCadence}
                options={[
                  { value: 'once', label: 'One box' },
                  { value: 'monthly', label: `Monthly estimate` },
                ]}
              />
            </View>
          </AdaptiveCard>

          {/* LIVE-SCALED UNBOXING MANIFEST */}
          <AdaptiveCard style={{ gap: 11 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 18, color: t.textPrimary }}>
                What’s inside ({scaledComponents.length} items)
              </Text>
              <VaText role="caption" tone="measure" tabular style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                {totalBoxWeight}
              </VaText>
            </View>

            {scaledComponents.map(({ item, displayQtyLabel, isBonus }, idx) => (
              <View
                key={`${item.id}-${sizeId}`}
                style={{
                  paddingTop: idx > 0 ? 10 : 0,
                  borderTopWidth: idx > 0 ? t.separatorWidth : 0,
                  borderTopColor: t.borderSubtle,
                  gap: 3,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 11, color: isBonus ? t.fresh : t.accent, textTransform: 'uppercase' }}>
                    {isBonus ? `★ BONUS · ${item.role}` : item.role}
                  </Text>
                  <View
                    style={
                      sizeId !== 'table'
                        ? {
                            backgroundColor: t.measureChangedBg,
                            paddingHorizontal: f.space.sm,
                            paddingVertical: 2,
                            borderRadius: f.radius.sm,
                          }
                        : undefined
                    }
                  >
                    <VaText role="measure" tone="measure">
                      {displayQtyLabel}
                    </VaText>
                  </View>
                </View>
                <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 14.5, color: t.textPrimary }}>
                  {item.name}
                </Text>
                <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12.5, color: t.textMuted }}>
                  {item.originNote} · {hub.defaultUnit === 'metric' ? item.netWeightMetric : item.netWeightUs}
                </Text>
              </View>
            ))}
          </AdaptiveCard>

          {/* JUST ADD FRESH SPLIT CARD */}
          {details && (
            <AdaptiveCard style={{ gap: 11 }}>
              <View>
                <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 17.5, color: t.textPrimary }}>
                  Just add fresh (~{formatHubPrice(freshEstimateUsd, hub)})
                </Text>
                <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12.5, color: t.textMuted, marginTop: 2 }}>
                  These items are not in the proposed box.
                </Text>
              </View>

              {details.freshAdditions.map((fresh) => (
                <View
                  key={fresh.name}
                  style={{
                    padding: 10,
                    borderRadius: 10,
                    backgroundColor: t.bgElevated,
                    gap: 3,
                  }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                    <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13.5, color: t.textPrimary, flex: 1 }}>
                      {fresh.name}
                    </Text>
                    <VaText role="measure" tone="measure">
                      {hub.defaultUnit === 'metric' ? fresh.amountMetric : fresh.amountUs}
                    </VaText>
                  </View>
                  {fresh.plantBasedSwap && (
                    <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12, color: t.fresh }}>
                      Plant swap: {fresh.plantBasedSwap}
                    </Text>
                  )}
                </View>
              ))}

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <AdaptiveButton
                    variant="secondary"
                    fullWidth
                    label="Add Fresh List"
                    onPress={handleAddFreshItems}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <AdaptiveButton
                    variant="forest"
                    fullWidth
                    label="Review grocery list"
                    onPress={handleOrderFreshGroceries}
                  />
                </View>
              </View>
            </AdaptiveCard>
          )}

          {/* Allergens & Express Cook Flow Preview */}
          {details && (
            <AdaptiveCard style={{ gap: 8 }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12.5, color: t.textMuted, lineHeight: 18 }}>
                This is a proposed ingredient list, not a verified product label.
              </Text>
              <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12.5, color: t.textMuted, lineHeight: 18 }}>
                <Text style={{ fontFamily: BRAND_FONTS.bodyBold, color: t.textPrimary }}>Storage: </Text>
                {details.storageBadge}
              </Text>
              {product.linkedRecipeIds[0] && (
                <AdaptiveButton
                  variant="secondary"
                  fullWidth
                  label="View linked recipe"
                  icon={<Ionicons name="timer-outline" size={16} color={t.textPrimary} />}
                  onPress={() => router.push(`/recipe/${product.linkedRecipeIds[0]}`)}
                />
              )}
            </AdaptiveCard>
          )}

        </View>
      </ScrollView>

      {/* Sticky Safe-Area Bottom Add-to-Bag Bar */}
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: t.bgPaper,
          borderTopWidth: Math.max(t.separatorWidth, 1),
          borderTopColor: t.borderHairline,
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: Math.max(14, insets.bottom + 6),
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <View>
          <Text style={[{ fontFamily: BRAND_FONTS.displayBold, fontSize: 19, color: t.textPrimary }, sharedNativeStyles.tabular]}>
            {formatHubPrice(unitPriceUsd, hub)}
          </Text>
          <Text style={[{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12, color: t.fresh }, sharedNativeStyles.tabular]}>
            {tier.feedsLabel} · {formatHubExactPrice(perPlateUsd, hub)}/plate
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <AdaptiveButton
            fullWidth
            label={`Save ${tier.label} to preview bag`}
            onPress={handleAddBox}
            iconName="bag-add-outline"
          />
        </View>
      </View>
    </View>
  );
}
