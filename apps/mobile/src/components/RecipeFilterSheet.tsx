import React, { useState } from 'react';
import { Switch, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  DOMAIN_COPY,
  RECIPE_BOOK_PARTS,
  RECIPE_FAMILIES,
  RECIPE_HEAT_OPTIONS,
  RECIPE_REGION_OPTIONS,
  formatRecipeFamilyShortLabel,
  getRecipeRegionLabel,
  type BookPart,
  type GhanaRegionId,
  type HeatLevel,
  type RecipeFamily,
} from '@va-dunu/core';
import { AdaptiveButton, AdaptiveSegmentedControl, AdaptiveSheet, VaDunuDivider, VaText, AdaptivePressable } from '@/src/components/NativePrimitives';
import { triggerHaptic } from '@/src/components/nativePrimitiveHelpers';
import {
  BRAND_FONTS,
  designFoundations as f,
  useVaDunuTheme,
} from '@/src/theme/tokens';

export interface RecipeFilterSheetProps {
  visible: boolean;
  onClose: () => void;
  part: 'All' | BookPart;
  onPartChange: (next: 'All' | BookPart) => void;
  family: 'All' | RecipeFamily;
  onFamilyChange: (next: 'All' | RecipeFamily) => void;
  region: 'all' | GhanaRegionId;
  onRegionChange: (next: 'all' | GhanaRegionId) => void;
  heat: 'all' | HeatLevel;
  onHeatChange: (next: 'all' | HeatLevel) => void;
  kitOnly: boolean;
  onKitOnlyChange: (next: boolean) => void;
  onResetAll: () => void;
  activeFilterCount: number;
  resultCount: number;
  kitRecipeCount: number;
}

