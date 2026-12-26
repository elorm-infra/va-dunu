import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  CULINARY_GLOSSARY,
  GHANA_REGIONS,
  INGREDIENT_TRAILS,
  RECIPE_SUMMARY_BY_ID,
  type GhanaRegionId,
} from '@va-dunu/core';
import {
  AdaptiveBadge,
  AdaptiveButton,
  AdaptiveCard,
  AdaptiveField,
  AdaptivePressable,
  AdaptiveSectionHeader,
  AdaptiveSegmentedControl,
  VaDunuDivider,
  VaText,
} from '@/src/components/NativePrimitives';
import { triggerHaptic } from '@/src/components/nativePrimitiveHelpers';
import { designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

type AtlasTab = 'regions' | 'trails' | 'glossary';

const ATLAS_SEGMENTS: { value: AtlasTab; label: string }[] = [
  { value: 'regions', label: 'Regions' },
  { value: 'trails', label: 'Trails' },
  { value: 'glossary', label: 'Glossary' },
];

export default function NativeAtlasScreen() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const [activeTab, setActiveTab] = useState<AtlasTab>('regions');
  const [selectedRegionId, setSelectedRegionId] = useState<GhanaRegionId>(GHANA_REGIONS[0].id);
  const [glossaryQuery, setGlossaryQuery] = useState('');

  const activeRegion = useMemo(
    () => GHANA_REGIONS.find((region) => region.id === selectedRegionId) ?? GHANA_REGIONS[0],
    [selectedRegionId]
  );

  const filteredGlossary = useMemo(() => {
    const q = glossaryQuery.trim().toLowerCase();
    if (!q) return CULINARY_GLOSSARY;
    return CULINARY_GLOSSARY.filter(
      (entry) =>
        entry.term.toLowerCase().includes(q) ||
        entry.meaning.toLowerCase().includes(q) ||
        entry.language.toLowerCase().includes(q) ||
        entry.culinaryContext.toLowerCase().includes(q)
    );
  }, [glossaryQuery]);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: t.bgPage }}
      contentContainerStyle={styles.scrollContent}
    >
      <View style={styles.container}>
        <AdaptiveSectionHeader
          title="Culinary atlas of Ghana"
          description="Regional kitchens, ingredient trails, and Ghanaian food vocabulary."
        />

        <AdaptiveSegmentedControl
          options={ATLAS_SEGMENTS}
          value={activeTab}
          onChange={setActiveTab}
        />

        {activeTab === 'regions' && (
          <View style={styles.sectionStack}>
            <View style={styles.chipWrap}>
              {GHANA_REGIONS.map((region) => {
                const selected = region.id === activeRegion.id;
                return (
                  <AdaptivePressable
                    key={region.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={region.name}
                    onPress={() => {
                      triggerHaptic('light');
                      setSelectedRegionId(region.id);
                    }}
                    style={({ pressed }) => [
                      styles.chip,
                      {
                        minHeight: t.minTapHeight,
                        backgroundColor: selected
                          ? t.selectedSurface
                          : pressed
                            ? t.surfaceTinted
                            : t.bgPaper,
                        borderColor: selected ? t.selectedBorder : t.borderSubtle,
                        borderRadius: f.radius.pill,
                      },
                    ]}
                  >
                    <VaText role="label" tone={selected ? 'onForest' : 'primary'}>
                      {region.name}
                    </VaText>
                  </AdaptivePressable>
                );
              })}
            </View>

            <AdaptiveCard tone="paper" style={styles.cardStack}>
              {activeRegion.biomeLabel && (
                <VaText role="caption" tone="accent">
                  {activeRegion.biomeLabel}
                </VaText>
              )}
              <VaText role="heading" tone="primary" accessibilityRole="header">
                {activeRegion.name}
              </VaText>
              <VaText role="small" tone="muted">
                {activeRegion.peoples}
              </VaText>
              <VaText role="body" tone="primary">
                {activeRegion.geography}
              </VaText>

              {activeRegion.greeting && (
                <AdaptiveCard tone="tinted" padding="md" style={styles.subCardStack}>
                  <VaText role="caption" tone="muted">
                    {`Greeting · ${activeRegion.greeting.language}`}
                  </VaText>
                  <VaText role="bodyStrong" tone="primary">
                    {activeRegion.greeting.phrase}
                  </VaText>
                  <VaText role="phonetic" tone="muted">
                    {`${activeRegion.greeting.pronunciation} — ${activeRegion.greeting.translation}`}
                  </VaText>
                </AdaptiveCard>
              )}

              <View style={styles.detailBlock}>
                <VaText role="label" tone="primary">
                  Flavor signature
                </VaText>
                <VaText role="body" tone="muted">
                  {activeRegion.flavorSignature}
                </VaText>
              </View>

              <View style={styles.detailBlock}>
                <VaText role="label" tone="primary">
                  Hospitality
                </VaText>
                <VaText role="body" tone="muted">
                  {activeRegion.hospitalityNote}
                </VaText>
              </View>

              {activeRegion.festival && (
                <View style={styles.detailBlock}>
                  <VaText role="label" tone="primary">
                    {`Festival · ${activeRegion.festival.name}`}
                  </VaText>
                  <VaText role="small" tone="accent">
                    {activeRegion.festival.ceremonialDish}
                  </VaText>
                  <VaText role="small" tone="muted">
                    {activeRegion.festival.note}
                  </VaText>
                </View>
              )}

              <View style={styles.detailBlock}>
                <VaText role="label" tone="primary">
                  Staple crops
                </VaText>
                <View style={styles.badgeWrap}>
                  {activeRegion.stapleCrops.map((crop) => (
                    <AdaptiveBadge key={crop} label={crop} tone="neutral" />
                  ))}
                </View>
              </View>

              {activeRegion.signatureDishIds.length > 0 && (
                <View style={styles.detailBlock}>
                  <VaText role="label" tone="primary">
                    Signature dishes
                  </VaText>
                  <View style={styles.chipWrap}>
                    {activeRegion.signatureDishIds.map((dishId) => {
                      const summary = RECIPE_SUMMARY_BY_ID[dishId];
                      if (!summary) return null;
                      return (
                        <AdaptiveButton
                          key={dishId}
                          label={summary.title}
                          variant="secondary"
                          size="sm"
                          onPress={() => router.push(`/recipe/${dishId}`)}
                        />
                      );
                    })}
                  </View>
                </View>
              )}
            </AdaptiveCard>
          </View>
        )}

        {activeTab === 'trails' && (
          <View style={styles.sectionStack}>
            {INGREDIENT_TRAILS.map((trail) => {
              const recipe = RECIPE_SUMMARY_BY_ID[trail.recipeId];
              return (
                <AdaptiveCard key={trail.id} tone="paper" style={styles.cardStack}>
                  <View style={styles.detailBlock}>
                    <VaText role="caption" tone="accent">
                      {`${trail.originLabel} → ${trail.destinationLabel}`}
                    </VaText>
                    <VaText role="title" tone="primary">
                      {trail.name}
                    </VaText>
                    <VaText role="small" tone="muted">
                      {trail.localName}
                    </VaText>
                  </View>
                  <VaText role="body" tone="primary">
                    {trail.note}
                  </VaText>
                  {recipe && (
                    <View style={styles.actionRow}>
                      <AdaptiveButton
                        label={`Cook ${recipe.title}`}
                        variant="secondary"
                        size="sm"
                        onPress={() => router.push(`/recipe/${trail.recipeId}`)}
                      />
                    </View>
                  )}
                </AdaptiveCard>
              );
            })}
          </View>
        )}

        {activeTab === 'glossary' && (
          <View style={styles.sectionStack}>
            <AdaptiveField
              label="Search glossary"
              value={glossaryQuery}
              onChangeText={setGlossaryQuery}
              placeholder="Search terms, languages, or meanings"
              returnKeyType="search"
              clearButtonMode="while-editing"
            />

            {filteredGlossary.length === 0 ? (
              <AdaptiveCard tone="paper" style={styles.cardStack}>
                <VaText role="bodyStrong" tone="primary">
                  No matching glossary terms
                </VaText>
                <VaText role="small" tone="muted">
                  Try another dish name, ingredient, or Ghanaian language.
                </VaText>
              </AdaptiveCard>
            ) : (
              filteredGlossary.map((entry) => {
                const recipe = entry.relatedRecipeId
                  ? RECIPE_SUMMARY_BY_ID[entry.relatedRecipeId]
                  : undefined;
                return (
                  <AdaptiveCard key={`${entry.term}-${entry.language}`} tone="paper" style={styles.cardStack}>
                    <View style={styles.glossaryHead}>
                      <VaText role="title" tone="primary">
                        {entry.term}
                      </VaText>
                      <AdaptiveBadge label={entry.language} tone="neutral" />
                    </View>
                    <VaText role="phonetic" tone="accent">
                      {entry.pronunciation}
                    </VaText>
                    <VaText role="bodyStrong" tone="primary">
                      {entry.meaning}
                    </VaText>
                    <VaText role="small" tone="muted">
                      {entry.culinaryContext}
                    </VaText>
                    {recipe && entry.relatedRecipeId && (
                      <>
                        <VaDunuDivider />
                        <View style={styles.actionRow}>
                          <AdaptiveButton
                            label={`Open ${recipe.title}`}
                            variant="secondary"
                            size="sm"
                            onPress={() => router.push(`/recipe/${entry.relatedRecipeId}`)}
                          />
                        </View>
                      </>
                    )}
                  </AdaptiveCard>
                );
              })
            )}
          </View>
        )}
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
  sectionStack: {
    gap: f.space.md,
  },
  cardStack: {
    gap: f.space.md,
  },
  subCardStack: {
    gap: f.space.xs,
  },
  detailBlock: {
    gap: f.space.xs,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: f.space.sm,
  },
  chip: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: f.space.md,
    paddingVertical: f.space.sm,
    borderWidth: 1,
  },
  badgeWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: f.space.xs,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: f.space.sm,
  },
  glossaryHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: f.space.sm,
  },
});
