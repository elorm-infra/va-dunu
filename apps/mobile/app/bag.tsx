import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  formatHubPrice,
  getProvidersForHub,
  submitCheckoutOrder,
  type OrderConfirmation,
} from '@va-dunu/core';
import {
  AdaptiveButton,
  AdaptiveCard,
  AdaptiveSegmentedControl,
  sharedNativeStyles,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import { useAppState } from '@/src/state/AppStateContext';
import { BRAND_FONTS, IS_IOS, useVaDunuTheme } from '@/src/theme/tokens';

export default function BagAndFreshListScreen() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const {
    hub,
    cartItems,
    updateCartQty,
    removeCartItem,
    clearCart,
    marketItems,
    toggleMarketItem,
    clearMarket,
    setPendingGroceryRequest,
  } = useAppState();

  const [tab, setTab] = useState<'bag' | 'market'>(
    cartItems.length === 0 && marketItems.length > 0 ? 'market' : 'bag'
  );
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<OrderConfirmation | null>(null);

  const primaryGrocer = useMemo(() => getProvidersForHub(hub.id)[0], [hub.id]);
  const subtotalUsd = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.unitPriceUsd * item.quantity, 0),
    [cartItems]
  );
  const qualifiesFreeShipping = subtotalUsd >= hub.freeShippingUsd || subtotalUsd === 0;
  const shippingUsd = qualifiesFreeShipping ? 0 : hub.shippingFlatUsd;
  const totalUsd = subtotalUsd + shippingUsd;
  const remainingForFreeUsd = Math.max(0, hub.freeShippingUsd - subtotalUsd);

  const uncheckedMarketItems = useMemo(
    () => marketItems.filter((i) => !i.checked),
    [marketItems]
  );

  const handlePlaceOrder = async () => {
    if (cartItems.length === 0) return;
    setSubmitting(true);
    try {
      const res = await submitCheckoutOrder({
        hubId: hub.id,
        currencyCode: hub.currencyCode,
        items: cartItems,
        shippingUsd,
      });
      triggerHaptic('success');
      setConfirmation(res);
      clearCart();
    } finally {
      setSubmitting(false);
    }
  };

  const handleOrderMarketViaGrocer = () => {
    const itemsToOrder = uncheckedMarketItems.length > 0 ? uncheckedMarketItems : marketItems;
    if (itemsToOrder.length === 0) return;
    setPendingGroceryRequest({
      mode: 'shopping_list',
      title: `Va Dunu Fresh Market List (${itemsToOrder.length} items)`,
      servings: 6,
      cookTimeMinutes: 45,
      items: itemsToOrder.map((item) => ({
        name: item.name,
        quantity: 1,
        unit: 'each',
        displayAmount: item.amountLabel,
        marketSection: item.marketSection,
        sourceLabel: item.sourceLabel,
      })),
    });
    router.push('/grocery');
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Bag & Fresh List',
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
        <AdaptiveSegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            {
              value: 'bag',
              label: `Store Bag (${cartItems.reduce((s, i) => s + i.quantity, 0)})`,
            },
            {
              value: 'market',
              label: `Fresh List (${uncheckedMarketItems.length})`,
            },
          ]}
        />

        {tab === 'bag' ? (
          <View style={{ gap: 14 }}>
            {confirmation && (
              <AdaptiveCard forest style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name="checkmark-circle" size={22} color="#45B37C" />
                  <Text
                    style={{
                      fontFamily: BRAND_FONTS.displayBold,
                      fontSize: 19,
                      color: t.textOnForest,
                    }}
                  >
                    Order Confirmed · {confirmation.id}
                  </Text>
                </View>
                <Text
                  style={{
                    fontFamily: BRAND_FONTS.bodyRegular,
                    fontSize: 13.5,
                    color: t.textOnForestMuted,
                    lineHeight: 19,
                  }}
                >
                  Total {formatHubPrice(confirmation.totalUsd, hub)} · Hub: {hub.name} (
                  {confirmation.persistedToBackend ? 'SQLite + Stripe Connect' : 'Local Receipt'})
                </Text>
                <View
                  style={{
                    backgroundColor: t.bgForestElevated,
                    borderRadius: 10,
                    padding: 12,
                    gap: 4,
                  }}
                >
                  <Text
                    style={[
                      sharedNativeStyles.tabular,
                      { fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12.5, color: t.textOnForest },
                    ]}
                  >
                    Stripe Intent: {confirmation.stripeIntentId}
                  </Text>
                  <Text
                    style={[
                      sharedNativeStyles.tabular,
                      { fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12, color: t.textOnForestMuted },
                    ]}
                  >
                    Bulk Supply {formatHubPrice(confirmation.split.bulkSupplyUsd, hub)} · Platform{' '}
                    {formatHubPrice(confirmation.split.platformFeeUsd, hub)} · Partner{' '}
                    {formatHubPrice(confirmation.split.partnerPayoutUsd, hub)}
                  </Text>
                </View>
              </AdaptiveCard>
            )}

            {cartItems.length === 0 ? (
              <AdaptiveCard style={{ alignItems: 'center', paddingVertical: 32, gap: 10 }}>
                <Ionicons name="bag-outline" size={34} color={t.textMuted} />
                <Text
                  style={{
                    fontFamily: BRAND_FONTS.displayBold,
                    fontSize: 18,
                    color: t.textPrimary,
                  }}
                >
                  Your Va Dunu bag is empty
                </Text>
                <Text
                  style={{
                    fontFamily: BRAND_FONTS.bodyRegular,
                    fontSize: 13.5,
                    color: t.textMuted,
                    textAlign: 'center',
                  }}
                >
                  Add Box Kits, slow-reduced Pantry Bases, or Va Dunu Forge Batch #001 cookware from
                  the Forge & Kits tab.
                </Text>
                <AdaptiveButton
                  label="Browse Forge & Box Kits"
                  variant="forest"
                  onPress={() => {
                    router.replace('/(tabs)/forge');
                  }}
                />
              </AdaptiveCard>
            ) : (
              <>
                <AdaptiveCard style={{ gap: 12 }}>
                  {remainingForFreeUsd > 0 ? (
                    <Text
                      style={{
                        fontFamily: BRAND_FONTS.bodyMedium,
                        fontSize: 12.5,
                        color: t.textMuted,
                      }}
                    >
                      Add {formatHubPrice(remainingForFreeUsd, hub)} more for free {hub.name}{' '}
                      courier shipping ({hub.leadTimeLabel}).
                    </Text>
                  ) : (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name="checkmark-circle" size={16} color={t.fresh} />
                      <Text
                        style={{
                          fontFamily: BRAND_FONTS.bodySemiBold,
                          fontSize: 12.5,
                          color: t.fresh,
                        }}
                      >
                        Free {hub.name} shipping unlocked · {hub.leadTimeLabel}
                      </Text>
                    </View>
                  )}

                  {cartItems.map((item) => (
                    <View
                      key={item.id}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingTop: 12,
                        borderTopWidth: t.separatorWidth,
                        borderTopColor: t.borderSubtle,
                        gap: 10,
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            fontFamily: BRAND_FONTS.bodyBold,
                            fontSize: 15,
                            color: t.textPrimary,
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
                          {item.variantLabel}
                        </Text>
                        <Text
                          style={[
                            sharedNativeStyles.tabular,
                            {
                              fontFamily: BRAND_FONTS.bodySemiBold,
                              fontSize: 14,
                              color: t.textPrimary,
                              marginTop: 4,
                            },
                          ]}
                        >
                          {formatHubPrice(item.unitPriceUsd * item.quantity, hub)}
                        </Text>
                      </View>

                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Pressable
                          onPress={() => {
                            triggerHaptic('light');
                            updateCartQty(item.id, -1);
                          }}
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 17,
                            borderWidth: 1,
                            borderColor: t.borderStrong,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Ionicons name="remove" size={16} color={t.textPrimary} />
                        </Pressable>
                        <Text
                          style={[
                            sharedNativeStyles.tabular,
                            {
                              fontFamily: BRAND_FONTS.bodyBold,
                              fontSize: 15,
                              color: t.textPrimary,
                              minWidth: 20,
                              textAlign: 'center',
                            },
                          ]}
                        >
                          {item.quantity}
                        </Text>
                        <Pressable
                          onPress={() => {
                            triggerHaptic('light');
                            updateCartQty(item.id, 1);
                          }}
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 17,
                            borderWidth: 1,
                            borderColor: t.borderStrong,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Ionicons name="add" size={16} color={t.textPrimary} />
                        </Pressable>
                        <Pressable
                          onPress={() => removeCartItem(item.id)}
                          hitSlop={8}
                          style={{ paddingLeft: 4 }}
                        >
                          <Ionicons name="trash-outline" size={18} color={t.textMuted} />
                        </Pressable>
                      </View>
                    </View>
                  ))}
                </AdaptiveCard>

                <AdaptiveCard style={{ gap: 10 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 14, color: t.textMuted }}>
                      Subtotal ({hub.currencyCode})
                    </Text>
                    <Text
                      style={[
                        sharedNativeStyles.tabular,
                        { fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 14, color: t.textPrimary },
                      ]}
                    >
                      {formatHubPrice(subtotalUsd, hub)}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 14, color: t.textMuted }}>
                      Courier Shipping
                    </Text>
                    <Text
                      style={[
                        sharedNativeStyles.tabular,
                        { fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 14, color: t.textPrimary },
                      ]}
                    >
                      {shippingUsd === 0 ? 'Free' : formatHubPrice(shippingUsd, hub)}
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      paddingTop: 10,
                      borderTopWidth: t.separatorWidth,
                      borderTopColor: t.borderSubtle,
                    }}
                  >
                    <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 18, color: t.textPrimary }}>
                      Total
                    </Text>
                    <Text
                      style={[
                        sharedNativeStyles.tabular,
                        { fontFamily: BRAND_FONTS.displayBold, fontSize: 19, color: t.textPrimary },
                      ]}
                    >
                      {formatHubPrice(totalUsd, hub)}
                    </Text>
                  </View>

                  <AdaptiveButton
                    label={
                      submitting
                        ? 'Processing Order...'
                        : `Place Order · ${formatHubPrice(totalUsd, hub)}`
                    }
                    variant="primary"
                    fullWidth
                    disabled={submitting}
                    icon={
                      submitting ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Ionicons name="lock-closed" size={16} color="#FFFFFF" />
                      )
                    }
                    onPress={() => void handlePlaceOrder()}
                  />
                </AdaptiveCard>
              </>
            )}
          </View>
        ) : (
          <View style={{ gap: 14 }}>
            {marketItems.length === 0 ? (
              <AdaptiveCard style={{ alignItems: 'center', paddingVertical: 32, gap: 10 }}>
                <Ionicons name="list-outline" size={34} color={t.textMuted} />
                <Text
                  style={{
                    fontFamily: BRAND_FONTS.displayBold,
                    fontSize: 18,
                    color: t.textPrimary,
                  }}
                >
                  Fresh market list is empty
                </Text>
                <Text
                  style={{
                    fontFamily: BRAND_FONTS.bodyRegular,
                    fontSize: 13.5,
                    color: t.textMuted,
                    textAlign: 'center',
                  }}
                >
                  Send merged ingredients from any Recipe or the Synchronized Dinner Clock here,
                  then check out in one tap via {primaryGrocer?.name || 'Instacart'}.
                </Text>
              </AdaptiveCard>
            ) : (
              <>
                <AdaptiveButton
                  label={`Order ${uncheckedMarketItems.length || marketItems.length} Items via ${primaryGrocer?.name || 'Instacart'}`}
                  variant="primary"
                  fullWidth
                  icon={<Ionicons name="cart" size={17} color="#FFFFFF" />}
                  onPress={handleOrderMarketViaGrocer}
                />

                <AdaptiveCard style={{ gap: 4 }}>
                  {marketItems.map((item, idx) => (
                    <Pressable
                      key={item.id}
                      onPress={() => toggleMarketItem(item.id)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 12,
                        paddingVertical: 11,
                        borderTopWidth: idx === 0 ? 0 : t.separatorWidth,
                        borderTopColor: t.borderSubtle,
                      }}
                    >
                      <Ionicons
                        name={item.checked ? 'checkmark-circle' : 'ellipse-outline'}
                        size={22}
                        color={item.checked ? t.fresh : t.textMuted}
                      />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            fontFamily: BRAND_FONTS.bodySemiBold,
                            fontSize: 14.5,
                            color: item.checked ? t.textMuted : t.textPrimary,
                            textDecorationLine: item.checked ? 'line-through' : 'none',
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
                          {item.amountLabel} · {item.marketSection} · {item.sourceLabel}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                </AdaptiveCard>

                <AdaptiveButton
                  label="Clear Fresh Market List"
                  variant="ghost"
                  onPress={() => {
                    triggerHaptic('medium');
                    clearMarket();
                  }}
                />
              </>
            )}
          </View>
        )}
      </ScrollView>
    </>
  );
}
