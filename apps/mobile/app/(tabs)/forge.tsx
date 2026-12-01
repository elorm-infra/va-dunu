import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Image,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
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
  fetchForgeBatchStats,
  FORGE_HARDWARE,
  formatHubExactPrice,
  formatHubPrice,
  forgeSavingsUsd,
  getKitTier,
  getScaledKitComponents,
  KITCHEN_EQUIPMENT,
  MEAL_KITS,
  PANTRY_BASES,
  PRODUCT_BY_ID,
  THREE_BOX_BUNDLE_DISCOUNT_PCT,
  type ForgeBatchStatus,
  type ForgeCategory,
  type ForgeHardwarePiece,
} from '@va-dunu/core';
import { resolveDishImage } from '@/src/assets/dishImages';
import {
  AdaptiveButton,
  AdaptiveCard,
  AdaptiveSegmentedControl,
  sharedNativeStyles,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import {
  ForgeProductCard,
  PriceTag,
  ProductBadge,
  StarRating,
  TrustStrip,
} from '@/src/components/ForgeCommerce';
import { useAppState } from '@/src/state/AppStateContext';
import { BRAND_FONTS, IS_ANDROID, IS_IOS, useVaDunuTheme } from '@/src/theme/tokens';

type StoreSegment = 'kits' | 'forge' | 'pantry';
type ForgeFilter = 'All' | ForgeCategory;
const FORGE_FILTERS: ForgeFilter[] = ['All', 'Cookware', 'Prep', 'Fire', 'Tools', 'Bundle'];
const MAX_CONTENT_WIDTH = 760;

export default function ForgeStorefrontScreen() {
  const t = useVaDunuTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { hub, addToCart } = useAppState();

  // Lead with Meal Kits as the primary storefront tab
  const [segment, setSegment] = useState<StoreSegment>('kits');
  const [batches, setBatches] = useState<ForgeBatchStatus[]>([]);
  const [filter, setFilter] = useState<ForgeFilter>('All');
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Mobile 3-Box Bundle builder state
  const [bundleIds, setBundleIds] = useState<string[]>(['KIT-JOLLOF', 'KIT-WAAKYE']);
  const bundleSummary = useMemo(() => computeThreeBoxBundle(bundleIds, 'table'), [bundleIds]);

  const load = useCallback(async () => {
    const { batches: b } = await fetchForgeBatchStats();
    setBatches(b);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    triggerHaptic('light');
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  };

  const contentWidth = Math.min(width, MAX_CONTENT_WIDTH) - 32;
  const columns = contentWidth > 560 ? 3 : 2;
  const cardWidth = Math.floor((contentWidth - 12 * (columns - 1)) / columns);

  const suite = FORGE_HARDWARE.find((p) => p.sku === 'FORGE-SUITE')!;
  const knife = FORGE_HARDWARE.find((p) => p.sku === 'FORGE-05')!;
  const board = FORGE_HARDWARE.find((p) => p.sku === 'FORGE-06')!;

  const visibleForge = useMemo(
    () =>
      FORGE_HARDWARE.filter(
        (p) => p.sku !== 'FORGE-SUITE' && (filter === 'All' || p.category === filter)
      ),
    [filter]
  );

  const remainingFor = (sku: string) => {
    const b = batches.find((x) => x.sku === sku);
    return b ? Math.max(0, b.total_allocation - b.reserved_count) : undefined;
  };

  const totalReserved = batches.reduce((s, b) => s + b.reserved_count, 0);
  const totalAllocation = batches.reduce((s, b) => s + b.total_allocation, 0);
  const batchPct = totalAllocation ? Math.round((totalReserved / totalAllocation) * 100) : 63;

  const quickAddDeposit = (piece: ForgeHardwarePiece) => {
    addToCart({
      productId: `${piece.sku}-deposit`,
      name: `${piece.code} · ${piece.name}`,
      category: 'Cookware',
      variantLabel: `${piece.finishes[0].name} · Deposit`,
      unitPriceUsd: piece.depositUsd,
      quantity: 1,
      image: piece.image,
    });
    showToast(`Added ${piece.code} deposit to Bag`);
  };

  const openPiece = (sku: string) => router.push({ pathname: '/forge/[sku]', params: { sku } });
  const openKit = (id: string) => router.push({ pathname: '/kit/[id]', params: { id } });

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: t.bgPage }}
      contentContainerStyle={{ paddingBottom: 48, alignItems: 'center' }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void onRefresh()}
          tintColor={t.accent}
          colors={[t.accent]}
        />
      }
    >
      <View style={{ width: '100%', maxWidth: MAX_CONTENT_WIDTH, padding: 16, gap: 18 }}>
        {/* TOP STOREFRONT SEGMENT SWITCHER (MEAL KITS FIRST) */}
        <AdaptiveSegmentedControl
          value={segment}
          onChange={setSegment}
          options={[
            { value: 'kits', label: 'Meal Kits' },
            { value: 'forge', label: 'Va Dunu Forge' },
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
            <Ionicons name="checkmark-circle" size={17} color="#45B37C" />
            <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13, color: '#F6F6F2' }}>
              {toast}
            </Text>
          </View>
        )}

        {/* ============================================================
            SEGMENT 1: MEAL KITS IN A BOX (TRANSPARENT UNBOXING CARDS + 3-BOX BUNDLE)
            ============================================================ */}
        {segment === 'kits' && (
          <View style={{ gap: 16 }}>
            <View style={{ gap: 4 }}>
              <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 23, color: t.textPrimary }}>
                Ghanaian Meal Kits in a Box
              </Text>
              <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13.5, color: t.textMuted }}>
                Tap any box to inspect exact pouches, weights, fresh additions, and Table (4–6),
                Gathering (8–10), or Feast (14–16) sizes.
              </Text>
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
                <AdaptiveCard key={kit.id} style={{ padding: 0, overflow: 'hidden' }}>
                  <Pressable
                    onPress={() => {
                      triggerHaptic('light');
                      openKit(kit.id);
                    }}
                  >
                    <View style={{ position: 'relative', height: 168 }}>
                      <Image
                        source={resolveDishImage(kit.image)}
                        style={{ width: '100%', height: '100%' }}
                        resizeMode="cover"
                      />
                      <View
                        style={{
                          position: 'absolute',
                          top: 10,
                          left: 10,
                          right: 10,
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <View
                          style={{
                            backgroundColor: 'rgba(13, 36, 28, 0.9)',
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                            borderRadius: 999,
                          }}
                        >
                          <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 11.5, color: '#F6F6F2' }}>
                            {tableTier.feedsLabel}
                          </Text>
                        </View>
                        <View
                          style={{
                            backgroundColor: 'rgba(246, 246, 242, 0.94)',
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                            borderRadius: 999,
                          }}
                        >
                          <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 11.5, color: '#0D241C' }}>
                            {components.length} items inside
                          </Text>
                        </View>
                      </View>
                      <View
                        style={{
                          position: 'absolute',
                          bottom: 10,
                          left: 10,
                          backgroundColor: 'rgba(13, 36, 28, 0.86)',
                          paddingHorizontal: 9,
                          paddingVertical: 4,
                          borderRadius: 6,
                        }}
                      >
                        <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 12, color: '#F6F6F2' }, sharedNativeStyles.tabular]}>
                          ~{formatHubExactPrice(perPlate, hub)} / plate · {kit.prepTimeLabel}
                        </Text>
                      </View>
                    </View>

                    <View style={{ padding: 14, gap: 9 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 17.5, color: t.textPrimary }}>
                            {kit.name}
                          </Text>
                          <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12.5, color: t.fresh, marginTop: 2 }}>
                            {kit.timeSavedLabel} · 3 box sizes (4–16 guests)
                          </Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={[{ fontFamily: BRAND_FONTS.displayBold, fontSize: 18, color: t.accent }, sharedNativeStyles.tabular]}>
                            {formatHubPrice(tableTier.priceUsd, hub)}
                          </Text>
                          {kit.kitDetails && (
                            <Text style={[{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 11.5, color: t.textMuted }, sharedNativeStyles.tabular]}>
                              ★ {kit.kitDetails.rating.toFixed(1)} ({kit.kitDetails.reviewCount})
                            </Text>
                          )}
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
                            <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 11.5, color: t.textPrimary }}>
                              {item.name}
                            </Text>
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
                            <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 11.5, color: t.fresh }}>
                              +{components.length - 3} more
                            </Text>
                          </View>
                        )}
                      </View>

                      <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12.5, color: t.textMuted }}>
                        <Text style={{ fontFamily: BRAND_FONTS.bodyBold, color: t.textPrimary }}>
                          Just add (~{formatHubPrice(freshEst, hub)}):{' '}
                        </Text>
                        {freshLine}
                      </Text>

                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 2 }}>
                        <View style={{ flex: 1.25 }}>
                          <AdaptiveButton
                            fullWidth
                            label="Inspect Box & Sizes"
                            onPress={() => openKit(kit.id)}
                          />
                        </View>
                        <View style={{ flex: 0.95 }}>
                          <AdaptiveButton
                            variant="secondary"
                            fullWidth
                            label={`Quick Add`}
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
                              showToast(`Added ${kit.name} to Bag`);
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
            <AdaptiveCard forest style={{ gap: 12 }}>
              <View>
                <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 11.5, letterSpacing: 0.8, color: '#F39A82' }}>
                  SAVE {THREE_BOX_BUNDLE_DISCOUNT_PCT}% + FREE SHIPPING
                </Text>
                <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 20, color: '#F6F6F2', marginTop: 3 }}>
                  Build a 3-Box Feast Bundle ({bundleSummary.count}/3)
                </Text>
                <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, color: t.textOnForestMuted, marginTop: 2 }}>
                  Tap any 3 shelf-stable boxes below to unlock {THREE_BOX_BUNDLE_DISCOUNT_PCT}% off and free {hub.name} shipping.
                </Text>
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {MEAL_KITS.map((kit) => {
                  const count = bundleIds.filter((id) => id === kit.id).length;
                  return (
                    <Pressable
                      key={kit.id}
                      onPress={() => {
                        triggerHaptic('light');
                        if (bundleIds.length < 3) {
                          setBundleIds((prev) => [...prev, kit.id]);
                        } else if (count > 0) {
                          const idx = bundleIds.lastIndexOf(kit.id);
                          setBundleIds((prev) => [...prev.slice(0, idx), ...prev.slice(idx + 1)]);
                        }
                      }}
                      style={{
                        paddingHorizontal: 11,
                        paddingVertical: 8,
                        borderRadius: 10,
                        backgroundColor: count > 0 ? t.accent : t.bgForestElevated,
                        borderWidth: 1,
                        borderColor: count > 0 ? t.accent : t.borderOnForest,
                      }}
                    >
                      <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 12.5, color: '#F6F6F2' }}>
                        {kit.name.replace(/ Kit$| Box Kit$| Night Kit$| Double-Pot Kit$/, '')}
                        {count > 0 ? ` ×${count}` : ' +'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {bundleIds.length > 0 && (
                <Pressable onPress={() => setBundleIds([])}>
                  <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 12, color: '#F39A82' }}>
                    Reset 3 slots
                  </Text>
                </Pressable>
              )}

              <AdaptiveButton
                fullWidth
                disabled={!bundleSummary.isComplete}
                label={
                  bundleSummary.isComplete
                    ? `Add 3-Box Bundle · ${formatHubPrice(bundleSummary.bundlePriceUsd, hub)} (Save ${formatHubPrice(bundleSummary.savingsUsd, hub)})`
                    : `Pick ${3 - bundleSummary.count} more box${3 - bundleSummary.count > 1 ? 'es' : ''} to unlock 15% off`
                }
                onPress={() => {
                  if (!bundleSummary.isComplete) return;
                  triggerHaptic('success');
                  const names = bundleIds
                    .map((id) => PRODUCT_BY_ID[id]?.name.replace(/ Kit$| Box Kit$/, ''))
                    .join(' + ');
                  addToCart({
                    productId: `BUNDLE-3BOX-table-${bundleIds.join('-')}`,
                    name: `3-Box Ghana Feast Bundle (-${THREE_BOX_BUNDLE_DISCOUNT_PCT}%)`,
                    category: 'Meal Kits',
                    variantLabel: `${names} · Table Boxes (4–6 ea)`,
                    unitPriceUsd: bundleSummary.bundlePriceUsd,
                    quantity: 1,
                    image: PRODUCT_BY_ID[bundleIds[0]]?.image || './images/hero-ghana-table.jpg',
                  });
                  showToast('Added 3-Box Bundle to Bag');
                }}
              />
            </AdaptiveCard>
          </View>
        )}

        {/* ============================================================
            SEGMENT 2: VA DUNU FORGE COOKWARE SHOWROOM
            ============================================================ */}
        {segment === 'forge' && (
          <View style={{ gap: 18 }}>
            {/* Hero merchandising banner */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Shop the new Prep Station: Damascus chef knife and end-grain board"
              onPress={() => {
                triggerHaptic('light');
                openPiece('FORGE-05');
              }}
              style={({ pressed }) => ({
                borderRadius: t.cardRadius + 4,
                overflow: 'hidden',
                backgroundColor: t.bgForest,
                opacity: IS_IOS && pressed ? 0.92 : 1,
              })}
            >
              <Image
                source={resolveDishImage('./images/forge-prep-duo.jpg')}
                style={{ width: '100%', height: 220 }}
                resizeMode="cover"
              />
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: 0, backgroundColor: 'rgba(7,20,15,0.38)' }} />
              <View style={{ position: 'absolute', left: 16, right: 16, bottom: 16, gap: 6 }}>
                <ProductBadge label="New · Prep Station" tone="light" />
                <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 27, lineHeight: 30, color: '#F6F6F2' }}>
                  The edge Ghanaian{'\n'}cooking deserves.
                </Text>
                <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 13.5, color: 'rgba(246,246,242,0.86)' }}>
                  Damascus chef knife + end-grain iroko board · from {formatHubPrice(board.fullPriceUsd, hub)}
                </Text>
              </View>
            </Pressable>

            <AdaptiveCard forest style={{ gap: 10, paddingVertical: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Ionicons name="flame" size={18} color="#F39A82" />
                <Text style={{ flex: 1, fontFamily: BRAND_FONTS.bodyBold, fontSize: 14, color: '#F6F6F2' }}>
                  Founding Batch #001 · {batchPct}% reserved
                </Text>
                <Text style={[{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 12, color: '#F39A82' }, sharedNativeStyles.tabular]}>
                  {Math.max(0, totalAllocation - totalReserved) || '—'} serials left
                </Text>
              </View>
              <View style={{ height: 6, borderRadius: 4, backgroundColor: 'rgba(246,246,242,0.14)', overflow: 'hidden' }}>
                <View style={{ width: `${batchPct}%`, height: '100%', backgroundColor: t.accent }} />
              </View>
              <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12, color: t.textOnForestMuted }}>
                Reserve with a refundable deposit. Every piece is serial-numbered and ships Q2 2027.
              </Text>
            </AdaptiveCard>

            <View style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
                <Text accessibilityRole="header" style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 21, color: t.textPrimary }}>
                  Shop the Forge
                </Text>
                <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12.5, color: t.textMuted }}>
                  {visibleForge.length} pieces
                </Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {FORGE_FILTERS.map((f) => {
                  const active = f === filter;
                  return (
                    <Pressable
                      key={f}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => {
                        triggerHaptic('light');
                        setFilter(f);
                      }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 4,
                        paddingHorizontal: 14,
                        height: IS_ANDROID ? 32 : 34,
                        borderRadius: IS_ANDROID ? 8 : 17,
                        backgroundColor: active ? (IS_ANDROID ? t.accentSoft : t.textPrimary) : t.bgSurface,
                        borderWidth: IS_ANDROID ? 1 : t.separatorWidth,
                        borderColor: active ? (IS_ANDROID ? t.accent : t.textPrimary) : t.borderStrong,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: BRAND_FONTS.bodySemiBold,
                          fontSize: 13,
                          color: active ? (IS_ANDROID ? t.accent : t.bgPage) : t.textPrimary,
                        }}
                      >
                        {f === 'Bundle' ? 'Bundles' : f}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {filter !== 'Bundle' ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                {visibleForge.map((piece) => (
                  <ForgeProductCard
                    key={piece.sku}
                    piece={piece}
                    hub={hub}
                    width={cardWidth}
                    remaining={remainingFor(piece.sku)}
                    onPress={() => openPiece(piece.sku)}
                    onQuickAdd={() => quickAddDeposit(piece)}
                  />
                ))}
              </View>
            ) : null}

            {(filter === 'All' || filter === 'Bundle' || filter === 'Prep') && (
              <View style={{ gap: 12 }}>
                <Text accessibilityRole="header" style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 19, color: t.textPrimary }}>
                  Bundle &amp; save
                </Text>

                <AdaptiveCard style={{ padding: 0, overflow: 'hidden' }}>
                  <View style={{ flexDirection: 'row' }}>
                    <Image source={resolveDishImage(knife.image)} style={{ width: '50%', height: 125 }} resizeMode="cover" />
                    <Image source={resolveDishImage(board.image)} style={{ width: '50%', height: 125 }} resizeMode="cover" />
                  </View>
                  <View style={{ padding: 14, gap: 8 }}>
                    <ProductBadge label={`Save ${formatHubPrice(36, hub)}`} />
                    <Text style={{ fontFamily: BRAND_FONTS.displaySemiBold, fontSize: 17, color: t.textPrimary }}>
                      The Prep Station Duo
                    </Text>
                    <PriceTag
                      amountUsd={knife.fullPriceUsd + board.fullPriceUsd - 36}
                      compareAtUsd={knife.fullPriceUsd + board.fullPriceUsd}
                      hub={hub}
                      size={18}
                    />
                    <AdaptiveButton
                      fullWidth
                      label={`Reserve duo · ${formatHubPrice(knife.depositUsd + board.depositUsd, hub)} deposit`}
                      icon={<Ionicons name="bag-add-outline" size={16} color="#FFFFFF" />}
                      onPress={() =>
                        addToCart({
                          productId: 'FORGE-PREP-DUO-deposit',
                          name: 'Prep Station Duo · FORGE 05 + 06',
                          category: 'Cookware',
                          variantLabel: 'Wenge & Brass · Iroko & Walnut · Deposit',
                          unitPriceUsd: knife.depositUsd + board.depositUsd,
                          quantity: 1,
                          image: './images/forge-prep-duo.jpg',
                        })
                      }
                    />
                  </View>
                </AdaptiveCard>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    triggerHaptic('light');
                    openPiece('FORGE-SUITE');
                  }}
                >
                  <AdaptiveCard forest style={{ padding: 0, overflow: 'hidden' }}>
                    <Image source={resolveDishImage(suite.image)} style={{ width: '100%', height: 145 }} resizeMode="cover" />
                    <View style={{ padding: 14, gap: 6 }}>
                      <ProductBadge label={suite.badge || 'Founder'} />
                      <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 19, color: '#F6F6F2' }}>
                        {suite.name}
                      </Text>
                      <StarRating rating={suite.rating} count={suite.reviewCount} mutedColor={t.textOnForestMuted} />
                      <PriceTag
                        amountUsd={suite.fullPriceUsd}
                        compareAtUsd={suite.compareAtUsd}
                        hub={hub}
                        size={20}
                        color="#F6F6F2"
                        mutedColor={t.textOnForestMuted}
                      />
                      <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12.5, color: '#F39A82' }}>
                        You save {formatHubPrice(forgeSavingsUsd(suite), hub)} · {remainingFor('FORGE-SUITE') ?? 36} left
                      </Text>
                    </View>
                  </AdaptiveCard>
                </Pressable>
              </View>
            )}

            <TrustStrip hub={hub} />
          </View>
        )}

        {/* ============================================================
            SEGMENT 3: SIGNATURE PANTRY BASES & CURATED PARTNER GEAR
            ============================================================ */}
        {segment === 'pantry' && (
          <View style={{ gap: 16 }}>
            <Text accessibilityRole="header" style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 20, color: t.textPrimary }}>
              Small-batch pantry foundations
            </Text>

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
                      <Text style={{ fontFamily: BRAND_FONTS.displaySemiBold, fontSize: 15.5, color: t.textPrimary, flex: 1 }}>
                        {prod.name}
                      </Text>
                      <Text style={[{ fontFamily: BRAND_FONTS.displayBold, fontSize: 15.5, color: t.accent }, sharedNativeStyles.tabular]}>
                        {formatHubPrice(prod.priceUsd, hub)}
                      </Text>
                    </View>
                    <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12, color: t.fresh }}>
                      {prod.servingsOrSize}
                    </Text>
                    <Text numberOfLines={2} style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12.5, color: t.textMuted }}>
                      {prod.tagline}
                    </Text>
                  </View>
                </View>
                <AdaptiveButton
                  variant="secondary"
                  fullWidth
                  label={`Add to bag · ${formatHubPrice(prod.priceUsd, hub)}`}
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
                    showToast(`Added ${prod.name} to Bag`);
                  }}
                  icon={<Ionicons name="bag-add-outline" size={16} color={t.textPrimary} />}
                />
              </AdaptiveCard>
            ))}

            {/* FTC-Compliant Partner Appliances & Precision Tools */}
            <View style={{ gap: 12, marginTop: 8 }}>
              <Text accessibilityRole="header" style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 20, color: t.textPrimary }}>
                Appliances &amp; tools that earn their place
              </Text>

              <AdaptiveCard style={{ gap: 6, borderLeftWidth: 3, borderLeftColor: t.accent }}>
                <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 12.5, color: t.textPrimary }}>
                  FTC Disclosure · Partner Links
                </Text>
                <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12, lineHeight: 17, color: t.textMuted }}>
                  {EQUIPMENT_FTC_DISCLOSURE}
                </Text>
              </AdaptiveCard>

              {KITCHEN_EQUIPMENT.filter((eq) => eq.monetization === 'affiliate').map((eq) => {
                const primaryOffer = eq.affiliateOffers?.[0];
                if (!primaryOffer) return null;
                return (
                  <AdaptiveCard key={eq.id} style={{ gap: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 11, letterSpacing: 0.5, color: t.accent, textTransform: 'uppercase' }}>
                        {eq.slot}
                      </Text>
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
                        <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 10.5, color: t.textPrimary }}>
                          Paid link
                        </Text>
                      </View>
                    </View>
                    <Text style={{ fontFamily: BRAND_FONTS.displaySemiBold, fontSize: 15.5, color: t.textPrimary }}>
                      {eq.recommendedProduct}
                    </Text>
                    <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, lineHeight: 18, color: t.textMuted }}>
                      {eq.whyItEarnsItsPlace}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 2 }}>
                      <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 13, color: t.textPrimary }, sharedNativeStyles.tabular]}>
                        {eq.priceRangeLabel}
                      </Text>
                      <AdaptiveButton
                        variant="secondary"
                        label={`${primaryOffer.retailer} · Paid link`}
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
