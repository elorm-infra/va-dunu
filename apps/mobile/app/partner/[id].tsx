import React from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { Image, StyleSheet, View } from 'react-native';
import { GLOBAL_HUBS, hostingSampleCities, hostingSamples } from '@va-dunu/core';
import {
  AdaptiveCard,
  AdaptiveSafeScrollView,
  AdaptiveStatus,
  VaDunuDivider,
  VaGradientScrim,
  VaText,
} from '@/src/components/NativePrimitives';
import { resolveDishImage } from '@/src/assets/dishImages';
import { BRAND_FONTS, designFoundations as f } from '@/src/theme/tokens';

export default function PartnerSampleProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const p = GLOBAL_HUBS.flatMap((h) =>
    hostingSampleCities(h.id).flatMap((city) =>
      hostingSamples({
        hubId: h.id,
        city,
        guests: 1,
        menuId: '',
        service: 'dropoff',
        plantForward: false,
        date: '',
      })
    )
  ).find((item) => item.id === id);

  if (!p) return <Redirect href="/partners" />;

  return (
    <AdaptiveSafeScrollView
      contentContainerStyle={{ alignItems: 'center' }}
    >
      <View style={{ width: '100%', maxWidth: 760, gap: f.space.lg }}>
        <AdaptiveCard tone="paper" elevation="floating" padding="none" style={{ overflow: 'hidden' }}>
          <View style={{ height: 240, position: 'relative', overflow: 'hidden' }}>
            <Image source={resolveDishImage(p.image)} style={StyleSheet.absoluteFill} resizeMode="cover" />
            <VaGradientScrim fromOpacity={0} midOpacity={0.12} toOpacity={0.5} />
          </View>
          <View style={{ padding: f.space.xl, gap: f.space.md }}>
            <VaText role="caption" tone="clay" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
              Example profile · {p.city}
            </VaText>
            <VaText role="heading" tone="primary" accessibilityRole="header">
              {p.kitchenName}
            </VaText>
            <AdaptiveStatus
              title="Illustrative profile only"
              detail="This is an illustrative profile, not a verified or bookable cook."
            />
            <VaDunuDivider />
            <VaText role="title" tone="primary">
              Example menu
            </VaText>
            <View style={{ gap: f.space.xs + 2 }}>
              {p.dishes.map((d) => (
                <VaText key={d} role="body" tone="primary">
                  • {d}
                </VaText>
              ))}
            </View>
            <VaText role="small" tone="muted">
              Example capacity: {p.capacity} guests. Booking and reviews are not available.
            </VaText>
          </View>
        </AdaptiveCard>
      </View>
    </AdaptiveSafeScrollView>
  );
}
