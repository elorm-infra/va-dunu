import { showCommercePreviewNotice } from '@/src/components/commercePreview';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  advanceDispatchOrderStage,
  BRANDED_FRESHNESS_KITS,
  CERTIFIED_PARTNERS,
  COMMISSARY_KITCHENS,
  fetchDispatchQueue,
  formatHubPrice,
  GLOBAL_HUBS,
  HOSTING_PLAYBOOKS,
  LIVE_DISPATCH_ORDERS,
  submitCommissaryReservation,
  WHOLESALE_BULK_CATALOG,
  type BrandedFreshnessKit,
  type CommissaryKitchen,
  type PartnerDispatchOrder,
  type WholesaleBulkItem,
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
import { BRAND_FONTS, IS_ANDROID, useVaDunuTheme } from '@/src/theme/tokens';

export default function PartnersTabScreen() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const { hub, hubId, setHubId, addToCart } = useAppState();

  // Two-sided surface toggle: Consumer ("host") vs Partner OS ("studio")
  const [audienceMode, setAudienceMode] = useState<'host' | 'studio'>('host');
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // ========================================================
  // HOST A GATHERING (CONSUMER) STATE
  // ========================================================
  const [playbookId, setPlaybookId] = useState(HOSTING_PLAYBOOKS[0].id);
  const [guests, setGuests] = useState(24);
  const [serviceMode, setServiceMode] = useState<'dropoff' | 'livefire' | 'diy'>('dropoff');
  const [depositOnly, setDepositOnly] = useState(true);
  const [selectedChefId, setSelectedChefId] = useState<string>(
    () => CERTIFIED_PARTNERS.find((p) => p.hubId === hubId)?.id || CERTIFIED_PARTNERS[0].id
  );
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);

  // ========================================================
  // CHEF STUDIO (B2B PARTNER OS) STATE
  // ========================================================
  const [studioSection, setStudioSection] = useState<'bookings' | 'wholesale' | 'kits' | 'kitchens'>(
    'bookings'
  );
  const [dispatchOrders, setDispatchOrders] = useState<PartnerDispatchOrder[]>(LIVE_DISPATCH_ORDERS);
  const [kitPlanById, setKitPlanById] = useState<Record<string, 'rent' | 'buy'>>({
    'FKIT-THERMAL-PRO': 'rent',
    'FKIT-FIRE-TRANS': 'rent',
  });
  const [commissaryPlan, setCommissaryPlan] = useState<'shift' | 'monthly-pass'>('shift');
  const [showAllHubKitchens, setShowAllHubKitchens] = useState(false);

  const loadQueue = useCallback(async () => {
    const next = await fetchDispatchQueue();
    setDispatchOrders(next);
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2400);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    triggerHaptic('light');
    try {
      await loadQueue();
    } finally {
      setRefreshing(false);
    }
  };

  const playbook = useMemo(
    () => HOSTING_PLAYBOOKS.find((p) => p.id === playbookId) || HOSTING_PLAYBOOKS[0],
    [playbookId]
  );

  const hubChefs = useMemo(
    () => CERTIFIED_PARTNERS.filter((p) => p.hubId === hubId),
    [hubId]
  );

  const activeChef = useMemo(
    () => hubChefs.find((p) => p.id === selectedChefId) || hubChefs[0] || CERTIFIED_PARTNERS[0],
    [hubChefs, selectedChefId]
  );

  // Consumer-only quote math (zero internal splits)
  const perGuestUsd =
    serviceMode === 'diy'
      ? playbook.bulkKitPricePerGuestUsd
      : serviceMode === 'dropoff'
        ? Math.max(playbook.partnerDropOffPerGuestUsd, activeChef.baseFeePerGuestUsd)
        : Math.max(playbook.partnerLiveFirePerGuestUsd, activeChef.baseFeePerGuestUsd + 8);

  const totalGuestUsd = perGuestUsd * guests;
  const depositUsd = Math.round(totalGuestUsd * 0.25);
  const dueNowUsd = depositOnly && serviceMode !== 'diy' ? depositUsd : totalGuestUsd;

  const visibleKitchens = useMemo(() => {
    if (showAllHubKitchens) return COMMISSARY_KITCHENS;
    const local = COMMISSARY_KITCHENS.filter((k) => k.hubId === hubId);
    return local.length > 0 ? local : COMMISSARY_KITCHENS;
  }, [showAllHubKitchens, hubId]);

  const handleToggleFavorite = (chefId: string) => {
    triggerHaptic('light');
    setFavoriteIds((prev) =>
      prev.includes(chefId) ? prev.filter((id) => id !== chefId) : [...prev, chefId]
    );
  };

  const handleAddWholesale = (item: WholesaleBulkItem) => {
    triggerHaptic('success');
    addToCart({
      productId: item.id,
      name: item.name,
      category: 'Wholesale Supply',
      variantLabel: `${item.packSize} · Partner Wholesale`,
      unitPriceUsd: item.wholesalePriceUsd,
      quantity: 1,
      image: item.image,
    });
    showToast(`Added ${item.name} to Bag`);
  };

  const handleAddFreshnessKit = (kit: BrandedFreshnessKit) => {
    triggerHaptic('success');
    const mode = kit.rentPerEventUsd ? kitPlanById[kit.id] || 'rent' : 'buy';
    const price = mode === 'rent' && kit.rentPerEventUsd ? kit.rentPerEventUsd : kit.buyPriceUsd;
    addToCart({
      productId: `${kit.id}-${mode}`,
      name: kit.name,
      category: 'Freshness Kits',
      variantLabel: `${mode === 'rent' ? 'Per-Event Rental' : 'Buy Outright'} · ${kit.unitSummary}`,
      unitPriceUsd: price,
      quantity: 1,
      image: kit.image,
    });
    showToast(`Added ${kit.name} (${mode === 'rent' ? 'Rental' : 'Purchase'})`);
  };

  const handleReserveKitchen = async (kitchen: CommissaryKitchen) => {
    const shift = kitchen.shifts[0];
    const totalUsd =
      commissaryPlan === 'monthly-pass'
        ? kitchen.monthlyPassUsd
        : kitchen.hourlyPartnerUsd * shift.hours;
    const shiftLabel =
      commissaryPlan === 'monthly-pass'
        ? `Monthly Pro Pass (${kitchen.monthlyPassHours} hrs)`
        : shift.label;

    try {
      const confirmation = await submitCommissaryReservation({
      kitchenId: kitchen.id,
      kitchenName: kitchen.name,
      hubId: kitchen.hubId,
      partnerName: `${activeChef.name} (${activeChef.kitchenName})`,
      planType: commissaryPlan,
      shiftLabel,
      shiftDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      walkInBulkDrop: true,
      totalUsd,
    });
    addToCart({
      productId: `${kitchen.id}-${commissaryPlan}`,
      name: kitchen.name,
      category: 'Commissary Kitchen',
      variantLabel: `${shiftLabel} · Walk-In Bulk Drop`,
      unitPriceUsd: totalUsd,
      quantity: 1,
      image: kitchen.image,
    });
      triggerHaptic('success');
      showToast(`Reserved ${kitchen.city} bay · ${confirmation.id}`);
    } catch {
      showCommercePreviewNotice();
    }
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: t.bgPage }}
      contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void onRefresh()}
          tintColor={t.accent}
          colors={[t.accent]}
        />
      }
    >
      {/* PRIMARY AUDIENCE ROLE SWITCHER */}
      <AdaptiveSegmentedControl
        value={audienceMode}
        onChange={setAudienceMode}
        options={[
          { value: 'host', label: 'Host a Gathering' },
          { value: 'studio', label: 'Chef Studio' },
        ]}
      />

      {toast && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            paddingHorizontal: 14,
            paddingVertical: 10,
            borderRadius: 10,
            backgroundColor: t.bgForest,
          }}
        >
          <Ionicons name="checkmark-circle" size={18} color="#45B37C" />
          <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13, color: '#F6F6F2', flex: 1 }}>
            {toast}
          </Text>
        </View>
      )}

      {/* ========================================================
          SURFACE 1: HOST A GATHERING (CONSUMER MARKETPLACE)
          ======================================================== */}
      {audienceMode === 'host' && (
        <>
          {/* City & Currency Switcher */}
          <AdaptiveCard style={{ gap: 11 }}>
            <View>
              <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 17, color: t.textPrimary }}>
                City &amp; global hub
              </Text>
              <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12.5, color: t.textMuted, marginTop: 2 }}>
                Sets verified local chefs, currency ({hub.currencyCode}), and kitchen units across the app.
              </Text>
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {GLOBAL_HUBS.map((h) => {
                const active = h.id === hubId;
                return (
                  <Pressable
                    key={h.id}
                    onPress={() => {
                      triggerHaptic('medium');
                      setHubId(h.id);
                      const firstChef = CERTIFIED_PARTNERS.find((p) => p.hubId === h.id);
                      if (firstChef) setSelectedChefId(firstChef.id);
                    }}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 9,
                      borderRadius: IS_ANDROID ? 18 : 10,
                      backgroundColor: active ? t.bgForest : t.bgElevated,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: BRAND_FONTS.bodySemiBold,
                        fontSize: 12.5,
                        color: active ? '#FFFFFF' : t.textPrimary,
                      }}
                    >
                      {h.name} ({h.currencyCode})
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </AdaptiveCard>

          {/* Occasion & Party Size Card */}
          <AdaptiveCard style={{ gap: 12 }}>
            <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 17, color: t.textPrimary }}>
              Plan your table
            </Text>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {HOSTING_PLAYBOOKS.map((pb) => {
                const active = pb.id === playbookId;
                return (
                  <Pressable
                    key={pb.id}
                    onPress={() => {
                      triggerHaptic('light');
                      setPlaybookId(pb.id);
                    }}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: IS_ANDROID ? 18 : 10,
                      backgroundColor: active ? t.accent : t.bgElevated,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: BRAND_FONTS.bodySemiBold,
                        fontSize: 12.5,
                        color: active ? '#FFFFFF' : t.textPrimary,
                      }}
                    >
                      {pb.title}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 14, color: t.textPrimary }}>
                Guests
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Pressable
                  onPress={() => {
                    triggerHaptic('light');
                    setGuests((g) => Math.max(8, g - 4));
                  }}
                  style={{ padding: 9, borderRadius: 10, backgroundColor: t.bgElevated }}
                >
                  <Ionicons name="remove" size={18} color={t.textPrimary} />
                </Pressable>
                <Text style={[{ fontFamily: BRAND_FONTS.displayBold, fontSize: 18, color: t.textPrimary }, sharedNativeStyles.tabular]}>
                  {guests} guests
                </Text>
                <Pressable
                  onPress={() => {
                    triggerHaptic('light');
                    setGuests((g) => Math.min(120, g + 4));
                  }}
                  style={{ padding: 9, borderRadius: 10, backgroundColor: t.bgElevated }}
                >
                  <Ionicons name="add" size={18} color={t.textPrimary} />
                </Pressable>
              </View>
            </View>

            <AdaptiveSegmentedControl
              value={serviceMode}
              onChange={setServiceMode}
              options={[
                { value: 'dropoff', label: 'Drop-Off' },
                { value: 'livefire', label: 'Live-Fire' },
                { value: 'diy', label: 'DIY Bulk' },
              ]}
            />
          </AdaptiveCard>

          {/* Verified Local Chefs Marketplace */}
          {serviceMode !== 'diy' && (
            <View style={{ gap: 12 }}>
              <View>
                <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 19, color: t.textPrimary }}>
                  Verified chefs in {hub.name}
                </Text>
                <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, color: t.textMuted }}>
                  Tap any chef to read host reviews, repeat rates &amp; full profile.
                </Text>
              </View>

              {hubChefs.map((chef) => {
                const isSelected = chef.id === activeChef.id;
                const isFav = favoriteIds.includes(chef.id);
                return (
                  <AdaptiveCard
                    key={chef.id}
                    style={{
                      padding: 0,
                      overflow: 'hidden',
                      borderWidth: isSelected ? 2 : 1,
                      borderColor: isSelected ? t.accent : t.borderSubtle,
                    }}
                  >
                    <Pressable
                      onPress={() => {
                        triggerHaptic('light');
                        router.push(`/partner/${chef.id}`);
                      }}
                    >
                      <View style={{ position: 'relative', height: 152 }}>
                        <Image
                          source={resolveDishImage(chef.image)}
                          style={{ width: '100%', height: '100%' }}
                          resizeMode="cover"
                        />
                        <View
                          style={{
                            position: 'absolute',
                            top: 10,
                            left: 10,
                            right: 10,
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <View
                            style={{
                              backgroundColor: 'rgba(13, 36, 28, 0.88)',
                              paddingHorizontal: 10,
                              paddingVertical: 4,
                              borderRadius: 999,
                            }}
                          >
                            <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 11.5, color: '#F6F6F2' }}>
                              {chef.tier}
                            </Text>
                          </View>

                          <Pressable
                            onPress={() => handleToggleFavorite(chef.id)}
                            hitSlop={10}
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: 17,
                              backgroundColor: isFav ? t.accent : 'rgba(13, 36, 28, 0.65)',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Ionicons name={isFav ? 'heart' : 'heart-outline'} size={17} color="#FFFFFF" />
                          </Pressable>
                        </View>
                      </View>

                      <View style={{ padding: 14, gap: 8 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 17, color: t.textPrimary }}>
                              {chef.name}
                            </Text>
                            <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 13, color: t.textMuted }}>
                              {chef.kitchenName} · {chef.neighborhood}
                            </Text>
                          </View>
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 4,
                              backgroundColor: t.accentSoft,
                              paddingHorizontal: 8,
                              paddingVertical: 4,
                              borderRadius: 8,
                            }}
                          >
                            <Ionicons name="star" size={13} color={t.accent} />
                            <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 12.5, color: t.accent }, sharedNativeStyles.tabular]}>
                              {chef.rating.toFixed(1)} ({chef.reviewCount})
                            </Text>
                          </View>
                        </View>

                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                          <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 12.5, color: t.fresh }}>
                            {chef.repeatRatePct}% of hosts rebook
                          </Text>
                          <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12.5, color: t.textMuted }}>
                            · {chef.responseTimeLabel} · Up to {chef.maxGuests} guests
                          </Text>
                        </View>

                        <View
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            paddingTop: 8,
                            borderTopWidth: t.separatorWidth,
                            borderTopColor: t.borderSubtle,
                          }}
                        >
                          <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 14, color: t.textPrimary }, sharedNativeStyles.tabular]}>
                            From {formatHubPrice(chef.baseFeePerGuestUsd, hub)}/guest
                          </Text>

                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            <Pressable
                              onPress={() => {
                                triggerHaptic('light');
                                router.push(`/partner/${chef.id}`);
                              }}
                              style={{
                                paddingHorizontal: 11,
                                paddingVertical: 8,
                                borderRadius: 9,
                                borderWidth: 1,
                                borderColor: t.borderStrong,
                              }}
                            >
                              <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 12.5, color: t.textPrimary }}>
                                Reviews
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={() => {
                                triggerHaptic('medium');
                                setSelectedChefId(chef.id);
                              }}
                              style={{
                                paddingHorizontal: 12,
                                paddingVertical: 8,
                                borderRadius: 9,
                                backgroundColor: isSelected ? t.bgForest : t.accent,
                              }}
                            >
                              <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 12.5, color: '#FFFFFF' }}>
                                {isSelected ? 'Selected' : 'Select'}
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      </View>
                    </Pressable>
                  </AdaptiveCard>
                );
              })}
            </View>
          )}

          {/* TRANSPARENT GUEST QUOTE & FRESHNESS GUARANTEE CARD (CONSUMER-ONLY) */}
          <AdaptiveCard forest style={{ gap: 14 }}>
            <View>
              <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 11.5, letterSpacing: 1, color: '#F39A82' }}>
                {serviceMode === 'diy'
                  ? 'DIY BULK SUPPLY PACK'
                  : `CHEF QUOTE · ${activeChef.kitchenName.toUpperCase()}`}
              </Text>
              <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 22, color: '#F6F6F2', marginTop: 4 }}>
                {playbook.title} ({guests} guests)
              </Text>
            </View>

            <View
              style={{
                backgroundColor: t.bgForestElevated,
                borderRadius: 12,
                padding: 13,
                gap: 8,
                borderWidth: 1,
                borderColor: t.borderOnForest,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, color: t.textOnForestMuted }}>
                  {serviceMode === 'diy' ? 'Scaled bases & spices' : 'Fresh menu & kitchen prep'}
                </Text>
                <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 13, color: '#F6F6F2' }, sharedNativeStyles.tabular]}>
                  {formatHubPrice(totalGuestUsd, hub)}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, color: t.textOnForestMuted }}>
                  {serviceMode === 'diy' ? 'Prep timeline & timing' : 'Thermal carriers & setup'}
                </Text>
                <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13, color: '#45B37C' }}>
                  Included
                </Text>
              </View>
              <View
                style={{
                  paddingTop: 8,
                  borderTopWidth: 1,
                  borderTopColor: t.borderOnForest,
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                }}
              >
                <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 13, color: t.textOnForestMuted }}>
                  All-in total ({formatHubPrice(perGuestUsd, hub)}/guest)
                </Text>
                <Text style={[{ fontFamily: BRAND_FONTS.displayBold, fontSize: 26, color: '#F6F6F2' }, sharedNativeStyles.tabular]}>
                  {formatHubPrice(totalGuestUsd, hub)}
                </Text>
              </View>
            </View>

            {serviceMode !== 'diy' && (
              <AdaptiveSegmentedControl
                inverted
                value={depositOnly ? 'deposit' : 'full'}
                onChange={(v) => setDepositOnly(v === 'deposit')}
                options={[
                  { value: 'deposit', label: `25% Deposit (${formatHubPrice(depositUsd, hub)})` },
                  { value: 'full', label: 'Pay Full Total' },
                ]}
              />
            )}

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12, color: t.textOnForestMuted }}>
                ✓ Temp-verified 150°F+
              </Text>
              <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12, color: t.textOnForestMuted }}>
                ✓ Tamper-sealed thermal carrier
              </Text>
              <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12, color: t.textOnForestMuted }}>
                ✓ Allergen &amp; dish cards
              </Text>
            </View>

            <AdaptiveButton
              fullWidth
              label={
                serviceMode === 'diy'
                  ? `Add Bulk Pack · ${formatHubPrice(totalGuestUsd, hub)}`
                  : `Reserve ${activeChef.name} · ${formatHubPrice(dueNowUsd, hub)}`
              }
              onPress={() => {
                triggerHaptic('success');
                addToCart({
                  productId: `${playbook.id}-${serviceMode}-${activeChef.id}`,
                  name: `${playbook.title} (${guests} guests)`,
                  category: 'Event Fulfillment',
                  variantLabel:
                    serviceMode === 'diy'
                      ? `${hub.name} · DIY Bulk Supply Pack`
                      : `${activeChef.kitchenName} · ${depositOnly ? '25% Date Deposit' : 'Full Event Total'}`,
                  unitPriceUsd: dueNowUsd,
                  quantity: 1,
                  image: serviceMode === 'diy' ? playbook.image : activeChef.image,
                });
                showToast(`Reserved ${playbook.title} in your Bag`);
              }}
              icon={<Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />}
            />
          </AdaptiveCard>
        </>
      )}

      {/* ========================================================
          SURFACE 2: CHEF STUDIO · FOR PARTNERS (B2B OS)
          ======================================================== */}
      {audienceMode === 'studio' && (
        <>
          <AdaptiveCard forest style={{ gap: 8 }}>
            <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 11.5, letterSpacing: 1, color: '#F39A82' }}>
              VA DUNU CHEF STUDIO · {activeChef.tier.toUpperCase()}
            </Text>
            <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 21, color: '#F6F6F2' }}>
              {activeChef.kitchenName}
            </Text>
            <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, color: t.textOnForestMuted }}>
              {activeChef.completedEvents} events · {activeChef.repeatRatePct}% repeat host rate · {activeChef.bulkSupplyTier}
            </Text>
          </AdaptiveCard>

          <AdaptiveSegmentedControl
            value={studioSection}
            onChange={setStudioSection}
            options={[
              { value: 'bookings', label: 'Bookings' },
              { value: 'wholesale', label: 'Bulk' },
              { value: 'kits', label: 'Kits' },
              { value: 'kitchens', label: 'Kitchens' },
            ]}
          />

          {/* STUDIO 1: BOOKINGS & REPEAT CLIENTS */}
          {studioSection === 'bookings' && (
            <View style={{ gap: 12 }}>
              {dispatchOrders.map((ord) => (
                <AdaptiveCard key={ord.id} style={{ gap: 10 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 12, color: t.textMuted }}>
                      {ord.id} · {ord.eventDateLabel}
                    </Text>
                    {ord.repeatClientNote && (
                      <View
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          borderRadius: 999,
                          backgroundColor: 'rgba(35, 122, 83, 0.14)',
                        }}
                      >
                        <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 11, color: t.fresh }}>
                          {ord.repeatClientNote}
                        </Text>
                      </View>
                    )}
                  </View>

                  <View>
                    <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 16.5, color: t.textPrimary }}>
                      {ord.eventName}
                    </Text>
                    <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, color: t.textMuted }}>
                      Host: {ord.hostName || 'Verified Host'} · {ord.city} · {ord.guests} guests
                    </Text>
                  </View>

                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      padding: 10,
                      borderRadius: 10,
                      backgroundColor: t.bgElevated,
                    }}
                  >
                    <View>
                      <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 11.5, color: t.textMuted }}>
                        Wholesale bases
                      </Text>
                      <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 13.5, color: t.textPrimary }, sharedNativeStyles.tabular]}>
                        −{formatHubPrice(ord.bulkSupplyRevenueUsd, hub)}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 11.5, color: t.textMuted }}>
                        Your net chef payout
                      </Text>
                      <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 14.5, color: t.fresh }, sharedNativeStyles.tabular]}>
                        {formatHubPrice(ord.partnerPayoutUsd, hub)}
                      </Text>
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Pressable
                      onPress={async () => {
                        triggerHaptic('light');
                        try {
                          const updated = await advanceDispatchOrderStage(ord.id, dispatchOrders);
                          setDispatchOrders(updated);
                        } catch {
                          showCommercePreviewNotice();
                        }
                      }}
                      style={{
                        flex: 1,
                        paddingVertical: 10,
                        borderRadius: 10,
                        borderWidth: 1,
                        borderColor: t.borderStrong,
                        alignItems: 'center',
                      }}
                    >
                      <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 12.5, color: t.accent }}>
                        {ord.stage} →
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        const jollofCase = WHOLESALE_BULK_CATALOG[2] || WHOLESALE_BULK_CATALOG[0];
                        handleAddWholesale(jollofCase);
                      }}
                      style={{
                        flex: 1,
                        paddingVertical: 10,
                        borderRadius: 10,
                        backgroundColor: t.bgForest,
                        alignItems: 'center',
                      }}
                    >
                      <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 12.5, color: '#FFFFFF' }}>
                        Auto-load bulk
                      </Text>
                    </Pressable>
                  </View>
                </AdaptiveCard>
              ))}
            </View>
          )}

          {/* STUDIO 2: WHOLESALE BULK DISCOVERY */}
          {studioSection === 'wholesale' && (
            <View style={{ gap: 12 }}>
              {WHOLESALE_BULK_CATALOG.map((item) => {
                const savePct = Math.round(
                  ((item.retailCompareUsd - item.wholesalePriceUsd) / item.retailCompareUsd) * 100
                );
                return (
                  <AdaptiveCard key={item.id} style={{ padding: 0, overflow: 'hidden' }}>
                    <Image
                      source={resolveDishImage(item.image)}
                      style={{ width: '100%', height: 136 }}
                      resizeMode="cover"
                    />
                    <View style={{ padding: 14, gap: 6 }}>
                      <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 11.5, color: t.accent }}>
                        {item.category.toUpperCase()} · SAVE {savePct}% WHOLESALE
                      </Text>
                      <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 16.5, color: t.textPrimary }}>
                        {item.name}
                      </Text>
                      <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, color: t.textMuted }}>
                        {item.description}
                      </Text>
                      <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12.5, color: t.textMuted }}>
                        {item.packSize} · Serves ~{item.servesGuests} · {item.shelfLife}
                      </Text>
                      <View
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginTop: 6,
                        }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                          <Text style={[{ fontFamily: BRAND_FONTS.displayBold, fontSize: 18, color: t.textPrimary }, sharedNativeStyles.tabular]}>
                            {formatHubPrice(item.wholesalePriceUsd, hub)}
                          </Text>
                          <Text
                            style={[
                              {
                                fontFamily: BRAND_FONTS.bodyRegular,
                                fontSize: 13,
                                color: t.textMuted,
                                textDecorationLine: 'line-through',
                              },
                              sharedNativeStyles.tabular,
                            ]}
                          >
                            {formatHubPrice(item.retailCompareUsd, hub)}
                          </Text>
                        </View>
                        <AdaptiveButton
                          label="Add Pack"
                          onPress={() => handleAddWholesale(item)}
                        />
                      </View>
                    </View>
                  </AdaptiveCard>
                );
              })}
            </View>
          )}

          {/* STUDIO 3: BRANDED FRESHNESS & QR REBOOK KITS */}
          {studioSection === 'kits' && (
            <View style={{ gap: 12 }}>
              {BRANDED_FRESHNESS_KITS.map((kit) => {
                const hasRent = typeof kit.rentPerEventUsd === 'number';
                const plan = hasRent ? kitPlanById[kit.id] || 'rent' : 'buy';
                const price = plan === 'rent' && kit.rentPerEventUsd ? kit.rentPerEventUsd : kit.buyPriceUsd;
                return (
                  <AdaptiveCard key={kit.id} style={{ padding: 0, overflow: 'hidden' }}>
                    <Image
                      source={resolveDishImage(kit.image)}
                      style={{ width: '100%', height: 136 }}
                      resizeMode="cover"
                    />
                    <View style={{ padding: 14, gap: 8 }}>
                      <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 16.5, color: t.textPrimary }}>
                        {kit.name}
                      </Text>
                      <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, color: t.textMuted }}>
                        {kit.tagline}
                      </Text>
                      {kit.viralGrowthNote && (
                        <View
                          style={{
                            padding: 10,
                            borderRadius: 8,
                            backgroundColor: 'rgba(35, 122, 83, 0.12)',
                          }}
                        >
                          <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 12, color: t.fresh }}>
                            QR Growth: {kit.viralGrowthNote}
                          </Text>
                        </View>
                      )}
                      {hasRent && (
                        <AdaptiveSegmentedControl
                          value={plan}
                          onChange={(v) => setKitPlanById((prev) => ({ ...prev, [kit.id]: v }))}
                          options={[
                            { value: 'rent', label: `Rent (${formatHubPrice(kit.rentPerEventUsd!, hub)})` },
                            { value: 'buy', label: `Buy (${formatHubPrice(kit.buyPriceUsd, hub)})` },
                          ]}
                        />
                      )}
                      <AdaptiveButton
                        fullWidth
                        label={`${plan === 'rent' ? 'Rent Kit' : 'Buy Kit'} · ${formatHubPrice(price, hub)}`}
                        onPress={() => handleAddFreshnessKit(kit)}
                      />
                    </View>
                  </AdaptiveCard>
                );
              })}
            </View>
          )}

          {/* STUDIO 4: COMMERCIAL COMMISSARY KITCHENS */}
          {studioSection === 'kitchens' && (
            <View style={{ gap: 12 }}>
              <AdaptiveSegmentedControl
                value={commissaryPlan}
                onChange={setCommissaryPlan}
                options={[
                  { value: 'shift', label: 'Hourly Shifts' },
                  { value: 'monthly-pass', label: 'Monthly Pass (20 hrs)' },
                ]}
              />

              <Pressable
                onPress={() => {
                  triggerHaptic('light');
                  setShowAllHubKitchens((v) => !v);
                }}
                style={{ alignSelf: 'flex-start', paddingVertical: 4 }}
              >
                <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13, color: t.accent }}>
                  {showAllHubKitchens ? `Show only ${hub.name} kitchens` : `View all ${COMMISSARY_KITCHENS.length} global commissaries →`}
                </Text>
              </Pressable>

              {visibleKitchens.map((kitchen) => {
                const shift = kitchen.shifts[0];
                const total =
                  commissaryPlan === 'monthly-pass'
                    ? kitchen.monthlyPassUsd
                    : kitchen.hourlyPartnerUsd * shift.hours;

                return (
                  <AdaptiveCard key={kitchen.id} style={{ padding: 0, overflow: 'hidden' }}>
                    <Image
                      source={resolveDishImage(kitchen.image)}
                      style={{ width: '100%', height: 136 }}
                      resizeMode="cover"
                    />
                    <View style={{ padding: 14, gap: 8 }}>
                      <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 11.5, color: t.fresh }}>
                        {kitchen.licenseBadge}
                      </Text>
                      <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 16.5, color: t.textPrimary }}>
                        {kitchen.name}
                      </Text>
                      <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, color: t.textMuted }}>
                        {kitchen.notes}
                      </Text>
                      <Text style={[{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13, color: t.textPrimary }, sharedNativeStyles.tabular]}>
                        Partner rate: {formatHubPrice(kitchen.hourlyPartnerUsd, hub)}/hr (vs {formatHubPrice(kitchen.hourlyWalkInUsd, hub)} walk-in)
                      </Text>
                      <AdaptiveButton
                        fullWidth
                        label={
                          commissaryPlan === 'monthly-pass'
                            ? `Activate Pro Pass · ${formatHubPrice(total, hub)}/mo`
                            : `Reserve 4-hr Shift · ${formatHubPrice(total, hub)}`
                        }
                        onPress={() => void handleReserveKitchen(kitchen)}
                      />
                    </View>
                  </AdaptiveCard>
                );
              })}
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}
