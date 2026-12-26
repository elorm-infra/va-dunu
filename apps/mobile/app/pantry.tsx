import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  PANTRY_INGREDIENTS,
  RECIPE_SUMMARY_BY_ID,
  TECHNIQUE_GUIDES,
  type PantryIngredient,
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

type PantryTab = 'ingredients' | 'techniques';
type CategoryFilter = 'All' | PantryIngredient['category'];

const PANTRY_SEGMENTS: { value: PantryTab; label: string }[] = [
  { value: 'ingredients', label: 'Ingredients' },
  { value: 'techniques', label: 'Techniques' },
];

const INGREDIENT_CATEGORIES: CategoryFilter[] = [
  'All',
  ...Array.from(new Set(PANTRY_INGREDIENTS.map((item) => item.category))),
];

export default function NativePantryScreen() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const [activeTab, setActiveTab] = useState<PantryTab>('ingredients');
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('All');
  const [query, setQuery] = useState('');

  const filteredIngredients = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PANTRY_INGREDIENTS.filter((item) => {
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.localNames.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.substitutions.acceptable.toLowerCase().includes(q) ||
        item.substitutions.emergency.toLowerCase().includes(q)
      );
    });
  }, [query, selectedCategory]);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: t.bgPage }}
      contentContainerStyle={styles.scrollContent}
    >
      <View style={styles.container}>
        <AdaptiveSectionHeader
          title="Ghanaian pantry and techniques"
          description="Core ingredients, diaspora substitutions, storage guidance, and foundational skills."
        />

        <AdaptiveSegmentedControl
          options={PANTRY_SEGMENTS}
          value={activeTab}
          onChange={setActiveTab}
        />

        {activeTab === 'ingredients' && (
          <View style={styles.sectionStack}>
            <AdaptiveField
              label="Search ingredients or substitutions"
              value={query}
              onChangeText={setQuery}
              placeholder="Search prekese, dawadawa, palm oil..."
              returnKeyType="search"
              clearButtonMode="while-editing"
            />

            <View style={styles.chipWrap}>
              {INGREDIENT_CATEGORIES.map((category) => {
                const selected = category === selectedCategory;
                return (
                  <AdaptivePressable
                    key={category}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`Filter by ${category}`}
                    onPress={() => {
                      triggerHaptic('light');
                      setSelectedCategory(category);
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
                      {category}
                    </VaText>
                  </AdaptivePressable>
                );
              })}
            </View>

            {filteredIngredients.length === 0 ? (
              <AdaptiveCard tone="paper" style={styles.cardStack}>
                <VaText role="bodyStrong" tone="primary">
                  No matching pantry items
                </VaText>
                <VaText role="small" tone="muted">
                  Clear your search or choose another ingredient category.
                </VaText>
              </AdaptiveCard>
            ) : (
              filteredIngredients.map((item) => (
                <AdaptiveCard key={item.id} tone="paper" style={styles.cardStack}>
                  <View style={styles.cardHead}>
                    <View style={styles.detailBlock}>
                      <VaText role="title" tone="primary">
                        {item.name}
                      </VaText>
                      <VaText role="small" tone="muted">
                        {item.localNames}
                      </VaText>
                    </View>
                    <AdaptiveBadge label={item.category} tone="neutral" />
                  </View>

                  <VaText role="body" tone="primary">
                    {item.description}
                  </VaText>

                  <AdaptiveCard tone="tinted" padding="md" style={styles.subCardStack}>
                    <VaText role="label" tone="primary">
                      Substitutions
                    </VaText>
                    <VaText role="small" tone="primary">
                      {`Preferred: ${item.substitutions.preferred}`}
                    </VaText>
                    <VaText role="small" tone="muted">
                      {`Acceptable: ${item.substitutions.acceptable}`}
                    </VaText>
                    <VaText role="small" tone="muted">
                      {`Emergency: ${item.substitutions.emergency}`}
                    </VaText>
                  </AdaptiveCard>

                  <View style={styles.detailBlock}>
                    <VaText role="label" tone="primary">
                      Storage and kitchen note
                    </VaText>
                    <VaText role="small" tone="muted">
                      {item.storage}
                    </VaText>
                    <VaText role="small" tone="muted">
                      {item.workingNote}
                    </VaText>
                  </View>

                  {item.usedInIds.length > 0 && (
                    <View style={styles.chipWrap}>
                      {item.usedInIds.slice(0, 4).map((recipeId) => {
                        const summary = RECIPE_SUMMARY_BY_ID[recipeId];
                        if (!summary) return null;
                        return (
                          <AdaptiveButton
                            key={recipeId}
                            label={summary.title}
                            variant="secondary"
                            size="sm"
                            onPress={() => router.push(`/recipe/${recipeId}`)}
                          />
                        );
                      })}
                    </View>
                  )}
                </AdaptiveCard>
              ))
            )}
          </View>
        )}

        {activeTab === 'techniques' && (
          <View style={styles.sectionStack}>
            {TECHNIQUE_GUIDES.map((guide) => (
              <AdaptiveCard key={guide.id} tone="paper" style={styles.cardStack}>
                <View style={styles.cardHead}>
                  <VaText role="title" tone="primary">
                    {guide.title}
                  </VaText>
                  <AdaptiveBadge label={guide.category} tone="neutral" />
                </View>

                <VaText role="body" tone="primary">
                  {guide.summary}
                </VaText>

                <View style={styles.detailBlock}>
                  <VaText role="label" tone="primary">
                    Key steps
                  </VaText>
                  {guide.steps.map((step, index) => (
                    <VaText key={step} role="small" tone="primary">
                      {`${index + 1}. ${step}`}
                    </VaText>
                  ))}
                </View>

                <AdaptiveCard tone="tinted" padding="md" style={styles.subCardStack}>
                  <VaText role="label" tone="fresh">
                    Sensory cue
                  </VaText>
                  <VaText role="small" tone="primary">
                    {guide.sensoryCue}
                  </VaText>
                  <VaDunuDivider />
                  <VaText role="label" tone="accent">
                    Common mistake
                  </VaText>
                  <VaText role="small" tone="muted">
                    {guide.commonMistake}
                  </VaText>
                </AdaptiveCard>

                {guide.relatedRecipeIds.length > 0 && (
                  <View style={styles.chipWrap}>
                    {guide.relatedRecipeIds.slice(0, 4).map((recipeId) => {
                      const summary = RECIPE_SUMMARY_BY_ID[recipeId];
                      if (!summary) return null;
                      return (
                        <AdaptiveButton
                          key={recipeId}
                          label={summary.title}
                          variant="secondary"
                          size="sm"
                          onPress={() => router.push(`/recipe/${recipeId}`)}
                        />
                      );
                    })}
                  </View>
                )}
              </AdaptiveCard>
            ))}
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
  cardHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: f.space.sm,
  },
  detailBlock: {
    flex: 1,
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
});
