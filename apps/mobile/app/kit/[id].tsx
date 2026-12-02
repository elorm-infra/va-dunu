import { showCommercePreviewNotice } from '@/src/components/commercePreview';
import React, { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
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
  getScaledKitComponents,
  loadLocalKitReviews,
  MONTHLY_CLUB_DISCOUNT_PCT,
  PRODUCT_BY_ID,
  submitKitReview,
  type KitBoxSizeId,
  type KitPurchaseCadence,
  type SubmittedKitReview,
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

export default function KitDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const t = useVaDunuTheme();
  const { hub, addToCart, addMarketItems, setPendingGroceryRequest } = useAppState();

  const product = useMemo(
    () => (id && PRODUCT_BY_ID[id]) || PRODUCT_BY_ID['KIT-JOLLOF'],
    [id]
  );
  const details = product.kitDetails;

  const [sizeId, setSizeId] = useState<KitBoxSizeId>('table');
  const [heatPref, setHeatPref] = useState<'Mild' | 'House Medium' | 'Accra Fire'>('House Medium');
  const [cadence, setCadence] = useState<KitPurchaseCadence>('once');
  const [addedToast, setAddedToast] = useState<string | null>(null);

  const [extraReviews, setExtraReviews] = useState<SubmittedKitReview[]>(() =>
    loadLocalKitReviews(product.id)
  );
  const [composerOpen, setComposerOpen] = useState(false);
  const [cookName, setCookName] = useState('');
  const [quote, setQuote] = useState('');
  const [rating, setRating] = useState(5);
  const [submitting, setSubmitting] = useState(false);

  const tier = useMemo(() => getKitTier(product, sizeId), [product, sizeId]);
  const scaledComponents = useMemo(
    () => getScaledKitComponents(product, sizeId),
    [product, sizeId]
  );

  const unitPriceUsd = computeKitPriceUsd(tier.priceUsd, cadence);
  const perPlateUsd = computePerPlateUsd(unitPriceUsd, tier);
  const takeoutSavingsUsd = Math.max(0, tier.takeoutCompareUsd - unitPriceUsd);
  const freshEstimateUsd = computeFreshEstimateUsd(product, sizeId);
  const totalBoxWeight =
    hub.defaultUnit === 'metric' ? tier.totalWeightMetric : tier.totalWeightUs;

  const allReviews = useMemo(
    () => [...extraReviews, ...(details?.reviews || [])],
    [extraReviews, details]
  );

  const flashToast = (msg: string) => {
    setAddedToast(msg);
    setTimeout(() => setAddedToast(null), 2400);
  };

  const handleAddBox = () => {
    triggerHaptic('success');
    const cadenceLabel =
      cadence === 'monthly'
        ? `Monthly Club (-${MONTHLY_CLUB_DISCOUNT_PCT}%)`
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
    flashToast(`Added ${tier.label} to Bag`);
  };

  const handleAddFreshItems = () => {
    if (!details) return;
    triggerHaptic('success');
    addMarketItems(
      details.freshAdditions.map((f) => ({
        name: f.name,
        amountLabel: `${hub.defaultUnit === 'metric' ? f.amountMetric : f.amountUs}${
          tier.componentMultiplier > 1 ? ` × ${tier.componentMultiplier}` : ''
        }`,
        marketSection: 'Produce',
        sourceLabel: `${product.name} (${tier.label})`,
      }))
    );
    flashToast('Fresh items saved to your Fresh List');
  };

  const handleOrderFreshGroceries = () => {
    if (!details) return;
    triggerHaptic('light');
    setPendingGroceryRequest({
      mode: 'shopping_list',
      title: `Fresh Additions · ${product.name}`,
      servings: tier.feedsMax,
      cookTimeMinutes: 45,
      defaultKitProductId: product.id,
      items: details.freshAdditions.map((f) => ({
        name: f.name,
        quantity: tier.componentMultiplier,
        unit: 'each',
        displayAmount: hub.defaultUnit === 'metric' ? f.amountMetric : f.amountUs,
        marketSection: 'Produce',
        sourceLabel: `${product.name} (${tier.label})`,
      })),
    });
    router.push('/grocery');
  };

  const handlePublishReview = async () => {
    if (!quote.trim() || submitting) return;
    setSubmitting(true);
    try {
      const created = await submitKitReview(product.id, {
        cookName: cookName.trim() || 'Home Cook',
        city: hub.cities[0] || hub.name,
        tierCooked: `${tier.label} (${tier.feedsLabel})`,
        rating,
        quote: quote.trim(),
        firstTimeGhanaianCook: true,
      });
      triggerHaptic('success');
      setExtraReviews((prev) => [created, ...prev]);
      setCookName('');
      setQuote('');
      setComposerOpen(false);
    } catch {
      showCommercePreviewNotice();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bgPage }}>
      <Stack.Screen options={{ title: product.name }} />

      <ScrollView
        contentContainerStyle={{ paddingBottom: 118 + insets.bottom }}
        showsVerticalScrollIndicator={false}
      >
        {/* Full-Bleed Dish Hero */}
        <View style={{ position: 'relative', height: 235 }}>
          <Image
            source={resolveDishImage(product.image)}
            style={{ width: '100%', height: '100%' }}
            resizeMode="cover"
          />
          <View
            style={{
              position: 'absolute',
              top: 12,
              left: 14,
              right: 14,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <View
              style={{
                backgroundColor: 'rgba(13, 36, 28, 0.9)',
                paddingHorizontal: 11,
                paddingVertical: 5,
                borderRadius: 999,
              }}
            >
              <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 12, color: '#F6F6F2' }}>
                {tier.feedsLabel}
              </Text>
            </View>
            <View
              style={{
                backgroundColor: 'rgba(246, 246, 242, 0.94)',
                paddingHorizontal: 11,
                paddingVertical: 5,
                borderRadius: 999,
              }}
            >
              <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 12, color: '#0D241C' }}>
                {scaledComponents.length} items · {totalBoxWeight}
              </Text>
            </View>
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
              <Ionicons name="checkmark-circle" size={18} color="#45B37C" />
              <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13, color: '#F6F6F2' }}>
                {addedToast}
              </Text>
            </View>
          )}

          {/* Header & Value Anchor */}
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 13, color: t.accent }, sharedNativeStyles.tabular]}>
                ★ {(details?.rating || 4.9).toFixed(1)} ({(details?.reviewCount || 80) + extraReviews.length} cooks)
              </Text>
              <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 12.5, color: t.fresh }}>
                {product.prepTimeLabel} · {product.timeSavedLabel}
              </Text>
            </View>

            <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 24, color: t.textPrimary }}>
              {product.name}
            </Text>
            <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 14.5, color: t.textMuted, lineHeight: 21 }}>
              {product.tagline}
            </Text>
          </View>

          {/* Transparent Per-Plate Value Banner */}
          <AdaptiveCard forest style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12.5, color: t.textOnForestMuted }}>
                {tier.label} · {tier.feedsLabel}
              </Text>
              <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 13.5, color: '#F39A82' }, sharedNativeStyles.tabular]}>
                ~{formatHubExactPrice(perPlateUsd, hub)} / plate
              </Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <Text style={[{ fontFamily: BRAND_FONTS.displayBold, fontSize: 28, color: '#F6F6F2' }, sharedNativeStyles.tabular]}>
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
              <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 12.5, color: '#45B37C' }}>
                Saves ~{formatHubPrice(takeoutSavingsUsd, hub)} vs takeout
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
                  {details.heatControlNote}
                </Text>
              )}
            </View>

            <View style={{ gap: 6 }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 13.5, color: t.textPrimary }}>
                3. Delivery cadence
              </Text>
              <AdaptiveSegmentedControl
                value={cadence}
                onChange={setCadence}
                options={[
                  { value: 'once', label: 'One-Time' },
                  { value: 'monthly', label: `Monthly (-${MONTHLY_CLUB_DISCOUNT_PCT}%)` },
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
              <Text style={[{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 12.5, color: t.textMuted }, sharedNativeStyles.tabular]}>
                {totalBoxWeight}
              </Text>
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
                  <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 12.5, color: t.textPrimary }, sharedNativeStyles.tabular]}>
                    {displayQtyLabel}
                  </Text>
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
                  Everything dry &amp; shelf-stable is in your box. Pick up these local items on cook day:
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
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13.5, color: t.textPrimary, flex: 1 }}>
                      {fresh.name}
                    </Text>
                    <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 12.5, color: t.textPrimary }, sharedNativeStyles.tabular]}>
                      {hub.defaultUnit === 'metric' ? fresh.amountMetric : fresh.amountUs}
                    </Text>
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
                    label="Order Groceries"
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
                <Text style={{ fontFamily: BRAND_FONTS.bodyBold, color: t.textPrimary }}>Allergens: </Text>
                {details.allergensLabel}
              </Text>
              <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12.5, color: t.textMuted, lineHeight: 18 }}>
                <Text style={{ fontFamily: BRAND_FONTS.bodyBold, color: t.textPrimary }}>Storage: </Text>
                {details.storageBadge}
              </Text>
              {product.linkedRecipeIds[0] && (
                <AdaptiveButton
                  variant="secondary"
                  fullWidth
                  label="Preview Timed Express Cook Flow"
                  icon={<Ionicons name="timer-outline" size={16} color={t.textPrimary} />}
                  onPress={() => router.push(`/recipe/${product.linkedRecipeIds[0]}`)}
                />
              )}
            </AdaptiveCard>
          )}

          {/* Verified Home-Cook Reviews */}
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 18, color: t.textPrimary }}>
                Cook reviews ({allReviews.length})
              </Text>
              <Pressable
                onPress={() => {
                  triggerHaptic('light');
                  setComposerOpen((v) => !v);
                }}
              >
                <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13.5, color: t.accent }}>
                  {composerOpen ? 'Cancel' : '+ Write review'}
                </Text>
              </Pressable>
            </View>

            {composerOpen && (
              <AdaptiveCard style={{ gap: 10 }}>
                <TextInput
                  placeholder="Your name"
                  placeholderTextColor={t.textMuted}
                  value={cookName}
                  onChangeText={setCookName}
                  style={{
                    borderWidth: 1,
                    borderColor: t.borderSubtle,
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    color: t.textPrimary,
                    fontFamily: BRAND_FONTS.bodyRegular,
                  }}
                />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Pressable
                      key={n}
                      onPress={() => setRating(n)}
                      style={{
                        padding: 8,
                        borderRadius: 8,
                        backgroundColor: n <= rating ? t.accentSoft : t.bgElevated,
                      }}
                    >
                      <Ionicons
                        name={n <= rating ? 'star' : 'star-outline'}
                        size={18}
                        color={n <= rating ? t.accent : t.textMuted}
                      />
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  placeholder="How many people did it feed and how did it taste?"
                  placeholderTextColor={t.textMuted}
                  multiline
                  numberOfLines={3}
                  value={quote}
                  onChangeText={setQuote}
                  style={{
                    borderWidth: 1,
                    borderColor: t.borderSubtle,
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    minHeight: 74,
                    color: t.textPrimary,
                    fontFamily: BRAND_FONTS.bodyRegular,
                    textAlignVertical: 'top',
                  }}
                />
                <AdaptiveButton
                  fullWidth
                  label={submitting ? 'Publishing...' : 'Publish Cook Review'}
                  onPress={() => void handlePublishReview()}
                />
              </AdaptiveCard>
            )}

            {allReviews.map((rev) => (
              <AdaptiveCard key={rev.id} style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 14, color: t.textPrimary }}>
                    {rev.cookName}
                  </Text>
                  <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 13, color: t.accent }, sharedNativeStyles.tabular]}>
                    ★ {rev.rating}.0
                  </Text>
                </View>
                <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13.5, color: t.textPrimary, lineHeight: 20 }}>
                  “{rev.quote}”
                </Text>
                <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12, color: t.textMuted }}>
                  {rev.tierCooked} · {rev.city} · {rev.dateLabel}
                </Text>
              </AdaptiveCard>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* Sticky Safe-Area Bottom Add-to-Bag Bar */}
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: t.bgSurface,
          borderTopWidth: t.separatorWidth,
          borderTopColor: t.borderSubtle,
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
          <Text style={[{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 11.5, color: t.fresh }, sharedNativeStyles.tabular]}>
            {tier.feedsLabel} · {formatHubExactPrice(perPlateUsd, hub)}/plate
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <AdaptiveButton
            fullWidth
            label={`Add ${tier.label} to Bag`}
            onPress={handleAddBox}
            icon={<Ionicons name="bag-add-outline" size={17} color="#FFFFFF" />}
          />
        </View>
      </View>
    </View>
  );
}
