import React, { useEffect, useId, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type AccessibilityRole,
  type AccessibilityState,
  type Insets,
  type LayoutChangeEvent,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import {
  BRAND_FONTS,
  IS_ANDROID,
  IS_IOS,
  designFoundations,
  getElevationStyle,
  useVaDunuTheme,
  type ElevationLevel,
  type TypographyRole,
} from '../theme/tokens';
import { usePressScale, useReducedMotion } from '../theme/motion';
import { VaRollingCounter } from '../theme/VaRollingCounter';
import { sharedNativeStyles, triggerHaptic } from './nativePrimitiveHelpers';

export type IoniconsName = React.ComponentProps<typeof Ionicons>['name'];

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export type VaTextTone =
  | 'primary'
  | 'muted'
  | 'onForest'
  | 'onForestMuted'
  | 'accent'
  | 'accentInk'
  | 'accentOnForest'
  | 'measure'
  | 'measureOnForest'
  | 'fresh'
  | 'freshOnForest'
  | 'fire'
  | 'fireOnForest'
  | 'danger'
  | 'dangerOnForest'
  | 'clay'
  | 'gold'
  | 'goldOnForest';

export interface VaTextProps extends Omit<TextProps, 'role'> {
  role?: TypographyRole;
  tone?: VaTextTone;
  tabular?: boolean;
  align?: 'left' | 'center' | 'right';
  style?: StyleProp<TextStyle>;
}

/**
 * Canonical editorial typography primitive for Va Dunu ("Accra Atelier").
 * Enforces the 2-family type ramp (Bricolage Grotesque + Plus Jakarta Sans),
 * tabular numeral alignment, accessible scaling ceilings, and semantic tones.
 */
export function VaText({
  role = 'body',
  tone = 'primary',
  tabular,
  align,
  maxFontSizeMultiplier = 1.45,
  style,
  children,
  ...rest
}: VaTextProps) {
  const t = useVaDunuTheme();
  const spec = designFoundations.typography[role];

  const colorMap: Record<VaTextTone, string> = {
    primary: t.textPrimary,
    muted: t.textMuted,
    onForest: t.textOnForest,
    onForestMuted: t.textOnForestMuted,
    accent: t.accent,
    accentInk: t.accentInk,
    accentOnForest: t.accentOnForest,
    measure: t.measureInk,
    measureOnForest: t.measureInkOnForest,
    fresh: t.fresh,
    freshOnForest: t.freshOnForest,
    fire: t.fire,
    fireOnForest: t.fireOnForest,
    danger: t.danger,
    dangerOnForest: t.dangerOnForest,
    clay: t.clay,
    gold: t.gold,
    goldOnForest: t.goldOnForest,
  };

  const useTabular = tabular ?? spec.tabular;

  return (
    <Text
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      style={[
        {
          fontFamily: BRAND_FONTS[spec.font],
          fontSize: spec.size,
          lineHeight: spec.lineHeight,
          letterSpacing: spec.letterSpacing,
          color: colorMap[tone],
          textAlign: align,
        },
        useTabular ? sharedNativeStyles.tabular : null,
        style,
      ]}
      {...rest}
    >
      {children}
    </Text>
  );
}

/**
 * Theme-aware Va Dunu asanka vessel & Scotch Bonnet ember emblem.
 * Automatically adapts to Light Mode, Dark Mode, and inverted Volta Forest bands.
 */
export function VaDunuMarkNative({ size = 24, inverted = false }: { size?: number; inverted?: boolean }) {
  const t = useVaDunuTheme();
  const stroke = inverted ? t.textOnForest : t.textPrimary;
  const ember = inverted ? t.accentOnForest : t.accent;
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none" accessible={false}>
      <Path
        d="M5 13.5H27C26.7 20.5 22.1 25.5 16 25.5C9.9 25.5 5.3 20.5 5 13.5Z"
        stroke={stroke}
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      <Line x1="10.5" y1="28" x2="21.5" y2="28" stroke={stroke} strokeWidth={2.2} strokeLinecap="round" />
      <Circle cx="16" cy="7.5" r="2.75" fill={ember} />
    </Svg>
  );
}

/**
 * Subtle Kpando clay asanka concentric groove motif for Volta Forest editorial bands
 * and Foundry provenance cards. Pure SVG, zero clipart, completely non-interactive.
 */
export function AsankaGroovePattern({
  opacity = 0.08,
  align = 'right',
  color,
}: {
  opacity?: number;
  align?: 'right' | 'left' | 'center';
  color?: string;
}) {
  const t = useVaDunuTheme();
  const stroke = color ?? t.textOnForest;
  const cx = align === 'left' ? 40 : align === 'center' ? 180 : 310;
  const cy = align === 'center' ? 120 : 32;

  return (
    <View style={[StyleSheet.absoluteFill, styles.nonInteractiveOverlay]} accessible={false}>
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 360 220"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        {[64, 102, 140, 178, 216].map((r, idx) => (
          <Circle
            key={r}
            cx={cx}
            cy={cy}
            r={r}
            stroke={stroke}
            strokeOpacity={Math.max(0.02, opacity - idx * 0.008)}
            strokeWidth={idx % 2 === 0 ? 1.15 : 0.85}
            strokeDasharray={idx === 2 ? '8 6' : undefined}
          />
        ))}
      </Svg>
    </View>
  );
}

/**
 * Smooth multi-stop Volta Forest gradient clearing for full-bleed photography.
 * Built on react-native-svg with zero extra dependencies so dish photos breathe cleanly.
 */
export function VaGradientScrim({
  fromOpacity = 0,
  midOpacity = 0.44,
  toOpacity = 0.9,
  direction = 'bottom',
  style,
}: {
  fromOpacity?: number;
  midOpacity?: number;
  toOpacity?: number;
  direction?: 'bottom' | 'top';
  style?: StyleProp<ViewStyle>;
}) {
  const t = useVaDunuTheme();
  const rawId = useId();
  const gradId = `va_scrim_${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const isBottom = direction === 'bottom';

  return (
    <View style={[StyleSheet.absoluteFill, styles.nonInteractiveOverlay, style]} accessible={false}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs>
          <LinearGradient
            id={gradId}
            x1="0"
            y1={isBottom ? '0' : '1'}
            x2="0"
            y2={isBottom ? '1' : '0'}
          >
            <Stop offset="0" stopColor={t.bgForest} stopOpacity={fromOpacity} />
            <Stop offset="0.48" stopColor={t.bgForest} stopOpacity={midOpacity} />
            <Stop offset="1" stopColor={t.bgForest} stopOpacity={toOpacity} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={`url(#${gradId})`} />
      </Svg>
    </View>
  );
}

