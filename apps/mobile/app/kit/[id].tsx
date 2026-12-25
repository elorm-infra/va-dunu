import React, { useMemo, useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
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
import { triggerHaptic } from '@/src/components/nativePrimitiveHelpers';
import { useAppState } from '@/src/state/appState';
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
              paddingHorizontal: f.space.lg,
              paddingBottom: f.space.md,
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

        <View style={{ padding: f.space.lg, gap: f.space.lg }}>
          {addedToast && (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: f.space.sm,
                paddingHorizontal: f.space.md,
                paddingVertical: f.space.sm,
                borderRadius: f.radius.md,
                backgroundColor: t.bgForest,
              }}
            >
              <Ionicons name="checkmark-circle" size={f.icon.size.lg} color={t.freshOnForest} />
              <VaText
                role="caption"
                tone="onForest"
                style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
              >
                {addedToast}
              </VaText>
            </View>
          )}

          {/* Header & Value Anchor */}
          <View style={{ gap: f.space.sm }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <VaText
                role="caption"
                tone="fresh"
                style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
              >
                {isJollof ? 'Meal kit preview' : `Est. ${product.prepTimeLabel}`}
              </VaText>
            </View>

            <VaText role="heading" tone="primary">
              {product.name}
            </VaText>
            <VaText role="small" tone="muted">
              {isJollof ? 'A proposed kit for separate-grain Ghanaian jollof, built around a slow-reduced tomato base.' : product.tagline}
            </VaText>
            {details?.allergensLabel && (
              <VaText
                role="caption"
                tone="primary"
                style={{ fontFamily: BRAND_FONTS.bodyRegular }}
              >
                <VaText
                  role="caption"
                  tone="primary"
                  style={{ fontFamily: BRAND_FONTS.bodyBold }}
                >
                  Ingredient note:{' '}
                </VaText>
                {details.allergensLabel}
              </VaText>
            )}
          </View>

          {/* Transparent Per-Plate Value Banner */}
          <AdaptiveCard forest style={{ gap: f.space.sm, overflow: 'hidden', position: 'relative' }}>
            <AsankaGroovePattern opacity={0.08} align="right" />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: f.space.sm, flexWrap: 'wrap' }}>
              <VaText role="caption" tone="onForestMuted">
                {tier.label} · {tier.feedsLabel}
              </VaText>
              <VaText
                role="label"
                tone="accentOnForest"
                tabular
                style={{ fontFamily: BRAND_FONTS.bodyBold }}
              >
                ~{formatHubExactPrice(perPlateUsd, hub)} / plate
              </VaText>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: f.space.sm, flexWrap: 'wrap' }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: f.space.sm }}>
                <VaText role="heading" tone="onForest" tabular>
                  {formatHubPrice(unitPriceUsd, hub)}
                </VaText>
                {cadence === 'monthly' && (
                  <VaText
                    role="small"
                    tone="onForestMuted"
                    tabular
                    style={{ textDecorationLine: 'line-through' }}
                  >
                    {formatHubPrice(tier.priceUsd, hub)}
                  </VaText>
                )}
              </View>
              <VaText
                role="caption"
                tone="freshOnForest"
                style={{ fontFamily: BRAND_FONTS.bodySemiBold, flexShrink: 1 }}
              >
                Preview pricing. No checkout or subscription is available.
              </VaText>
            </View>
          </AdaptiveCard>

          {/* Box Size, Heat & Cadence Controls */}
          <AdaptiveCard style={{ gap: f.space.md }}>
            <View style={{ gap: f.space.sm }}>
              <VaText
                role="label"
                tone="primary"
                style={{ fontFamily: BRAND_FONTS.bodyBold }}
              >
                1. Box size (live-scales contents below)
              </VaText>
              <AdaptiveSegmentedControl
                value={sizeId}
                onChange={setSizeId}
                options={(details?.tiers || []).map((opt) => ({
                  value: opt.id,
                  label: `${opt.id === 'gathering' ? 'Gather' : opt.label.replace(' Box', '')} ${opt.feedsMin}–${opt.feedsMax}`,
                }))}
              />
            </View>

            <View style={{ gap: f.space.sm }}>
              <VaText
                role="label"
                tone="primary"
                style={{ fontFamily: BRAND_FONTS.bodyBold }}
              >
                2. Spice level
              </VaText>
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
                <VaText
                  role="caption"
                  tone="muted"
                  style={{ fontFamily: BRAND_FONTS.bodyRegular }}
                >
                  {isJollof ? 'Compare heat options for the proposed separate Black Shito finish.' : details.heatControlNote}
                </VaText>
              )}
            </View>

            <View style={{ gap: f.space.sm }}>
              <VaText
                role="label"
                tone="primary"
                style={{ fontFamily: BRAND_FONTS.bodyBold }}
              >
                3. Compare preview prices
              </VaText>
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
          <AdaptiveCard style={{ gap: f.space.md }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <VaText
                role="title"
                tone="primary"
                tabular
                style={{ fontFamily: BRAND_FONTS.displayBold }}
              >
                What’s inside ({scaledComponents.length} items)
              </VaText>
              <VaText role="caption" tone="measure" tabular style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                {totalBoxWeight}
              </VaText>
            </View>

            {scaledComponents.map(({ item, displayQtyLabel, isBonus }, idx) => (
              <View
                key={`${item.id}-${sizeId}`}
                style={{
                  paddingTop: idx > 0 ? f.space.md : 0,
                  borderTopWidth: idx > 0 ? t.separatorWidth : 0,
                  borderTopColor: t.borderSubtle,
                  gap: f.space.xs,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: f.space.sm }}>
                  <VaText
                    role="caption"
                    tone={isBonus ? 'fresh' : 'accent'}
                    style={{
                      fontFamily: BRAND_FONTS.bodyBold,
                      textTransform: 'uppercase',
                    }}
                  >
                    {isBonus ? `★ BONUS · ${item.role}` : item.role}
                  </VaText>
                  <View
                    style={
                      sizeId !== 'table'
                        ? {
                            backgroundColor: t.measureChangedBg,
                            paddingHorizontal: f.space.sm,
                            paddingVertical: f.space.xs,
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
                <VaText
                  role="label"
                  tone="primary"
                  style={{ fontFamily: BRAND_FONTS.bodyBold }}
                >
                  {item.name}
                </VaText>
                <VaText
                  role="caption"
                  tone="muted"
                  style={{ fontFamily: BRAND_FONTS.bodyRegular }}
                >
                  {item.originNote} · {hub.defaultUnit === 'metric' ? item.netWeightMetric : item.netWeightUs}
                </VaText>
              </View>
            ))}
          </AdaptiveCard>

          {/* JUST ADD FRESH SPLIT CARD */}
          {details && (
            <AdaptiveCard style={{ gap: f.space.md }}>
              <View>
                <VaText
                  role="title"
                  tone="primary"
                  tabular
                  style={{ fontFamily: BRAND_FONTS.displayBold }}
                >
                  Just add fresh (~{formatHubPrice(freshEstimateUsd, hub)})
                </VaText>
                <VaText
                  role="caption"
                  tone="muted"
                  style={{ fontFamily: BRAND_FONTS.bodyRegular, marginTop: f.space.xs }}
                >
                  These items are not in the proposed box.
                </VaText>
              </View>

              {details.freshAdditions.map((fresh) => (
                <View
                  key={fresh.name}
                  style={{
                    padding: f.space.md,
                    borderRadius: f.radius.md,
                    backgroundColor: t.bgElevated,
                    gap: f.space.xs,
                  }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: f.space.sm }}>
                    <VaText
                      role="label"
                      tone="primary"
                      style={{ flex: 1 }}
                    >
                      {fresh.name}
                    </VaText>
                    <VaText role="measure" tone="measure">
                      {hub.defaultUnit === 'metric' ? fresh.amountMetric : fresh.amountUs}
                    </VaText>
                  </View>
                  {fresh.plantBasedSwap && (
                    <VaText role="caption" tone="fresh">
                      Plant swap: {fresh.plantBasedSwap}
                    </VaText>
                  )}
                </View>
              ))}

              <View style={{ flexDirection: 'row', gap: f.space.sm }}>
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
            <AdaptiveCard style={{ gap: f.space.sm }}>
              <VaText
                role="caption"
                tone="muted"
                style={{ fontFamily: BRAND_FONTS.bodyRegular }}
              >
                This is a proposed ingredient list, not a verified product label.
              </VaText>
              <VaText
                role="caption"
                tone="muted"
                style={{ fontFamily: BRAND_FONTS.bodyRegular }}
              >
                <VaText
                  role="caption"
                  tone="primary"
                  style={{ fontFamily: BRAND_FONTS.bodyBold }}
                >
                  Storage:{' '}
                </VaText>
                {details.storageBadge}
              </VaText>
              {product.linkedRecipeIds[0] && (
                <AdaptiveButton
                  variant="secondary"
                  fullWidth
                  label="View linked recipe"
                  icon={<Ionicons name="timer-outline" size={f.icon.size.md} color={t.textPrimary} />}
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
          paddingHorizontal: f.space.lg,
          paddingTop: f.space.md,
          paddingBottom: Math.max(f.space.lg, insets.bottom + f.space.sm),
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: f.space.md,
        }}
      >
        <View>
          <VaText
            role="title"
            tone="primary"
            tabular
            style={{ fontFamily: BRAND_FONTS.displayBold }}
          >
            {formatHubPrice(unitPriceUsd, hub)}
          </VaText>
          <VaText role="caption" tone="fresh" tabular>
            {tier.feedsLabel} · {formatHubExactPrice(perPlateUsd, hub)}/plate
          </VaText>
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
