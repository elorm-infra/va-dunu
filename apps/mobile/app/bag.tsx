import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  formatHubPrice,
  freshListToGroceryLines,
} from '@va-dunu/core';
import {
  AdaptiveButton,
  AdaptiveCard,
  AdaptivePressable,
  AdaptiveSegmentedControl,
  VaText,
} from '@/src/components/NativePrimitives';
import { triggerHaptic } from '@/src/components/nativePrimitiveHelpers';
import { useAppState } from '@/src/state/appState';
import { BRAND_FONTS, IS_IOS, useVaDunuTheme, designFoundations } from '@/src/theme/tokens';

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
              accessibilityLabel={IS_IOS ? 'Done' : 'Close'}
              style={{ minHeight: tapSize, justifyContent: 'center', paddingHorizontal: 12 }}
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
                <Ionicons name="bag-outline" size={designFoundations.icon.size.display} color={t.textMuted} />
                <VaText
                  role="title"
                  tone="primary"
                  align="center"
                  style={{ fontFamily: BRAND_FONTS.displayBold }}
                >
                  Your Va Dunu preview bag is empty
                </VaText>
                <VaText role="small" tone="muted" align="center">
                  Browse Box Kits and Pantry Bases in Shop.
                </VaText>
                <AdaptiveButton
                  label="Browse Shop"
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
                        <VaText
                          role="bodyStrong"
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
                          {item.variantLabel}
                        </VaText>
                        <VaText
                          role="label"
                          tone="primary"
                          tabular
                          style={{ marginTop: 4 }}
                        >
                          {formatHubPrice(item.unitPriceUsd * item.quantity, hub)}
                        </VaText>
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
                          <Ionicons name="remove" size={designFoundations.icon.size.md} color={t.textPrimary} />
                        </Pressable>
                        <VaText
                          role="measure"
                          tone="measure"
                          style={{ minWidth: 20, textAlign: 'center' }}
                        >
                          {item.quantity}
                        </VaText>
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
                          <Ionicons name="add" size={designFoundations.icon.size.md} color={t.textPrimary} />
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Remove ${item.name} from bag`}
                          onPress={() => removeCartItem(item.id)}
                          style={{ width: tapSize, height: tapSize, alignItems: 'center', justifyContent: 'center' }}
                        >
                          <Ionicons name="trash-outline" size={designFoundations.icon.size.lg} color={t.textMuted} />
                        </Pressable>
                      </View>
                    </View>
                  ))}
                </AdaptiveCard>

                <AdaptiveCard style={{ gap: 10 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <VaText role="small" tone="muted">
                      Item estimate ({hub.currencyCode})
                    </VaText>
                    <VaText role="label" tone="primary" tabular>
                      {formatHubPrice(subtotalUsd, hub)}
                    </VaText>
                  </View>
                  <VaText role="small" tone="muted">
                    Bag preview only. Items are saved on this device. Checkout is not available.
                  </VaText>
                </AdaptiveCard>
              </>
            )}
          </View>
        ) : (
          <View style={{ gap: 14 }}>
            {marketItems.length === 0 ? (
              <AdaptiveCard style={{ alignItems: 'center', paddingVertical: 32, gap: 10 }}>
                <Ionicons name="list-outline" size={designFoundations.icon.size.display} color={t.textMuted} />
                <VaText
                  role="title"
                  tone="primary"
                  align="center"
                  style={{ fontFamily: BRAND_FONTS.displayBold }}
                >
                  Fresh market list is empty
                </VaText>
                <VaText role="small" tone="muted" align="center">
                  Send merged ingredients from any Recipe or the Synchronized Dinner Clock here,
                  then review the list before searching for products.
                </VaText>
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
                    <AdaptivePressable
                      key={item.id}
                      accessibilityRole="checkbox"
                      accessibilityLabel={`${item.name}, ${item.amountLabel}`}
                      checked={item.checked}
                      {...(Platform.OS === 'web' ? {
                        // RN Web only implements Space activation for button roles.
                        onKeyDown: (event: Parameters<NonNullable<React.ComponentProps<typeof AdaptivePressable>["onKeyDown"]>>[0]) => {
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
                        size={designFoundations.icon.size.xl}
                        color={item.checked ? t.fresh : t.textMuted}
                      />
                      <View style={{ flex: 1 }}>
                        <VaText
                          role="label"
                          tone={item.checked ? 'muted' : 'primary'}
                          style={{
                            textDecorationLine: item.checked ? 'line-through' : 'none',
                          }}
                        >
                          {item.name}
                        </VaText>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 6 }}>
                          <VaText role="measure" tone="measure">
                            {item.amountLabel}
                          </VaText>
                          <VaText role="caption" tone="muted">
                            · {item.marketSection} · {item.sourceLabel}
                          </VaText>
                        </View>
                      </View>
                    </AdaptivePressable>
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
