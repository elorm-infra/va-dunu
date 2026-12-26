import React, { useCallback, useMemo, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Linking, Platform, ScrollView, Share, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  deriveGroceryBasketView,
  formatGroceryShoppingList,
  formatHubPrice,
  stepBasketPackOverrides,
  toggleBasketItemExclusion,
} from '@va-dunu/core';
import {
  AdaptiveBadge,
  AdaptiveButton,
  AdaptiveCard,
  AdaptivePressable,
  AsankaGroovePattern,
  VaText,
} from '@/src/components/NativePrimitives';
import { triggerHaptic } from '@/src/components/nativePrimitiveHelpers';
import { useToast } from '@/src/components/toastContext';
import { useAppState, type MobileGroceryRequest } from '@/src/state/appState';
import { BRAND_FONTS, IS_IOS, designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

export default function GroceryOrderSheetScreen() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const { requestId } = useLocalSearchParams<{ requestId?: string }>();
  const { pendingGroceryRequest, groceryHydrated } = useAppState();
  const hasActiveRequest = Boolean(pendingGroceryRequest && pendingGroceryRequest.items.length > 0);
  const matchesRequest =
    hasActiveRequest &&
    (typeof requestId !== 'string' || requestId.length === 0 || requestId === pendingGroceryRequest?.requestId);

  if (!groceryHydrated && !matchesRequest) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: t.bgPage,
          padding: f.space.lg,
          alignItems: 'center',
          justifyContent: 'center',
          gap: f.space.sm,
        }}
      >
        <Stack.Screen options={{ title: 'Grocery list' }} />
        <ActivityIndicator size="small" color={t.accent} />
        <VaText role="small" tone="muted">
          Loading grocery list…
        </VaText>
      </View>
    );
  }

  if (matchesRequest && pendingGroceryRequest) {
    return <ActiveGroceryList key={pendingGroceryRequest.requestId} request={pendingGroceryRequest} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.bgPage, padding: f.space.lg, gap: f.space.md }}>
      <Stack.Screen options={{ title: 'Grocery list' }} />
      <VaText role="title">No grocery list open</VaText>
      <VaText role="body">Build a new list from a recipe, Dinner Clock, or your saved Fresh List.</VaText>
      {hasActiveRequest && pendingGroceryRequest && (
        <AdaptiveButton
          label="Resume saved grocery list"
          onPress={() =>
            router.replace({
              pathname: '/grocery',
              params: { requestId: pendingGroceryRequest.requestId },
            })
          }
        />
      )}
      <AdaptiveButton
        label="Open Fresh List"
        variant={hasActiveRequest ? 'secondary' : 'primary'}
        onPress={() => router.replace({ pathname: '/bag', params: { tab: 'market' } })}
      />
      <AdaptiveButton label="Find a recipe" variant="secondary" onPress={() => router.replace('/')} />
    </View>
  );
}

