import React from 'react';
import { ScrollView, View } from 'react-native';
import { PANTRY_INGREDIENTS, TECHNIQUE_GUIDES } from '@va-dunu/core';
import {
  AdaptiveCard,
  AdaptiveSectionHeader,
  VaDunuDivider,
  VaText,
} from '@/src/components/NativePrimitives';
import { BRAND_FONTS, designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

export default function PantryScreen() {
  const t = useVaDunuTheme();

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: t.bgPage }}
      contentContainerStyle={{
        alignItems: 'center',
        padding: f.space.lg,
        paddingBottom: f.space.section + 12,
      }}
    >
      <View style={{ width: '100%', maxWidth: 760, gap: f.space.xl }}>
        <AdaptiveCard forest padding="xl" style={{ gap: f.space.sm }}>
          <VaText
            role="caption"
            tone="accentOnForest"
            style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
          >
            Pantry &amp; techniques
          </VaText>
          <VaText role="hero" tone="onForest" accessibilityRole="header">
            Ingredients, substitutions and skills
          </VaText>
          <VaText role="body" tone="onForestMuted">
            Source authentic Ghanaian staples or use tested diaspora substitutions without losing depth.
          </VaText>
        </AdaptiveCard>

        <View style={{ gap: f.space.md }}>
          <AdaptiveSectionHeader
            title="Core pantry & substitutions"
            description="Key ingredients and practical swaps for any kitchen."
          />
          {PANTRY_INGREDIENTS.map((item) => (
            <AdaptiveCard key={item.id} tone="paper" style={{ gap: f.space.xs }}>
              <VaText
                role="title"
                tone="primary"
                style={{ fontFamily: BRAND_FONTS.displaySemiBold }}
              >
                {item.name}
              </VaText>
              <VaText role="caption" tone="muted">
                {item.category} · {item.localNames}
              </VaText>
              <VaText role="body" tone="primary">
                {item.description}
              </VaText>
              <VaText role="caption" tone="muted">
                Swap: {item.substitutions.acceptable}
              </VaText>
            </AdaptiveCard>
          ))}
        </View>

        <VaDunuDivider />

        <View style={{ gap: f.space.md }}>
          <AdaptiveSectionHeader
            title="Foundational techniques"
            description="Heat control, grinding, and stew-base fundamentals."
          />
          {TECHNIQUE_GUIDES.map((guide) => (
            <AdaptiveCard key={guide.id} tone="paper" style={{ gap: f.space.xs }}>
              <VaText
                role="title"
                tone="primary"
                style={{ fontFamily: BRAND_FONTS.displaySemiBold }}
              >
                {guide.title}
              </VaText>
              <VaText role="caption" tone="muted">
                {guide.category}
              </VaText>
              <VaText role="body" tone="primary">
                {guide.summary}
              </VaText>
            </AdaptiveCard>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}