export function RecipeFilterSheet({
  visible,
  onClose,
  part,
  onPartChange,
  family,
  onFamilyChange,
  region,
  onRegionChange,
  heat,
  onHeatChange,
  kitOnly,
  onKitOnlyChange,
  onResetAll,
  activeFilterCount,
  resultCount,
  kitRecipeCount,
}: RecipeFilterSheetProps) {
  const t = useVaDunuTheme();
  const [regionsExpanded, setRegionsExpanded] = useState(false);

  const familyOptions = RECIPE_FAMILIES.map((item) => ({
    value: item,
    label: formatRecipeFamilyShortLabel(item),
  }));

  return (
    <AdaptiveSheet
      visible={visible}
      onClose={onClose}
      title="Filter recipes"
      subtitle={
        activeFilterCount > 0
          ? `${activeFilterCount} ${activeFilterCount === 1 ? 'filter' : 'filters'} active`
          : 'Narrow by category, region, heat, or meal kit'
      }
    >
      <View style={{ gap: f.space.lg }}>
        {/* Top reset row */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <VaText role="small" tone="muted">
            {resultCount === 1 ? '1 matching dish' : `${resultCount} matching dishes`}
          </VaText>
          <AdaptiveButton
            variant="ghost"
            size="sm"
            label="Reset all"
            disabled={activeFilterCount === 0}
            onPress={onResetAll}
          />
        </View>

        {/* Category */}
        <View style={{ gap: f.space.sm }}>
          <VaText role="bodyStrong" tone="primary">
            Category
          </VaText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: f.space.sm }}>
            {RECIPE_BOOK_PARTS.map((item) => {
              const active = part === item;
              return (
                <AdaptivePressable
                  key={item}
                  accessibilityRole="button"
                  accessibilityLabel={item}
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    triggerHaptic('light');
                    onPartChange(item);
                  }}
                  style={{
                    minHeight: t.minTapHeight,
                    justifyContent: 'center',
                    paddingHorizontal: f.space.md,
                    paddingVertical: f.space.sm,
                    borderRadius: f.radius.pill,
                    backgroundColor: active ? t.bgForest : t.surfaceTinted,
                    borderWidth: 1,
                    borderColor: active ? t.bgForest : t.borderSubtle,
                  }}
                >
                  <VaText
                    role="caption"
                    tone={active ? 'onForest' : 'primary'}
                    style={{
                      fontFamily: active ? BRAND_FONTS.bodySemiBold : BRAND_FONTS.bodyMedium,
                    }}
                  >
                    {item}
                  </VaText>
                </AdaptivePressable>
              );
            })}
          </View>
        </View>

        {/* Culinary classification */}
        <View style={{ gap: f.space.sm }}>
          <VaText role="bodyStrong" tone="primary">
            Culinary classification
          </VaText>
          <AdaptiveSegmentedControl
            value={family}
            onChange={onFamilyChange}
            options={familyOptions}
          />
        </View>

        {/* Region */}
        <View style={{ gap: f.space.sm }}>
          <AdaptivePressable
            accessibilityRole="button"
            accessibilityLabel={`Region: ${getRecipeRegionLabel(region)}`}
            accessibilityState={{ expanded: regionsExpanded }}
            onPress={() => {
              triggerHaptic('light');
              setRegionsExpanded((prev) => !prev);
            }}
            style={{
              minHeight: Math.max(t.minTapHeight + 4, 48),
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingVertical: f.space.sm,
              borderTopWidth: Math.max(t.separatorWidth, 1),
              borderBottomWidth: Math.max(t.separatorWidth, 1),
              borderColor: t.borderHairline,
            }}
          >
            <VaText role="bodyStrong" tone="primary">
              Region
            </VaText>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: f.space.xs }}>
              <VaText role="small" tone={region === 'all' ? 'muted' : 'fresh'}>
                {getRecipeRegionLabel(region)}
              </VaText>
              <Ionicons
                name={regionsExpanded ? 'chevron-down' : 'chevron-forward'}
                size={f.icon.size.lg}
                color={t.textMuted}
              />
            </View>
          </AdaptivePressable>

          {regionsExpanded && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: f.space.sm }}>
              {RECIPE_REGION_OPTIONS.map((opt) => {
                const active = region === opt.value;
                return (
                  <AdaptivePressable
                    key={opt.value}
                    accessibilityRole="button"
                    accessibilityLabel={opt.label}
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      triggerHaptic('light');
                      onRegionChange(opt.value);
                    }}
                    style={{
                      minHeight: t.minTapHeight,
                      justifyContent: 'center',
                      paddingHorizontal: f.space.md,
                      paddingVertical: f.space.sm,
                      borderRadius: f.radius.pill,
                      backgroundColor: active ? t.bgForest : t.surfaceTinted,
                      borderWidth: 1,
                      borderColor: active ? t.bgForest : t.borderSubtle,
                    }}
                  >
                    <VaText
                      role="caption"
                      tone={active ? 'onForest' : 'primary'}
                      style={{
                        fontFamily: active ? BRAND_FONTS.bodySemiBold : BRAND_FONTS.bodyMedium,
                      }}
                    >
                      {opt.label}
                    </VaText>
                  </AdaptivePressable>
                );
              })}
            </View>
          )}
        </View>

        {/* Heat level */}
        <View style={{ gap: f.space.sm }}>
          <VaText role="bodyStrong" tone="primary">
            Heat level
          </VaText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: f.space.sm }}>
            {RECIPE_HEAT_OPTIONS.map((opt) => {
              const active = heat === opt.value;
              return (
                <AdaptivePressable
                  key={opt.value}
                  accessibilityRole="button"
                  accessibilityLabel={opt.label}
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    triggerHaptic('light');
                    onHeatChange(opt.value);
                  }}
                  style={{
                    minHeight: t.minTapHeight,
                    justifyContent: 'center',
                    paddingHorizontal: f.space.md,
                    paddingVertical: f.space.sm,
                    borderRadius: f.radius.pill,
                    backgroundColor: active ? t.bgForest : t.surfaceTinted,
                    borderWidth: 1,
                    borderColor: active ? t.bgForest : t.borderSubtle,
                  }}
                >
                  <VaText
                    role="caption"
                    tone={active ? 'onForest' : 'primary'}
                    style={{
                      fontFamily: active ? BRAND_FONTS.bodySemiBold : BRAND_FONTS.bodyMedium,
                    }}
                  >
                    {opt.label}
                  </VaText>
                </AdaptivePressable>
              );
            })}
          </View>
        </View>

        {/* Box kit express only */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            minHeight: Math.max(t.minTapHeight + 8, 52),
            gap: f.space.md,
          }}
        >
          <View style={{ flex: 1, gap: f.space.xs }}>
            <VaText role="bodyStrong" tone="primary">
              {DOMAIN_COPY.mealKitExpressOnly}
            </VaText>
            <VaText role="small" tone="muted">
              {kitRecipeCount} dishes with express kit timers
            </VaText>
          </View>
          <Switch
            value={kitOnly}
            onValueChange={(next) => {
              triggerHaptic('light');
              onKitOnlyChange(next);
            }}
            accessibilityLabel={DOMAIN_COPY.mealKitExpressOnly}
            trackColor={{ false: t.borderSubtle, true: t.bgForest }}
            thumbColor={t.bgPaper}
          />
        </View>

        <VaDunuDivider />

        {/* Confirm action */}
        <AdaptiveButton
          fullWidth
          variant="primary"
          label={resultCount === 1 ? 'Show 1 dish' : `Show ${resultCount} dishes`}
          onPress={onClose}
        />
      </View>
    </AdaptiveSheet>
  );
}
