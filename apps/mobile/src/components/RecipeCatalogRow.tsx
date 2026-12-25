import React, { useCallback } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatMinutesReadable, type Recipe } from '@va-dunu/core';
import { resolveDishImage } from '@/src/assets/dishImages';
import { AdaptivePressable, VaText } from '@/src/components/NativePrimitives';
import {
  BRAND_FONTS,
  IS_ANDROID,
  designFoundations as f,
  useVaDunuTheme,
} from '@/src/theme/tokens';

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
    <AdaptivePressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${recipe.title}`}
      pressedFeedback="none"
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
    </AdaptivePressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: f.space.md,
    padding: f.space.md,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    overflow: 'hidden',
  },
  thumbnail: {
    width: 64,
    height: 64,
    borderRadius: IS_ANDROID ? f.radius.lg : f.radius.md,
  },
  content: {
    flex: 1,
    gap: f.space.xs,
  },
  title: {
    fontFamily: BRAND_FONTS.displaySemiBold,
  },
  meta: {
    fontFamily: BRAND_FONTS.bodyMedium,
  },
});