/**
 * Architectural hairline divider with optional centered Scotch Bonnet ember ornament.
 * Organizes editorial sections through rhythm instead of nested card cages.
 */
export function VaDunuDivider({
  ornament = false,
  forest = false,
  spacing = 0,
  style,
}: {
  ornament?: boolean;
  forest?: boolean;
  spacing?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useVaDunuTheme();
  const lineColor = forest ? t.borderOnForest : t.borderHairline;
  const lineHeight = Math.max(t.separatorWidth, 1);

  if (!ornament) {
    return (
      <View
        accessible={false}
        style={[
          { height: lineHeight, backgroundColor: lineColor, marginVertical: spacing },
          style,
        ]}
      />
    );
  }

  return (
    <View
      accessible={false}
      style={[
        styles.ornamentDividerRow,
        { marginVertical: spacing },
        style,
      ]}
    >
      <View style={{ flex: 1, height: lineHeight, backgroundColor: lineColor }} />
      <View
        style={{
          width: 5,
          height: 5,
          borderRadius: 2.5,
          backgroundColor: forest ? t.accentOnForest : t.accent,
        }}
      />
      <View style={{ flex: 1, height: lineHeight, backgroundColor: lineColor }} />
    </View>
  );
}

export interface AdaptivePressableProps
  extends Omit<
    PressableProps,
    | 'accessibilityRole'
    | 'accessibilityLabel'
    | 'accessibilityState'
    | 'disabled'
  > {
  accessibilityRole: AccessibilityRole;
  accessibilityLabel: string;
  accessibilityState?: AccessibilityState;
  selected?: boolean;
  expanded?: boolean;
  checked?: boolean | 'mixed';
  disabled?: boolean;
  busy?: boolean;
  /**
   * Optional compact visual height below `t.minTapHeight`.
   * Automatically computes symmetric vertical `hitSlop` so the effective touch
   * target still meets 44pt on iOS/web and 48dp on Android.
   */
  compactHeight?: number;
  /**
   * Optional compact visual width below `t.minTapHeight`.
   * Automatically computes symmetric horizontal `hitSlop` to meet `t.minTapHeight`.
   */
  compactWidth?: number;
  haptic?: 'light' | 'medium' | 'success' | false;
  /**
   * Standard pressed-feedback opacity preset so callers do not hand-roll
   * ad-hoc pressed opacities. Use `'none'` for modal backdrop dismiss targets
   * or controls that provide their own pressed highlight.
   */
  pressedFeedback?: 'standard' | 'subtle' | 'none';
}

const PRESSED_FEEDBACK_OPACITY: Record<'standard' | 'subtle', number> = {
  standard: 0.8,
  subtle: 0.9,
};

function resolveHitSlop(
  callerSlop: PressableProps['hitSlop'],
  verticalPad: number,
  horizontalPad: number
): PressableProps['hitSlop'] {
  if (verticalPad <= 0 && horizontalPad <= 0) return callerSlop;
  const base: Insets =
    typeof callerSlop === 'number'
      ? { top: callerSlop, bottom: callerSlop, left: callerSlop, right: callerSlop }
      : callerSlop ?? {};
  return {
    top: Math.max(base.top ?? 0, verticalPad),
    bottom: Math.max(base.bottom ?? 0, verticalPad),
    left: Math.max(base.left ?? 0, horizontalPad),
    right: Math.max(base.right ?? 0, horizontalPad),
  };
}

/**
 * Enforced interactive touch primitive for Va Dunu ("Accra Atelier").
 * Guarantees >= 44pt (iOS/web) / 48dp (Android) touch bounds via layout height
 * or symmetric `hitSlop`, requires `accessibilityRole` and `accessibilityLabel`,
 * and maps typed boolean states to native `accessibilityState`.
 */
export function AdaptivePressable({
  accessibilityRole,
  accessibilityLabel,
  accessibilityState: callerAccessibilityState,
  selected,
  expanded,
  checked,
  disabled,
  busy,
  compactHeight,
  compactWidth,
  haptic = false,
  pressedFeedback = 'standard',
  hitSlop,
  onPress,
  style,
  ...rest
}: AdaptivePressableProps) {
  const t = useVaDunuTheme();
  const pressedOpacity =
    pressedFeedback === 'none' ? undefined : PRESSED_FEEDBACK_OPACITY[pressedFeedback];
  const verticalPad =
    compactHeight !== undefined && compactHeight < t.minTapHeight
      ? Math.ceil((t.minTapHeight - compactHeight) / 2)
      : 0;
  const horizontalPad =
    compactWidth !== undefined && compactWidth < t.minTapHeight
      ? Math.ceil((t.minTapHeight - compactWidth) / 2)
      : 0;

  const resolvedSelected = selected ?? callerAccessibilityState?.selected;
  const resolvedExpanded = expanded ?? callerAccessibilityState?.expanded;
  const resolvedChecked = checked ?? callerAccessibilityState?.checked;
  const resolvedDisabled = disabled ?? callerAccessibilityState?.disabled;
  const resolvedBusy = busy ?? callerAccessibilityState?.busy;

  const accessibilityState: AccessibilityState = {};
  if (resolvedSelected !== undefined) accessibilityState.selected = resolvedSelected;
  if (resolvedExpanded !== undefined) accessibilityState.expanded = resolvedExpanded;
  if (resolvedChecked !== undefined) accessibilityState.checked = resolvedChecked;
  if (resolvedDisabled !== undefined) accessibilityState.disabled = resolvedDisabled;
  if (resolvedBusy !== undefined) accessibilityState.busy = resolvedBusy;

  const hasState = Object.keys(accessibilityState).length > 0;
  const webStateProps: Record<string, unknown> = {};
  if (Platform.OS === 'web') {
    if (resolvedChecked !== undefined) webStateProps.accessibilityChecked = resolvedChecked;
    if (resolvedExpanded !== undefined) webStateProps.accessibilityExpanded = resolvedExpanded;
    if (resolvedSelected !== undefined) {
      if (accessibilityRole === 'button') {
        webStateProps.accessibilityPressed = resolvedSelected;
      } else {
        webStateProps.accessibilitySelected = resolvedSelected;
      }
    }
    if (resolvedDisabled !== undefined) webStateProps.accessibilityDisabled = resolvedDisabled;
    if (resolvedBusy !== undefined) webStateProps.accessibilityBusy = resolvedBusy;
  }

  const minBoundsStyle: ViewStyle = {
    minHeight: compactHeight !== undefined ? compactHeight : t.minTapHeight,
    ...(compactWidth !== undefined ? { minWidth: compactWidth } : null),
  };

  return (
    <Pressable
      {...rest}
      {...webStateProps}
      disabled={disabled}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={hasState ? accessibilityState : undefined}
      hitSlop={resolveHitSlop(hitSlop, verticalPad, horizontalPad)}
      onPress={
        onPress
          ? (event) => {
              if (haptic) triggerHaptic(haptic);
              onPress(event);
            }
          : undefined
      }
      style={(state) => [
        minBoundsStyle,
        typeof style === 'function' ? style(state) : style,
        state.pressed && !disabled && pressedOpacity !== undefined
          ? { opacity: pressedOpacity }
          : null,
      ]}
    />
  );
}

export interface AdaptiveButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'forest' | 'ghost';
  size?: 'md' | 'sm';
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
  accessibilityLabel?: string;
  icon?: React.ReactNode;
  iconName?: IoniconsName;
  trailingIconName?: IoniconsName;
  style?: StyleProp<ViewStyle>;
  fullWidth?: boolean;
}

