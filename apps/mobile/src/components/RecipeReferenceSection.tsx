import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { RECIPE_BY_ID, type Recipe } from '@va-dunu/core';
import {
  AdaptiveCard,
  AdaptiveSegmentedControl,
  VaDunuDivider,
  VaText,
} from './NativePrimitives';
import { triggerHaptic } from './nativePrimitiveHelpers';
import { BRAND_FONTS, IS_IOS, designFoundations as f, useVaDunuTheme } from '../theme/tokens';

type ReferenceTab = 'storage' | 'rescue';

export interface RecipeReferenceSectionProps {
  recipe: Recipe;
  onSelectRecipe: (recipeId: string) => void;
}

export function RecipeReferenceSection({ recipe, onSelectRecipe }: RecipeReferenceSectionProps) {
  const t = useVaDunuTheme();
  const [activeTab, setActiveTab] = useState<ReferenceTab>('storage');

  const validPairings = useMemo(
    () =>
      (recipe.pairings ?? [])
        .filter((pairId) => Object.hasOwn(RECIPE_BY_ID, pairId))
        .map((pairId) => RECIPE_BY_ID[pairId]),
    [recipe.pairings]
  );

  return (
    <AdaptiveCard tone="paper" style={{ gap: f.space.lg }}>
      <VaText role="title" tone="primary" accessibilityRole="header">
        Kitchen reference
      </VaText>

      <AdaptiveSegmentedControl
        value={activeTab}
        onChange={setActiveTab}
        options={[
          { value: 'storage', label: 'Storage & pairings' },
          { value: 'rescue', label: 'Rescue & notes' },
        ]}
      />

      {activeTab === 'storage' ? (
        <View style={{ gap: f.space.lg }}>
          <View style={{ gap: f.space.xs }}>
            <VaText role="bodyStrong" tone="primary" accessibilityRole="header">
              Holding and food safety
            </VaText>
            <VaText role="small" tone="primary">
              {recipe.holdingAndStorage}
            </VaText>
          </View>

          <View
            style={{
              backgroundColor: t.surfaceTinted,
              borderRadius: f.radius.md,
              borderWidth: 1,
              borderColor: t.borderHairline,
              paddingHorizontal: f.space.md,
              paddingVertical: 10,
            }}
          >
            <VaText role="caption" tone="muted">
              Make-ahead window: {recipe.makeAhead}
            </VaText>
          </View>

          {validPairings.length > 0 && (
            <View style={{ gap: f.space.sm }}>
              <VaText role="bodyStrong" tone="primary" accessibilityRole="header">
                Complete the table with
              </VaText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: f.space.sm }}>
                {validPairings.map((paired) => (
                  <Pressable
                    key={paired.id}
                    accessibilityRole="button"
                    accessibilityLabel={paired.title}
                    onPress={() => {
                      triggerHaptic('light');
                      onSelectRecipe(paired.id);
                    }}
                    style={({ pressed }) => ({
                      minHeight: t.minTapHeight,
                      maxWidth: '100%',
                      paddingHorizontal: f.space.lg,
                      paddingVertical: f.space.sm,
                      borderRadius: f.radius.xl,
                      backgroundColor: t.surfaceTinted,
                      borderWidth: 1,
                      borderColor: t.borderSubtle,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      opacity: IS_IOS && pressed ? 0.78 : 1,
                    })}
                  >
                    {paired.liveFire ? <Ionicons name="flame-outline" size={f.icon.size.sm} color={t.fire} /> : null}
                    <VaText role="label" tone="primary" style={{ flexShrink: 1 }}>
                      {paired.title}
                    </VaText>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
        </View>
      ) : (
        <View style={{ gap: f.space.lg }}>
          {recipe.failureModes.length > 0 && (
            <View style={{ gap: f.space.md }}>
              <VaText role="bodyStrong" tone="primary" accessibilityRole="header">
                Pot rescue
              </VaText>
              {recipe.failureModes.map((fm) => (
                <View
                  key={fm.failure}
                  style={{
                    backgroundColor: t.surfaceTinted,
                    borderRadius: f.radius.md,
                    borderWidth: 1,
                    borderColor: t.borderHairline,
                    padding: f.space.md,
                    gap: f.space.xs,
                  }}
                >
                  <VaText role="label" tone="primary" style={{ fontFamily: BRAND_FONTS.bodyBold }}>
                    {fm.failure}
                  </VaText>
                  <VaText role="caption" tone="muted">
                    Likely cause: {fm.cause}
                  </VaText>
                  <VaText role="small" tone="primary">
                    <VaText role="label" tone="accent">
                      Rescue:{' '}
                    </VaText>
                    {fm.countermeasure}
                  </VaText>
                </View>
              ))}
            </View>
          )}

          {recipe.failureModes.length > 0 ? <VaDunuDivider /> : null}

          <View style={{ gap: f.space.md }}>
            <View style={{ gap: f.space.xs }}>
              <VaText role="bodyStrong" tone="primary" accessibilityRole="header">
                Culinary consensus
              </VaText>
              <VaText role="small" tone="muted">
                {recipe.research.agreement}
              </VaText>
            </View>
            <View style={{ gap: f.space.xs }}>
              <VaText role="bodyStrong" tone="primary" accessibilityRole="header">
                Regional and household variations
              </VaText>
              <VaText role="small" tone="muted">
                {recipe.research.variations}
              </VaText>
            </View>
            <View style={{ gap: f.space.xs }}>
              <VaText role="bodyStrong" tone="primary" accessibilityRole="header">
                Va Dunu standard
              </VaText>
              <VaText role="small" tone="muted">
                {recipe.research.vaDunuChoice}
              </VaText>
            </View>
          </View>
        </View>
      )}
    </AdaptiveCard>
  );
}
