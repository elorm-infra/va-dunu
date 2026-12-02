import React, { useMemo, useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  classifyTwoBasket,
  createGroceryCheckoutHandoff,
  formatHubPrice,
  formatRetailPackLabel,
  formatScaledAmount,
  getProvidersForHub,
  RECIPE_BY_ID,
  toInstacartPackLine,
  type GroceryHandoffResult,
} from '@va-dunu/core';
import {
  AdaptiveBadge,
  AdaptiveButton,
  AdaptiveCard,
  AsankaGroovePattern,
  VaText,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import { useAppState, type MobileGroceryRequest } from '@/src/state/AppStateContext';
import { BRAND_FONTS, IS_IOS, designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

export default function GroceryOrderSheetScreen() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const { hub, pendingGroceryRequest, addToCart } = useAppState();

  const request: MobileGroceryRequest = useMemo(() => {
    if (pendingGroceryRequest && pendingGroceryRequest.items.length > 0) {
      return pendingGroceryRequest;
    }
    const fallback = RECIPE_BY_ID['VD-009'];
    return {
      mode: 'recipe',
      title: `${fallback.title} (${fallback.baseServings} guests)`,
      servings: fallback.baseServings,
      cookTimeMinutes: fallback.totalMinutes,
      instructions: fallback.method.map((s) => `${s.title}: ${s.instruction}`),
      defaultKitProductId: fallback.kitMode?.kitProductId,
      items: fallback.ingredients.map((ing) => {
        const rawAmt = hub.defaultUnit === 'us' ? ing.usAmount : ing.metricAmount;
        const rawUnit = hub.defaultUnit === 'us' ? ing.usUnit : ing.metricUnit;
        return {
          name: ing.name,
          quantity: rawAmt !== null ? rawAmt : 1,
          unit: rawUnit,
          displayAmount: formatScaledAmount(rawAmt, rawUnit, 1),
          marketSection: ing.marketSection,
          sourceLabel: fallback.title,
        };
      }),
    };
  }, [hub.defaultUnit, pendingGroceryRequest]);

  const providers = useMemo(() => getProvidersForHub(hub.id), [hub.id]);
  const [selectedProviderId, setSelectedProviderId] = useState(providers[0]?.id || 'instacart-us');

  const activeProvider =
    providers.find((p) => p.id === selectedProviderId) || providers[0];

  const split = useMemo(
    () => classifyTwoBasket(request.items, request.defaultKitProductId, hub.defaultUnit),
    [request, hub.defaultUnit]
  );

  const [excludedOverrides, setExcludedOverrides] = useState<Record<string, boolean>>({});
  const [packOverrides, setPackOverrides] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [handoff, setHandoff] = useState<GroceryHandoffResult | null>(null);
  const [addedProducts, setAddedProducts] = useState<Record<string, boolean>>({});

  const selectedSupermarketItems = useMemo(
    () =>
      split.supermarketItems.filter((item) => {
        const override = excludedOverrides[item.id];
        return override !== undefined ? !override : item.selected;
      }),
    [excludedOverrides, split.supermarketItems]
  );

  const estimatedActiveUsd = useMemo(
    () =>
      Math.round(
        selectedSupermarketItems.reduce((sum, item) => {
          const count = Math.max(1, packOverrides[item.id] ?? item.packCount);
          return sum + count * item.unitPackPriceUsd;
        }, 0)
      ),
    [selectedSupermarketItems, packOverrides]
  );

  const toggleExclude = (id: string, defaultSelected: boolean) => {
    triggerHaptic('light');
    setExcludedOverrides((prev) => {
      const currentlyExcluded = prev[id] !== undefined ? prev[id] : !defaultSelected;
      return { ...prev, [id]: !currentlyExcluded };
    });
    setHandoff(null);
  };

  const adjustPackCount = (id: string, fallback: number, delta: number) => {
    triggerHaptic('light');
    setHandoff(null);
    setPackOverrides((prev) => {
      const current = prev[id] ?? fallback;
      const next = Math.max(1, Math.min(20, current + delta));
      return { ...prev, [id]: next };
    });
    if (delta > 0) {
      setExcludedOverrides((prev) => ({ ...prev, [id]: false }));
    }
  };

  const handleCreateCheckout = async () => {
    if (!activeProvider || selectedSupermarketItems.length === 0) return;
    setSubmitting(true);
    try {
      const packLines = selectedSupermarketItems.map((item) =>
        toInstacartPackLine(item, Math.max(1, packOverrides[item.id] ?? item.packCount))
      );
      const fallbackUrl = activeProvider.buildSearchUrl(packLines.map((line) => line.name));
      const result = await createGroceryCheckoutHandoff({
        mode: request.mode,
        hubId: hub.id,
        providerId: activeProvider.id,
        providerName: activeProvider.name,
        title: request.title,
        servings: request.servings,
        cookTimeMinutes: request.cookTimeMinutes,
        instructions: request.instructions,
        ingredients: packLines.map((line) => ({
          name: line.name,
          quantity: line.quantity,
          idpUnit: line.idpUnit,
          displayAmount: line.displayAmount,
          displayText: line.displayText,
        })),
        fallbackUrl,
        estimatedGroceryUsd: estimatedActiveUsd,
      });
      triggerHaptic('success');
      setHandoff(result);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenExternalGrocer = async (url: string) => {
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      }
    } catch {
      // Ignore simulator URL handler absence
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Order Groceries',
          headerRight: () => (
            <Pressable
              onPress={() => router.back()}
              hitSlop={10}
              style={{ paddingHorizontal: 8, paddingVertical: 4 }}
            >
              <VaText role="label" tone="accent">
                {IS_IOS ? 'Done' : 'Close'}
              </VaText>
            </Pressable>
          ),
        }}
      />

      <ScrollView
        style={{ flex: 1, backgroundColor: t.bgPage }}
        contentContainerStyle={{ padding: f.space.lg, gap: f.space.lg, paddingBottom: f.space.section }}
      >
        {/* Header Summary */}
        <AdaptiveCard
          forest
          elevation="floating"
          style={{ gap: f.space.sm, overflow: 'hidden', position: 'relative' }}
        >
          <AsankaGroovePattern opacity={0.08} align="right" />
          <VaText role="caption" tone="accentOnForest" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
            Store-ready two-basket split · {hub.name}
          </VaText>
          <VaText role="title" tone="onForest">
            {request.title}
          </VaText>
          <VaText role="small" tone="onForestMuted">
            Recipe measures are converted into real store pack sizes for {activeProvider?.name}.
            Hard-to-find Ghanaian bases route to Va Dunu Direct.
          </VaText>
        </AdaptiveCard>

        {/* Provider Selector Chips */}
        <View style={{ gap: f.space.sm }}>
          <VaText role="label" tone="muted">
            Delivery partner ({hub.country})
          </VaText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {providers.map((provider) => {
              const active = provider.id === activeProvider?.id;
              return (
                <Pressable
                  key={provider.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    triggerHaptic('light');
                    setSelectedProviderId(provider.id);
                    setHandoff(null);
                  }}
                  style={{
                    minHeight: 46,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderRadius: t.buttonRadius,
                    backgroundColor: active ? t.bgForest : t.bgPaper,
                    borderWidth: 1,
                    borderColor: active ? t.bgForest : t.borderSubtle,
                    justifyContent: 'center',
                  }}
                >
                  <VaText role="label" tone={active ? 'onForest' : 'primary'}>
                    {provider.name}
                  </VaText>
                  <VaText role="caption" tone={active ? 'onForestMuted' : 'muted'}>
                    {provider.deliveryEta}
                  </VaText>
                </Pressable>
              );
            })}
          </ScrollView>
          {activeProvider && (
            <VaText role="caption" tone="muted">
              {activeProvider.deliveryEta} · {activeProvider.retailersLabel}
            </VaText>
          )}
        </View>

        {/* Basket 1: Supermarket Store Packs */}
        <AdaptiveCard tone="paper" style={{ gap: f.space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <VaText role="caption" tone="fresh" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                Basket 1 · {activeProvider?.name || 'Local supermarket'} store packs
              </VaText>
              <VaText role="heading" tone="primary">
                {selectedSupermarketItems.length} of {split.supermarketItems.length} store items
              </VaText>
            </View>
            <VaText role="heading" tone="primary" tabular>
              ~{formatHubPrice(estimatedActiveUsd, hub)}
            </VaText>
          </View>

          <VaText role="caption" tone="muted">
            Adjust pack counts or uncheck items you already have.
            {split.pantryStapleCount > 0
              ? ` ${split.pantryStapleCount} pantry ${split.pantryStapleCount === 1 ? 'staple' : 'staples'} unchecked by default.`
              : ''}
          </VaText>

          <View>
            {split.supermarketItems.map((item, idx) => {
              const override = excludedOverrides[item.id];
              const checked = override !== undefined ? !override : item.selected;
              const count = Math.max(1, packOverrides[item.id] ?? item.packCount);
              const liveSummary = formatRetailPackLabel(count, item.packUnit, item.packSizeLabel);
              const linePrice = Math.max(1, Math.round(count * item.unitPackPriceUsd));
              const isStaple = item.pantryStatus === 'pantry_staple';

              return (
                <View
                  key={item.id}
                  style={{
                    paddingVertical: 12,
                    borderTopWidth: idx === 0 ? 1 : Math.max(t.separatorWidth, 1),
                    borderTopColor: t.borderHairline,
                    gap: 8,
                    opacity: checked ? 1 : 0.52,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked }}
                      onPress={() => toggleExclude(item.id, item.selected)}
                      hitSlop={8}
                      style={{ paddingTop: 1 }}
                    >
                      <Ionicons
                        name={checked ? 'checkbox' : 'square-outline'}
                        size={22}
                        color={checked ? t.fresh : t.textMuted}
                      />
                    </Pressable>

                    <Pressable
                      onPress={() => toggleExclude(item.id, item.selected)}
                      style={{ flex: 1, gap: 3 }}
                    >
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                        <VaText
                          role="label"
                          tone={checked ? 'primary' : 'muted'}
                          style={{
                            flex: 1,
                            textDecorationLine: checked ? 'none' : 'line-through',
                          }}
                        >
                          {item.retailName}
                        </VaText>
                        <VaText role="caption" tone="muted" tabular>
                          ~{formatHubPrice(linePrice, hub)}
                        </VaText>
                      </View>

                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                        <VaText role="caption" tone="muted">
                          Recipe needs {item.recipeNeedLabel}
                        </VaText>
                        {isStaple && <AdaptiveBadge label="Pantry staple" tone="neutral" />}
                      </View>
                    </Pressable>
                  </View>

                  {/* Tactile retail pack stepper */}
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingLeft: 32,
                      gap: 10,
                    }}
                  >
                    <VaText role="caption" tone="muted" style={{ flex: 1 }}>
                      {!isStaple && item.leftoverNote ? item.leftoverNote : item.marketSection}
                    </VaText>

                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        borderRadius: f.radius.md,
                        borderWidth: 1,
                        borderColor: t.borderSubtle,
                        backgroundColor: t.surfaceTinted,
                        overflow: 'hidden',
                      }}
                    >
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Decrease ${item.retailName} pack count`}
                        disabled={count <= 1}
                        onPress={() => adjustPackCount(item.id, item.packCount, -1)}
                        style={{
                          width: 34,
                          height: 34,
                          alignItems: 'center',
                          justifyContent: 'center',
                          opacity: count <= 1 ? 0.35 : 1,
                        }}
                      >
                        <Ionicons name="remove" size={16} color={t.textPrimary} />
                      </Pressable>
                      <View style={{ paddingHorizontal: 10 }}>
                        <VaText role="caption" tone="primary" tabular style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                          {liveSummary}
                        </VaText>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Increase ${item.retailName} pack count`}
                        onPress={() => adjustPackCount(item.id, item.packCount, 1)}
                        style={{
                          width: 34,
                          height: 34,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Ionicons name="add" size={16} color={t.textPrimary} />
                      </Pressable>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>

          {split.excludedTapItems.length > 0 && (
            <View
              style={{
                padding: f.space.md,
                borderRadius: f.radius.md,
                backgroundColor: t.surfaceTinted,
                borderWidth: 1,
                borderColor: t.borderHairline,
              }}
            >
              <VaText role="caption" tone="muted">
                Excluded from cart: {split.excludedTapItems.map((i) => i.retailName).join(', ')} (from your kitchen tap)
              </VaText>
            </View>
          )}

          {!handoff ? (
            <AdaptiveButton
              label={
                submitting
                  ? 'Building cart...'
                  : `Send ${selectedSupermarketItems.length} store items to ${activeProvider?.name || 'Grocer'}`
              }
              variant="primary"
              fullWidth
              loading={submitting}
              disabled={selectedSupermarketItems.length === 0}
              iconName="cart"
              onPress={() => void handleCreateCheckout()}
            />
          ) : (
            <View
              style={{
                backgroundColor: t.bgForest,
                borderRadius: f.radius.md,
                padding: f.space.lg,
                borderWidth: 1,
                borderColor: t.freshOnForest,
                gap: f.space.sm,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="checkmark-circle" size={18} color={t.freshOnForest} />
                  <VaText role="label" tone="freshOnForest">
                    Store cart ready · {handoff.id}
                  </VaText>
                </View>
              </View>
              <VaText role="small" tone="onForestMuted">
                {handoff.itemCount} store packs ready for {handoff.providerName}.
              </VaText>
              <AdaptiveButton
                label={`Open ${handoff.providerName} Checkout`}
                variant="primary"
                fullWidth
                iconName="open-outline"
                onPress={() => void handleOpenExternalGrocer(handoff.checkoutUrl)}
              />
            </View>
          )}
        </AdaptiveCard>

        {/* Basket 2: Va Dunu Direct Specialty */}
        <AdaptiveCard forest style={{ gap: f.space.md }}>
          <View style={{ gap: 4 }}>
            <VaText role="caption" tone="accentOnForest" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
              Basket 2 · Va Dunu Direct specialty
            </VaText>
            <VaText role="heading" tone="onForest">
              Authentic Ghanaian pantry &amp; kits
            </VaText>
            {split.specialtyItems.length > 0 && (
              <VaText role="small" tone="onForestMuted">
                Routed out of {activeProvider?.name} so authentic bases are never substituted.
              </VaText>
            )}
          </View>

          {split.specialtyItems.length > 0 && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {split.specialtyItems.map((spec) => (
                <View
                  key={spec.id}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                    backgroundColor: t.bgForestElevated,
                    borderWidth: 1,
                    borderColor: t.borderOnForest,
                  }}
                >
                  <VaText role="caption" tone="accentOnForest" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                    {spec.retailName}
                  </VaText>
                </View>
              ))}
            </View>
          )}

          <View style={{ gap: 10 }}>
            {split.recommendedVaDunuProducts.map(({ product, reason }) => {
              const added = Boolean(addedProducts[product.id]);
              return (
                <View
                  key={product.id}
                  style={{
                    padding: f.space.md,
                    borderRadius: f.radius.md,
                    backgroundColor: t.bgForestElevated,
                    borderWidth: 1,
                    borderColor: t.borderOnForest,
                    gap: f.space.sm,
                  }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <VaText role="label" tone="onForest">
                        {product.name}
                      </VaText>
                      <VaText role="caption" tone="onForestMuted">
                        {reason}
                      </VaText>
                    </View>
                    <VaText role="label" tone="accentOnForest" tabular>
                      {formatHubPrice(product.priceUsd, hub)}
                    </VaText>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <AdaptiveButton
                        label={added ? 'Added to Bag' : 'Add to Va Dunu Bag'}
                        variant={added ? 'secondary' : 'primary'}
                        fullWidth
                        iconName={added ? 'checkmark' : 'bag-add-outline'}
                        onPress={() => {
                          addToCart({
                            productId: product.id,
                            name: product.name,
                            category: product.category,
                            unitPriceUsd: product.priceUsd,
                            quantity: 1,
                            variantLabel: product.servingsOrSize,
                          });
                          setAddedProducts((prev) => ({ ...prev, [product.id]: true }));
                        }}
                      />
                    </View>
                    {product.category === 'Meal Kits' && (
                      <AdaptiveButton
                        label="Unbox"
                        variant="secondary"
                        onPress={() =>
                          router.push({ pathname: '/kit/[id]', params: { id: product.id } })
                        }
                      />
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        </AdaptiveCard>
      </ScrollView>
    </>
  );
}
