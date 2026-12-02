import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  classifyTwoBasket,
  createGroceryCheckoutHandoff,
  formatHubPrice,
  formatScaledAmount,
  getProvidersForHub,
  RECIPE_BY_ID,
  toInstacartUnit,
  type GroceryHandoffResult,
} from '@va-dunu/core';
import {
  AdaptiveButton,
  AdaptiveCard,
  sharedNativeStyles,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import { useAppState, type MobileGroceryRequest } from '@/src/state/AppStateContext';
import { BRAND_FONTS, IS_IOS, useVaDunuTheme } from '@/src/theme/tokens';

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

  useEffect(() => {
    if (!providers.some((p) => p.id === selectedProviderId) && providers[0]) {
      setSelectedProviderId(providers[0].id);
    }
  }, [providers, selectedProviderId]);

  const activeProvider =
    providers.find((p) => p.id === selectedProviderId) || providers[0];

  const split = useMemo(
    () => classifyTwoBasket(request.items, request.defaultKitProductId),
    [request]
  );

  const [excludedIds, setExcludedIds] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [handoff, setHandoff] = useState<GroceryHandoffResult | null>(null);
  const [addedProducts, setAddedProducts] = useState<Record<string, boolean>>({});

  const selectedSupermarketItems = useMemo(
    () => split.supermarketItems.filter((item) => !excludedIds[item.id]),
    [excludedIds, split.supermarketItems]
  );

  const estimatedActiveUsd = useMemo(
    () => Math.round(selectedSupermarketItems.reduce((sum, i) => sum + i.estimatedUsd, 0)),
    [selectedSupermarketItems]
  );

  const toggleExclude = (id: string) => {
    triggerHaptic('light');
    setExcludedIds((prev) => ({ ...prev, [id]: !prev[id] }));
    setHandoff(null);
  };

  const handleCreateCheckout = async () => {
    if (!activeProvider || selectedSupermarketItems.length === 0) return;
    setSubmitting(true);
    try {
      const fallbackUrl = activeProvider.buildSearchUrl(
        selectedSupermarketItems.map((i) => i.name)
      );
      const result = await createGroceryCheckoutHandoff({
        mode: request.mode,
        hubId: hub.id,
        providerId: activeProvider.id,
        providerName: activeProvider.name,
        title: request.title,
        servings: request.servings,
        cookTimeMinutes: request.cookTimeMinutes,
        instructions: request.instructions,
        ingredients: selectedSupermarketItems.map((item) => ({
          name: item.name,
          quantity: item.quantity,
          idpUnit: toInstacartUnit(item.unit),
          displayAmount: item.displayAmount,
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
          title: 'Order Ingredients',
          headerRight: () => (
            <Pressable
              onPress={() => router.back()}
              hitSlop={10}
              style={{ paddingHorizontal: 8, paddingVertical: 4 }}
            >
              <Text
                style={{
                  fontFamily: BRAND_FONTS.bodySemiBold,
                  fontSize: 15,
                  color: t.accent,
                }}
              >
                {IS_IOS ? 'Done' : 'Close'}
              </Text>
            </Pressable>
          ),
        }}
      />

      <ScrollView
        style={{ flex: 1, backgroundColor: t.bgPage }}
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }}
      >
        {/* Header Summary */}
        <AdaptiveCard forest style={{ gap: 8 }}>
          <Text
            style={{
              fontFamily: BRAND_FONTS.bodyBold,
              fontSize: 11.5,
              letterSpacing: 0.8,
              color: t.textOnForestMuted,
              textTransform: 'uppercase',
            }}
          >
            TWO-BASKET FULFILLMENT · {hub.name.toUpperCase()}
          </Text>
          <Text
            style={{
              fontFamily: BRAND_FONTS.displayBold,
              fontSize: 22,
              color: t.textOnForest,
            }}
          >
            {request.title}
          </Text>
          <Text
            style={{
              fontFamily: BRAND_FONTS.bodyRegular,
              fontSize: 13.5,
              color: t.textOnForestMuted,
              lineHeight: 19,
            }}
          >
            Everyday produce and meats route to your local supermarket via {activeProvider?.name}.
            Hard-to-find Ghanaian spices and bases route to Va Dunu Direct.
          </Text>
        </AdaptiveCard>

        {/* Provider Selector Chips */}
        <View style={{ gap: 8 }}>
          <Text
            style={{
              fontFamily: BRAND_FONTS.bodyBold,
              fontSize: 12,
              letterSpacing: 0.7,
              color: t.textMuted,
              textTransform: 'uppercase',
            }}
          >
            Select Delivery Partner ({hub.country})
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {providers.map((provider) => {
              const active = provider.id === activeProvider?.id;
              return (
                <Pressable
                  key={provider.id}
                  onPress={() => {
                    triggerHaptic('light');
                    setSelectedProviderId(provider.id);
                    setHandoff(null);
                  }}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderRadius: t.buttonRadius,
                    backgroundColor: active ? t.bgForest : t.bgSurface,
                    borderWidth: 1,
                    borderColor: active ? t.bgForest : t.borderStrong,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: BRAND_FONTS.bodySemiBold,
                      fontSize: 14,
                      color: active ? t.textOnForest : t.textPrimary,
                    }}
                  >
                    {provider.name}
                  </Text>
                  <Text
                    style={{
                      fontFamily: BRAND_FONTS.bodyRegular,
                      fontSize: 11.5,
                      color: active ? t.textOnForestMuted : t.textMuted,
                    }}
                  >
                    {provider.deliveryEta}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {activeProvider && (
            <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12.5, color: t.textMuted }}>
              {activeProvider.integrationMode} · {activeProvider.retailersLabel}
            </Text>
          )}
        </View>

        {/* Basket 1: Supermarket Fresh & Meat */}
        <AdaptiveCard style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View>
              <Text
                style={{
                  fontFamily: BRAND_FONTS.bodyBold,
                  fontSize: 11.5,
                  letterSpacing: 0.7,
                  color: t.fresh,
                  textTransform: 'uppercase',
                }}
              >
                BASKET 1 · LOCAL SUPERMARKET
              </Text>
              <Text
                style={{
                  fontFamily: BRAND_FONTS.displayBold,
                  fontSize: 19,
                  color: t.textPrimary,
                }}
              >
                {selectedSupermarketItems.length} of {split.supermarketItems.length} items selected
              </Text>
            </View>
            <Text
              style={[
                sharedNativeStyles.tabular,
                { fontFamily: BRAND_FONTS.displayBold, fontSize: 18, color: t.textPrimary },
              ]}
            >
              ~{formatHubPrice(estimatedActiveUsd, hub)}
            </Text>
          </View>

          <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12.5, color: t.textMuted }}>
            Uncheck pantry staples you already have at home before generating your cart.
          </Text>

          <View style={{ gap: 2 }}>
            {split.supermarketItems.map((item) => {
              const checked = !excludedIds[item.id];
              return (
                <Pressable
                  key={item.id}
                  onPress={() => toggleExclude(item.id)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    paddingVertical: 10,
                    borderTopWidth: t.separatorWidth,
                    borderTopColor: t.borderSubtle,
                  }}
                >
                  <Ionicons
                    name={checked ? 'checkbox' : 'square-outline'}
                    size={22}
                    color={checked ? t.fresh : t.textMuted}
                  />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        fontFamily: BRAND_FONTS.bodySemiBold,
                        fontSize: 14.5,
                        color: checked ? t.textPrimary : t.textMuted,
                        textDecorationLine: checked ? 'none' : 'line-through',
                      }}
                    >
                      {item.name}
                    </Text>
                    <Text
                      style={{
                        fontFamily: BRAND_FONTS.bodyRegular,
                        fontSize: 12.5,
                        color: t.textMuted,
                      }}
                    >
                      {item.displayAmount} · {item.marketSection}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          {!handoff ? (
            <AdaptiveButton
              label={
                submitting
                  ? 'Building Cart...'
                  : `Build ${activeProvider?.name || 'Grocer'} Cart (${selectedSupermarketItems.length} items)`
              }
              variant="primary"
              fullWidth
              disabled={submitting || selectedSupermarketItems.length === 0}
              icon={
                submitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="cart" size={17} color="#FFFFFF" />
                )
              }
              onPress={() => void handleCreateCheckout()}
            />
          ) : (
            <View
              style={{
                backgroundColor: t.bgPage,
                borderRadius: 12,
                padding: 14,
                borderWidth: 1,
                borderColor: t.fresh,
                gap: 10,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="checkmark-circle" size={18} color={t.fresh} />
                  <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 13, color: t.fresh }}>
                    Shoppable Cart Ready · {handoff.id}
                  </Text>
                </View>
                <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 11.5, color: t.textMuted }}>
                  {handoff.persistedToBackend ? 'IDP Synced' : 'IDP Preview'}
                </Text>
              </View>
              <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, color: t.textMuted }}>
                {handoff.itemCount} items mapped to {handoff.providerName} units ({handoff.idpMode}).
              </Text>
              <AdaptiveButton
                label={`Open ${handoff.providerName} Checkout`}
                variant="forest"
                fullWidth
                icon={<Ionicons name="open-outline" size={16} color="#FFFFFF" />}
                onPress={() => void handleOpenExternalGrocer(handoff.checkoutUrl)}
              />
            </View>
          )}
        </AdaptiveCard>

        {/* Basket 2: Va Dunu Direct Specialty */}
        <AdaptiveCard style={{ gap: 12 }}>
          <View>
            <Text
              style={{
                fontFamily: BRAND_FONTS.bodyBold,
                fontSize: 11.5,
                letterSpacing: 0.7,
                color: t.accent,
                textTransform: 'uppercase',
              }}
            >
              BASKET 2 · VA DUNU DIRECT SPECIALTY
            </Text>
            <Text
              style={{
                fontFamily: BRAND_FONTS.displayBold,
                fontSize: 19,
                color: t.textPrimary,
              }}
            >
              Authentic Ghanaian Pantry & Kits
            </Text>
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
                    backgroundColor: t.accentSoft,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: BRAND_FONTS.bodySemiBold,
                      fontSize: 12,
                      color: t.accent,
                    }}
                  >
                    {spec.name}
                  </Text>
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
                    padding: 12,
                    borderRadius: 12,
                    backgroundColor: t.bgPage,
                    borderWidth: 1,
                    borderColor: t.borderSubtle,
                    gap: 8,
                  }}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          fontFamily: BRAND_FONTS.bodyBold,
                          fontSize: 15,
                          color: t.textPrimary,
                        }}
                      >
                        {product.name}
                      </Text>
                      <Text
                        style={{
                          fontFamily: BRAND_FONTS.bodyRegular,
                          fontSize: 12.5,
                          color: t.textMuted,
                          marginTop: 2,
                        }}
                      >
                        {reason}
                      </Text>
                    </View>
                    <Text
                      style={[
                        sharedNativeStyles.tabular,
                        { fontFamily: BRAND_FONTS.displayBold, fontSize: 16, color: t.textPrimary },
                      ]}
                    >
                      {formatHubPrice(product.priceUsd, hub)}
                    </Text>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <AdaptiveButton
                        label={added ? 'Added to Bag' : 'Add to Va Dunu Bag'}
                        variant={added ? 'secondary' : 'forest'}
                        fullWidth
                        icon={
                          <Ionicons
                            name={added ? 'checkmark' : 'bag-add-outline'}
                            size={16}
                            color={added ? t.fresh : '#FFFFFF'}
                          />
                        }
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
