import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  CULINARY_GLOSSARY,
  EXPLORE_NAV_ITEMS,
  EXPLORE_NAV_LABEL,
  GHANA_REGIONS,
  PANTRY_INGREDIENTS,
  TECHNIQUE_GUIDES,
} from '@va-dunu/core';
import {
  AdaptiveCard,
  AdaptivePressable,
  AdaptiveSectionHeader,
  VaDunuDivider,
  VaText,
} from '@/src/components/NativePrimitives';
import { triggerHaptic } from '@/src/components/nativePrimitiveHelpers';
import { useAppState } from '@/src/state/appState';
import { usePreferencesSheet } from '@/src/state/preferencesSheet';
import { designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

const EXPLORE_COUNTS: Record<'atlas' | 'pantry', string> = {
  atlas: `${GHANA_REGIONS.length} regions · ${CULINARY_GLOSSARY.length} terms`,
  pantry: `${PANTRY_INGREDIENTS.length} ingredients · ${TECHNIQUE_GUIDES.length} techniques`,
};

export default function ExploreTabScreen() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const { hub } = useAppState();
  const { openPreferences } = usePreferencesSheet();

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: t.bgPage }}
      contentContainerStyle={styles.scrollContent}
    >
      <View style={styles.container}>
        <AdaptiveSectionHeader
          title={EXPLORE_NAV_LABEL}
          description="Regional food stories, pantry substitutions, and kitchen techniques."
        />

        <View style={styles.destinationList}>
          {EXPLORE_NAV_ITEMS.map((item) => {
            const countLabel =
              item.key === 'atlas' || item.key === 'pantry'
                ? EXPLORE_COUNTS[item.key]
                : undefined;
            const iconName = item.key === 'atlas' ? 'map-outline' : 'leaf-outline';
            return (
              <AdaptivePressable
                key={item.key}
                accessibilityRole="button"
                accessibilityLabel={
                  item.exploreSummary ? `${item.label}. ${item.exploreSummary}` : item.label
                }
                onPress={() => {
                  triggerHaptic('light');
                  router.push(item.mobilePath);
                }}
                style={({ pressed }) => [
                  styles.destinationCard,
                  {
                    minHeight: t.minTapHeight,
                    backgroundColor: pressed ? t.surfaceTinted : t.bgPaper,
                    borderColor: t.borderHairline,
                    borderRadius: t.cardRadius,
                  },
                ]}
              >
                <View style={styles.destinationLead}>
                  <View
                    style={[
                      styles.iconWrap,
                      {
                        backgroundColor: t.surfaceTinted,
                        borderRadius: f.radius.md,
                      },
                    ]}
                  >
                    <Ionicons name={iconName} size={f.icon.size.lg} color={t.accent} />
                  </View>
                  <View style={styles.destinationCopy}>
                    <VaText role="title" tone="primary">
                      {item.label}
                    </VaText>
                    {item.exploreSummary && (
                      <VaText role="small" tone="muted">
                        {item.exploreSummary}
                      </VaText>
                    )}
                    {countLabel && (
                      <VaText role="caption" tone="accent">
                        {countLabel}
                      </VaText>
                    )}
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={f.icon.size.lg} color={t.textMuted} />
              </AdaptivePressable>
            );
          })}
        </View>

        <VaDunuDivider />

        <AdaptiveCard tone="paper" style={styles.marketCard}>
          <View style={styles.marketRow}>
            <View style={styles.marketCopy}>
              <VaText role="label" tone="primary">
                Market and currency
              </VaText>
              <VaText role="small" tone="muted">
                {hub.name}
              </VaText>
            </View>
            <AdaptivePressable
              accessibilityRole="button"
              accessibilityLabel={`Market and currency: ${hub.id.toUpperCase()} ${hub.currencyCode}`}
              accessibilityHint="Opens market, currency, and appearance preferences"
              onPress={() => {
                triggerHaptic('light');
                openPreferences();
              }}
              style={({ pressed }) => [
                styles.marketPill,
                {
                  minHeight: t.minTapHeight,
                  backgroundColor: pressed ? t.bgInteractive : t.surfaceTinted,
                  borderColor: t.borderSubtle,
                  borderRadius: f.radius.md,
                },
              ]}
            >
              <VaText role="label" tone="primary">
                {`${hub.id.toUpperCase()} · ${hub.currencyCode}`}
              </VaText>
              <Ionicons name="chevron-down" size={f.icon.size.md} color={t.textMuted} />
            </AdaptivePressable>
          </View>
        </AdaptiveCard>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    alignItems: 'center',
    padding: f.space.lg,
    paddingBottom: f.space.section,
  },
  container: {
    width: '100%',
    maxWidth: 760,
    gap: f.space.lg,
  },
  destinationList: {
    gap: f.space.md,
  },
  destinationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: f.space.md,
    padding: f.space.lg,
    borderWidth: 1,
  },
  destinationLead: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: f.space.md,
  },
  iconWrap: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  destinationCopy: {
    flex: 1,
    gap: f.space.xs,
  },
  marketCard: {
    gap: f.space.sm,
  },
  marketRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: f.space.md,
  },
  marketCopy: {
    flexShrink: 1,
    gap: f.space.xs,
  },
  marketPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: f.space.sm,
    paddingHorizontal: f.space.md,
    paddingVertical: f.space.sm,
    borderWidth: 1,
  },
});
