import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CULINARY_GLOSSARY, GHANA_REGIONS, INGREDIENT_TRAILS } from '@va-dunu/core';
import {
  AdaptiveCard,
  AdaptiveSectionHeader,
  VaDunuDivider,
  VaText,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import { BRAND_FONTS, designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

export default function AtlasScreen() {
  const router = useRouter();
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
            Ghana Atlas
          </VaText>
          <VaText role="hero" tone="onForest" accessibilityRole="header">
            Places, food stories and voices
          </VaText>
          <VaText role="body" tone="onForestMuted">
            Explore Ghana&apos;s culinary regions, ingredient origin trails, and kitchen vocabulary.
          </VaText>
        </AdaptiveCard>

        <View style={{ gap: f.space.md }}>
          <AdaptiveSectionHeader
            title="Culinary regions"
            description="Five regional kitchens shaping the Ghanaian table."
          />
          {GHANA_REGIONS.map((region) => (
            <AdaptiveCard key={region.id} tone="paper" style={{ gap: f.space.sm }}>
              <VaText
                role="title"
                tone="primary"
                style={{ fontFamily: BRAND_FONTS.displaySemiBold }}
              >
                {region.name}
              </VaText>
              <VaText role="caption" tone="muted">
                {region.peoples}
              </VaText>
              <VaText role="body" tone="primary">
                {region.geography}
              </VaText>
              <VaText role="caption" tone="muted">
                Staples: {region.stapleCrops.slice(0, 4).join(', ')}
              </VaText>
            </AdaptiveCard>
          ))}
        </View>

        <VaDunuDivider />

        <View style={{ gap: f.space.md }}>
          <AdaptiveSectionHeader
            title="Ingredient trails"
            description="Follow signature Ghanaian aromatics from harvest to pot."
          />
          {INGREDIENT_TRAILS.map((trail) => (
            <Pressable
              key={trail.id}
              accessibilityRole="button"
              accessibilityLabel={`Open recipe for ${trail.name}`}
              onPress={() => {
                triggerHaptic('light');
                router.push(`/recipe/${trail.recipeId}`);
              }}
              style={({ pressed }) => ({
                padding: f.space.lg,
                borderRadius: t.cardRadius,
                borderWidth: 1,
                borderColor: t.borderSubtle,
                backgroundColor: pressed ? t.surfaceTinted : t.bgPaper,
                gap: f.space.xs,
              })}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: f.space.sm }}>
                <VaText
                  role="title"
                  tone="primary"
                  style={{ fontFamily: BRAND_FONTS.displaySemiBold, flex: 1 }}
                >
                  {trail.name}
                </VaText>
                <Ionicons name="chevron-forward" size={18} color={t.textMuted} />
              </View>
              <VaText role="caption" tone="muted">
                {trail.originLabel} → {trail.destinationLabel}
              </VaText>
              <VaText role="body" tone="primary">
                {trail.note}
              </VaText>
            </Pressable>
          ))}
        </View>

        <VaDunuDivider />

        <View style={{ gap: f.space.md }}>
          <AdaptiveSectionHeader
            title="Kitchen glossary"
            description="Key terms across Twi, Ewe, Ga, and Dagbani kitchens."
          />
          {CULINARY_GLOSSARY.slice(0, 8).map((entry) => (
            <AdaptiveCard key={entry.term} tone="paper" style={{ gap: 4 }}>
              <VaText
                role="body"
                tone="primary"
                style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
              >
                {entry.term} ({entry.language})
              </VaText>
              <VaText role="caption" tone="muted">
                {entry.pronunciation}
              </VaText>
              <VaText role="body" tone="muted">
                {entry.meaning}
              </VaText>
            </AdaptiveCard>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}
