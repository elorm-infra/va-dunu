import React, { useMemo, useState } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  classifyTwoBasket,
  convertToRetailPack,
  formatHubPrice,
  formatRetailPackLabel,
  getProvidersForHub,
  normalizeGroceryListLine,
  stepRetailPackCount,
} from '@va-dunu/core';
import {
  AdaptiveBadge,
  AdaptiveButton,
  AdaptiveCard,
  AdaptivePressable,
  AsankaGroovePattern,
  VaText,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import { useAppState, type MobileGroceryRequest } from '@/src/state/AppStateContext';
import { BRAND_FONTS, IS_IOS, designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

export default function GroceryOrderSheetScreen() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const { requestId } = useLocalSearchParams<{ requestId?: string }>();
  const { pendingGroceryRequest } = useAppState();
  if (typeof requestId === 'string' && requestId === pendingGroceryRequest?.requestId && pendingGroceryRequest.items.length) {
    return <ActiveGroceryList key={requestId} request={pendingGroceryRequest} />;
  }
  return (
    <View style={{ flex: 1, backgroundColor: t.bgPage, padding: f.space.lg, gap: f.space.md }}>
      <Stack.Screen options={{ title: 'Grocery list' }} />
      <VaText role="title">No grocery list open</VaText>
      <VaText role="body">Build a new list from a recipe, Dinner Clock, or your saved Fresh List.</VaText>
      <AdaptiveButton label="Open Fresh List" onPress={() => router.replace({ pathname: '/bag', params: { tab: 'market' } })} />
      <AdaptiveButton label="Find a recipe" variant="secondary" onPress={() => router.replace('/')} />
    </View>
  );
}

function ActiveGroceryList({ request }: { request: MobileGroceryRequest }) {
  const router = useRouter();
  const t = useVaDunuTheme();
  const tapSize = t.minTapHeight;
  const { hub, addToCart } = useAppState();
  const providers = useMemo(() => getProvidersForHub(hub.id), [hub.id]);
  const [selectedProviderId, setSelectedProviderId] = useState(providers[0]?.id || 'instacart-us');

  const activeProvider =
    providers.find((p) => p.id === selectedProviderId) || providers[0];

  const normalized = useMemo(() => request.items.map(normalizeGroceryListLine), [request.items]);
  const { knownItems, manualItems } = useMemo(() => {
    const manualItems: MobileGroceryRequest['items'] = [];
    const knownItems: MobileGroceryRequest['items'] = [];
    for (const line of normalized) {
      if (line.quantityNeedsReview && convertToRetailPack({ ...line, unitSystem: hub.defaultUnit }).pantryStatus !== 'tap_water') {
        manualItems.push(line);
      } else {
        knownItems.push(line);
      }
    }
    return { knownItems, manualItems };
  }, [normalized, hub.defaultUnit]);
  const split = useMemo(
    () => classifyTwoBasket(knownItems, request.defaultKitProductId, hub.defaultUnit),
    [knownItems, request.defaultKitProductId, hub.defaultUnit]
  );

  const [excludedOverrides, setExcludedOverrides] = useState<Record<string, boolean>>({});
  const [packOverrides, setPackOverrides] = useState<Record<string, number>>({});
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

  const manualLabels = manualItems.map((line) => [line.name, line.displayAmount].filter(Boolean).join(' · '));
  const localList = [
    ...selectedSupermarketItems.map((item) =>
      `${item.retailName} · ${formatRetailPackLabel(Math.max(1, packOverrides[item.id] ?? item.packCount), item.packUnit, item.packSizeLabel)}`),
    ...split.specialtyItems.map((item) => `${item.name} · ${item.recipeNeedLabel} (specialty ingredient)`),
    ...manualLabels.map((label) => `${label} (check amount)`),
  ];
  const toggleExclude = (id: string, defaultSelected: boolean) => {
    triggerHaptic('light');
    setExcludedOverrides((prev) => {
      const currentlyExcluded = prev[id] !== undefined ? prev[id] : !defaultSelected;
      return { ...prev, [id]: !currentlyExcluded };
    });
  };

  const adjustPackCount = (id: string, fallback: number, delta: -1 | 1) => {
    triggerHaptic('light');
    setPackOverrides((prev) => {
      const current = prev[id] ?? fallback;
      const next = stepRetailPackCount(current, delta);
      return { ...prev, [id]: next };
    });
    if (delta > 0) {
      setExcludedOverrides((prev) => ({ ...prev, [id]: false }));
    }
  };

  const [providerError, setProviderError] = useState(false);
  const handleOpenProviderSearch = async () => {
    if (!activeProvider || !selectedSupermarketItems.length) return;
    setProviderError(false);
    try {
      await Linking.openURL(activeProvider.buildSearchUrl(selectedSupermarketItems.map((item) => item.retailName)));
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
            <Pressable
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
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
            Measured ingredients show suggested pack sizes. Use the specialty and check-amount sections to finish your list.
          </VaText>
        </AdaptiveCard>

        {manualItems.length > 0 && (
          <AdaptiveCard style={{ gap: f.space.sm }}>
            <VaText role="heading">Check these amounts</VaText>
            <VaText role="small" tone="muted">These ingredients stay on your list, but aren’t included in store pack estimates or search.</VaText>
            {manualItems.map((item, index) => (
              <VaText key={`${item.name}-${index}`} role="body">{manualLabels[index]}</VaText>
            ))}
          </AdaptiveCard>
        )}
        {localList.length > 0 && (
          <AdaptiveCard style={{ gap: f.space.sm }}>
            <VaText role="heading">Copy grocery list</VaText>
            <VaText role="small" tone="muted">Select the text to copy the list, including items you need to check.</VaText>
            <Text selectable style={{ color: t.textPrimary }}>{localList.join(String.fromCharCode(10))}</Text>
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
                    setSelectedProviderId(provider.id);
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
                      size={22}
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
                      <Pressable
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
                        <Ionicons name="remove" size={16} color={t.textPrimary} />
                      </Pressable>
                      <View style={{ paddingHorizontal: 10 }}>
                        <VaText role="measure" tone="measure">
                          {liveSummary}
                        </VaText>
                      </View>
                      <Pressable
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