/**
 * Platform-adaptive button with tactile spring compression:
 * - iOS / Web: crisp rounded geometry, warm elevation on primary/forest, spring scale 0.975
 * - Android (Material 3): 24dp pill corners, native Material android_ripple ink splash
 * - Auto-tints `iconName` to `fg` so Dark Mode coral buttons always maintain >= 4.5:1 contrast
 */
export function AdaptiveButton({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  accessibilityHint,
  accessibilityLabel,
  icon,
  iconName,
  trailingIconName,
  style,
  fullWidth = false,
}: AdaptiveButtonProps) {
  const t = useVaDunuTheme();
  const unavailable = disabled || loading;
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(
    designFoundations.motion.pressScale,
    unavailable
  );

  const bg =
    variant === 'primary'
      ? t.accent
      : variant === 'forest'
        ? t.bgForest
        : variant === 'secondary'
          ? t.bgPaper
          : 'transparent';

  const fg =
    variant === 'primary'
      ? t.accentInk
      : variant === 'forest'
        ? t.textOnForest
        : variant === 'ghost'
          ? t.accent
          : t.textPrimary;

  const fgTone: VaTextTone =
    variant === 'primary'
      ? 'accentInk'
      : variant === 'forest'
        ? 'onForest'
        : variant === 'ghost'
          ? 'accent'
          : 'primary';

  const borderColor = variant === 'secondary' ? t.borderSubtle : 'transparent';
  const elevationStyle =
    !unavailable && (variant === 'primary' || variant === 'forest')
      ? getElevationStyle('raised', t.mode)
      : undefined;

  const iconSize = size === 'sm' ? 16 : 18;
  const minHeight = t.minTapHeight;

  return (
    <Animated.View
      style={[
        {
          borderRadius: t.buttonRadius,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
          opacity: unavailable ? 0.52 : 1,
        },
        elevationStyle,
        animatedStyle,
        style,
      ]}
    >
      <View style={{ borderRadius: t.buttonRadius, overflow: 'hidden' }}>
        <Pressable
          disabled={unavailable}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel ?? label}
          accessibilityHint={accessibilityHint}
          accessibilityState={{ disabled: unavailable, busy: loading }}
          android_ripple={
            IS_ANDROID
              ? { color: variant === 'primary' ? t.ripple : t.ripple }
              : undefined
          }
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          onPress={() => {
            triggerHaptic('light');
            onPress();
          }}
          style={({ pressed }) => [
            {
              minHeight,
              paddingHorizontal: size === 'sm' ? designFoundations.space.lg : designFoundations.space.xl,
              paddingVertical: designFoundations.space.sm,
              backgroundColor: bg,
              borderRadius: t.buttonRadius,
              borderWidth: variant === 'secondary' ? 1 : 0,
              borderColor,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              opacity: IS_IOS && pressed ? 0.84 : 1,
            },
          ]}
        >
          {loading ? (
            <ActivityIndicator size="small" color={fg} />
          ) : iconName ? (
            <Ionicons name={iconName} size={iconSize} color={fg} />
          ) : (
            icon
          )}
          <VaText
            role={size === 'sm' ? 'label' : 'bodyStrong'}
            tone={fgTone}
            align="center"
            maxFontSizeMultiplier={1.35}
            style={{ flexShrink: 1 }}
          >
            {label}
          </VaText>
          {!loading && trailingIconName ? (
            <Ionicons name={trailingIconName} size={iconSize} color={fg} />
          ) : null}
        </Pressable>
      </View>
    </Animated.View>
  );
}