function ActiveGroceryList({ request }: { request: MobileGroceryRequest }) {
  const router = useRouter();
  const t = useVaDunuTheme();
  const tapSize = Math.max(t.minTapHeight, 44);
  const { showToast } = useToast();
  const {
    hub,
    addToCart,
    totalBagCount,
    pendingGroceryOverrides,
    pendingGroceryProviderId,
    updatePendingGroceryOverrides,
    setPendingGroceryProviderId,
  } = useAppState();
  const { excludedOverrides, packOverrides } = pendingGroceryOverrides;
  const selectedProviderId = pendingGroceryProviderId;
  const [addedProducts, setAddedProducts] = useState<Record<string, boolean>>({});
  const [showTextList, setShowTextList] = useState(false);
  const [shareStatus, setShareStatus] = useState<string | null>(null);

  const {
    providers,
    activeProvider,
    split,
    manualLines: manualItems,
    activeSupermarketItems: selectedSupermarketItems,
    supermarketRows,
    estimatedActiveUsd,
    hasShoppingLines,
    providerSearchUrl,
  } = useMemo(
    () =>
      deriveGroceryBasketView({
        hubId: hub.id,
        unitSystem: hub.defaultUnit,
        items: request.items,
        defaultKitProductId: request.defaultKitProductId,
        providerId: selectedProviderId,
        overrides: { excludedOverrides, packOverrides },
      }),
    [hub.id, hub.defaultUnit, request.items, request.defaultKitProductId, selectedProviderId, excludedOverrides, packOverrides]
  );

  const shoppingList = useMemo(
    () =>
      formatGroceryShoppingList({
        title: request.title,
        activeSupermarketItems: selectedSupermarketItems,
        specialtyItems: split.specialtyItems,
        manualLines: manualItems,
        packOverrides,
      }),
    [request.title, selectedSupermarketItems, split.specialtyItems, manualItems, packOverrides]
  );

  const toggleExclude = (id: string, defaultSelected: boolean) => {
    triggerHaptic('light');
    updatePendingGroceryOverrides((prev) => ({
      ...prev,
      excludedOverrides: toggleBasketItemExclusion(prev.excludedOverrides, id, defaultSelected),
    }));
  };

  const adjustPackCount = (id: string, fallback: number, delta: -1 | 1) => {
    triggerHaptic('light');
    updatePendingGroceryOverrides((prev) => stepBasketPackOverrides(prev, id, fallback, delta));
  };

  const announceShareStatus = useCallback((message: string) => {
    setShareStatus(message);
    if (Platform.OS !== 'web') {
      AccessibilityInfo.announceForAccessibility(message);
    }
  }, []);

  const handleShareList = async () => {
    if (!hasShoppingLines) return;
    triggerHaptic('light');
    try {
      await Share.share({
        title: request.title,
        message: shoppingList,
      });
      announceShareStatus('Grocery list ready to share.');
    } catch {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(shoppingList);
          announceShareStatus('Grocery list copied.');
          return;
        } catch {
          // Fall through to manual preview fallback
        }
      }
      setShowTextList(true);
      announceShareStatus('Automatic sharing isn’t available. Copy the list below.');
    }
  };

  const [providerError, setProviderError] = useState(false);
  const handleOpenProviderSearch = async () => {
    if (!providerSearchUrl) return;
    setProviderError(false);
    try {
      await Linking.openURL(providerSearchUrl);
    } catch {
      setProviderError(true);
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Grocery list',
          headerRight: () => (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: f.space.xs }}>
              <AdaptivePressable
                accessibilityRole="button"
                accessibilityLabel={`Open bag (${totalBagCount} ${totalBagCount === 1 ? 'item' : 'items'})`}
                onPress={() => {
                  triggerHaptic('light');
                  router.push({ pathname: '/bag', params: { tab: 'bag' } });
                }}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minWidth: tapSize,
                  minHeight: tapSize,
                  gap: f.space.xs,
                  paddingHorizontal: f.space.md,
                  paddingVertical: f.space.xs,
                  borderRadius: f.radius.pill,
                  backgroundColor: totalBagCount > 0 ? t.accentSoft : t.bgPaper,
                  borderWidth: 1,
                  borderColor: totalBagCount > 0 ? t.accent : t.borderSubtle,
                  opacity: pressed ? 0.78 : 1,
                })}
              >
                <Ionicons
                  name={IS_IOS ? 'bag-outline' : 'bag'}
                  size={f.icon.size.md}
                  color={totalBagCount > 0 ? t.accent : t.textPrimary}
                />
                <VaText
                  role="caption"
                  tone={totalBagCount > 0 ? 'accent' : 'primary'}
                  tabular
                  style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
                >
                  {`Bag (${totalBagCount})`}
                </VaText>
              </AdaptivePressable>

              <AdaptivePressable
                onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
                accessibilityRole="button"
                accessibilityLabel={IS_IOS ? 'Done' : 'Close'}
                style={{ minHeight: tapSize, justifyContent: 'center', paddingHorizontal: f.space.sm }}
              >
                <VaText role="label" tone="accent">
                  {IS_IOS ? 'Done' : 'Close'}
                </VaText>
              </AdaptivePressable>
            </View>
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
            Grocery planning · {hub.name}
          </VaText>
          <VaText role="title" tone="onForest">
            {request.title}
          </VaText>
          <VaText role="small" tone="onForestMuted">
            Saved on this device. Adjust packs or share your list.
          </VaText>
        </AdaptiveCard>

        {manualItems.length > 0 && (
          <AdaptiveCard style={{ gap: f.space.sm }}>
            <VaText role="heading">Check these amounts</VaText>
            <VaText role="small" tone="muted">These ingredients stay on your list, but aren’t included in store pack estimates or search.</VaText>
            {manualItems.map((item, index) => (
              <VaText key={`${item.name}-${index}`} role="body">
                {[item.name, item.displayAmount].filter(Boolean).join(' · ')}
              </VaText>
            ))}
          </AdaptiveCard>
        )}
        {hasShoppingLines && (
          <AdaptiveCard style={{ gap: f.space.sm }}>
            <VaText role="heading">Share or copy list</VaText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: f.space.sm }}>
              <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 132 }}>
                <AdaptiveButton
                  label="Share list"
                  variant="primary"
                  size="sm"
                  fullWidth
                  iconName="share-outline"
                  onPress={() => void handleShareList()}
                />
              </View>
              <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 132 }}>
                <AdaptiveButton
                  label={showTextList ? 'Hide text list' : 'Show text list'}
                  variant="secondary"
                  size="sm"
                  fullWidth
                  expanded={showTextList}
                  onPress={() => setShowTextList((visible) => !visible)}
                />
              </View>
            </View>
            <View
              accessibilityLiveRegion="polite"
              style={{ flexDirection: 'row', alignItems: 'center', gap: f.space.xs, paddingTop: f.space.xs }}
            >
              <Ionicons name="checkmark-circle-outline" size={f.icon.size.md} color={t.fresh} />
              <VaText role="caption" tone="fresh" style={{ flex: 1 }}>
                {shareStatus ?? 'Grocery list ready to share.'}
              </VaText>
            </View>
            {showTextList && (
              <View
                style={{
                  marginTop: f.space.xs,
                  padding: f.space.md,
                  borderRadius: f.radius.md,
                  backgroundColor: t.surfaceTinted,
                  borderWidth: 1,
                  borderColor: t.borderSubtle,
                }}
              >
                <VaText role="small" tone="primary" selectable>
                  {shoppingList}
                </VaText>
              </View>
            )}
          </AdaptiveCard>
        )}

        {/* Provider Selector Chips */}
        <View style={{ gap: f.space.sm }}>
          <VaText role="label" tone="muted">
            Store search ({hub.country})
          </VaText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {providers.map((provider) => {
              const active = provider.id === activeProvider?.id;
              return (
                <AdaptivePressable
                  key={provider.id}
                  accessibilityRole="button"
                  accessibilityLabel={provider.name}
                  selected={active}
                  onPress={() => {
                    triggerHaptic('light');
                    setPendingGroceryProviderId(provider.id);
                  }}
                  style={{
                    minHeight: tapSize,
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
                </AdaptivePressable>
              );
            })}
          </ScrollView>
          {activeProvider && (
            <VaText role="caption" tone="muted">
              Opens a retailer search. Store availability and delivery times are not verified.
            </VaText>
          )}
        </View>

        {/* Basket 1: Supermarket Store Packs */}
        <AdaptiveCard tone="paper" style={{ gap: f.space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <VaText role="caption" tone="fresh" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                Basket 1 · Estimated supermarket packs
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
            {supermarketRows.map(({ item, excluded, packCount: count, liveSummary, linePriceUsd: linePrice, isStaple }, idx) => {
              const checked = !excluded;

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
                  <AdaptivePressable
                    accessibilityRole="checkbox"
                    accessibilityLabel={`Include ${item.retailName}`}
                    checked={checked}
                    {...(Platform.OS === 'web' ? {
                      // RN Web only implements Space activation for button roles.
                      onKeyDown: (event: Parameters<NonNullable<React.ComponentProps<typeof AdaptivePressable>['onKeyDown']>>[0]) => {
                        if (event.nativeEvent.key !== ' ') return;
                        event.preventDefault();
                        if (!event.nativeEvent.repeat) toggleExclude(item.id, item.selected);
                      },
                    } : {})}
                    onPress={() => toggleExclude(item.id, item.selected)}
                    style={{ minHeight: tapSize, flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}
                  >
                    <Ionicons
                      name={checked ? 'checkbox' : 'square-outline'}
                      size={f.icon.size.xl}
                      color={checked ? t.fresh : t.textMuted}
                    />
                    <View style={{ flex: 1, gap: 3 }}>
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
                          Recipe needs <VaText role="caption" tone="measure" tabular style={{ fontFamily: BRAND_FONTS.bodyBold }}>{item.recipeNeedLabel}</VaText>
                        </VaText>
                        {isStaple && <AdaptiveBadge label="Pantry staple" tone="neutral" />}
                      </View>
                    </View>
                  </AdaptivePressable>

                  {/* Tactile retail pack stepper */}
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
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
                      <AdaptivePressable
                        accessibilityRole="button"
                        accessibilityLabel={`Decrease ${item.retailName} pack count, currently ${count}`}
                        disabled={count <= 1}
                        onPress={() => adjustPackCount(item.id, item.packCount, -1)}
                        style={{
                          width: tapSize,
                          height: tapSize,
                          alignItems: 'center',
                          justifyContent: 'center',
                          opacity: count <= 1 ? 0.35 : 1,
                        }}
                      >
                        <Ionicons name="remove" size={f.icon.size.md} color={t.textPrimary} />
                      </AdaptivePressable>
                      <View style={{ paddingHorizontal: 10 }}>
                        <VaText role="measure" tone="measure">
                          {liveSummary}
                        </VaText>
                      </View>
                      <AdaptivePressable
                        accessibilityRole="button"
                        accessibilityLabel={`Increase ${item.retailName} pack count, currently ${count}`}
                        disabled={count >= Number.MAX_SAFE_INTEGER}
                        onPress={() => adjustPackCount(item.id, item.packCount, 1)}
                        style={{
                          width: tapSize,
                          height: tapSize,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Ionicons name="add" size={f.icon.size.md} color={t.textPrimary} />
                      </AdaptivePressable>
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
                Not included in store list: {split.excludedTapItems.map((i) => i.retailName).join(', ')} (from your kitchen tap)
              </VaText>
            </View>
          )}

          <VaText role="small" tone="muted">
            This opens a store search. Nothing is added to a cart. Check products and quantities at the store.
          </VaText>
          <AdaptiveButton
            label={`Search ${activeProvider?.name || 'grocery store'}`}
            variant="primary"
            fullWidth
            disabled={!activeProvider || selectedSupermarketItems.length === 0}
            iconName="open-outline"
            onPress={() => void handleOpenProviderSearch()}
          />
          {providerError && <VaText role="small" tone="muted">The store search could not open. You can still use this list.</VaText>}
        </AdaptiveCard>

        {/* Basket 2: Va Dunu Direct Specialty */}
        <AdaptiveCard forest style={{ gap: f.space.md }}>
          <View style={{ gap: 4 }}>
            <VaText role="caption" tone="accentOnForest" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
              Specialty ingredients
            </VaText>
            <VaText role="heading" tone="onForest">
              Authentic Ghanaian pantry &amp; kits
            </VaText>
            {split.specialtyItems.length > 0 && (
              <VaText role="small" tone="onForestMuted">
                Not included in store search. Check these separately.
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
                    borderRadius: f.radius.pill,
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
                          showToast({
                            message: `Saved ${product.name} to Bag`,
                            action: {
                              label: 'View bag',
                              onPress: () => router.push({ pathname: '/bag', params: { tab: 'bag' } }),
                            },
                          });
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
