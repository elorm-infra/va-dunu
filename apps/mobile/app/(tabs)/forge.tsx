import React, { useMemo, useState } from 'react';
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  addThreeBoxBundleKit,
  buildThreeBoxBundleCartItem,
  computeFreshEstimateUsd,
  computePerPlateUsd,
  createThreeBoxBundleState,
  EQUIPMENT_FTC_DISCLOSURE,
  formatHubExactPrice,
  formatHubPrice,
  getKitTier,
  getScaledKitComponents,
  getThreeBoxBundleSummary,
  KITCHEN_EQUIPMENT,
  MEAL_KITS,
  PANTRY_BASES,
  PRODUCT_BY_ID,
  removeThreeBoxBundleKit,
  removeThreeBoxBundleSlot,
  resetThreeBoxBundle,
  setThreeBoxBundleSize,
  setThreeBoxBundleSpiceLevel,
  THREE_BOX_BUNDLE_BOX_SIZES,
  THREE_BOX_BUNDLE_FULL_NOTICE,
  THREE_BOX_BUNDLE_SPICE_LEVELS,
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
import { BRAND_FONTS, designFoundations, useVaDunuTheme } from '@/src/theme/tokens';

type StoreSegment = 'kits' | 'pantry';
const MAX_CONTENT_WIDTH = 760;