export interface AdaptiveSegmentedControlProps<T extends string> {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  inverted?: boolean;
  semanticRole?: 'tablist' | 'buttons';
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Platform-adaptive segmented selector:
 * - iOS / Web: UISegmentedControl inset stone track with measured spring-sliding elevated pill thumb
 * - Android (Material 3): Outlined Segmented Button strip with tonal active container & check cue
 */
export function AdaptiveSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  inverted = false,
  semanticRole = 'buttons',
  accessibilityLabel,
  style,
}: AdaptiveSegmentedControlProps<T>) {
  const isTablist = semanticRole === 'tablist';
  const itemRole: AccessibilityRole = isTablist ? 'tab' : 'button';
  const t = useVaDunuTheme();
  const reducedMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const slideX = useState(() => new Animated.Value(0))[0];
  const hasMeasuredRef = useRef(false);

  const trackPadding = 3;
  const segmentWidth =
    trackWidth > trackPadding * 2 && options.length > 0
      ? (trackWidth - trackPadding * 2) / options.length
      : 0;

  useEffect(() => {
    if (IS_ANDROID || segmentWidth <= 0) return;
    const target = activeIndex * segmentWidth;
    if (!hasMeasuredRef.current || reducedMotion) {
      hasMeasuredRef.current = true;
      slideX.setValue(target);
      return;
    }
    Animated.spring(slideX, {
      toValue: target,
      tension: designFoundations.motion.springTension,
      friction: designFoundations.motion.springFriction,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [activeIndex, segmentWidth, reducedMotion, slideX]);

  if (IS_ANDROID) {
    return (
      <View
        accessibilityRole={isTablist ? 'tablist' : undefined}
        accessibilityLabel={accessibilityLabel}
        style={[
          {
            flexDirection: 'row',
            borderRadius: 22,
            borderWidth: 1,
            borderColor: inverted ? t.borderOnForest : t.borderSubtle,
            backgroundColor: inverted ? t.bgForestElevated : t.surfaceTinted,
            overflow: 'hidden',
            minHeight: t.minTapHeight,
          },
          style,
        ]}
      >
        {options.map((opt, idx) => {
          const active = opt.value === value;
          return (
            <Pressable
              key={opt.value}
              accessibilityRole={itemRole}
              accessibilityLabel={opt.label}
              accessibilityState={{ selected: active }}
              android_ripple={{ color: t.ripple }}
              onPress={() => {
                triggerHaptic('light');
                onChange(opt.value);
              }}
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 5,
                paddingHorizontal: 10,
                paddingVertical: 9,
                borderRightWidth: idx < options.length - 1 ? 1 : 0,
                borderRightColor: inverted ? t.borderOnForest : t.borderHairline,
                backgroundColor: active
                  ? inverted
                    ? t.accent
                    : t.bgForest
                  : 'transparent',
              }}
            >
              {active && options.length <= 3 ? (
                <Ionicons
                  name="checkmark"
                  size={designFoundations.icon.size.sm}
                  color={inverted ? t.accentInk : t.textOnForest}
                />
              ) : null}
              <VaText
                role="caption"
                tone={
                  active
                    ? inverted
                      ? 'accentInk'
                      : 'onForest'
                    : inverted
                      ? 'onForestMuted'
                      : 'primary'
                }
                align="center"
                maxFontSizeMultiplier={1.3}
                style={{
                  fontFamily: active ? BRAND_FONTS.bodySemiBold : BRAND_FONTS.bodyMedium,
                }}
              >
                {opt.label}
              </VaText>
            </Pressable>
          );
        })}
      </View>
    );
  }

  const handleLayout = (event: LayoutChangeEvent) => {
    const nextWidth = event.nativeEvent.layout.width;
    if (Math.abs(nextWidth - trackWidth) > 0.5) {
      setTrackWidth(nextWidth);
    }
  };

  return (
    <View
      accessibilityRole={isTablist ? 'tablist' : undefined}
      accessibilityLabel={accessibilityLabel}
      onLayout={handleLayout}
      style={[
        {
          flexDirection: 'row',
          padding: trackPadding,
          borderRadius: 11,
          backgroundColor: inverted ? t.bgForestElevated : t.surfaceTinted,
          borderWidth: 1,
          borderColor: inverted ? t.borderOnForest : t.borderHairline,
          position: 'relative',
        },
        style,
      ]}
    >
      {segmentWidth > 0 ? (
        <Animated.View
          style={[
            {
              position: 'absolute',
              top: trackPadding,
              bottom: trackPadding,
              left: trackPadding,
              width: segmentWidth,
              borderRadius: 8,
              backgroundColor: inverted ? t.accent : t.bgPaper,
              transform: [{ translateX: slideX }],
            },
            getElevationStyle('raised', t.mode),
            styles.nonInteractiveThumb,
          ]}
        />
      ) : null}
      {options.map((opt) => {
        const active = opt.value === value;
        const fallbackBg =
          segmentWidth === 0 && active
            ? inverted
              ? t.accent
              : t.bgPaper
            : 'transparent';
        return (
          <Pressable
            key={opt.value}
            accessibilityRole={itemRole}
            accessibilityLabel={opt.label}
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
              paddingVertical: 6,
              backgroundColor: fallbackBg,
              zIndex: 1,
            }}
          >
            <VaText
              role="caption"
              tone={
                active
                  ? inverted
                    ? 'accentInk'
                    : 'primary'
                  : inverted
                    ? 'onForestMuted'
                    : 'muted'
              }
              align="center"
              maxFontSizeMultiplier={1.3}
              style={{
                fontFamily: active ? BRAND_FONTS.bodySemiBold : BRAND_FONTS.bodyMedium,
              }}
            >
              {opt.label}
            </VaText>
          </Pressable>
        );
      })}
    </View>
  );
}

export type AdaptiveCardTone = 'surface' | 'paper' | 'tinted' | 'forest';

