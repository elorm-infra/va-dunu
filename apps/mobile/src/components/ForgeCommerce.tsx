import React from 'react';
import { Animated, Image, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatHubPrice, type ForgeHardwarePiece, type GlobalHub } from '@va-dunu/core';
import { resolveDishImage } from '@/src/assets/dishImages';
import {
  VaGradientScrim,
  VaText,
} from '@/src/components/NativePrimitives';
import { sharedNativeStyles, triggerHaptic } from '@/src/components/nativePrimitiveUtils';
import {
  BRAND_FONTS,
  IS_ANDROID,
  designFoundations,
  getElevationStyle,
  useVaDunuTheme,
} from '@/src/theme/tokens';
import { usePressScale } from '@/src/theme/motionHooks';

export function PriceTag({ amountUsd, hub, size = 16, color }: {
  amountUsd: number;
  hub: GlobalHub;
  size?: number;
  color?: string;
}) {
  const t = useVaDunuTheme();
  return (
    <Text style={[
      { fontFamily: BRAND_FONTS.displayBold, fontSize: size, color: color || t.textPrimary },
      sharedNativeStyles.tabular,
    ]}>
      {formatHubPrice(amountUsd, hub)}
    </Text>
  );
}

/** Store-grid product card used in the Forge storefront and "Pairs well with" rails. */
export function ForgeProductCard({
  piece,
  width,
  onPress,
}: {
  piece: ForgeHardwarePiece;
  width: number;
  onPress: () => void;
}) {
  const t = useVaDunuTheme();
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(
    designFoundations.motion.cardPressScale
  );

  return (
    <Animated.View style={[{ width }, animatedStyle]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${piece.name}, Forge design concept`}
        android_ripple={IS_ANDROID ? { color: t.ripple } : undefined}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={() => {
          triggerHaptic('light');
          onPress();
        }}
        style={[
          {
            width,
            borderRadius: t.cardRadius,
            backgroundColor: t.bgPaper,
            borderWidth: 1,
            borderColor: t.borderSubtle,
            overflow: 'hidden',
          },
          getElevationStyle('raised', t.mode),
        ]}
      >
        <View style={{ position: 'relative' }}>
          <Image
            source={resolveDishImage(piece.image)}
            style={{ width: '100%', height: width * 0.9 }}
            resizeMode="cover"
          />
          <VaGradientScrim fromOpacity={0} midOpacity={0.05} toOpacity={0.34} />
        </View>
        <View style={{ padding: 12, gap: 4 }}>
          <VaText
            role="caption"
            tone="clay"
            style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
            numberOfLines={1}
          >
            {piece.code}
          </VaText>
          <VaText
            role="label"
            tone="primary"
            numberOfLines={2}
            style={{ fontFamily: BRAND_FONTS.displaySemiBold, minHeight: 36 }}
          >
            {piece.name}
          </VaText>
          <VaText role="caption" tone="muted">Design concept · not for sale</VaText>
        </View>
      </Pressable>
    </Animated.View>
  );
}

/** Disclosure row (iOS) / expandable list item (Material 3). */
export function Disclosure({
  title,
  icon,
  open,
  onToggle,
  children,
}: {
  title: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const t = useVaDunuTheme();
  return (
    <View style={{ borderBottomWidth: Math.max(t.separatorWidth, 1), borderBottomColor: t.borderHairline }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        android_ripple={IS_ANDROID ? { color: t.ripple } : undefined}
        onPress={() => {
          triggerHaptic('light');
          onToggle();
        }}
        style={{
          minHeight: t.minTapHeight + 6,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingVertical: 10,
        }}
      >
        <Ionicons name={icon} size={19} color={t.textPrimary} />
        <VaText role="bodyStrong" tone="primary" style={{ flex: 1 }}>
          {title}
        </VaText>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={t.textMuted} />
      </Pressable>
      {open ? <View style={{ paddingBottom: 14, gap: 8 }}>{children}</View> : null}
    </View>
  );
}
