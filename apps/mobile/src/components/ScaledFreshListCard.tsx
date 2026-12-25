import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type {
  GroceryListLine,
  KitBoxSizeId,
  KitBoxTier,
  KitFreshAddition,
} from '@va-dunu/core';
import { AdaptiveButton, AdaptiveCard, VaText } from '@/src/components/NativePrimitives';
import { BRAND_FONTS, designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

export interface ScaledFreshListCardProps {
  freshEstimateLabel: string;
  tier: KitBoxTier;
  sizeId: KitBoxSizeId;
  freshAdditions: readonly KitFreshAddition[];
  freshLines: readonly GroceryListLine[];
  onAddFreshItems: () => void;
  onOrderFreshGroceries: () => void;
}

export function ScaledFreshListCard({
  freshEstimateLabel,
  tier,
  sizeId,
  freshAdditions,
  freshLines,
  onAddFreshItems,
  onOrderFreshGroceries,
}: ScaledFreshListCardProps) {
  const t = useVaDunuTheme();
  const isScaled = sizeId !== 'table';
  const tierChipLabel = `${tier.componentMultiplier}× ${tier.label.replace(/\s+Box$/, '')}`;

  return (
    <AdaptiveCard style={{ gap: f.space.md }}>
      <View style={{ gap: f.space.xs }}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: f.space.sm,
            flexWrap: 'wrap',
          }}
        >
          <VaText
            role="title"
            tone="primary"
            tabular
            style={{ fontFamily: BRAND_FONTS.displayBold, flexShrink: 1 }}
          >
            Just add fresh (~{freshEstimateLabel})
          </VaText>
          <View
            style={{
              backgroundColor: isScaled ? t.measureChangedBg : t.bgElevated,
              paddingHorizontal: f.space.sm,
              paddingVertical: f.space.xs,
              borderRadius: f.radius.pill,
              flexShrink: 0,
            }}
          >
            <VaText
              role="caption"
              tone={isScaled ? 'measure' : 'muted'}
              tabular
              style={{ fontFamily: BRAND_FONTS.bodyBold }}
            >
              {tierChipLabel}
            </VaText>
          </View>
        </View>
        <VaText
          role="caption"
          tone="muted"
          style={{ fontFamily: BRAND_FONTS.bodyRegular, marginTop: f.space.xs }}
        >
          These items are not in the proposed box.
        </VaText>
      </View>

      <View style={{ gap: f.space.sm }}>
        {freshLines.map((line, index) => {
          const fresh = freshAdditions[index];
          if (!fresh) return null;

          return (
            <View
              key={line.sourceRowKey ?? `${fresh.name}-${sizeId}-${index}`}
              style={{
                paddingHorizontal: f.space.md,
                paddingVertical: f.space.sm,
                borderRadius: f.radius.md,
                backgroundColor: t.bgElevated,
                gap: f.space.xs,
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: f.space.sm,
                }}
              >
                <VaText role="label" tone="primary" style={{ flex: 1 }}>
                  {fresh.name}
                  {fresh.optional ? (
                    <VaText
                      role="label"
                      tone="muted"
                      style={{ fontFamily: BRAND_FONTS.bodyRegular }}
                    >
                      {' (optional)'}
                    </VaText>
                  ) : null}
                </VaText>

                {isScaled ? (
                  <View
                    style={{
                      backgroundColor: t.measureChangedBg,
                      paddingHorizontal: f.space.sm,
                      paddingVertical: f.space.xs,
                      borderRadius: f.radius.pill,
                      flexShrink: 0,
                    }}
                  >
                    <VaText role="measure" tone="measure" tabular>
                      {line.displayAmount}
                    </VaText>
                  </View>
                ) : (
                  <VaText role="measure" tone="measure" tabular style={{ flexShrink: 0 }}>
                    {line.displayAmount}
                  </VaText>
                )}
              </View>

              {fresh.plantBasedSwap ? (
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: f.space.xs }}>
                  <Ionicons
                    name="leaf-outline"
                    size={f.icon.size.sm}
                    color={t.fresh}
                    style={{ marginTop: f.space.xs }}
                  />
                  <VaText role="caption" tone="fresh" style={{ flex: 1 }}>
                    Plant swap: {fresh.plantBasedSwap}
                  </VaText>
                </View>
              ) : null}
            </View>
          );
        })}
      </View>

      <View style={{ flexDirection: 'row', gap: f.space.sm }}>
        <View style={{ flex: 1 }}>
          <AdaptiveButton
            variant="secondary"
            fullWidth
            label="Add Fresh List"
            onPress={onAddFreshItems}
          />
        </View>
        <View style={{ flex: 1 }}>
          <AdaptiveButton
            variant="forest"
            fullWidth
            label="Review grocery list"
            onPress={onOrderFreshGroceries}
          />
        </View>
      </View>
    </AdaptiveCard>
  );
}