export function AdaptiveCard({
  children,
  forest = false,
  tone,
  elevation,
  padding = 'lg',
  style,
}: {
  children: React.ReactNode;
  forest?: boolean;
  tone?: AdaptiveCardTone;
  elevation?: ElevationLevel;
  padding?: 'none' | 'md' | 'lg' | 'xl';
  style?: StyleProp<ViewStyle>;
}) {
  const t = useVaDunuTheme();
  const resolvedTone: AdaptiveCardTone = tone ?? (forest ? 'forest' : 'paper');
  const resolvedElevation: ElevationLevel =
    elevation ?? (resolvedTone === 'tinted' || resolvedTone === 'forest' ? 'flat' : 'raised');

  const bg =
    resolvedTone === 'forest'
      ? t.bgForest
      : resolvedTone === 'tinted'
        ? t.surfaceTinted
        : resolvedTone === 'surface'
          ? t.bgSurface
          : t.bgPaper;

  const borderColor =
    resolvedTone === 'forest'
      ? t.borderOnForest
      : resolvedTone === 'tinted'
        ? t.borderHairline
        : t.borderSubtle;

  const pad =
    padding === 'none'
      ? 0
      : padding === 'md'
        ? designFoundations.space.md
        : padding === 'xl'
          ? designFoundations.space.xl
          : designFoundations.space.lg;

  return (
    <View
      style={[
        {
          borderRadius: t.cardRadius,
          backgroundColor: bg,
          borderWidth: 1,
          borderColor,
          padding: pad,
        },
        getElevationStyle(resolvedElevation, t.mode),
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Shared section heading and description with optional trailing action slot. */
export function AdaptiveSectionHeader({
  title,
  description,
  forest = false,
  action,
  style,
}: {
  title: string;
  description?: string;
  forest?: boolean;
  action?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.sectionHeaderRow, style]}>
      <View style={{ flex: 1, gap: designFoundations.space.xs }}>
        <VaText
          role="title"
          tone={forest ? 'onForest' : 'primary'}
          accessibilityRole="header"
        >
          {title}
        </VaText>
        {description ? (
          <VaText role="small" tone={forest ? 'onForestMuted' : 'muted'}>
            {description}
          </VaText>
        ) : null}
      </View>
      {action ? <View style={styles.sectionHeaderAction}>{action}</View> : null}
    </View>
  );
}

export type AdaptiveFieldProps = Omit<
  TextInputProps,
  'style' | 'placeholderTextColor'
> & {
  label: string;
  helper?: string;
  error?: string;
  invalid?: boolean;
  clearable?: boolean;
  clearAccessibilityLabel?: string;
  hideLabel?: boolean;
  surface?: 'default' | 'onForest';
  leadingIcon?: IoniconsName;
  style?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
};

/**
 * Accessible input field with Warm Paper (or Deep Forest) surface, hairline border at rest,
 * crisp accent focus highlight, optional leading icon and clear affordance, and non-color-only errors.
 */
export function AdaptiveField({
  label,
  helper,
  error,
  invalid = false,
  clearable = false,
  clearAccessibilityLabel,
  hideLabel = false,
  surface = 'default',
  leadingIcon,
  style,
  inputStyle,
  editable = true,
  value,
  onChangeText,
  onFocus,
  onBlur,
  accessibilityLabel,
  accessibilityHint,
  ...props
}: AdaptiveFieldProps) {
  const t = useVaDunuTheme();
  const [focused, setFocused] = useState(false);
  const isOnForest = surface === 'onForest';
  const isInvalid = Boolean(error) || invalid;
  const supporting = error ?? helper;
  const showClear = clearable && editable && typeof value === 'string' && value.length > 0 && Boolean(onChangeText);
  const resolvedAccessibilityLabel = accessibilityLabel ?? label;
  const resolvedAccessibilityHint = accessibilityHint ?? supporting;
  const containerBg = isOnForest
    ? (editable ? t.bgForest : t.surfaceOnForest)
    : (editable ? t.bgPaper : t.surfaceTinted);
  const borderColor = isInvalid
    ? (isOnForest ? t.dangerOnForest : t.danger)
    : focused
      ? (isOnForest ? t.accentOnForest : t.accent)
      : (isOnForest ? t.borderControlOnForest : t.borderSubtle);
  const iconColor = isOnForest ? t.textOnForestMuted : t.textMuted;

  return (
    <View style={[{ gap: designFoundations.space.xs }, style]}>
      {!hideLabel ? (
        <VaText role="label" tone={isOnForest ? 'onForest' : 'primary'}>
          {label}
        </VaText>
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: props.multiline ? 'flex-start' : 'center',
          minHeight: t.minTapHeight,
          backgroundColor: containerBg,
          borderWidth: focused || isInvalid ? 1.5 : 1,
          borderColor,
          borderRadius: designFoundations.radius.md,
          paddingLeft: leadingIcon ? designFoundations.space.md : 0,
          paddingRight: showClear ? designFoundations.space.xs : 0,
        }}
      >
        {leadingIcon ? (
          <Ionicons
            name={leadingIcon}
            size={designFoundations.icon.size.lg}
            color={iconColor}
            style={{ marginRight: designFoundations.space.xs }}
          />
        ) : null}
        <TextInput
          {...props}
          {...(Platform.OS === 'web' ? ({ accessibilityInvalid: isInvalid } as Record<string, unknown>) : {})}
          maxFontSizeMultiplier={1.45}
          value={value}
          onChangeText={onChangeText}
          editable={editable}
          accessibilityLabel={resolvedAccessibilityLabel}
          accessibilityHint={resolvedAccessibilityHint}
          accessibilityState={{ disabled: !editable }}
          placeholderTextColor={iconColor}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            {
              flex: 1,
              minWidth: 0,
              minHeight: t.minTapHeight - 2,
              paddingHorizontal: leadingIcon ? designFoundations.space.xs : designFoundations.space.md,
              paddingVertical: designFoundations.space.sm,
              fontFamily: BRAND_FONTS.bodyRegular,
              fontSize: designFoundations.typography.body.size,
              color: isOnForest ? t.textOnForest : t.textPrimary,
            },
            inputStyle,
          ]}
        />
        {showClear ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={clearAccessibilityLabel ?? `Clear ${resolvedAccessibilityLabel}`}
            hitSlop={8}
            onPress={() => {
              triggerHaptic('light');
              onChangeText?.('');
            }}
            style={styles.clearBtn}
          >
            <Ionicons name="close-circle" size={designFoundations.icon.size.lg} color={iconColor} />
          </Pressable>
        ) : null}
      </View>
      {supporting ? (
        <VaText
          role="small"
          tone={error ? (isOnForest ? 'dangerOnForest' : 'danger') : (isOnForest ? 'onForestMuted' : 'muted')}
          accessibilityLiveRegion={error ? 'polite' : 'none'}
        >
          {error ? 'Error: ' : ''}
          {supporting}
        </VaText>
      ) : null}
    </View>
  );
}

/**
 * Tinted semantic callout with 3px leading accent bar and Ionicon.
 * Never relies on color alone and announces polite live-region updates.
 */
export function AdaptiveStatus({
  title,
  detail,
  tone = 'neutral',
  style,
}: {
  title: string;
  detail?: string;
  tone?: 'neutral' | 'success' | 'warning' | 'error';
  style?: StyleProp<ViewStyle>;
}) {
  const t = useVaDunuTheme();
  const toneConfig = {
    neutral: {
      bg: t.surfaceTinted,
      bar: t.borderStrong,
      fg: t.textPrimary,
      textTone: 'primary' as VaTextTone,
      icon: 'information-circle-outline' as IoniconsName,
    },
    success: {
      bg: t.freshSoft,
      bar: t.fresh,
      fg: t.fresh,
      textTone: 'fresh' as VaTextTone,
      icon: 'checkmark-circle' as IoniconsName,
    },
    warning: {
      bg: t.fireSoft,
      bar: t.fire,
      fg: t.fire,
      textTone: 'fire' as VaTextTone,
      icon: 'alert-circle' as IoniconsName,
    },
    error: {
      bg: t.dangerSoft,
      bar: t.danger,
      fg: t.danger,
      textTone: 'danger' as VaTextTone,
      icon: 'close-circle' as IoniconsName,
    },
  }[tone];

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        {
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: designFoundations.space.md,
          borderRadius: designFoundations.radius.md,
          backgroundColor: toneConfig.bg,
          borderWidth: 1,
          borderColor: t.borderHairline,
          borderLeftWidth: 3,
          borderLeftColor: toneConfig.bar,
          paddingHorizontal: designFoundations.space.md,
          paddingVertical: designFoundations.space.md,
        },
        style,
      ]}
    >
      <Ionicons
        name={toneConfig.icon}
        size={designFoundations.icon.size.lg}
        color={toneConfig.fg}
        style={{ marginTop: 1 }}
      />
      <View style={{ flex: 1, gap: designFoundations.space.xs }}>
        <VaText
          role="label"
          tone={toneConfig.textTone}
          maxFontSizeMultiplier={1.45}
          style={{ lineHeight: designFoundations.typography.small.lineHeight }}
        >
          {title}
        </VaText>
        {detail ? (
          <VaText role="small" tone="muted">
            {detail}
          </VaText>
        ) : null}
      </View>
    </View>
  );
}

