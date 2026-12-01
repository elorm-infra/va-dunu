import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  advanceDispatchOrderStage,
  CERTIFIED_PARTNERS,
  fetchDispatchQueue,
  formatHubPrice,
  GLOBAL_HUBS,
  HOSTING_PLAYBOOKS,
  LIVE_DISPATCH_ORDERS,
  type PartnerDispatchOrder,
} from '@va-dunu/core';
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
  const t = useVaDunuTheme();
  const { hub, hubId, setHubId, addToCart } = useAppState();

  const [guests, setGuests] = useState(20);
  const [mode, setMode] = useState<'diy' | 'dropoff' | 'livefire'>('dropoff');
  const [dispatchOrders, setDispatchOrders] = useState<PartnerDispatchOrder[]>(LIVE_DISPATCH_ORDERS);
  const [refreshing, setRefreshing] = useState(false);

  const loadQueue = useCallback(async () => {
    const next = await fetchDispatchQueue();
    setDispatchOrders(next);
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const onRefresh = async () => {
    setRefreshing(true);
    triggerHaptic('light');
    try {
      await loadQueue();
    } finally {
      setRefreshing(false);
    }
  };

  const playbook = HOSTING_PLAYBOOKS[0];
  const partner =
    CERTIFIED_PARTNERS.find((p) => p.hubId === hubId) || CERTIFIED_PARTNERS[0];

  const perGuestUsd =
    mode === 'diy'
      ? playbook.bulkKitPricePerGuestUsd
      : mode === 'dropoff'
        ? playbook.partnerDropOffPerGuestUsd
        : playbook.partnerLiveFirePerGuestUsd;

  const totalUsd = perGuestUsd * guests;
  const bulkUsd = Math.round(playbook.bulkKitPricePerGuestUsd * guests);
  const opsUsd = mode === 'diy' ? 0 : Math.round(totalUsd * 0.12);
  const partnerNetUsd = mode === 'diy' ? 0 : totalUsd - bulkUsd - opsUsd;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: t.bgPage }}
      contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 44 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void onRefresh()}
          tintColor={t.accent}
          colors={[t.accent]}
        />
      }
    >
      {/* Global Distribution Hub Switcher (Switches entire app currency + Metric/U.S.) */}
      <AdaptiveCard style={{ gap: 12 }}>
        <View>
          <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 18, color: t.textPrimary }}>
            Global distribution hub
          </Text>
          <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, color: t.textMuted, marginTop: 2 }}>
            Switches currency, kitchen units, local grocers, and certified partners globally.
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
                    fontSize: 13,
                    color: active ? '#FFFFFF' : t.textPrimary,
                  }}
                >
                  {h.name} ({h.currencyCode})
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12.5, color: t.fresh }}>
          {hub.partnerCount} certified kitchens · {hub.leadTimeLabel} · {hub.defaultUnit === 'metric' ? 'Metric' : 'U.S.'}
        </Text>
      </AdaptiveCard>

      {/* Host 10-100 Guests via Certified Local Partner */}
      <AdaptiveCard forest style={{ gap: 14 }}>
        <View>
          <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 22, color: '#F6F6F2' }}>
            Host {guests} guests in {hub.cities[0] || hub.name}
          </Text>
          <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, color: t.textOnForestMuted, marginTop: 2 }}>
            Matched kitchen: {partner.kitchenName} ({partner.rating}/5 · {partner.completedEvents} events)
          </Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 13.5, color: t.textOnForestMuted }}>
            Party size
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Pressable
              onPress={() => {
                triggerHaptic('light');
                setGuests((g) => Math.max(10, g - 5));
              }}
              style={{ padding: 8, borderRadius: 8, backgroundColor: t.bgForestElevated }}
            >
              <Ionicons name="remove" size={18} color="#F6F6F2" />
            </Pressable>
            <Text style={[{ fontFamily: BRAND_FONTS.displayBold, fontSize: 18, color: '#F6F6F2' }, sharedNativeStyles.tabular]}>
              {guests} guests
            </Text>
            <Pressable
              onPress={() => {
                triggerHaptic('light');
                setGuests((g) => Math.min(100, g + 5));
              }}
              style={{ padding: 8, borderRadius: 8, backgroundColor: t.bgForestElevated }}
            >
              <Ionicons name="add" size={18} color="#F6F6F2" />
            </Pressable>
          </View>
        </View>

        <AdaptiveSegmentedControl
          inverted
          value={mode}
          onChange={setMode}
          options={[
            { value: 'diy', label: 'DIY Bulk' },
            { value: 'dropoff', label: 'Drop-Off' },
            { value: 'livefire', label: 'Live-Fire' },
          ]}
        />

        <View
          style={{
            paddingTop: 12,
            borderTopWidth: 1,
            borderTopColor: t.borderOnForest,
            gap: 6,
          }}
        >
          <Text style={[{ fontFamily: BRAND_FONTS.displayBold, fontSize: 30, color: '#F6F6F2' }, sharedNativeStyles.tabular]}>
            {formatHubPrice(totalUsd, hub)}
          </Text>
          <Text style={[{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, color: t.textOnForestMuted }, sharedNativeStyles.tabular]}>
            Va Dunu bulk supply: {formatHubPrice(bulkUsd, hub)} · Platform ops: {formatHubPrice(opsUsd, hub)}
          </Text>
          {partnerNetUsd > 0 && (
            <Text style={[{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13, color: '#45B37C' }, sharedNativeStyles.tabular]}>
              Instant local partner payout: {formatHubPrice(partnerNetUsd, hub)}
            </Text>
          )}
        </View>

        <AdaptiveButton
          fullWidth
          label={`Reserve ${hub.name} fulfillment`}
          onPress={() =>
            addToCart({
              productId: `${playbook.id}-${mode}-${hub.id}`,
              name: `${playbook.title} (${guests} guests)`,
              category: 'Event Fulfillment',
              variantLabel: `${hub.name} · ${partner.kitchenName}`,
              unitPriceUsd: totalUsd,
              quantity: 1,
              image: playbook.image,
            })
          }
          icon={<Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />}
        />
      </AdaptiveCard>

      {/* Live Certified Partner QA Dispatch Queue */}
      <AdaptiveCard style={{ gap: 10 }}>
        <View>
          <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 18, color: t.textPrimary }}>
            Live partner QA dispatch
          </Text>
          <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12.5, color: t.textMuted }}>
            Tap any order stage to advance its checkpoint in SQLite.
          </Text>
        </View>

        {dispatchOrders.map((ord, idx) => (
          <View
            key={ord.id}
            style={{
              paddingVertical: 10,
              borderBottomWidth: idx < dispatchOrders.length - 1 ? t.separatorWidth : 0,
              borderBottomColor: t.borderSubtle,
              gap: 6,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 14, color: t.textPrimary, flex: 1 }}>
                {ord.eventName}
              </Text>
              <Text style={[{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 12.5, color: t.fresh }, sharedNativeStyles.tabular]}>
                {formatHubPrice(ord.partnerPayoutUsd, hub)}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12.5, color: t.textMuted }}>
                {ord.city} · {ord.guests} guests
              </Text>
              <Pressable
                onPress={async () => {
                  triggerHaptic('light');
                  const updated = await advanceDispatchOrderStage(ord.id, dispatchOrders);
                  setDispatchOrders(updated);
                }}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: IS_ANDROID ? 16 : 8,
                  borderWidth: 1,
                  borderColor: t.borderStrong,
                }}
              >
                <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 12, color: t.accent }}>
                  {ord.stage}
                </Text>
              </Pressable>
            </View>
          </View>
        ))}
      </AdaptiveCard>
    </ScrollView>
  );
}
