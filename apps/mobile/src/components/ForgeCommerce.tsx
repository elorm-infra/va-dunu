import React from 'react';
import { Animated, Image, Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatHubPrice, type ForgeHardwarePiece, type GlobalHub } from '@va-dunu/core';
import { resolveDishImage } from '@/src/assets/dishImages';
import {
  VaGradientScrim,
  VaText,
  sharedNativeStyles,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import {
  BRAND_FONTS,
  IS_ANDROID,
  designFoundations,
  getElevationStyle,
  useVaDunuTheme,
} from '@/src/theme/tokens';
import { usePressScale } from '@/src/theme/motion';

/** Five-star rating row with half-star precision tinted in Ashanti Brass (`t.gold`). */
export function StarRating({
  rating,
  count,
  size = 13,
  color,
  mutedColor,
}: {
  rating: number;
  count?: number;
  size?: number;
  color?: string;
  mutedColor?: string;
}) {
  const t = useVaDunuTheme();
  const starColor = color || t.gold;
  return (
    <View
      accessible
      accessibilityLabel={`Rated ${rating.toFixed(1)} out of 5${count ? `, ${count} reviews` : ''}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
    >
      <View style={{ flexDirection: 'row', gap: 1 }}>
        {[0, 1, 2, 3, 4].map((i) => {
          const fill = rating - i;
          const name = fill >= 0.75 ? 'star' : fill >= 0.25 ? 'star-half' : 'star-outline';
          return <Ionicons key={i} name={name} size={size} color={starColor} />;
        })}
      </View>
      <Text
        style={[
          {
            fontFamily: BRAND_FONTS.bodySemiBold,
            fontSize: Math.max(size, 13),
            color: mutedColor || t.textMuted,
          },
          sharedNativeStyles.tabular,
        ]}
      >
        {rating.toFixed(1)}
        {count !== undefined ? ` (${count.toLocaleString()})` : ''}
      </Text>
    </View>
  );
}

/** Price with optional strike-through compare-at price. */
export function PriceTag({
  amountUsd,
  compareAtUsd,
  hub,
  size = 16,
  color,
  mutedColor,
}: {
  amountUsd: number;
  compareAtUsd?: number;
  hub: GlobalHub;
  size?: number;
  color?: string;
  mutedColor?: string;
}) {
  const t = useVaDunuTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
      <Text
        style={[
          { fontFamily: BRAND_FONTS.displayBold, fontSize: size, color: color || t.textPrimary },
          sharedNativeStyles.tabular,
        ]}
      >
        {formatHubPrice(amountUsd, hub)}
      </Text>
      {compareAtUsd && compareAtUsd > amountUsd ? (
        <Text
          style={[
            {
              fontFamily: BRAND_FONTS.bodyMedium,
              fontSize: Math.max(Math.round(size * 0.78), 13),
              color: mutedColor || t.textMuted,
              textDecorationLine: 'line-through',
            },
            sharedNativeStyles.tabular,
          ]}
        >
          {formatHubPrice(compareAtUsd, hub)}
        </Text>
      ) : null}
    </View>
  );
}

export function ProductBadge({
  label,
  tone = 'accent',
}: {
  label: string;
  tone?: 'accent' | 'forest' | 'light';
}) {
  const t = useVaDunuTheme();
  const bg = tone === 'accent' ? t.accent : tone === 'forest' ? t.bgForest : t.bgPaper;
  const fg = tone === 'accent' ? t.accentInk : tone === 'forest' ? t.textOnForest : t.textPrimary;
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: IS_ANDROID ? 8 : 6,
        backgroundColor: bg,
        borderWidth: tone === 'light' ? 1 : 0,
        borderColor: t.borderSubtle,
      }}
    >
      <Text
        style={{
          fontFamily: BRAND_FONTS.bodySemiBold,
          fontSize: 12,
          letterSpacing: 0.2,
          color: fg,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

/** Horizontal trust strip: shipping, warranty, returns, secure checkout. */
export function TrustStrip({ hub, style }: { hub: GlobalHub; style?: StyleProp<ViewStyle> }) {
  const t = useVaDunuTheme();
  const items: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; sub: string }[] = [
    { icon: 'cube-outline', title: 'Free shipping', sub: `Orders over ${formatHubPrice(150, hub)}` },
    { icon: 'shield-checkmark-outline', title: 'Heirloom warranty', sub: 'Up to lifetime cover' },
    { icon: 'refresh-outline', title: '30-day returns', sub: 'Deposits fully refundable' },
    { icon: 'lock-closed-outline', title: 'Secure checkout', sub: 'Apple Pay · Google Pay · Stripe' },
  ];
  return (
    <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, style]}>
      {items.map((it) => (
        <View
          key={it.title}
          style={[
            {
              flexBasis: '47%',
              flexGrow: 1,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              padding: 12,
              borderRadius: t.cardRadius,
              backgroundColor: t.bgPaper,
              borderWidth: 1,
              borderColor: t.borderSubtle,
            },
            getElevationStyle('raised', t.mode),
          ]}
        >
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: t.accentSoft,
            }}
          >
            <Ionicons name={it.icon} size={17} color={t.accent} />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <VaText role="caption" tone="primary" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
              {it.title}
            </VaText>
            <VaText role="caption" tone="muted">
              {it.sub}
            </VaText>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Store-grid product card used in the Forge storefront and "Pairs well with" rails. */
export function ForgeProductCard({
  piece,
  hub,
  width,
  remaining,
  onPress,
  onQuickAdd,
}: {
  piece: ForgeHardwarePiece;
  hub: GlobalHub;
  width: number;
  remaining?: number;
  onPress: () => void;
  onQuickAdd?: () => void;
}) {
  const t = useVaDunuTheme();
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(
    designFoundations.motion.cardPressScale
  );

  return (
    <Animated.View style={[{ width }, animatedStyle]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${piece.name}, ${formatHubPrice(piece.fullPriceUsd, hub)}`}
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
          {onQuickAdd ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Quick add ${piece.name} deposit to bag`}
              hitSlop={8}
              onPress={() => {
                triggerHaptic('light');
                onQuickAdd();
              }}
              style={({ pressed }) => [
                {
                  position: 'absolute',
                  right: 8,
                  bottom: 8,
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: t.bgPaper,
                  borderWidth: 1,
                  borderColor: t.borderSubtle,
                  opacity: pressed ? 0.78 : 1,
                },
                getElevationStyle('raised', t.mode),
              ]}
            >
              <Ionicons name="add" size={20} color={t.textPrimary} />
            </Pressable>
          ) : null}
        </View>
        <View style={{ padding: 12, gap: 4 }}>
          <VaText
            role="caption"
            tone="clay"
            style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
            numberOfLines={1}
          >
            {piece.code}
            {piece.badge && piece.badge !== 'Bestseller' ? ` · ${piece.badge}` : ''}
          </VaText>
          <VaText
            role="label"
            tone="primary"
            numberOfLines={2}
            style={{ fontFamily: BRAND_FONTS.displaySemiBold, minHeight: 36 }}
          >
            {piece.name}
          </VaText>
          <PriceTag amountUsd={piece.fullPriceUsd} compareAtUsd={piece.compareAtUsd} hub={hub} size={15} />
          <VaText role="caption" tone="muted">
            {formatHubPrice(piece.depositUsd, hub)} deposit
            {remaining !== undefined ? ' · ' : ''}
            {remaining !== undefined ? (
              <Text
                style={{
                  color: remaining < 120 ? t.accent : t.fresh,
                  fontFamily: BRAND_FONTS.bodySemiBold,
                }}
              >
                {remaining} left
              </Text>
            ) : null}
          </VaText>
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
