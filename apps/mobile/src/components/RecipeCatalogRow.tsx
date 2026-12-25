import React, { useCallback } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatMinutesReadable, type Recipe } from '@va-dunu/core';
import { resolveDishImage } from '@/src/assets/dishImages';
import { VaText } from '@/src/components/NativePrimitives';
import { BRAND_FONTS, IS_ANDROID, designFoundations, useVaDunuTheme } from '@/src/theme/tokens';

export interface RecipeCatalogRowProps {
  recipe: Recipe;
  isFirst: boolean;
  isLast: boolean;
  onSelectRecipe: (recipeId: string) => void;
}

export const RecipeCatalogRow = React.memo(function RecipeCatalogRow({
  recipe,
  isFirst,
  isLast,
  onSelectRecipe,
}: RecipeCatalogRowProps) {
  const t = useVaDunuTheme();

  const handlePress = useCallback(() => {
    onSelectRecipe(recipe.id);
  }, [onSelectRecipe, recipe.id]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${recipe.title}`}
      android_ripple={IS_ANDROID ? { color: t.ripple } : undefined}
      onPress={handlePress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: pressed ? t.surfaceTinted : t.bgPaper,
          borderLeftColor: t.borderSubtle,
          borderRightColor: t.borderSubtle,
        },
        isFirst && {
          borderTopWidth: 1,
          borderTopColor: t.borderSubtle,
          borderTopLeftRadius: t.cardRadius,
          borderTopRightRadius: t.cardRadius,
        },
        isLast
          ? {
              borderBottomWidth: 1,
              borderBottomColor: t.borderSubtle,
              borderBottomLeftRadius: t.cardRadius,
              borderBottomRightRadius: t.cardRadius,
            }
          : {
              borderBottomWidth: Math.max(t.separatorWidth, 1),
              borderBottomColor: t.borderHairline,
            },
      ]}
    >
      <Image
        source={resolveDishImage(recipe.featuredImage)}
        style={styles.thumbnail}
        resizeMode="cover"
      />
      <View style={styles.content}>
        <VaText role="bodyStrong" tone="primary" style={styles.title}>
          {recipe.title}
        </VaText>
        <VaText role="caption" tone="muted" numberOfLines={1}>
          {recipe.descriptor}
        </VaText>
        <VaText
          role="caption"
          tone={recipe.kitMode ? 'fresh' : 'muted'}
          tabular
          style={styles.meta}
        >
          {recipe.part} ·{' '}
          {recipe.kitMode
            ? `Est. ${recipe.kitMode.expressMinutes} min kit / ${formatMinutesReadable(recipe.totalMinutes)} scratch`
            : formatMinutesReadable(recipe.totalMinutes)}
        </VaText>
      </View>
      <Ionicons name="chevron-forward" size={18} color={t.textMuted} />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: designFoundations.space.md,
    padding: designFoundations.space.md,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    overflow: 'hidden',
  },
  thumbnail: {
    width: 64,
    height: 64,
    borderRadius: IS_ANDROID ? 12 : 9,
  },
  content: {
    flex: 1,
    gap: designFoundations.space.xs,
  },
  title: {
    fontFamily: BRAND_FONTS.displaySemiBold,
  },
  meta: {
    fontFamily: BRAND_FONTS.bodyMedium,
  },
});