export type AdaptiveBadgeTone =
  | 'neutral'
  | 'fresh'
  | 'fire'
  | 'danger'
  | 'accent'
  | 'gold'
  | 'clay'
  | 'forest';

/**
 * Purposeful semantic pill reserved strictly for real status or provenance cues.
 * Every tone pair is verified >= 4.5:1 AA contrast in both Light and Dark Mode.
 */
export function AdaptiveBadge({
  label,
  tone = 'neutral',
  iconName,
  style,
}: {
  label: string;
  tone?: AdaptiveBadgeTone;
  iconName?: IoniconsName;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useVaDunuTheme();
  const palette = {
    neutral: { bg: t.surfaceTinted, fg: t.textPrimary, textTone: 'primary' as VaTextTone },
    fresh: { bg: t.freshSoft, fg: t.fresh, textTone: 'fresh' as VaTextTone },
    fire: { bg: t.fireSoft, fg: t.fire, textTone: 'fire' as VaTextTone },
    danger: { bg: t.dangerSoft, fg: t.danger, textTone: 'danger' as VaTextTone },
    accent: { bg: t.accentSoft, fg: t.accent, textTone: 'accent' as VaTextTone },
    gold: { bg: t.goldSoft, fg: t.gold, textTone: 'gold' as VaTextTone },
    clay: { bg: t.claySoft, fg: t.clay, textTone: 'clay' as VaTextTone },
    forest: { bg: t.bgForest, fg: t.textOnForest, textTone: 'onForest' as VaTextTone },
  }[tone];

  return (
    <View
      style={[
        {
          alignSelf: 'flex-start',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          paddingHorizontal: 10,
          paddingVertical: 4,
          borderRadius: designFoundations.radius.pill,
          backgroundColor: palette.bg,
          borderWidth: tone === 'forest' ? 0 : 1,
          borderColor: t.borderHairline,
        },
        style,
      ]}
    >
      {iconName ? <Ionicons name={iconName} size={designFoundations.icon.size.sm} color={palette.fg} /> : null}
      <VaText
        role="caption"
        tone={palette.textTone}
        maxFontSizeMultiplier={1.3}
        style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
      >
        {label}
      </VaText>
    </View>
  );
}

/**
 * Tactile stepper with animated VaRollingCounter (`tabular-nums`),
 * accessible min/max bounds, and platform-appropriate tap targets.
 */
export function AdaptiveStepper({
  value,
  min,
  max,
  step = 1,
  onChange,
  label,
  unitLabel,
  formatValue,
  forest = false,
  disabled = false,
  style,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (next: number) => void;
  label?: string;
  unitLabel?: string;
  formatValue?: (n: number) => string;
  forest?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useVaDunuTheme();
  const canDec = !disabled && value > min;
  const canInc = !disabled && value < max;
  const targetName = label ?? unitLabel ?? 'value';

  const containerBg = forest ? t.bgForestElevated : t.surfaceTinted;
  const borderColor = forest ? t.borderOnForest : t.borderSubtle;
  const btnBg = forest ? t.bgForest : t.bgPaper;
  const iconColor = forest ? t.textOnForest : t.textPrimary;

  return (
    <View style={[{ gap: designFoundations.space.xs }, style]}>
      {label ? (
        <VaText role="label" tone={forest ? 'onForest' : 'primary'}>
          {label}
        </VaText>
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: containerBg,
          borderRadius: t.buttonRadius + 2,
          borderWidth: 1,
          borderColor,
          padding: 4,
          gap: designFoundations.space.sm,
        }}
      >
        <Pressable
          disabled={!canDec}
          accessibilityRole="button"
          accessibilityLabel={`Decrease ${targetName}`}
          accessibilityState={{ disabled: !canDec }}
          android_ripple={IS_ANDROID ? { color: t.ripple, borderless: false } : undefined}
          onPress={() => {
            triggerHaptic('light');
            onChange(Math.max(min, value - step));
          }}
          style={({ pressed }) => ({
            width: t.minTapHeight,
            height: t.minTapHeight,
            borderRadius: t.buttonRadius,
            backgroundColor: btnBg,
            borderWidth: 1,
            borderColor,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: !canDec ? 0.38 : pressed ? 0.75 : 1,
          })}
        >
          <Ionicons name="remove" size={designFoundations.icon.size.lg} color={iconColor} />
        </Pressable>

        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 }}>
          <VaRollingCounter
            value={value}
            format={formatValue ?? ((n) => (unitLabel ? `${n} ${unitLabel}` : String(n)))}
            style={{
              fontFamily: BRAND_FONTS.displayBold,
              fontSize: designFoundations.typography.title.size,
              lineHeight: designFoundations.typography.title.lineHeight,
              color: forest ? t.measureInkOnForest : t.measureInk,
            }}
          />
        </View>

        <Pressable
          disabled={!canInc}
          accessibilityRole="button"
          accessibilityLabel={`Increase ${targetName}`}
          accessibilityState={{ disabled: !canInc }}
          android_ripple={IS_ANDROID ? { color: t.ripple, borderless: false } : undefined}
          onPress={() => {
            triggerHaptic('light');
            onChange(Math.min(max, value + step));
          }}
          style={({ pressed }) => ({
            width: t.minTapHeight,
            height: t.minTapHeight,
            borderRadius: t.buttonRadius,
            backgroundColor: btnBg,
            borderWidth: 1,
            borderColor,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: !canInc ? 0.38 : pressed ? 0.75 : 1,
          })}
        >
          <Ionicons name="add" size={designFoundations.icon.size.lg} color={iconColor} />
        </Pressable>
      </View>
    </View>
  );
}

/**
 * Inset-grouped list container (iOS HIG Inset Grouped / Android Material 3 Surface List).
 */
