import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, ScrollView, Share, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  FRESH_LIST_UNDO_WINDOW_MS,
  calculateBagSubtotalUsd,
  formatFreshListText,
  formatHubPrice,
  freshListToGroceryLines,
  groupFreshListBySection,
  type ShoppingItem,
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
import { BRAND_FONTS, IS_IOS, designFoundations as f, getElevationStyle, useVaDunuTheme } from '@/src/theme/tokens';

export default function BagAndFreshListScreen() {
  const router = useRouter();
  const { tab: initialTab } = useLocalSearchParams<{ tab?: string }>();
  const t = useVaDunuTheme();
  const insets = useSafeAreaInsets();
  const {
    hub,
    cartItems,
    updateCartQty,
    removeCartItem,
    marketItems,
    toggleMarketItem,
    removeMarketItem,
    clearCheckedMarket,
    clearMarket,
    restoreMarketItems,
    finalizeClearMarket,
    prepareGroceryRequest,
  } = useAppState();

  const [tab, setTab] = useState<'bag' | 'market'>(
    initialTab === 'bag'
      ? 'bag'
      : initialTab === 'market' || (cartItems.length === 0 && marketItems.length > 0)
        ? 'market'
        : 'bag'
  );
  const [clearedSnapshot, setClearedSnapshot] = useState<ShoppingItem[] | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const clearedSnapshotRef = useRef<ShoppingItem[] | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finalizeClearMarketRef = useRef(finalizeClearMarket);
  useEffect(() => {
    finalizeClearMarketRef.current = finalizeClearMarket;
  }, [finalizeClearMarket]);

  const announceStatus = useCallback((message: string) => {
    setStatusMessage(message);
    if (Platform.OS !== 'web') {
      AccessibilityInfo.announceForAccessibility(message);
    }
  }, []);

  const clearUndoTimer = useCallback(() => {
    if (undoTimerRef.current !== null) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
  }, []);

  const finalizePendingClear = useCallback(() => {
    clearUndoTimer();
    if (!clearedSnapshotRef.current) return;
    clearedSnapshotRef.current = null;
    setClearedSnapshot(null);
    finalizeClearMarketRef.current();
  }, [clearUndoTimer]);

  useEffect(() => {
    if (marketItems.length > 0 && clearedSnapshotRef.current) {
      finalizePendingClear();
    }
  }, [marketItems.length, finalizePendingClear]);

  useEffect(() => () => {
    if (undoTimerRef.current !== null) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    if (clearedSnapshotRef.current) {
      clearedSnapshotRef.current = null;
      finalizeClearMarketRef.current();
    }
  }, []);

  const subtotalUsd = useMemo(() => calculateBagSubtotalUsd(cartItems), [cartItems]);
  const remaining = useMemo(() => marketItems.filter((item) => !item.checked), [marketItems]);
  const hasChecked = remaining.length < marketItems.length;
  const sectionGroups = useMemo(() => groupFreshListBySection(marketItems), [marketItems]);
  const listText = useMemo(() => formatFreshListText(marketItems, hub.name), [marketItems, hub.name]);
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

  const handleShareList = async () => {
    if (!remaining.length) return;
    triggerHaptic('light');
    try {
      await Share.share({
        title: 'Va Dunu Fresh Market List',
        message: listText,
      });
      announceStatus('Fresh list ready to share.');
    } catch {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(listText);
          announceStatus('Remaining ingredients copied.');
          return;
        } catch {
          // Ignore clipboard fallback error
        }
      }
      announceStatus('Could not share Fresh list on this device.');
    }
  };

  const handleClearAllMarket = () => {
    if (marketItems.length === 0) return;
    triggerHaptic('medium');
    clearUndoTimer();
    const snapshot = marketItems;
    clearedSnapshotRef.current = snapshot;
    setClearedSnapshot(snapshot);
    clearMarket({ deferPersist: true });
    const countLabel = `${snapshot.length} ${snapshot.length === 1 ? 'ingredient' : 'ingredients'}`;
    announceStatus(`Cleared ${countLabel} from Fresh list. Undo available for 8 seconds.`);
    undoTimerRef.current = setTimeout(() => {
      undoTimerRef.current = null;
      if (!clearedSnapshotRef.current) return;
      clearedSnapshotRef.current = null;
      setClearedSnapshot(null);
      finalizeClearMarket();
    }, FRESH_LIST_UNDO_WINDOW_MS);
  };

  const handleUndoClearMarket = () => {
    const snapshot = clearedSnapshotRef.current;
    if (!snapshot) return;
    triggerHaptic('success');
    clearUndoTimer();
    clearedSnapshotRef.current = null;
    setClearedSnapshot(null);
    restoreMarketItems(snapshot);
    const countLabel = `${snapshot.length} ${snapshot.length === 1 ? 'ingredient' : 'ingredients'}`;
    announceStatus(`Restored ${countLabel} to Fresh list.`);
  };

  const tapSize = Math.max(t.minTapHeight, 44);

  return (
    <View style={{ flex: 1, backgroundColor: t.bgPage }}>
      <Stack.Screen
        options={{
          title: 'Bag & Fresh List',
          headerRight: () => (
            <AdaptivePressable
              onPress={() => {
                finalizePendingClear();
                router.back();
              }}
              accessibilityRole="button"
              accessibilityLabel={IS_IOS ? 'Done' : 'Close'}
              style={{ minHeight: tapSize, justifyContent: 'center', paddingHorizontal: 12 }}
            >
              <VaText role="label" tone="accent">
                {IS_IOS ? 'Done' : 'Close'}
              </VaText>
            </AdaptivePressable>
          ),
        }}
      />

      <ScrollView
        style={{ flex: 1, backgroundColor: t.bgPage }}
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: clearedSnapshot ? 24 : 48 }}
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
              label: `Fresh List (${remaining.length})`,
            },
          ]}
        />

        {tab === 'bag' ? (
          <View style={{ gap: 14 }}>
            {cartItems.length === 0 ? (
              <AdaptiveCard style={{ alignItems: 'center', paddingVertical: 32, gap: 10 }}>
                <Ionicons name="bag-outline" size={f.icon.size.display} color={t.textMuted} />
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
                  {cartItems.map((item, idx) => {
                    const isMinQty = item.quantity <= 1;
                    return (
                      <View
                        key={item.id}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          justifyContent: 'space-between',
                          paddingTop: idx === 0 ? 0 : 12,
                          borderTopWidth: idx === 0 ? 0 : t.separatorWidth,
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
                          <AdaptivePressable
                            accessibilityRole="button"
                            accessibilityLabel={`Decrease quantity of ${item.name}, currently ${item.quantity}`}
                            accessibilityState={{ disabled: isMinQty }}
                            disabled={isMinQty}
                            onPress={() => {
                              if (isMinQty) return;
                              triggerHaptic('light');
                              updateCartQty(item.id, -1);
                            }}
                            style={{
                              width: tapSize,
                              height: tapSize,
                              borderRadius: tapSize / 2,
                              borderWidth: 1,
                              borderColor: isMinQty ? t.borderSubtle : t.borderStrong,
                              opacity: isMinQty ? 0.45 : 1,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Ionicons name="remove" size={f.icon.size.md} color={isMinQty ? t.textMuted : t.textPrimary} />
                          </AdaptivePressable>
                          <VaText
                            role="measure"
                            tone="measure"
                            style={{ minWidth: 20, textAlign: 'center' }}
                          >
                            {item.quantity}
                          </VaText>
                          <AdaptivePressable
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
                            <Ionicons name="add" size={f.icon.size.md} color={t.textPrimary} />
                          </AdaptivePressable>
                          <AdaptivePressable
                            accessibilityRole="button"
                            accessibilityLabel={`Remove ${item.name} from bag`}
                            onPress={() => removeCartItem(item.id)}
                            style={{ width: tapSize, height: tapSize, alignItems: 'center', justifyContent: 'center' }}
                          >
                            <Ionicons name="trash-outline" size={f.icon.size.lg} color={t.textMuted} />
                          </AdaptivePressable>
                        </View>
                      </View>
                    );
                  })}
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
            {(marketItems.length > 0 || clearedSnapshot !== null) && (
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: f.space.sm,
                  paddingBottom: f.space.md,
                  borderBottomWidth: t.separatorWidth,
                  borderBottomColor: t.borderSubtle,
                }}
              >
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: f.space.sm }}>
                  <AdaptivePressable
                    accessibilityRole="button"
                    accessibilityLabel="Share list"
                    accessibilityState={{ disabled: remaining.length === 0 }}
                    disabled={remaining.length === 0}
                    onPress={() => {
                      void handleShareList();
                    }}
                    style={{
                      minHeight: tapSize,
                      minWidth: tapSize,
                      paddingHorizontal: f.space.md,
                      borderRadius: t.buttonRadius,
                      borderWidth: 1,
                      borderColor: t.borderSubtle,
                      backgroundColor: t.bgSurface,
                      opacity: remaining.length === 0 ? 0.45 : 1,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                  >
                    <Ionicons name="share-outline" size={f.icon.size.md} color={remaining.length === 0 ? t.textMuted : t.textPrimary} />
                    <VaText role="label" tone={remaining.length === 0 ? 'muted' : 'primary'}>
                      Share list
                    </VaText>
                  </AdaptivePressable>

                  <AdaptivePressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear checked"
                    accessibilityState={{ disabled: !hasChecked }}
                    disabled={!hasChecked}
                    onPress={() => {
                      clearCheckedMarket();
                      announceStatus('Cleared checked ingredients from Fresh list.');
                    }}
                    style={{
                      minHeight: tapSize,
                      minWidth: tapSize,
                      paddingHorizontal: f.space.md,
                      borderRadius: t.buttonRadius,
                      borderWidth: 1,
                      borderColor: t.borderSubtle,
                      backgroundColor: t.bgSurface,
                      opacity: hasChecked ? 1 : 0.45,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <VaText role="label" tone={hasChecked ? 'primary' : 'muted'}>
                      Clear checked
                    </VaText>
                  </AdaptivePressable>
                </View>

                <AdaptivePressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear all"
                  accessibilityState={{ disabled: marketItems.length === 0 }}
                  disabled={marketItems.length === 0}
                  onPress={handleClearAllMarket}
                  style={{
                    marginLeft: 'auto',
                    minHeight: tapSize,
                    minWidth: tapSize,
                    paddingHorizontal: f.space.sm,
                    borderRadius: t.buttonRadius,
                    opacity: marketItems.length === 0 ? 0.45 : 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: f.space.xs,
                  }}
                >
                  <Ionicons name="trash-outline" size={f.icon.size.md} color={t.textMuted} />
                  <VaText role="label" tone="muted">
                    Clear all
                  </VaText>
                </AdaptivePressable>
              </View>
            )}

            {statusMessage && !clearedSnapshot && (
              <View accessibilityLiveRegion="polite">
                <VaText role="caption" tone="muted">
                  {statusMessage}
                </VaText>
              </View>
            )}

            {marketItems.length === 0 ? (
              <AdaptiveCard style={{ alignItems: 'center', paddingVertical: 32, gap: 10 }}>
                <Ionicons name="list-outline" size={f.icon.size.display} color={t.textMuted} />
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
                <AdaptiveButton
                  label="Browse Recipes"
                  variant="forest"
                  onPress={() => {
                    finalizePendingClear();
                    router.replace('/(tabs)');
                  }}
                />
              </AdaptiveCard>
            ) : (
              <>
                <AdaptiveButton
                  label={groceryLines.length ? 'Build grocery list' : 'All ingredients checked'}
                  disabled={!groceryLines.length}
                  variant="primary"
                  fullWidth
                  iconName="cart"
                  onPress={handleOrderMarketViaGrocer}
                />

                {sectionGroups.map(({ section, items }) => (
                  <AdaptiveCard key={section} style={{ gap: f.space.xs }}>
                    <View
                      style={{
                        paddingBottom: f.space.sm,
                        borderBottomWidth: 1,
                        borderBottomColor: t.borderStrong,
                      }}
                    >
                      <VaText role="label" tone="accent">
                        {section}
                      </VaText>
                    </View>

                    {items.map((item, idx) => (
                      <View
                        key={item.id}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: f.space.sm,
                          borderTopWidth: idx === 0 ? 0 : t.separatorWidth,
                          borderTopColor: t.borderSubtle,
                        }}
                      >
                        <AdaptivePressable
                          accessibilityRole="checkbox"
                          accessibilityLabel={`${item.name}, ${item.amountLabel}`}
                          checked={item.checked}
                          {...(Platform.OS === 'web' ? {
                            // RN Web only implements Space activation for button roles.
                            onKeyDown: (event: Parameters<NonNullable<React.ComponentProps<typeof AdaptivePressable>['onKeyDown']>>[0]) => {
                              if (event.nativeEvent.key !== ' ') return;
                              event.preventDefault();
                              if (!event.nativeEvent.repeat) toggleMarketItem(item.id);
                            },
                          } : {})}
                          onPress={() => toggleMarketItem(item.id)}
                          style={{
                            flex: 1,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 12,
                            minHeight: tapSize,
                            paddingVertical: 11,
                          }}
                        >
                          <Ionicons
                            name={item.checked ? 'checkmark-circle' : 'ellipse-outline'}
                            size={f.icon.size.xl}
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
                            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: f.space.xs }}>
                              <VaText role="measure" tone={item.checked ? 'muted' : 'measure'}>
                                {item.amountLabel}
                              </VaText>
                              <VaText role="caption" tone="muted">
                                · {item.sourceLabel}
                              </VaText>
                            </View>
                          </View>
                        </AdaptivePressable>

                        <AdaptivePressable
                          accessibilityRole="button"
                          accessibilityLabel={`Remove ${item.name}`}
                          onPress={() => removeMarketItem(item.id)}
                          style={{
                            width: tapSize,
                            height: tapSize,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Ionicons name="close" size={f.icon.size.lg} color={t.textMuted} />
                        </AdaptivePressable>
                      </View>
                    ))}
                  </AdaptiveCard>
                ))}
              </>
            )}
          </View>
        )}
      </ScrollView>

      {tab === 'market' && clearedSnapshot && (
        <View
          style={{
            paddingHorizontal: f.space.lg,
            paddingTop: f.space.sm,
            paddingBottom: Math.max(insets.bottom, 16),
            backgroundColor: t.bgPage,
            borderTopWidth: t.separatorWidth,
            borderTopColor: t.borderSubtle,
          }}
        >
          <View
            accessibilityLiveRegion="polite"
            style={[
              {
                backgroundColor: t.bgForest,
                borderColor: t.borderOnForest,
                borderWidth: 1,
                borderRadius: t.cardRadius,
                paddingHorizontal: f.space.md,
                paddingVertical: f.space.sm,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: f.space.sm,
              },
              getElevationStyle('floating', t.mode),
            ]}
          >
            <VaText role="small" tone="onForest" style={{ flex: 1 }}>
              {`Cleared ${clearedSnapshot.length} ${clearedSnapshot.length === 1 ? 'ingredient' : 'ingredients'} from Fresh list`}
            </VaText>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: f.space.xs }}>
              <AdaptivePressable
                accessibilityRole="button"
                accessibilityLabel="Undo clear Fresh list"
                onPress={handleUndoClearMarket}
                style={{
                  minHeight: tapSize,
                  minWidth: tapSize,
                  paddingHorizontal: f.space.md,
                  borderRadius: t.buttonRadius,
                  borderWidth: 1,
                  borderColor: t.borderControlOnForest,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <VaText role="label" tone="onForest">
                  Undo
                </VaText>
              </AdaptivePressable>

              <AdaptivePressable
                accessibilityRole="button"
                accessibilityLabel="Dismiss notification"
                onPress={finalizePendingClear}
                style={{
                  width: tapSize,
                  height: tapSize,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="close" size={f.icon.size.lg} color={t.textOnForestMuted} />
              </AdaptivePressable>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}
