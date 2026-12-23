import React from 'react';
import { ScrollView, View } from 'react-native';
import { CHEF_STUDIO_CAPABILITIES } from '@va-dunu/core';
import {
  AdaptiveCard,
  AdaptiveSectionHeader,
  AdaptiveStatus,
  AsankaGroovePattern,
  VaDunuMarkNative,
  VaText,
} from '@/src/components/NativePrimitives';
import { NativeHostingPilot } from '@/src/components/NativeHostingPilot';
import { getNativeHostingPilotConfig } from '@/src/components/nativeHostingPilotConfig';
import { BRAND_FONTS, designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

export default function ChefStudioAccess() {
  const config = getNativeHostingPilotConfig();
  return config ? <NativeHostingPilot role="cook" config={config} /> : <ChefStudioPreview />;
}

function ChefStudioPreview() {
  const t = useVaDunuTheme();
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: t.bgPage }}
      contentContainerStyle={{
        alignItems: 'center',
        padding: f.space.lg,
        paddingBottom: f.space.section,
      }}
    >
      <View style={{ width: '100%', maxWidth: 760, gap: f.space.lg }}>
        <AdaptiveCard
          forest
          elevation="floating"
          padding="xl"
          style={{ gap: f.space.md, overflow: 'hidden', position: 'relative' }}
        >
          <AsankaGroovePattern opacity={0.1} align="right" />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
            <VaDunuMarkNative size={22} inverted />
            <VaText role="caption" tone="accentOnForest" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
              Va Dunu · Chef Studio
            </VaText>
          </View>
          <AdaptiveSectionHeader
            title="Your craft. Your business."
            description="A workspace for independent cooks and caterers."
            forest
          />
        </AdaptiveCard>

        <AdaptiveStatus
          title="Professional access is not open yet"
          detail="A verified business account will be required. No application is submitted from this preview."
        />

        <AdaptiveSectionHeader title="Built for your kitchen" />
        {CHEF_STUDIO_CAPABILITIES.map((item) => (
          <AdaptiveCard key={item.title} tone="paper" style={{ gap: f.space.sm }}>
            <AdaptiveSectionHeader title={item.title} description={item.description} />
          </AdaptiveCard>
        ))}
      </View>
    </ScrollView>
  );
}
