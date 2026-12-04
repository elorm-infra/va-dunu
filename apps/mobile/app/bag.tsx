import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  formatHubPrice,
  freshListToGroceryLines,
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
  const { tab: initialTab } = useLocalSearchParams<{ tab?: string }>();
  const t = useVaDunuTheme();
  const {
    hub,
    cartItems,
    updateCartQty,
    removeCartItem,
    marketItems,
    toggleMarketItem,
    clearMarket,
    prepareGroceryRequest,
  } = useAppState();

  const [tab, setTab] = useState<'bag' | 'market'>(
    initialTab === 'market' || (cartItems.length === 0 && marketItems.length > 0) ? 'market' : 'bag'
  );
  const subtotalUsd = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.unitPriceUsd * item.quantity, 0),
    [cartItems]
  );

  const groceryLines = useMemo(() => freshListToGroceryLines(marketItems), [marketItems]);

  const handleOrderMarketViaGrocer = () => {
    if (!groceryLines.length) return;
    const requestId = prepareGroceryRequest({
      mode: 'shopping_list',
      title: 'Va Dunu Fresh Market List',
      servings: 0,
      cookTimeMinutes: 0,
      items: groceryLines,
    });
    router.push({ pathname: '/grocery', params: { requestId } });
  };

  const tapSize = Math.max(t.minTapHeight, 44);

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Bag & Fresh List',
          headerRight: () => (
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              style={{ minHeight: tapSize, justifyContent: 'center', paddingHorizontal: 12 }}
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
              label: `Fresh List (${marketItems.filter((item) => !item.checked).length})`,
            },
          ]}
        />

        {tab === 'bag' ? (
          <View style={{ gap: 14 }}>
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
                  Your Va Dunu preview bag is empty
                </Text>
                <Text
                  style={{
                    fontFamily: BRAND_FONTS.bodyRegular,
                    fontSize: 13.5,
                    color: t.textMuted,
                    textAlign: 'center',
                  }}
                >
                  Add Box Kits, slow-reduced Pantry Bases, or browse Va Dunu Forge concepts from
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
                  {cartItems.map((item) => (
                    <View
                      key={item.id}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        justifyContent: 'space-between',
                        paddingTop: 12,
                        borderTopWidth: t.separatorWidth,
                        borderTopColor: t.borderSubtle,
                        gap: 10,
                      }}
                    >
                      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 130 }}>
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
                          accessibilityRole="button"
                          accessibilityLabel={`Decrease quantity of ${item.name}, currently ${item.quantity}`}
                          onPress={() => {
                            triggerHaptic('light');
                            updateCartQty(item.id, -1);
                          }}
                          style={{
                            width: tapSize,
                            height: tapSize,
                            borderRadius: tapSize / 2,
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
                          accessibilityRole="button"
                          accessibilityLabel={`Increase quantity of ${item.name}, currently ${item.quantity}`}
                          onPress={() => {
                            triggerHaptic('light');
                            updateCartQty(item.id, 1);
                          }}
                          style={{
                            width: tapSize,
                            height: tapSize,
                            borderRadius: tapSize / 2,
                            borderWidth: 1,
                            borderColor: t.borderStrong,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Ionicons name="add" size={16} color={t.textPrimary} />
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Remove ${item.name} from bag`}
                          onPress={() => removeCartItem(item.id)}
                          style={{ width: tapSize, height: tapSize, alignItems: 'center', justifyContent: 'center' }}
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
                      Item estimate ({hub.currencyCode})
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
                  <Text style={{ color: t.textMuted }}>Bag preview only. Items are saved on this device. Checkout is not available.</Text>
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
                  then review the list before searching for products.
                </Text>
              </AdaptiveCard>
            ) : (
              <>
                <AdaptiveButton
                  label={groceryLines.length ? "Build grocery list" : "All ingredients checked"}
                  disabled={!groceryLines.length}
                  variant="primary"
                  fullWidth
                  iconName="cart"
                  onPress={handleOrderMarketViaGrocer}
                />

                <AdaptiveCard style={{ gap: 4 }}>
                  {marketItems.map((item, idx) => (
                    <Pressable
                      key={item.id}
                      accessibilityRole="checkbox"
                      accessibilityLabel={`${item.name}, ${item.amountLabel}`}
                      aria-checked={item.checked}
                      {...(Platform.OS === 'web' ? {
                        // RN Web only implements Space activation for button roles.
                        onKeyDown: (event: Parameters<NonNullable<React.ComponentProps<typeof Pressable>["onKeyDown"]>>[0]) => {
                          if (event.nativeEvent.key !== ' ') return;
                          event.preventDefault();
                          if (!event.nativeEvent.repeat) toggleMarketItem(item.id);
                        },
                      } : {})}
                      onPress={() => toggleMarketItem(item.id)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 12,
                        minHeight: tapSize,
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