export function AdaptiveListGroup({
  header,
  footer,
  children,
  style,
}: {
  header?: string;
  footer?: string;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useVaDunuTheme();
  return (
    <View style={[{ gap: designFoundations.space.sm }, style]}>
      {header ? (
        <VaText role="label" tone="muted" style={{ paddingHorizontal: 4 }}>
          {header}
        </VaText>
      ) : null}
      <View
        style={[
          {
            borderRadius: t.cardRadius,
            backgroundColor: t.bgPaper,
            borderWidth: 1,
            borderColor: t.borderSubtle,
            overflow: 'hidden',
          },
          getElevationStyle('raised', t.mode),
        ]}
      >
        {children}
      </View>
      {footer ? (
        <VaText role="caption" tone="muted" style={{ paddingHorizontal: 4 }}>
          {footer}
        </VaText>
      ) : null}
    </View>
  );
}

export function AdaptiveListRow({
  title,
  subtitle,
  value,
  iconName,
  iconTone = 'neutral',
  onPress,
  showChevron,
  trailing,
  isLast = false,
  accessibilityLabel,
}: {
  title: string;
  subtitle?: string;
  value?: string;
  iconName?: IoniconsName;
  iconTone?: 'neutral' | 'accent' | 'fresh' | 'clay' | 'gold';
  onPress?: () => void;
  showChevron?: boolean;
  trailing?: React.ReactNode;
  isLast?: boolean;
  accessibilityLabel?: string;
}) {
  const t = useVaDunuTheme();
  const iconColors = {
    neutral: { bg: t.surfaceTinted, fg: t.textPrimary },
    accent: { bg: t.accentSoft, fg: t.accent },
    fresh: { bg: t.freshSoft, fg: t.fresh },
    clay: { bg: t.claySoft, fg: t.clay },
    gold: { bg: t.goldSoft, fg: t.gold },
  }[iconTone];

  const rowInner = (
    <View style={styles.listRowInner}>
      {iconName ? (
        <View style={[styles.listRowIconWrap, { backgroundColor: iconColors.bg }]}>
          <Ionicons name={iconName} size={designFoundations.icon.size.lg} color={iconColors.fg} />
        </View>
      ) : null}
      <View style={{ flex: 1, gap: 2 }}>
        <VaText role="bodyStrong" tone="primary">
          {title}
        </VaText>
        {subtitle ? (
          <VaText role="small" tone="muted">
            {subtitle}
          </VaText>
        ) : null}
      </View>
      {value ? (
        <VaText role="small" tone="muted" tabular style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
          {value}
        </VaText>
      ) : null}
      {trailing}
      {(showChevron ?? Boolean(onPress)) ? (
        <Ionicons name="chevron-forward" size={designFoundations.icon.size.lg} color={t.textMuted} />
      ) : null}
    </View>
  );

  return (
    <View>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel ?? [title, subtitle, value].filter(Boolean).join('. ')}
          android_ripple={IS_ANDROID ? { color: t.ripple } : undefined}
          onPress={() => {
            triggerHaptic('light');
            onPress();
          }}
          style={({ pressed }) => ({
            backgroundColor: pressed ? t.surfaceTinted : 'transparent',
            minHeight: Math.max(t.minTapHeight + 8, 52),
            justifyContent: 'center',
          })}
        >
          {rowInner}
        </Pressable>
      ) : (
        <View style={{ minHeight: 52, justifyContent: 'center' }}>{rowInner}</View>
      )}
      {!isLast ? (
        <View
          style={{
            height: Math.max(t.separatorWidth, 1),
            backgroundColor: t.borderHairline,
            marginLeft: iconName ? 60 : designFoundations.space.lg,
          }}
        />
      ) : null}
    </View>
  );
}

/**
 * Cross-platform spring bottom sheet modal with dimmed scrim, drag grabber,
 * safe-area insets, and accessible dismissal.
 */
export function AdaptiveSheet({
  visible,
  onClose,
  title,
  subtitle,
  tone = 'paper',
  headerAction,
  closeAccessibilityLabel,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  tone?: 'paper' | 'forest';
  headerAction?: React.ReactNode;
  closeAccessibilityLabel?: string;
  children: React.ReactNode;
}) {
  const t = useVaDunuTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const translateY = useState(() => new Animated.Value(360))[0];
  const backdropOpacity = useState(() => new Animated.Value(0))[0];
  const isForest = tone === 'forest';

  useEffect(() => {
    if (!visible) return;
    if (reducedMotion) {
      translateY.setValue(0);
      backdropOpacity.setValue(1);
      return;
    }
    translateY.setValue(320);
    backdropOpacity.setValue(0);
    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: designFoundations.motion.base,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        tension: designFoundations.motion.springTension,
        friction: designFoundations.motion.springFriction + 2,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
  }, [visible, reducedMotion, translateY, backdropOpacity]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.sheetRoot}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: t.scrimDark, opacity: backdropOpacity },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={closeAccessibilityLabel ?? 'Close sheet'}
            style={StyleSheet.absoluteFill}
            onPress={onClose}
          />
        </Animated.View>

        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.sheetSurface,
            {
              backgroundColor: isForest ? t.bgForest : t.bgPaper,
              borderColor: isForest ? t.borderOnForest : t.borderSubtle,
              paddingBottom: Math.max(insets.bottom, designFoundations.space.xl),
              transform: [{ translateY }],
            },
            getElevationStyle('sheet', t.mode),
          ]}
        >
          <View style={styles.sheetGrabberWrap}>
            <View
              style={[
                styles.sheetGrabber,
                { backgroundColor: isForest ? t.borderOnForest : t.borderStrong },
              ]}
            />
          </View>
          {title ? (
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1, gap: 2 }}>
                <VaText
                  role="title"
                  tone={isForest ? 'onForest' : 'primary'}
                  accessibilityRole="header"
                >
                  {title}
                </VaText>
                {subtitle ? (
                  <VaText role="small" tone={isForest ? 'onForestMuted' : 'muted'}>
                    {subtitle}
                  </VaText>
                ) : null}
              </View>
              <View style={styles.sheetHeaderActions}>
                {headerAction}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={closeAccessibilityLabel ?? 'Dismiss'}
                  hitSlop={8}
                  onPress={() => {
                    triggerHaptic('light');
                    onClose();
                  }}
                  style={[
                    styles.sheetCloseBtn,
                    {
                      backgroundColor: isForest ? t.surfaceOnForest : t.surfaceTinted,
                      borderColor: isForest ? t.borderOnForest : t.borderHairline,
                    },
                  ]}
                >
                  <Ionicons
                    name="close"
                    size={designFoundations.icon.size.lg}
                    color={isForest ? t.textOnForest : t.textPrimary}
                  />
                </Pressable>
              </View>
            </View>
          ) : null}
          <ScrollView
            bounces={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.sheetBody}
          >
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

