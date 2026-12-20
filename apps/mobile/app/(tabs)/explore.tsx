import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { EXPLORE_DESTINATIONS, type ExploreDestinationId } from '@va-dunu/core';
import {
  AdaptiveCard,
  AsankaGroovePattern,
  VaDunuMarkNative,
  VaText,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import { BRAND_FONTS, designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

const DESTINATION_ICONS: Record<ExploreDestinationId, React.ComponentProps<typeof Ionicons>['name']> = {
  atlas: 'map-outline',
  pantry: 'leaf-outline',
  partners: 'people-outline',
};

export default function ExploreScreen() {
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
        <AdaptiveCard
          forest
          elevation="floating"
          padding="xl"
          style={{ gap: f.space.md, overflow: 'hidden', position: 'relative' }}
        >
          <AsankaGroovePattern opacity={0.1} align="right" />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <VaDunuMarkNative size={22} inverted />
            <VaText
              role="caption"
              tone="accentOnForest"
              style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
            >
              Va Dunu Explore
            </VaText>
          </View>
          <VaText role="hero" tone="onForest" accessibilityRole="header">
            Regions, pantry, and gathering previews.
          </VaText>
          <VaText role="body" tone="onForestMuted">
            Jump into Ghanaian food regions, pantry substitutions, or preview Hosting and Chef Studio.
          </VaText>
        </AdaptiveCard>

        <View style={{ gap: f.space.md }}>
          {EXPLORE_DESTINATIONS.map((dest) => (
            <Pressable
              key={dest.id}
              accessibilityRole="button"
              accessibilityLabel={
                dest.preview ? `${dest.label} (${dest.previewLabel ?? 'Preview'})` : dest.label
              }
              onPress={() => {
                triggerHaptic('light');
                router.push(dest.mobileRoute);
              }}
              style={({ pressed }) => [
                styles.card,
                {
                  backgroundColor: pressed ? t.surfaceTinted : t.bgPaper,
                  borderColor: t.borderSubtle,
                  borderRadius: t.cardRadius,
                },
              ]}
            >
              <View
                style={[
                  styles.iconBadge,
                  { backgroundColor: t.surfaceTinted, borderColor: t.borderHairline },
                ]}
              >
                <Ionicons name={DESTINATION_ICONS[dest.id]} size={20} color={t.textPrimary} />
              </View>

              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.titleRow}>
                  <VaText
                    role="title"
                    tone="primary"
                    style={{ fontFamily: BRAND_FONTS.displaySemiBold }}
                  >
                    {dest.label}
                  </VaText>
                  {dest.preview && (
                    <View
                      style={[
                        styles.previewPill,
                        { backgroundColor: t.bgElevated, borderColor: t.borderSubtle },
                      ]}
                    >
                      <VaText
                        role="caption"
                        tone="muted"
                        style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
                      >
                        {dest.previewLabel ?? 'Preview'}
                      </VaText>
                    </View>
                  )}
                </View>
                <VaText role="body" tone="muted">
                  {dest.detail}
                </VaText>
              </View>

              <Ionicons name="chevron-forward" size={18} color={t.textMuted} />
            </Pressable>
          ))}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Chef Studio (Preview)"
            onPress={() => {
              triggerHaptic('light');
              router.push('/chef-studio');
            }}
            style={({ pressed }) => [
              styles.card,
              {
                backgroundColor: pressed ? t.surfaceTinted : t.bgPaper,
                borderColor: t.borderSubtle,
                borderRadius: t.cardRadius,
              },
            ]}
          >
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: t.surfaceTinted, borderColor: t.borderHairline },
              ]}
            >
              <Ionicons name="restaurant-outline" size={20} color={t.textPrimary} />
            </View>

            <View style={{ flex: 1, gap: 4 }}>
              <View style={styles.titleRow}>
                <VaText
                  role="title"
                  tone="primary"
                  style={{ fontFamily: BRAND_FONTS.displaySemiBold }}
                >
                  Chef Studio
                </VaText>
                <View
                  style={[
                    styles.previewPill,
                    { backgroundColor: t.bgElevated, borderColor: t.borderSubtle },
                  ]}
                >
                  <VaText
                    role="caption"
                    tone="muted"
                    style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
                  >
                    Preview
                  </VaText>
                </View>
              </View>
              <VaText role="body" tone="muted">
                Professional kitchen tools and pilot access overview.
              </VaText>
            </View>

            <Ionicons name="chevron-forward" size={18} color={t.textMuted} />
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: f.space.md,
    padding: f.space.lg,
    borderWidth: 1,
    minHeight: 76,
  },
  iconBadge: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: f.space.sm,
  },
  previewPill: {
    paddingHorizontal: f.space.sm,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
});
