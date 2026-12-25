import React from 'react';
import {
  Animated,
  Image,
  Pressable,
  StyleSheet,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  AdaptiveCard,
  VaGradientScrim,
  VaText,
} from './NativePrimitives';
import { triggerHaptic } from './nativePrimitiveHelpers';
import {
  BRAND_FONTS,
  IS_ANDROID,
  designFoundations as f,
  getElevationStyle,
  useVaDunuTheme,
} from '../theme/tokens';
import { usePressScale } from '../theme/motion';

/**
 * Tactile selectable choice row with spring press physics, Warm Paper rest surface,
 * and tinted accent selection state.
 */
export function AdaptiveChoice({
  label,
  description,
  selected,
  onPress,
  disabled = false,
  compact = false,
  accessibilityLabel,
}: {
  label: string;
  description?: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  compact?: boolean;
  accessibilityLabel?: string;
}) {
  const t = useVaDunuTheme();
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(
    f.motion.cardPressScale,
    disabled
  );

  return (
    <Animated.View
      style={[
        { alignSelf: compact ? 'flex-start' : 'stretch', opacity: disabled ? 0.52 : 1 },
        animatedStyle,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={description}
        accessibilityState={{ selected, disabled }}
        disabled={disabled}
        android_ripple={IS_ANDROID ? { color: t.ripple } : undefined}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={() => {
          triggerHaptic('light');
          onPress();
        }}
        style={({ pressed }) => ({
          minHeight: t.minTapHeight,
          minWidth: t.minTapHeight,
          borderRadius: t.buttonRadius + 2,
          borderWidth: selected ? 1.5 : 1,
          borderColor: selected ? t.accent : t.borderSubtle,
          backgroundColor: selected ? t.accentSoft : t.bgPaper,
          paddingHorizontal: f.space.lg,
          paddingVertical: f.space.md,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: f.space.md,
          opacity: pressed ? 0.9 : 1,
        })}
      >
        <View style={{ flex: 1, flexShrink: 1, gap: 2 }}>
          <VaText role="label" tone="primary">
            {label}
          </VaText>
          {description ? (
            <VaText role="small" tone="muted">
              {description}
            </VaText>
          ) : null}
        </View>
        <Ionicons
          name={selected ? 'checkmark-circle' : 'ellipse-outline'}
          size={f.icon.size.lg}
          color={selected ? t.accent : t.borderStrong}
        />
      </Pressable>
    </Animated.View>
  );
}

/**
 * Raised Warm Paper discovery card with optional full-bleed 16:10 photography,
 * subtle VaGradientScrim depth, spring press feedback, and quiet editorial typography.
 */
export function AdaptiveDiscoveryCard({
  title,
  eyebrow,
  description,
  detail,
  image,
  onPress,
  selected,
  style,
}: {
  title: string;
  eyebrow?: string;
  description?: string;
  detail?: string;
  image?: ImageSourcePropType;
  onPress?: () => void;
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useVaDunuTheme();
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(
    f.motion.cardPressScale,
    !onPress
  );

  const card = (
    <AdaptiveCard
      tone="paper"
      elevation="raised"
      padding="none"
      style={[
        {
          overflow: 'hidden',
          borderWidth: selected ? 1.5 : 1,
          borderColor: selected ? t.accent : t.borderSubtle,
        },
        style,
      ]}
    >
      {image ? (
        <View style={{ position: 'relative', overflow: 'hidden', width: '100%', aspectRatio: 16 / 10 }}>
          <Image
            source={image}
            accessibilityIgnoresInvertColors
            accessible={false}
            resizeMode="cover"
            style={StyleSheet.absoluteFill}
          />
          <VaGradientScrim fromOpacity={0} midOpacity={0.08} toOpacity={0.42} />
        </View>
      ) : null}
      <View style={{ padding: f.space.lg, gap: f.space.xs + 2 }}>
        {eyebrow ? (
          <VaText role="caption" tone="muted">
            {eyebrow}
          </VaText>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: f.space.sm }}>
          <VaText role="title" tone="primary" style={{ flex: 1 }}>
            {title}
          </VaText>
          {onPress ? (
            <Ionicons
              name={
                selected === undefined
                  ? 'chevron-forward'
                  : selected
                    ? 'checkmark-circle'
                    : 'ellipse-outline'
              }
              size={f.icon.size.lg}
              color={selected ? t.accent : t.textMuted}
            />
          ) : null}
        </View>
        {description ? (
          <VaText role="small" tone="muted">
            {description}
          </VaText>
        ) : null}
        {detail ? (
          <VaText role="label" tone="primary" style={{ marginTop: 2 }}>
            {detail}
          </VaText>
        ) : null}
      </View>
    </AdaptiveCard>
  );

  if (!onPress) return card;

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={selected === undefined ? undefined : { selected }}
        accessibilityLabel={[eyebrow, title, description, detail].filter(Boolean).join('. ')}
        android_ripple={IS_ANDROID ? { color: t.ripple } : undefined}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={() => {
          triggerHaptic('light');
          onPress();
        }}
        style={{ minHeight: t.minTapHeight }}
      >
        {card}
      </Pressable>
    </Animated.View>
  );
}

/**
 * Full-bleed photographic editorial feature card with multi-stop Volta Forest gradient clearing,
 * sculptural ivory display typography, and zero decorative badge clutter over the photograph.
 */
export function AdaptiveEditorialCard({
  image,
  title,
  subtitle,
  meta,
  actionLabel,
  onPress,
  aspectRatio = 16 / 10,
  style,
}: {
  image: ImageSourcePropType;
  title: string;
  subtitle?: string;
  meta?: string;
  actionLabel?: string;
  onPress?: () => void;
  aspectRatio?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useVaDunuTheme();
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(
    f.motion.cardPressScale,
    !onPress
  );

  const cardBody = (
    <View
      style={[
        {
          borderRadius: t.cardRadius + 2,
          overflow: 'hidden',
          backgroundColor: t.bgForest,
          aspectRatio,
          width: '100%',
          justifyContent: 'flex-end',
        },
        getElevationStyle('floating', t.mode),
        style,
      ]}
    >
      <Image
        source={image}
        accessibilityIgnoresInvertColors
        accessible={false}
        resizeMode="cover"
        style={StyleSheet.absoluteFill}
      />
      <VaGradientScrim fromOpacity={0} midOpacity={0.42} toOpacity={0.92} />
      <View style={{ padding: f.space.xl, gap: f.space.xs + 2 }}>
        {meta ? (
          <VaText role="caption" tone="accentOnForest" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
            {meta}
          </VaText>
        ) : null}
        <VaText role="heading" tone="onForest">
          {title}
        </VaText>
        {subtitle ? (
          <VaText role="small" tone="onForestMuted" numberOfLines={2}>
            {subtitle}
          </VaText>
        ) : null}
        {actionLabel ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
            <VaText role="label" tone="onForest">
              {actionLabel}
            </VaText>
            <Ionicons name="arrow-forward" size={f.icon.size.md} color={t.accentOnForest} />
          </View>
        ) : null}
      </View>
    </View>
  );

  if (!onPress) return cardBody;

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[title, meta, subtitle, actionLabel].filter(Boolean).join('. ')}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        onPress={() => {
          triggerHaptic('light');
          onPress();
        }}
      >
        {cardBody}
      </Pressable>
    </Animated.View>
  );
}