export default function ShopScreen() {
  const t = useVaDunuTheme();
  const router = useRouter();
  const { hub, addToCart } = useAppState();

  // Lead with Meal Kits as the primary storefront tab
  const [segment, setSegment] = useState<StoreSegment>('kits');
  const [toast, setToast] = useState<string | null>(null);

  // Mobile 3-Box Bundle builder state (shared controller, starts empty at 0/3)
  const [bundleState, setBundleState] = useState(createThreeBoxBundleState);
  const bundleSummary = useMemo(() => getThreeBoxBundleSummary(bundleState), [bundleState]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  };

  const openKit = (id: string) => router.push({ pathname: '/kit/[id]', params: { id } });

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: t.bgPage }}
      contentContainerStyle={{ paddingBottom: 48, alignItems: 'center' }}
    >
      <View style={{ width: '100%', maxWidth: MAX_CONTENT_WIDTH, padding: 16, gap: 18 }}>
        {/* TOP STOREFRONT SEGMENT SWITCHER (MEAL KITS FIRST) */}
        <AdaptiveSegmentedControl
          value={segment}
          onChange={setSegment}
          options={[
            { value: 'kits', label: 'Meal Kits' },
            { value: 'pantry', label: 'Pantry & Gear' },
          ]}
        />

        {toast && (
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
            <Ionicons name="checkmark-circle" size={17} color={t.freshOnForest} />
            <VaText
              role="caption"
              tone="onForest"
              style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
            >
              {toast}
            </VaText>
          </View>
        )}

        {/* ============================================================
            SEGMENT 1: MEAL KITS IN A BOX (TRANSPARENT UNBOXING CARDS + 3-BOX BUNDLE)
            ============================================================ */}
        {segment === 'kits' && (
          <View style={{ gap: 16 }}>
            <View style={{ gap: 4 }}>
              <VaText role="heading" tone="primary">
                Ghanaian Meal Kits in a Box
              </VaText>
              <VaText role="small" tone="muted">
                Explore proposed contents, fresh additions, and box sizes. Prices are examples and ordering isn’t open.
              </VaText>
            </View>

            {/* Full Visual Kit Cards */}
            {MEAL_KITS.map((kit) => {
              const tableTier = getKitTier(kit, 'table');
              const components = getScaledKitComponents(kit, 'table');
              const perPlate = computePerPlateUsd(tableTier.priceUsd, tableTier);
              const freshEst = computeFreshEstimateUsd(kit, 'table');
              const freshLine =
                kit.kitDetails?.freshAdditions
                  .slice(0, 2)
                  .map((f) => f.name.split('(')[0].trim())
                  .join(' + ') || 'Water or stock';

              return (
                <AdaptiveCard key={kit.id} padding="none" style={{ overflow: 'hidden' }}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Inspect ${kit.name}, ${formatHubPrice(tableTier.priceUsd, hub)}`}
                    onPress={() => {
                      triggerHaptic('light');
                      openKit(kit.id);
                    }}
                  >
                    <View style={{ position: 'relative', overflow: 'hidden', height: 176, justifyContent: 'flex-end' }}>
                      <Image
                        source={resolveDishImage(kit.image)}
                        style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, width: '100%', height: '100%' }}
                        resizeMode="cover"
                      />
                      <VaGradientScrim fromOpacity={0} midOpacity={0.28} toOpacity={0.86} />
                      <View style={{ paddingHorizontal: 14, paddingBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 10 }}>
                        <VaText
                          role="caption"
                          tone="onForest"
                          tabular
                          style={{ fontFamily: BRAND_FONTS.bodySemiBold, flexShrink: 1 }}
                        >
                          ~{formatHubExactPrice(perPlate, hub)} / plate{kit.id !== 'KIT-JOLLOF' && kit.prepTimeLabel ? ` · Est. ${kit.prepTimeLabel}` : ''}
                        </VaText>
                        <VaText role="caption" tone="onForestMuted" tabular>
                          <VaText role="caption" tone="measureOnForest" tabular style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>{tableTier.feedsLabel}</VaText> · {components.length} items
                        </VaText>
                      </View>
                    </View>

                    <View style={{ padding: 14, gap: 9 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <View style={{ flex: 1 }}>
                          <VaText
                            role="title"
                            tone="primary"
                            style={{ fontFamily: BRAND_FONTS.displayBold }}
                          >
                            {kit.name}
                          </VaText>
                          <VaText role="caption" tone="fresh" style={{ marginTop: 2 }}>
                            3 box sizes (4–16 guests)
                          </VaText>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <VaText
                            role="title"
                            tone="accent"
                            tabular
                            style={{ fontFamily: BRAND_FONTS.displayBold }}
                          >
                            {formatHubPrice(tableTier.priceUsd, hub)}
                          </VaText>
                        </View>
                      </View>

                      {/* Inline Unboxing Preview Chips */}
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                        {components.slice(0, 3).map(({ item }) => (
                          <View
                            key={item.id}
                            style={{
                              paddingHorizontal: 8,
                              paddingVertical: 4,
                              borderRadius: 6,
                              backgroundColor: t.bgElevated,
                            }}
                          >
                            <VaText role="caption" tone="primary">
                              {item.name}
                            </VaText>
                          </View>
                        ))}
                        {components.length > 3 && (
                          <View
                            style={{
                              paddingHorizontal: 8,
                              paddingVertical: 4,
                              borderRadius: 6,
                              backgroundColor: 'rgba(35, 122, 83, 0.13)',
                            }}
                          >
                            <VaText
                              role="caption"
                              tone="fresh"
                              tabular
                              style={{ fontFamily: BRAND_FONTS.bodyBold }}
                            >
                              +{components.length - 3} more
                            </VaText>
                          </View>
                        )}
                      </View>

                      <VaText
                        role="caption"
                        tone="muted"
                        tabular
                        style={{ fontFamily: BRAND_FONTS.bodyRegular }}
                      >
                        <VaText
                          role="caption"
                          tone="primary"
                          tabular
                          style={{ fontFamily: BRAND_FONTS.bodyBold }}
                        >
                          Just add (~{formatHubPrice(freshEst, hub)}):{' '}
                        </VaText>
                        {freshLine}
                      </VaText>
                    </View>
                  </Pressable>

                  <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 14, paddingBottom: 14 }}>
                    <View style={{ flex: 1.25 }}>
                      <AdaptiveButton
                        fullWidth
                        label="Inspect Box & Sizes"
                        accessibilityLabel={`Inspect Box & Sizes for ${kit.name}`}
                        onPress={() => openKit(kit.id)}
                      />
                    </View>
                    <View style={{ flex: 0.95 }}>
                      <AdaptiveButton
                        variant="secondary"
                        fullWidth
                        label="Save preview"
                        accessibilityLabel={`Save preview of ${kit.name}`}
                        onPress={() => {
                          triggerHaptic('success');
                          addToCart({
                            productId: `${kit.id}-table-once`,
                            name: `${kit.name} (${tableTier.label} · ${tableTier.feedsLabel})`,
                            category: 'Meal Kits',
                            variantLabel: `House Medium · ${components.length} items inside`,
                            unitPriceUsd: tableTier.priceUsd,
                            quantity: 1,
                            image: kit.image,
                          });
                          showToast(`Saved ${kit.name} to this device`);
                        }}
                      />
                    </View>
                  </View>
                </AdaptiveCard>
              );
            })}

            {/* Build Your 3-Box Bundle Card */}
            <AdaptiveCard forest style={{ gap: 12, overflow: 'hidden', position: 'relative' }}>
              <AsankaGroovePattern opacity={0.08} align="right" />
              <View>
                <VaText
                  role="caption"
                  tone="accentOnForest"
                  style={{ fontFamily: BRAND_FONTS.bodyBold, letterSpacing: 0.6 }}
                >
                  BUNDLE PREVIEW
                </VaText>
                <VaText
                  role="title"
                  tone="onForest"
                  tabular
                  accessibilityRole="header"
                  accessibilityLiveRegion="polite"
                  style={{ fontFamily: BRAND_FONTS.displayBold, marginTop: 3 }}
                >
                  Build a 3-Box Feast Bundle ({bundleSummary.count}/3)
                </VaText>
                <VaText
                  role="caption"
                  tone="onForestMuted"
                  style={{ fontFamily: BRAND_FONTS.bodyRegular, marginTop: 2 }}
                >
                  Choose three boxes, size, and spice level to save a preview on this device. Ordering is not available.
                </VaText>
              </View>

              {/* Box size selector */}
              <View style={{ gap: designFoundations.space.xs }}>
                <VaText
                  role="caption"
                  tone="onForestMuted"
                  style={{ fontFamily: BRAND_FONTS.bodyBold }}
                >
                  Box size
                </VaText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: designFoundations.space.sm }}>
                  {THREE_BOX_BUNDLE_BOX_SIZES.map((option) => {
                    const active = bundleState.sizeId === option.id;
                    return (
                      <Pressable
                        key={option.id}
                        accessibilityRole="button"
                        accessibilityLabel={`Box size: ${option.name}, ${option.feeds}`}
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          triggerHaptic('light');
                          setBundleState((prev) => setThreeBoxBundleSize(prev, option.id));
                        }}
                        style={{
                          minHeight: t.minTapHeight,
                          justifyContent: 'center',
                          paddingHorizontal: designFoundations.space.md,
                          paddingVertical: designFoundations.space.sm,
                          borderRadius: designFoundations.radius.md,
                          backgroundColor: active ? t.accent : t.bgForestElevated,
                          borderWidth: 1,
                          borderColor: active ? t.accent : t.borderOnForest,
                        }}
                      >
                        <VaText
                          role="caption"
                          tone={active ? 'accentInk' : 'onForest'}
                          style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
                        >
                          {option.name} · {option.feeds}
                        </VaText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Spice level selector */}
              <View style={{ gap: designFoundations.space.xs }}>
                <VaText
                  role="caption"
                  tone="onForestMuted"
                  style={{ fontFamily: BRAND_FONTS.bodyBold }}
                >
                  Spice level
                </VaText>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: designFoundations.space.sm }}>
                  {THREE_BOX_BUNDLE_SPICE_LEVELS.map((level) => {
                    const active = bundleState.spiceLevel === level;
                    return (
                      <Pressable
                        key={level}
                        accessibilityRole="button"
                        accessibilityLabel={`Spice level: ${level}`}
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          triggerHaptic('light');
                          setBundleState((prev) => setThreeBoxBundleSpiceLevel(prev, level));
                        }}
                        style={{
                          minHeight: t.minTapHeight,
                          justifyContent: 'center',
                          paddingHorizontal: designFoundations.space.md,
                          paddingVertical: designFoundations.space.sm,
                          borderRadius: designFoundations.radius.md,
                          backgroundColor: active ? t.accent : t.bgForestElevated,
                          borderWidth: 1,
                          borderColor: active ? t.accent : t.borderOnForest,
                        }}
                      >
                        <VaText
                          role="caption"
                          tone={active ? 'accentInk' : 'onForest'}
                          style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
                        >
                          {level}
                        </VaText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Numbered removable bundle slots (01 - 03) */}
              <View style={{ gap: designFoundations.space.sm }}>
                {[0, 1, 2].map((index) => {
                  const kit = PRODUCT_BY_ID[bundleState.kitIds[index]];
                  return (
                    <View
                      key={index}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: designFoundations.space.sm,
                        paddingHorizontal: designFoundations.space.md,
                        paddingVertical: designFoundations.space.sm,
                        borderRadius: designFoundations.radius.md,
                        backgroundColor: t.bgForestElevated,
                        borderWidth: 1,
                        borderColor: t.borderOnForest,
                      }}
                    >
                      <VaText
                        role="caption"
                        tone="onForestMuted"
                        tabular
                        style={{ fontFamily: BRAND_FONTS.bodyBold }}
                      >
                        0{index + 1}
                      </VaText>
                      {kit ? (
                        <>
                          <View style={{ flex: 1, minWidth: 120 }}>
                            <VaText
                              role="caption"
                              tone="onForest"
                              style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
                            >
                              {kit.name}
                            </VaText>
                            <VaText role="caption" tone="measureOnForest">
                              {getKitTier(kit, bundleState.sizeId).feedsLabel}
                            </VaText>
                          </View>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Remove ${kit.name} from box ${index + 1}`}
                            onPress={() => {
                              triggerHaptic('light');
                              setBundleState((prev) => removeThreeBoxBundleSlot(prev, index));
                            }}
                            style={{
                              minHeight: t.minTapHeight,
                              justifyContent: 'center',
                              paddingHorizontal: designFoundations.space.sm,
                            }}
                          >
                            <VaText
                              role="caption"
                              tone="accentOnForest"
                              style={{
                                fontFamily: BRAND_FONTS.bodySemiBold,
                                textDecorationLine: 'underline',
                              }}
                            >
                              Remove
                            </VaText>
                          </Pressable>
                        </>
                      ) : (
                        <VaText role="caption" tone="onForestMuted">
                          Box {index + 1} · No kit selected
                        </VaText>
                      )}
                    </View>
                  );
                })}
              </View>

              {bundleSummary.isComplete && (
                <View
                  accessibilityLiveRegion="polite"
                  style={{
                    paddingHorizontal: designFoundations.space.md,
                    paddingVertical: designFoundations.space.sm,
                    borderRadius: designFoundations.radius.md,
                    backgroundColor: t.bgForestElevated,
                    borderWidth: 1,
                    borderColor: t.accentOnForest,
                  }}
                >
                  <VaText
                    role="caption"
                    tone="onForest"
                    style={{ fontFamily: BRAND_FONTS.bodyMedium }}
                  >
                    {THREE_BOX_BUNDLE_FULL_NOTICE}
                  </VaText>
                </View>
              )}

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: designFoundations.space.sm }}>
                {MEAL_KITS.map((kit) => {
                  const count = bundleState.kitIds.filter((id) => id === kit.id).length;
                  const full = bundleSummary.isComplete;
                  const unavailable = full && count === 0;
                  const name = kit.name.replace(/ Kit$| Box Kit$| Night Kit$| Double-Pot Kit$/, '');
                  return (
                    <Pressable
                      key={kit.id}
                      accessibilityRole="button"
                      accessibilityLabel={unavailable ? `${name}: bundle is full` : `${full ? 'Remove one' : 'Add'} ${name}, ${count} selected`}
                      accessibilityState={{ disabled: unavailable }}
                      disabled={unavailable}
                      onPress={() => {
                        triggerHaptic('light');
                        setBundleState((prev) =>
                          prev.kitIds.length < 3
                            ? addThreeBoxBundleKit(prev, kit.id)
                            : removeThreeBoxBundleKit(prev, kit.id)
                        );
                      }}
                      style={{
                        minHeight: t.minTapHeight,
                        justifyContent: 'center',
                        opacity: unavailable ? .55 : 1,
                        paddingHorizontal: designFoundations.space.md,
                        paddingVertical: designFoundations.space.sm,
                        borderRadius: designFoundations.radius.md,
                        backgroundColor: count > 0 ? t.accent : t.bgForestElevated,
                        borderWidth: 1,
                        borderColor: count > 0 ? t.accent : t.borderOnForest,
                      }}
                    >
                      <VaText
                        role="caption"
                        tone={count > 0 ? 'accentInk' : 'onForest'}
                        tabular
                        style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
                      >
                        {name}{full ? count > 0 ? ` − ×${count}` : '' : count > 0 ? ` + ×${count}` : ' +'}
                      </VaText>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable accessibilityRole="button" accessibilityLabel="Reset bundle" onPress={() => setBundleState(resetThreeBoxBundle())}
                style={{ minHeight: t.minTapHeight, alignSelf: 'flex-start', justifyContent: 'center' }}>
                <VaText
                  role="caption"
                  tone="accentOnForest"
                  style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
                >
                  Reset bundle
                </VaText>
              </Pressable>

              {bundleSummary.count > 0 && (
                <View
                  style={{
                    paddingTop: designFoundations.space.md,
                    borderTopWidth: 1,
                    borderTopColor: t.borderOnForest,
                    gap: designFoundations.space.xs,
                  }}
                >
                  <VaText role="caption" tone="onForestMuted">
                    {bundleSummary.isComplete ? 'Example bundle total' : 'Example subtotal'}
                  </VaText>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: designFoundations.space.sm }}>
                    <VaText
                      role="title"
                      tone="onForest"
                      tabular
                      style={{ fontFamily: BRAND_FONTS.displayBold }}
                    >
                      {formatHubPrice(
                        bundleSummary.isComplete ? bundleSummary.bundlePriceUsd : bundleSummary.retailTotalUsd,
                        hub
                      )}
                    </VaText>
                    {bundleSummary.isComplete && (
                      <>
                        <VaText
                          role="caption"
                          tone="onForestMuted"
                          tabular
                          style={{ textDecorationLine: 'line-through' }}
                        >
                          {formatHubPrice(bundleSummary.retailTotalUsd, hub)}
                        </VaText>
                        <VaText
                          role="caption"
                          tone="accentOnForest"
                          tabular
                          style={{ fontFamily: BRAND_FONTS.bodyBold }}
                        >
                          Save {bundleSummary.discountPct}% ({formatHubPrice(bundleSummary.savingsUsd, hub)})
                        </VaText>
                      </>
                    )}
                  </View>
                  <VaText role="caption" tone="onForestMuted" tabular>
                    Feeds {bundleSummary.totalFeedsMin}–{bundleSummary.totalFeedsMax} · Ordering is not available
                  </VaText>
                </View>
              )}

              <AdaptiveButton
                fullWidth
                disabled={!bundleSummary.isComplete}
                label={
                  bundleSummary.isComplete
                    ? `Save bundle preview · ${formatHubPrice(bundleSummary.bundlePriceUsd, hub)}`
                    : `Pick ${3 - bundleSummary.count} more box${3 - bundleSummary.count > 1 ? 'es' : ''}`
                }
                onPress={() => {
                  const item = buildThreeBoxBundleCartItem(bundleState);
                  if (!item) return;
                  triggerHaptic('success');
                  addToCart(item);
                  showToast('Saved bundle preview to this device');
                }}
              />
            </AdaptiveCard>
          </View>
        )}

        {/* ============================================================
            SEGMENT 3: SIGNATURE PANTRY BASES & CURATED PARTNER GEAR
            ============================================================ */}
        {segment === 'pantry' && (
          <View style={{ gap: 16 }}>
            <VaText
              role="title"
              tone="primary"
              accessibilityRole="header"
              style={{ fontFamily: BRAND_FONTS.displayBold }}
            >
              Small-batch pantry foundations
            </VaText>

            {PANTRY_BASES.map((prod) => (
              <AdaptiveCard key={prod.id} style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                  <Image
                    source={resolveDishImage(prod.image)}
                    style={{ width: 82, height: 82, borderRadius: 10 }}
                    resizeMode="cover"
                  />
                  <View style={{ flex: 1, gap: 3 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 }}>
                      <VaText
                        role="bodyStrong"
                        tone="primary"
                        style={{ fontFamily: BRAND_FONTS.displaySemiBold, flex: 1 }}
                      >
                        {prod.name}
                      </VaText>
                      <VaText
                        role="bodyStrong"
                        tone="accent"
                        tabular
                        style={{ fontFamily: BRAND_FONTS.displayBold }}
                      >
                        {formatHubPrice(prod.priceUsd, hub)}
                      </VaText>
                    </View>
                    <VaText role="measure" tone="measure">
                      {prod.servingsOrSize}
                    </VaText>
                    <VaText
                      role="caption"
                      tone="muted"
                      numberOfLines={2}
                      style={{ fontFamily: BRAND_FONTS.bodyRegular }}
                    >
                      {prod.tagline}
                    </VaText>
                  </View>
                </View>
                <AdaptiveButton
                  variant="secondary"
                  fullWidth
                  label="Save to preview bag"
                  accessibilityLabel={`Save to preview bag: ${prod.name}`}
                  onPress={() => {
                    triggerHaptic('success');
                    addToCart({
                      productId: prod.id,
                      name: prod.name,
                      category: prod.category,
                      variantLabel: prod.servingsOrSize,
                      unitPriceUsd: prod.priceUsd,
                      quantity: 1,
                      image: prod.image,
                    });
                    showToast(`Saved ${prod.name} to this device`);
                  }}
                  icon={<Ionicons name="bag-add-outline" size={16} color={t.textPrimary} />}
                />
              </AdaptiveCard>
            ))}

            {/* FTC-Compliant Partner Appliances & Precision Tools */}
            <View style={{ gap: 12, marginTop: 8 }}>
              <VaText
                role="title"
                tone="primary"
                accessibilityRole="header"
                style={{ fontFamily: BRAND_FONTS.displayBold }}
              >
                Appliances &amp; tools that earn their place
              </VaText>

              <AdaptiveCard style={{ gap: 6, borderLeftWidth: 3, borderLeftColor: t.accent }}>
                <VaText
                  role="caption"
                  tone="primary"
                  style={{ fontFamily: BRAND_FONTS.bodyBold }}
                >
                  FTC Disclosure · Partner Links
                </VaText>
                <VaText
                  role="caption"
                  tone="muted"
                  style={{ fontFamily: BRAND_FONTS.bodyRegular }}
                >
                  {EQUIPMENT_FTC_DISCLOSURE}
                </VaText>
              </AdaptiveCard>

              {KITCHEN_EQUIPMENT.filter((eq) => eq.monetization === 'affiliate').map((eq) => {
                const primaryOffer = eq.affiliateOffers?.[0];
                if (!primaryOffer) return null;
                return (
                  <AdaptiveCard key={eq.id} style={{ gap: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <VaText
                        role="caption"
                        tone="accent"
                        style={{
                          fontFamily: BRAND_FONTS.bodyBold,
                          letterSpacing: 0.5,
                          textTransform: 'uppercase',
                        }}
                      >
                        {eq.slot}
                      </VaText>
                      <View
                        style={{
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                          borderRadius: 5,
                          backgroundColor: t.bgElevated,
                          borderWidth: t.separatorWidth,
                          borderColor: t.borderStrong,
                        }}
                      >
                        <VaText
                          role="caption"
                          tone="primary"
                          style={{ fontFamily: BRAND_FONTS.bodyBold }}
                        >
                          Paid link
                        </VaText>
                      </View>
                    </View>
                    <VaText
                      role="bodyStrong"
                      tone="primary"
                      style={{ fontFamily: BRAND_FONTS.displaySemiBold }}
                    >
                      {eq.recommendedProduct}
                    </VaText>
                    <VaText
                      role="caption"
                      tone="muted"
                      style={{ fontFamily: BRAND_FONTS.bodyRegular }}
                    >
                      {eq.whyItEarnsItsPlace}
                    </VaText>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 2 }}>
                      <VaText
                        role="caption"
                        tone="primary"
                        tabular
                        style={{ fontFamily: BRAND_FONTS.bodyBold }}
                      >
                        {eq.priceRangeLabel}
                      </VaText>
                      <AdaptiveButton
                        variant="secondary"
                        label={`${primaryOffer.retailer} · Paid link`}
                        accessibilityLabel={`${primaryOffer.retailer} · Paid link for ${eq.recommendedProduct}`}
                        icon={<Ionicons name="open-outline" size={14} color={t.textPrimary} />}
                        onPress={() => {
                          void Linking.openURL(primaryOffer.url);
                        }}
                      />
                    </View>
                  </AdaptiveCard>
                );
              })}
            </View>
          </View>
        )}
      </View>
    </ScrollView>
  );
}
