import React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { BRAND_FONTS, IS_ANDROID, IS_IOS, useVaDunuTheme, designFoundations } from '../theme/tokens';

export function triggerHaptic(type: 'light' | 'medium' | 'success' = 'light') {
  if (Platform.OS === 'web') return;
  if (type === 'success') {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } else if (type === 'medium') {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  } else {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }
}

export function VaDunuMarkNative({ size = 24, inverted = false }: { size?: number; inverted?: boolean }) {
  const stroke = inverted ? '#F6F6F2' : '#0D241C';
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <Path
        d="M5 13.5H27C26.7 20.5 22.1 25.5 16 25.5C9.9 25.5 5.3 20.5 5 13.5Z"
        stroke={stroke}
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <Line x1="10.5" y1="28" x2="21.5" y2="28" stroke={stroke} strokeWidth={2.2} strokeLinecap="round" />
      <Circle cx="16" cy="7.5" r="2.75" fill="#D43E1C" />
    </Svg>
  );
}

interface AdaptiveButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'forest' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
  accessibilityLabel?: string;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  fullWidth?: boolean;
}

/**
 * Platform-adaptive button:
 * - iOS (Apple HIG): 10pt rounded corners, crisp opacity feedback, Light haptic tick
 * - Android (Material 3): 24dp pill corners, native Material android_ripple ink splash
 */
export function AdaptiveButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  accessibilityHint,
  accessibilityLabel,
  icon,
  style,
  fullWidth = false,
}: AdaptiveButtonProps) {
  const t = useVaDunuTheme();
  const unavailable = disabled || loading;

  const bg =
    variant === 'primary'
      ? t.accent
      : variant === 'forest'
        ? t.bgForest
        : variant === 'secondary'
          ? t.bgSurface
          : 'transparent';

  const fg =
    variant === 'primary'
      ? t.accentInk
      : variant === 'forest'
        ? t.textOnForest
        : variant === 'ghost'
          ? t.accent
          : t.textPrimary;

  const borderColor = variant === 'secondary' ? t.borderStrong : 'transparent';

  return (
    <View
      style={[
        {
          borderRadius: t.buttonRadius,
          overflow: 'hidden',
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
          opacity: unavailable ? 0.55 : 1,
        },
        style,
      ]}
    >
      <Pressable
        disabled={unavailable}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: unavailable, busy: loading }}
        android_ripple={IS_ANDROID ? { color: variant === 'primary' ? 'rgba(255,255,255,0.24)' : t.ripple } : undefined}
        onPress={() => {
          triggerHaptic('light');
          onPress();
        }}
        style={({ pressed }) => [
          {
            minHeight: t.minTapHeight,
            paddingHorizontal: designFoundations.space.xl,
            paddingVertical: designFoundations.space.sm,
            backgroundColor: bg,
            borderRadius: t.buttonRadius,
            borderWidth: variant === 'secondary' ? 1 : 0,
            borderColor,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            opacity: IS_IOS && pressed ? 0.72 : 1,
          },
        ]}
      >
        {loading ? <ActivityIndicator color={fg} /> : icon}
        <Text
          style={{
            fontFamily: BRAND_FONTS.bodySemiBold,
            fontSize: designFoundations.type.button,
            flexShrink: 1,
            textAlign: 'center',
            color: fg,
          }}
        >
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

interface AdaptiveSegmentedControlProps<T extends string> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  inverted?: boolean;
}

/**
 * Platform-adaptive segmented selector:
 * - iOS (Apple HIG): UISegmentedControl inset track with elevated pill selection
 * - Android (Material 3): Outlined Segmented Button strip with tonal active container
 */