export type TimelineState = 'complete' | 'current' | 'upcoming' | 'stopped';

/**
 * Vertical milestone spine with soft tinted active halo around the current node
 * and clear non-color-only state labels.
 */
export function AdaptiveTimeline({
  steps,
}: {
  steps: readonly { id: string; title: string; detail?: string; state: TimelineState }[];
}) {
  const t = useVaDunuTheme();
  const stateLabel: Record<TimelineState, string> = {
    complete: 'Completed',
    current: 'Current step',
    upcoming: 'Not started',
    stopped: 'Stopped',
  };

  return (
    <View style={{ gap: f.space.xs }}>
      {steps.map((step, i) => {
        const color =
          step.state === 'complete'
            ? t.fresh
            : step.state === 'current'
              ? t.accent
              : step.state === 'stopped'
                ? t.danger
                : t.textMuted;
        const isCurrent = step.state === 'current';
        const iconName =
          step.state === 'complete'
            ? 'checkmark-circle'
            : isCurrent
              ? 'radio-button-on'
              : step.state === 'stopped'
                ? 'close-circle'
                : 'ellipse-outline';

        return (
          <View
            key={step.id}
            accessible
            accessibilityLabel={[step.title, stateLabel[step.state], step.detail]
              .filter(Boolean)
              .join('. ')}
            style={{ flexDirection: 'row', gap: f.space.md }}
          >
            <View style={{ alignItems: 'center', width: 28 }}>
              <View
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 14,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: isCurrent ? t.accentSoft : 'transparent',
                }}
              >
                <Ionicons name={iconName} size={f.icon.size.lg} color={color} />
              </View>
              {i < steps.length - 1 ? (
                <View
                  style={{
                    width: 1.5,
                    flex: 1,
                    minHeight: f.space.md,
                    backgroundColor:
                      step.state === 'complete' ? t.fresh : t.borderHairline,
                    marginVertical: 2,
                  }}
                />
              ) : null}
            </View>
            <View style={{ flex: 1, gap: 2, paddingTop: 2, paddingBottom: f.space.md }}>
              <VaText role="bodyStrong" tone="primary">
                {step.title}
              </VaText>
              <VaText role="caption" style={{ color }}>
                {stateLabel[step.state]}
              </VaText>
              {step.detail ? (
                <VaText role="small" tone="muted" style={{ marginTop: 2 }}>
                  {step.detail}
                </VaText>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/**
 * Clean receipt-style cost summary with hairline dividers, tabular numerals,
 * and an inset surfaceTinted total band.
 */
export function AdaptiveMoneyBreakdown({
  lines,
  totalLabel = 'Total',
  total,
}: {
  lines: readonly { label: string; value: string }[];
  totalLabel?: string;
  total: string;
}) {
  const t = useVaDunuTheme();
  return (
    <View style={{ gap: f.space.sm }}>
      <View style={{ gap: f.space.sm, paddingHorizontal: 2 }}>
        {lines.map((line, i) => (
          <View
            key={`${line.label}-${i}`}
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              gap: f.space.md,
            }}
          >
            <VaText role="small" tone="muted" style={{ flex: 1 }}>
              {line.label}
            </VaText>
            <VaText role="small" tone="primary" tabular style={{ fontFamily: BRAND_FONTS.bodyMedium }}>
              {line.value}
            </VaText>
          </View>
        ))}
      </View>

      <View
        style={{
          marginTop: f.space.xs,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: f.space.md,
          backgroundColor: t.surfaceTinted,
          borderRadius: f.radius.md,
          borderWidth: 1,
          borderColor: t.borderHairline,
          paddingHorizontal: f.space.md,
          paddingVertical: f.space.md,
        }}
      >
        <VaText role="bodyStrong" tone="primary" style={{ flex: 1 }}>
          {totalLabel}
        </VaText>
        <VaText role="numeric" tone="primary" tabular>
          {total}
        </VaText>
      </View>
    </View>
  );
}

export interface SensoryStage {
  id: string;
  label: string;
  cue: string;
  tone: 'fresh' | 'gold' | 'clay' | 'accent';
}

/**
 * Va Dunu signature culinary calibration bar: maps visual/aromatic stove cues
 * (e.g., Bright Simmer -> Oil Rise -> Deep Caramelization -> Smoked Crust)
 * into a tactile, interactive sensory rail.
 */
export function VaSensorySwatchBar({
  title,
  stages,
  activeId,
  onSelect,
}: {
  title?: string;
  stages: readonly SensoryStage[];
  activeId: string;
  onSelect: (id: string) => void;
}) {
  const t = useVaDunuTheme();
  const activeStage = stages.find((s) => s.id === activeId) ?? stages[0];

  const toneColor = (tone: SensoryStage['tone']) =>
    tone === 'fresh'
      ? t.fresh
      : tone === 'gold'
        ? t.gold
        : tone === 'clay'
          ? t.clay
          : t.accent;

  return (
    <View style={{ gap: f.space.md }}>
      {title ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <VaText role="label" tone="primary">
            {title}
          </VaText>
          {activeStage ? (
            <VaText role="caption" style={{ color: toneColor(activeStage.tone), fontFamily: BRAND_FONTS.bodySemiBold }}>
              {activeStage.label}
            </VaText>
          ) : null}
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 6 }}>
        {stages.map((stage) => {
          const isActive = stage.id === activeStage?.id;
          const swatch = toneColor(stage.tone);
          return (
            <Pressable
              key={stage.id}
              accessibilityRole="button"
              accessibilityLabel={`${stage.label}. ${stage.cue}`}
              accessibilityState={{ selected: isActive }}
              onPress={() => {
                triggerHaptic('light');
                onSelect(stage.id);
              }}
              style={{
                flex: 1,
                minHeight: t.minTapHeight,
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <View
                style={{
                  height: isActive ? 10 : 6,
                  borderRadius: f.radius.pill,
                  backgroundColor: swatch,
                  opacity: isActive ? 1 : 0.34,
                }}
              />
              <VaText
                role="caption"
                tone={isActive ? 'primary' : 'muted'}
                numberOfLines={1}
                style={{
                  textAlign: 'center',
                  fontFamily: isActive ? BRAND_FONTS.bodySemiBold : BRAND_FONTS.bodyRegular,
                }}
              >
                {stage.label}
              </VaText>
            </Pressable>
          );
        })}
      </View>

      {activeStage ? (
        <View
          style={{
            backgroundColor: t.surfaceTinted,
            borderRadius: f.radius.md,
            borderWidth: 1,
            borderColor: t.borderHairline,
            paddingHorizontal: f.space.md,
            paddingVertical: f.space.sm + 2,
            flexDirection: 'row',
            alignItems: 'center',
            gap: f.space.sm,
          }}
        >
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: toneColor(activeStage.tone),
            }}
          />
          <VaText role="small" tone="primary" style={{ flex: 1 }}>
            {activeStage.cue}
          </VaText>
        </View>
      ) : null}
    </View>
  );
}
