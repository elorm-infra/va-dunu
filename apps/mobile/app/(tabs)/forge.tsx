import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Linking, Pressable, RefreshControl, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  EQUIPMENT_FTC_DISCLOSURE,
  fetchForgeBatchStats,
  FORGE_HARDWARE,
  formatHubPrice,
  forgeSavingsUsd,
  KITCHEN_EQUIPMENT,
  STORE_PRODUCTS,
  type ForgeBatchStatus,
  type ForgeCategory,
  type ForgeHardwarePiece,
} from '@va-dunu/core';
import { resolveDishImage } from '@/src/assets/dishImages';
import { AdaptiveButton, AdaptiveCard, sharedNativeStyles, triggerHaptic } from '@/src/components/NativePrimitives';
import { ForgeProductCard, PriceTag, ProductBadge, StarRating, TrustStrip } from '@/src/components/ForgeCommerce';
import { useAppState } from '@/src/state/AppStateContext';
import { BRAND_FONTS, IS_ANDROID, IS_IOS, useVaDunuTheme } from '@/src/theme/tokens';

type Filter = 'All' | ForgeCategory;
const FILTERS: Filter[] = ['All', 'Cookware', 'Prep', 'Fire', 'Tools', 'Bundle'];
const MAX_CONTENT_WIDTH = 760;