export function AdaptiveSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  inverted = false,
}: AdaptiveSegmentedControlProps<T>) {
  const t = useVaDunuTheme();

  if (IS_ANDROID) {
    return (
      <View
        style={{
          flexDirection: 'row',
          borderRadius: 20,
          borderWidth: 1,
          borderColor: inverted ? t.borderOnForest : t.borderStrong,
          overflow: 'hidden',
          minHeight: t.minTapHeight,
        }}
      >
        {options.map((opt, idx) => {
          const active = opt.value === value;
          return (
            <Pressable
              key={opt.value}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              android_ripple={{ color: t.ripple }}
              onPress={() => {
                triggerHaptic('light');
                onChange(opt.value);
              }}
              style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 10,
                paddingVertical: 9,
                borderRightWidth: idx < options.length - 1 ? 1 : 0,
                borderRightColor: inverted ? t.borderOnForest : t.borderStrong,
                backgroundColor: active
                  ? inverted
                    ? t.accent
                    : t.bgForest
                  : 'transparent',
              }}
            >
              <Text
                style={{
                  fontFamily: active ? BRAND_FONTS.bodySemiBold : BRAND_FONTS.bodyMedium,
                  fontSize: 13.5,
                  color: active
                    ? inverted ? t.accentInk : t.textOnForest
                    : inverted
                      ? t.textOnForestMuted
                      : t.textPrimary,
                }}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    );
  }

  // Apple HIG UISegmentedControl geometry
  return (
    <View
      style={{
        flexDirection: 'row',
        padding: 3,
        borderRadius: 10,
        backgroundColor: inverted ? 'rgba(246, 246, 242, 0.14)' : t.bgElevated,
      }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            onPress={() => {
              triggerHaptic('light');
              onChange(opt.value);
            }}
            style={{
              flex: 1,
              minHeight: t.minTapHeight,
              borderRadius: 8,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: 8,
              backgroundColor: active
                ? inverted
                  ? t.accent
                  : t.bgSurface
                : 'transparent',
              shadowColor: '#000',
              shadowOpacity: active ? 0.08 : 0,
              shadowRadius: 3,
              shadowOffset: { width: 0, height: 1 },
            }}
          >
            <Text
              style={{
                fontFamily: active ? BRAND_FONTS.bodySemiBold : BRAND_FONTS.bodyMedium,
                fontSize: 13.5,
                color: active
                  ? inverted
                    ? t.accentInk
                    : t.textPrimary
                  : inverted
                    ? t.textOnForestMuted
                    : t.textMuted,
              }}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function AdaptiveCard({
  children,
  forest = false,
  style,
}: {
  children: React.ReactNode;
  forest?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useVaDunuTheme();
  return (
    <View
      style={[
        {
          borderRadius: t.cardRadius,
          backgroundColor: forest ? t.bgForest : t.bgSurface,
          borderWidth: IS_ANDROID || !forest ? 1 : 0,
          borderColor: forest ? t.borderOnForest : t.borderSubtle,
          padding: designFoundations.space.lg,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}


/** Shared heading and description; use on the page or inside a card. */
export function AdaptiveSectionHeader({ title, description, forest = false }: { title: string; description?: string; forest?: boolean }) {
  const t=useVaDunuTheme();
  return <View style={{gap:designFoundations.space.xs}}>
    <Text accessibilityRole="header" style={{fontFamily:BRAND_FONTS.displayBold,fontSize:designFoundations.type.title,color:forest?t.textOnForest:t.textPrimary}}>{title}</Text>
    {description ? <Text style={{fontFamily:BRAND_FONTS.bodyRegular,fontSize:designFoundations.type.small,color:forest?t.textOnForestMuted:t.textMuted}}>{description}</Text> : null}
  </View>;
}

type AdaptiveFieldProps=Omit<TextInputProps,'style'|'accessibilityLabel'|'accessibilityHint'|'placeholderTextColor'> & {
  label: string; helper?: string; error?: string; style?: StyleProp<ViewStyle>;
};
/** Visible label, accessible hint, intrinsic touch height, and non-color-only validation. */
export function AdaptiveField({label,helper,error,style,editable=true,onFocus,onBlur,...props}:AdaptiveFieldProps){
  const t=useVaDunuTheme();
  const [focused,setFocused]=React.useState(false);
  const supporting=error??helper;
  return <View style={[{gap:designFoundations.space.xs},style]}>
    <Text style={{fontFamily:BRAND_FONTS.bodySemiBold,fontSize:designFoundations.type.small,color:t.textPrimary}}>{label}</Text>
    <TextInput {...props} editable={editable} accessibilityLabel={label} accessibilityHint={supporting}
      accessibilityState={{disabled:!editable}} placeholderTextColor={t.textMuted}
      onFocus={e=>{setFocused(true);onFocus?.(e);}} onBlur={e=>{setFocused(false);onBlur?.(e);}}
      style={{minHeight:t.minTapHeight,paddingHorizontal:designFoundations.space.md,paddingVertical:designFoundations.space.sm,
        fontFamily:BRAND_FONTS.bodyRegular,fontSize:designFoundations.type.body,color:t.textPrimary,backgroundColor:editable?t.bgSurface:t.bgElevated,
        borderWidth:focused||error?2:1,borderColor:error?t.danger:focused?t.accent:t.borderStrong,borderRadius:designFoundations.radius.md}}/>
    {supporting?<Text accessibilityLiveRegion={error?'polite':'none'} style={{fontFamily:BRAND_FONTS.bodyRegular,fontSize:designFoundations.type.small,color:error?t.danger:t.textMuted}}>{error?'Error: ':''}{supporting}</Text>:null}
  </View>;
}
export function AdaptiveStatus({title,detail,tone='neutral'}:{title:string;detail?:string;tone?:'neutral'|'success'|'warning'|'error'}){
  const t=useVaDunuTheme();
  const color=tone==='success'?t.fresh:tone==='warning'?t.fire:tone==='error'?t.danger:t.textPrimary;
  return <View accessibilityLiveRegion="polite" style={{gap:designFoundations.space.xs,borderRadius:designFoundations.radius.md,borderWidth:1,borderColor:t.borderStrong,backgroundColor:t.bgSurface,padding:designFoundations.space.md}}>
    <Text style={{fontFamily:BRAND_FONTS.bodySemiBold,fontSize:designFoundations.type.small,color}}>{title}</Text>
    {detail?<Text style={{fontFamily:BRAND_FONTS.bodyRegular,fontSize:designFoundations.type.small,color:t.textMuted}}>{detail}</Text>:null}
  </View>;
}

export const sharedNativeStyles = StyleSheet.create({
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