export interface AdaptiveEmptyStateProps {
  variant?: 'card' | 'inline';
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  message?: string;
  align?: 'left' | 'center';
  tone?: 'paper' | 'forest';
  actionLabel?: string;
  onAction?: () => void;
  actionVariant?: AdaptiveButtonProps['variant'];
  liveRegion?: 'none' | 'polite';
  style?: StyleProp<ViewStyle>;
}

/**
 * Shared empty-state primitive for native screens:
 * - `card`: editorial paper or forest card with optional icon, heading, guidance, and recovery action
 * - `inline`: compact muted inline copy for unselected slots or compact empty lists
 */
export function AdaptiveEmptyState({
  variant = 'card',
  icon,
  title,
  message,
  align = 'left',
  tone = 'paper',
  actionLabel,
  onAction,
  actionVariant = 'secondary',
  liveRegion = 'none',
  style,
}: AdaptiveEmptyStateProps) {
  const t = useVaDunuTheme();
  const isForest = tone === 'forest';
  const isCentered = align === 'center';

  if (variant === 'inline') {
    if (!message) {
      return (
        <VaText
          role="caption"
          tone={isForest ? 'onForestMuted' : 'muted'}
          align={align}
          accessibilityLiveRegion={liveRegion === 'polite' ? 'polite' : undefined}
        >
          {title}
        </VaText>
      );
    }
    return (
      <View style={[{ gap: designFoundations.space.xs }, style]}>
        <VaText
          role="label"
          tone={isForest ? 'onForest' : 'primary'}
          align={align}
          accessibilityLiveRegion={liveRegion === 'polite' ? 'polite' : undefined}
        >
          {title}
        </VaText>
        <VaText role="small" tone={isForest ? 'onForestMuted' : 'muted'} align={align}>
          {message}
        </VaText>
      </View>
    );
  }

  return (
    <AdaptiveCard
      tone={isForest ? 'forest' : 'paper'}
      padding={isCentered ? 'lg' : 'md'}
      style={[
        {
          alignItems: isCentered ? 'center' : 'flex-start',
          gap: designFoundations.space.sm,
        },
        style,
      ]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={isCentered ? designFoundations.icon.size.display : designFoundations.icon.size.xl}
          color={isForest ? t.textOnForestMuted : t.textMuted}
        />
      ) : null}
      <VaText
        role={isCentered ? 'title' : 'label'}
        tone={isForest ? 'onForest' : 'primary'}
        align={align}
        accessibilityLiveRegion={liveRegion === 'polite' ? 'polite' : undefined}
        style={isCentered ? { fontFamily: BRAND_FONTS.displayBold } : undefined}
      >
        {title}
      </VaText>
      {message ? (
        <VaText role="small" tone={isForest ? 'onForestMuted' : 'muted'} align={align}>
          {message}
        </VaText>
      ) : null}
      {actionLabel && onAction ? (
        <AdaptiveButton label={actionLabel} variant={actionVariant} onPress={onAction} />
      ) : null}
    </AdaptiveCard>
  );
}

/**
 * Va Dunu signature culinary progress track with Scotch Bonnet ember leading edge.
 * Ideal for Cook Mode step timelines, Dinner Clock milestones, and prep completion.
 */
export function VaCulinaryProgressBar({
  progress,
  forest = false,
  height = 5,
  showEmber = true,
  accessibilityLabel,
  style,
}: {
  progress: number;
  forest?: boolean;
  height?: number;
  showEmber?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useVaDunuTheme();
  const reducedMotion = useReducedMotion();
  const clamped = Math.max(0, Math.min(1, progress));
  const [trackWidth, setTrackWidth] = useState(0);
  const animWidth = useState(() => new Animated.Value(0))[0];

  useEffect(() => {
    if (trackWidth <= 0) return;
    const target = trackWidth * clamped;
    if (reducedMotion) {
      animWidth.setValue(target);
      return;
    }
    Animated.timing(animWidth, {
      toValue: target,
      duration: designFoundations.motion.slow,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [clamped, trackWidth, reducedMotion, animWidth]);

  const fillColor = forest ? t.accentOnForest : t.accent;
  const trackBg = forest ? t.borderOnForest : t.surfaceTinted;
  const emberSize = height + 5;

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel ?? `${Math.round(clamped * 100)}% complete`}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
      style={[
        {
          width: '100%',
          height: emberSize,
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <View
        style={{
          height,
          borderRadius: height / 2,
          backgroundColor: trackBg,
          overflow: 'hidden',
        }}
      >
        <Animated.View
          style={{
            height,
            width: trackWidth > 0 ? animWidth : `${clamped * 100}%`,
            borderRadius: height / 2,
            backgroundColor: fillColor,
          }}
        />
      </View>
      {showEmber && trackWidth > 0 && clamped > 0.02 ? (
        <Animated.View
          style={{
            position: 'absolute',
            left: Animated.subtract(animWidth, emberSize / 2),
            width: emberSize,
            height: emberSize,
            borderRadius: emberSize / 2,
            backgroundColor: fillColor,
            borderWidth: 2,
            borderColor: forest ? t.bgForest : t.bgPaper,
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  nonInteractiveOverlay: {
    overflow: 'hidden',
    pointerEvents: 'none',
  },
  nonInteractiveThumb: {
    pointerEvents: 'none',
  },
  ornamentDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: designFoundations.space.md,
  },
  sectionHeaderAction: {
    paddingTop: 2,
  },
  clearBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listRowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: designFoundations.space.md,
    paddingHorizontal: designFoundations.space.lg,
    paddingVertical: designFoundations.space.md,
  },
  listRowIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetSurface: {
    borderTopLeftRadius: designFoundations.radius.xl,
    borderTopRightRadius: designFoundations.radius.xl,
    borderWidth: 1,
    borderBottomWidth: 0,
    maxHeight: '86%',
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  sheetGrabberWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 6,
  },
  sheetGrabber: {
    width: 38,
    height: 4,
    borderRadius: 2,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: designFoundations.space.md,
    paddingHorizontal: designFoundations.space.xl,
    paddingTop: designFoundations.space.sm,
    paddingBottom: designFoundations.space.md,
  },
  sheetHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: designFoundations.space.sm,
  },
  sheetCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBody: {
    paddingHorizontal: designFoundations.space.xl,
    paddingBottom: designFoundations.space.md,
    gap: designFoundations.space.md,
  },
});