export default function ForgeStorefrontScreen() {
  const t = useVaDunuTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { hub, addToCart } = useAppState();

  const [batches, setBatches] = useState<ForgeBatchStatus[]>([]);
  const [filter, setFilter] = useState<Filter>('All');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const { batches: b } = await fetchForgeBatchStats();
    setBatches(b);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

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

  const visible = useMemo(
    () => FORGE_HARDWARE.filter((p) => p.sku !== 'FORGE-SUITE' && (filter === 'All' || p.category === filter)),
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
  };

  const openPiece = (sku: string) => router.push({ pathname: '/forge/[sku]', params: { sku } });

  const kitsAndPantry = STORE_PRODUCTS.filter((p) => p.category !== 'Cookware');

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: t.bgPage }}
      contentContainerStyle={{ paddingBottom: 48, alignItems: 'center' }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={t.accent} colors={[t.accent]} />}
    >
      <View style={{ width: '100%', maxWidth: MAX_CONTENT_WIDTH, padding: 16, gap: 20 }}>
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
          <Image source={resolveDishImage('./images/forge-prep-duo.jpg')} style={{ width: '100%', height: 230 }} resizeMode="cover" />
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: 0, backgroundColor: 'rgba(7,20,15,0.38)' }} />
          <View style={{ position: 'absolute', left: 16, right: 16, bottom: 16, gap: 6 }}>
            <ProductBadge label="New · Prep Station" tone="light" />
            <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 28, lineHeight: 31, color: '#F6F6F2' }}>
              The edge Ghanaian{'\n'}cooking deserves.
            </Text>
            <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 13.5, color: 'rgba(246,246,242,0.86)' }}>
              Damascus chef knife + end-grain iroko board · from {formatHubPrice(board.fullPriceUsd, hub)}
            </Text>
          </View>
        </Pressable>

        {/* Batch countdown */}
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
            Reserve with a refundable deposit. Every piece is serial-numbered and ships with a Box Kit bonus.
          </Text>
        </AdaptiveCard>

        {/* Category filter chips (iOS capsule / Material 3 filter chips) */}
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <Text accessibilityRole="header" style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 22, color: t.textPrimary }}>
              Shop the Forge
            </Text>
            <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12.5, color: t.textMuted }}>{visible.length} pieces</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {FILTERS.map((f) => {
              const active = f === filter;
              return (
                <Pressable
                  key={f}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  android_ripple={IS_ANDROID ? { color: t.ripple, borderless: false } : undefined}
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
                  {IS_ANDROID && active ? <Ionicons name="checkmark" size={14} color={t.accent} /> : null}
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

        {/* Product grid */}
        {filter !== 'Bundle' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {visible.map((piece) => (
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

        {/* Prep Duo + Founder Suite bundles */}
        {(filter === 'All' || filter === 'Bundle' || filter === 'Prep') && (
          <View style={{ gap: 12 }}>
            <Text accessibilityRole="header" style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 20, color: t.textPrimary }}>
              Bundle &amp; save
            </Text>

            <AdaptiveCard style={{ padding: 0, overflow: 'hidden' }}>
              <View style={{ flexDirection: 'row' }}>
                <Image source={resolveDishImage(knife.image)} style={{ width: '50%', height: 130 }} resizeMode="cover" />
                <Image source={resolveDishImage(board.image)} style={{ width: '50%', height: 130 }} resizeMode="cover" />
              </View>
              <View style={{ padding: 14, gap: 8 }}>
                <ProductBadge label={`Save ${formatHubPrice(36, hub)}`} />
                <Text style={{ fontFamily: BRAND_FONTS.displaySemiBold, fontSize: 17, color: t.textPrimary }}>
                  The Prep Station Duo
                </Text>
                <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, color: t.textMuted }}>
                  FORGE 05 Damascus chef knife + FORGE 06 end-grain board, matched serials.
                </Text>
                <PriceTag amountUsd={knife.fullPriceUsd + board.fullPriceUsd - 36} compareAtUsd={knife.fullPriceUsd + board.fullPriceUsd} hub={hub} size={18} />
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
              style={({ pressed }) => ({ opacity: IS_IOS && pressed ? 0.88 : 1 })}
            >
              <AdaptiveCard forest style={{ padding: 0, overflow: 'hidden' }}>
                <Image source={resolveDishImage(suite.image)} style={{ width: '100%', height: 150 }} resizeMode="cover" />
                <View style={{ padding: 14, gap: 6 }}>
                  <ProductBadge label={suite.badge || 'Founder'} />
                  <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 19, color: '#F6F6F2' }}>{suite.name}</Text>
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
                    You save {formatHubPrice(forgeSavingsUsd(suite), hub)} · Matched Founder serials #001–#100 · {remainingFor('FORGE-SUITE') ?? 36} left
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
                    <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 14, color: '#F6F6F2' }}>View the suite</Text>
                    <Ionicons name="chevron-forward" size={16} color="#F6F6F2" />
                  </View>
                </View>
              </AdaptiveCard>
            </Pressable>
          </View>
        )}

        <TrustStrip hub={hub} />

        {/* Meal kits & pantry */}
        <Text accessibilityRole="header" style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 20, color: t.textPrimary }}>
          Meal kits &amp; pantry foundations
        </Text>
        <View style={{ gap: 12 }}>
          {kitsAndPantry.map((prod) => (
            <AdaptiveCard key={prod.id} style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <Image source={resolveDishImage(prod.image)} style={{ width: 76, height: 76, borderRadius: 10 }} resizeMode="cover" />
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 }}>
                    <Text style={{ fontFamily: BRAND_FONTS.displaySemiBold, fontSize: 15.5, color: t.textPrimary, flex: 1 }}>{prod.name}</Text>
                    <Text style={[{ fontFamily: BRAND_FONTS.displayBold, fontSize: 15.5, color: t.accent }, sharedNativeStyles.tabular]}>
                      {formatHubPrice(prod.priceUsd, hub)}
                    </Text>
                  </View>
                  <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12, color: t.fresh }}>
                    {prod.category} · {prod.timeSavedLabel || prod.servingsOrSize}
                  </Text>
                  <Text numberOfLines={2} style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, color: t.textMuted }}>
                    {prod.tagline}
                  </Text>
                </View>
              </View>
              <AdaptiveButton
                variant="secondary"
                fullWidth
                label={`Add to bag (${formatHubPrice(prod.priceUsd, hub)})`}
                onPress={() =>
                  addToCart({
                    productId: prod.id,
                    name: prod.name,
                    category: prod.category,
                    variantLabel: prod.servingsOrSize,
                    unitPriceUsd: prod.priceUsd,
                    quantity: 1,
                    image: prod.image,
                  })
                }
                icon={<Ionicons name="bag-add-outline" size={16} color={t.textPrimary} />}
              />
            </AdaptiveCard>
          ))}
        </View>

        {/* Curated Partner Appliances & Precision Tools (FTC 16 CFR Part 255 Compliant) */}
        <View style={{ gap: 12, marginTop: 6 }}>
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
    </ScrollView>
  );
}
