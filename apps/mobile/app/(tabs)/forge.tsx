import React, { useMemo, useState } from 'react';
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  computeFreshEstimateUsd,
  computePerPlateUsd,
  computeThreeBoxBundle,
  EQUIPMENT_FTC_DISCLOSURE,
  formatHubExactPrice,
  formatHubPrice,
  getKitTier,
  getScaledKitComponents,
  KITCHEN_EQUIPMENT,
  MEAL_KITS,
  PANTRY_BASES,
  PRODUCT_BY_ID,
} from '@va-dunu/core';
import { resolveDishImage } from '@/src/assets/dishImages';
import {
  AdaptiveButton,
  AdaptiveCard,
  AdaptiveSegmentedControl,
  AsankaGroovePattern,
  VaGradientScrim,
  VaText,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import { useAppState } from '@/src/state/AppStateContext';
import { BRAND_FONTS, designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

type StoreSegment = 'kits' | 'pantry';
const MAX_CONTENT_WIDTH = 760;

export default function ShopScreen() {
  const t = useVaDunuTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { hub, addToCart } = useAppState();

  // Lead with Meal Kits as the primary storefront tab
  const [segment, setSegment] = useState<StoreSegment>('kits');
  const [toast, setToast] = useState<string | null>(null);

  // Mobile 3-Box Bundle builder state
  const [bundleIds, setBundleIds] = useState<string[]>(['KIT-JOLLOF', 'KIT-WAAKYE']);
  const bundleSummary = useMemo(() => computeThreeBoxBundle(bundleIds, 'table'), [bundleIds]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  };

  const contentWidth = Math.min(width, MAX_CONTENT_WIDTH) - 32;
  const columns = contentWidth > 560 ? 3 : 2;
  const cardWidth = Math.floor((contentWidth - 12 * (columns - 1)) / columns);

  const openKit = (id: string) => router.push({ pathname: '/kit/[id]', params: { id } });

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: t.bgPage }}
      contentContainerStyle={{ paddingBottom: f.space.section, alignItems: 'center' }}
    >
      <View style={{ width: '100%', maxWidth: MAX_CONTENT_WIDTH, padding: f.space.lg, gap: f.space.lg }}>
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
              gap: f.space.sm,
              paddingHorizontal: f.space.md,
              paddingVertical: f.space.sm,
              borderRadius: f.radius.md,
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
          <View style={{ gap: f.space.lg }}>
            <View style={{ gap: f.space.xs }}>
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
                  .map((item) => item.name.split('(')[0].trim())
                  .join(' + ') || 'Water or stock';

              return (
                <AdaptiveCard key={kit.id} padding="none" style={{ overflow: 'hidden' }}>
                  <Pressable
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
                      <View style={{ paddingHorizontal: f.space.lg, paddingBottom: f.space.md, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: f.space.md }}>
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

                    <View style={{ padding: f.space.lg, gap: f.space.sm }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: f.space.sm }}>
                        <View style={{ flex: 1 }}>
                          <VaText
                            role="title"
                            tone="primary"
                            style={{ fontFamily: BRAND_FONTS.displayBold }}
                          >
                            {kit.name}
                          </VaText>
                          <VaText role="caption" tone="fresh" style={{ marginTop: f.space.xs }}>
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
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: f.space.sm }}>
                        {components.slice(0, 3).map(({ item }) => (
                          <View
                            key={item.id}
                            style={{
                              paddingHorizontal: f.space.sm,
                              paddingVertical: f.space.xs,
                              borderRadius: f.radius.sm,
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
                              paddingHorizontal: f.space.sm,
                              paddingVertical: f.space.xs,
                              borderRadius: f.radius.sm,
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

                      <View style={{ flexDirection: 'row', gap: f.space.sm, marginTop: f.space.xs }}>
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
                    </View>
                  </Pressable>
                </AdaptiveCard>
              );
            })}

            {/* Build Your 3-Box Bundle Card */}
            <AdaptiveCard forest style={{ gap: f.space.md, overflow: 'hidden', position: 'relative' }}>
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
                  style={{ fontFamily: BRAND_FONTS.displayBold, marginTop: f.space.xs }}
                >
                  Build a 3-Box Feast Bundle ({bundleSummary.count}/3)
                </VaText>
                <VaText
                  role="caption"
                  tone="onForestMuted"
                  style={{ fontFamily: BRAND_FONTS.bodyRegular, marginTop: f.space.xs }}
                >
                  Choose three boxes to save a preview on this device. When full, select a chosen box to remove one. Ordering is not available.
                </VaText>
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: f.space.sm }}>
                {MEAL_KITS.map((kit) => {
                  const count = bundleIds.filter((id) => id === kit.id).length;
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
                        setBundleIds((prev) => {
                          if (prev.length < 3) return [...prev, kit.id];
                          const idx = prev.lastIndexOf(kit.id);
                          return idx === -1 ? prev : [...prev.slice(0, idx), ...prev.slice(idx + 1)];
                        });
                      }}
                      style={{
                        minHeight: t.minTapHeight,
                        justifyContent: 'center',
                        opacity: unavailable ? .55 : 1,
                        paddingHorizontal: f.space.md,
                        paddingVertical: f.space.sm,
                        borderRadius: f.radius.md,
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

              <Pressable accessibilityRole="button" onPress={() => setBundleIds([])}
                style={{ minHeight: t.minTapHeight, alignSelf: 'flex-start', justifyContent: 'center' }}>
                <VaText
                  role="caption"
                  tone="accentOnForest"
                  style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
                >
                  Reset bundle
                </VaText>
              </Pressable>

              <AdaptiveButton
                fullWidth
                disabled={!bundleSummary.isComplete}
                label={
                  bundleSummary.isComplete
                    ? `Save bundle preview · ${formatHubPrice(bundleSummary.bundlePriceUsd, hub)}`
                    : `Pick ${3 - bundleSummary.count} more box${3 - bundleSummary.count > 1 ? 'es' : ''}`
                }
                onPress={() => {
                  if (!bundleSummary.isComplete) return;
                  triggerHaptic('success');
                  const names = bundleIds
                    .map((id) => PRODUCT_BY_ID[id]?.name.replace(/ Kit$| Box Kit$/, ''))
                    .join(' + ');
                  addToCart({
                    productId: `BUNDLE-3BOX-table-${bundleIds.join('-')}`,
                    name: '3-Box Ghana Feast Bundle (preview)',
                    category: 'Meal Kits',
                    variantLabel: `${names} · Table Boxes (4–6 ea)`,
                    unitPriceUsd: bundleSummary.bundlePriceUsd,
                    quantity: 1,
                    image: PRODUCT_BY_ID[bundleIds[0]]?.image || './images/hero-ghana-table.jpg',
                  });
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
          <View style={{ gap: f.space.lg }}>
            <VaText
              role="title"
              tone="primary"
              accessibilityRole="header"
              style={{ fontFamily: BRAND_FONTS.displayBold }}
            >
              Small-batch pantry foundations
            </VaText>

            {PANTRY_BASES.map((prod) => (
              <AdaptiveCard key={prod.id} style={{ gap: f.space.md }}>
                <View style={{ flexDirection: 'row', gap: f.space.md, alignItems: 'center' }}>
                  <Image
                    source={resolveDishImage(prod.image)}
                    style={{ width: 82, height: 82, borderRadius: f.radius.md }}
                    resizeMode="cover"
                  />
                  <View style={{ flex: 1, gap: f.space.xs }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: f.space.sm }}>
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
            <View style={{ gap: f.space.md, marginTop: f.space.sm }}>
              <VaText
                role="title"
                tone="primary"
                accessibilityRole="header"
                style={{ fontFamily: BRAND_FONTS.displayBold }}
              >
                Appliances &amp; tools that earn their place
              </VaText>

              <AdaptiveCard style={{ gap: f.space.sm, borderLeftWidth: 3, borderLeftColor: t.accent }}>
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
                  <AdaptiveCard key={eq.id} style={{ gap: f.space.sm }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: f.space.sm }}>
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
                          paddingHorizontal: f.space.sm,
                          paddingVertical: f.space.xs,
                          borderRadius: f.radius.sm,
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
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: f.space.md, marginTop: f.space.xs }}>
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
