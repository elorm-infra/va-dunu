import React from 'react';
import { Image, Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatHubPrice, type ForgeHardwarePiece, type GlobalHub } from '@va-dunu/core';
import { resolveDishImage } from '@/src/assets/dishImages';
import { sharedNativeStyles, triggerHaptic } from '@/src/components/NativePrimitives';
import { BRAND_FONTS, IS_ANDROID, IS_IOS, useVaDunuTheme } from '@/src/theme/tokens';

/** Five-star rating row with half-star precision (SF Symbols-style on iOS, Material icons on Android). */
export function StarRating({
  rating,
  count,
  size = 12,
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
  const starColor = color || '#E8A33D';
  return (
    <View
      accessible
      accessibilityLabel={`Rated ${rating.toFixed(1)} out of 5${count ? `, ${count} reviews` : ''}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
    >
      <View style={{ flexDirection: 'row', gap: 1 }}>
        {[0, 1, 2, 3, 4].map((i) => {
          const fill = rating - i;
          const name = fill >= 0.75 ? 'star' : fill >= 0.25 ? 'star-half' : 'star-outline';
          return <Ionicons key={i} name={name} size={size} color={starColor} />;
        })}
      </View>
      <Text style={[{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: size, color: mutedColor || t.textMuted }, sharedNativeStyles.tabular]}>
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
      <Text style={[{ fontFamily: BRAND_FONTS.displayBold, fontSize: size, color: color || t.textPrimary }, sharedNativeStyles.tabular]}>
        {formatHubPrice(amountUsd, hub)}
      </Text>
      {compareAtUsd && compareAtUsd > amountUsd ? (
        <Text
          style={[
            {
              fontFamily: BRAND_FONTS.bodyMedium,
              fontSize: size * 0.78,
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

export function ProductBadge({ label, tone = 'accent' }: { label: string; tone?: 'accent' | 'forest' | 'light' }) {
  const t = useVaDunuTheme();
  const bg = tone === 'accent' ? t.accent : tone === 'forest' ? t.bgForest : 'rgba(246,246,242,0.92)';
  const fg = tone === 'light' ? '#0D241C' : '#FFFFFF';
  return (
    <View style={{ alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: IS_ANDROID ? 8 : 6, backgroundColor: bg }}>
      <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 10.5, letterSpacing: 0.4, color: fg, textTransform: 'uppercase' }}>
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
          style={{
            flexBasis: '47%',
            flexGrow: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            padding: 12,
            borderRadius: t.cardRadius,
            backgroundColor: t.bgSurface,
            borderWidth: t.separatorWidth,
            borderColor: t.borderSubtle,
          }}
        >
          <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: t.accentSoft }}>
            <Ionicons name={it.icon} size={17} color={t.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 12.5, color: t.textPrimary }}>{it.title}</Text>
            <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 11.5, color: t.textMuted }}>{it.sub}</Text>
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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${piece.name}, ${formatHubPrice(piece.fullPriceUsd, hub)}`}
      android_ripple={IS_ANDROID ? { color: t.ripple } : undefined}
      onPress={() => {
        triggerHaptic('light');
        onPress();
      }}
      style={({ pressed }) => ({
        width,
        borderRadius: t.cardRadius,
        backgroundColor: t.bgSurface,
        borderWidth: t.separatorWidth,
        borderColor: t.borderSubtle,
        overflow: 'hidden',
        opacity: IS_IOS && pressed ? 0.8 : 1,
        transform: [{ scale: IS_IOS && pressed ? 0.98 : 1 }],
      })}
    >
      <View>
        <Image source={resolveDishImage(piece.image)} style={{ width: '100%', height: width * 0.92 }} resizeMode="cover" />
        {piece.badge ? (
          <View style={{ position: 'absolute', top: 8, left: 8 }}>
            <ProductBadge label={piece.badge} tone={piece.category === 'Bundle' ? 'forest' : 'accent'} />
          </View>
        ) : null}
        {onQuickAdd ? (
          <Pressable
            accessibilityLabel={`Quick add ${piece.name} deposit to bag`}
            hitSlop={8}
            onPress={() => {
              onQuickAdd();
            }}
            style={({ pressed }) => ({
              position: 'absolute',
              right: 8,
              bottom: 8,
              width: 34,
              height: 34,
              borderRadius: 17,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(246,246,242,0.95)',
              opacity: pressed ? 0.7 : 1,
              shadowColor: '#000',
              shadowOpacity: 0.18,
              shadowRadius: 6,
              shadowOffset: { width: 0, height: 2 },
              elevation: 3,
            })}
          >
            <Ionicons name="add" size={20} color="#0D241C" />
          </Pressable>
        ) : null}
      </View>
      <View style={{ padding: 10, gap: 4 }}>
        <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 10.5, letterSpacing: 0.6, color: t.accent }}>{piece.code}</Text>
        <Text numberOfLines={2} style={{ fontFamily: BRAND_FONTS.displaySemiBold, fontSize: 14, lineHeight: 17, color: t.textPrimary, minHeight: 34 }}>
          {piece.name}
        </Text>
        <StarRating rating={piece.rating} count={piece.reviewCount} size={11} />
        <PriceTag amountUsd={piece.fullPriceUsd} compareAtUsd={piece.compareAtUsd} hub={hub} size={15} />
        <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 11, color: t.textMuted }}>
          {formatHubPrice(piece.depositUsd, hub)} deposit
          {remaining !== undefined ? ` · ` : ''}
          {remaining !== undefined ? (
            <Text style={{ color: remaining < 120 ? t.accent : t.fresh, fontFamily: BRAND_FONTS.bodySemiBold }}>{remaining} left</Text>
          ) : null}
        </Text>
      </View>
    </Pressable>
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
    <View style={{ borderBottomWidth: t.separatorWidth, borderBottomColor: t.borderStrong }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        android_ripple={IS_ANDROID ? { color: t.ripple } : undefined}
        onPress={() => {
          triggerHaptic('light');
          onToggle();
        }}
        style={{ minHeight: t.minTapHeight + 6, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}
      >
        <Ionicons name={icon} size={19} color={t.textPrimary} />
        <Text style={{ flex: 1, fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 15, color: t.textPrimary }}>{title}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={t.textMuted} />
      </Pressable>
      {open ? <View style={{ paddingBottom: 14, gap: 8 }}>{children}</View> : null}
    </View>
  );
}
