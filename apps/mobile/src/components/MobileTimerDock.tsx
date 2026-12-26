import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { usePathname, useSegments } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  formatCompactTimerSeconds,
  formatTimerRemainingForSpeech,
  type WebKitchenTimer,
} from '@va-dunu/core';
import { AdaptiveSheet, VaCulinaryProgressBar, VaText, AdaptivePressable } from './NativePrimitives';
import { triggerHaptic } from './nativePrimitiveHelpers';
import { useKitchenTimers } from '../state/appState';
import { useBottomOverlayInsets } from '../state/bottomOverlayInsets';
import {
  computeDockClearance,
  computeNonTabDockBottomOffset,
} from '../state/bottomOverlayInsetsLogic';
import {
  BRAND_FONTS,
  IS_IOS,
  designFoundations as f,
  getElevationStyle,
  useVaDunuTheme,
} from '../theme/tokens';

const TAB_BAR_HEIGHT = IS_IOS ? 49 : 76;
const FALLBACK_DOCK_HEIGHT = 58;

function pickPrimaryTimer(timers: WebKitchenTimer[]): WebKitchenTimer | null {
  if (timers.length === 0) return null;
  const completed = timers.find((timer) => timer.completed);
  if (completed) return completed;
  const running = timers
    .filter((timer) => timer.running)
    .sort((a, b) => a.remainingSeconds - b.remainingSeconds);
  if (running.length > 0) return running[0];
  return timers[0];
}

function pickCookPillTimer(
  timers: WebKitchenTimer[],
  currentSessionKey: string,
  currentStepIdx: number,
): WebKitchenTimer | null {
  if (timers.length === 0) return null;
  const isCurrentStep = (timer: WebKitchenTimer) =>
    timer.cookMeta?.sessionKey === currentSessionKey && timer.cookMeta?.stepIndex === currentStepIdx;
  const others = timers.filter((timer) => !isCurrentStep(timer));
  const pool = others.length > 0 ? others : timers;
  return pickPrimaryTimer(pool);
}

export function CookModeTimerPill({
  currentSessionKey,
  currentStepIdx,
}: {
  currentSessionKey: string;
  currentStepIdx: number;
}) {
  const t = useVaDunuTheme();
  const { timers, openTimerSheet } = useKitchenTimers();

  const featuredTimer = useMemo(
    () => pickCookPillTimer(timers, currentSessionKey, currentStepIdx),
    [timers, currentSessionKey, currentStepIdx],
  );

  const otherActiveSteps = useMemo(
    () =>
      timers
        .filter(
          (timer) =>
            timer.cookMeta?.sessionKey === currentSessionKey &&
            timer.cookMeta.stepIndex !== currentStepIdx &&
            timer.running &&
            !timer.completed,
        )
        .map((timer) => (timer.cookMeta?.stepIndex ?? 0) + 1)
        .sort((a, b) => a - b),
    [timers, currentSessionKey, currentStepIdx],
  );

  const otherExpiredSteps = useMemo(
    () =>
      timers
        .filter(
          (timer) =>
            timer.cookMeta?.sessionKey === currentSessionKey &&
            timer.cookMeta.stepIndex !== currentStepIdx &&
            timer.completed,
        )
        .map((timer) => (timer.cookMeta?.stepIndex ?? 0) + 1)
        .sort((a, b) => a - b),
    [timers, currentSessionKey, currentStepIdx],
  );

  if (timers.length === 0 || !featuredTimer) return null;

  const timeLabel = featuredTimer.completed
    ? 'Done'
    : formatCompactTimerSeconds(featuredTimer.remainingSeconds);

  return (
    <View style={styles.cookPillWrap}>
      <AdaptivePressable
        accessibilityRole="button"
        accessibilityLabel={`Kitchen timers (${timers.length}). ${featuredTimer.label}: ${
          featuredTimer.completed
            ? 'Done. Check the food before moving on.'
            : formatTimerRemainingForSpeech(featuredTimer.remainingSeconds)
        }. Tap to manage all kitchen timers.`}
        onPress={() => {
          triggerHaptic('light');
          openTimerSheet();
        }}
        style={({ pressed }) => [
          styles.cookPillBtn,
          {
            minHeight: t.minTapHeight,
            backgroundColor: t.bgForestElevated,
            borderColor: featuredTimer.completed ? t.accent : t.borderOnForest,
            opacity: pressed ? 0.88 : 1,
          },
        ]}
      >
        <View style={styles.cookPillLeft}>
          <View
            style={[
              styles.cookPillDot,
              {
                backgroundColor: featuredTimer.completed
                  ? t.accent
                  : featuredTimer.running
                    ? t.accentOnForest
                    : t.textOnForestMuted,
              },
            ]}
          />
          <VaText role="label" tone="onForest" numberOfLines={1} style={{ flexShrink: 1 }}>
            {`Timers (${timers.length}) · ${featuredTimer.label}`}
          </VaText>
          <VaText
            role="label"
            tone={featuredTimer.completed ? 'accentOnForest' : 'onForest'}
            tabular
            style={{ flexShrink: 0 }}
          >
            {timeLabel}
          </VaText>
        </View>
        <Ionicons name="chevron-down" size={f.icon.size.lg} color={t.textOnForestMuted} />
      </AdaptivePressable>

      {otherActiveSteps.length > 0 && (
        <VaText role="small" tone="onForestMuted">
          {otherActiveSteps.length === 1 ? 'Timer running on step' : 'Timers running on steps'}{' '}
          {otherActiveSteps.join(', ')}
        </VaText>
      )}

      {otherExpiredSteps.length > 0 && (
        <VaText role="small" tone="onForest" accessibilityLiveRegion="polite">
          {otherExpiredSteps.length === 1 ? 'Timer finished on step' : 'Timers finished on steps'}{' '}
          {otherExpiredSteps.join(', ')}. Check the food.
        </VaText>
      )}
    </View>
  );
}

export function MobileTimerDock() {
  const t = useVaDunuTheme();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const segments = useSegments();
  const { bottomBarHeight, setDockClearance } = useBottomOverlayInsets();
  const [measuredDockHeight, setMeasuredDockHeight] = useState(0);
  const {
    timers,
    toggleTimer,
    resetTimer,
    removeTimer,
    timerSheetOpen,
    setTimerSheetOpen,
    timerVoiceCues,
    setTimerVoiceCues,
  } = useKitchenTimers();

  const inCookMode =
    pathname === '/cook' ||
    pathname.startsWith('/cook/') ||
    segments[0] === 'cook';

  const onTabRoute =
    segments[0] === '(tabs)' ||
    pathname === '/' ||
    pathname === '/clock' ||
    pathname === '/forge' ||
    pathname === '/partners';

  const orderedTimers = useMemo(() => {
    const completed = timers.filter((timer) => timer.completed);
    const active = timers.filter((timer) => !timer.completed);
    return [...completed, ...active];
  }, [timers]);

  const primaryTimer = useMemo(() => pickPrimaryTimer(timers), [timers]);
  const completedCount = useMemo(
    () => timers.filter((timer) => timer.completed).length,
    [timers]
  );

  const hasVisibleDock = timers.length > 0 && !inCookMode;
  const nextDockClearance = computeDockClearance({
    visible: hasVisibleDock,
    measuredHeight: measuredDockHeight,
    fallbackHeight: Math.max(t.minTapHeight, FALLBACK_DOCK_HEIGHT),
    gap: f.space.sm,
  });

  useEffect(() => {
    setDockClearance(nextDockClearance);
  }, [nextDockClearance, setDockClearance]);

  useEffect(() => {
    return () => {
      setDockClearance(0);
    };
  }, [setDockClearance]);

  useEffect(() => {
    if (timers.length === 0 && timerSheetOpen) {
      setTimerSheetOpen(false);
    }
  }, [timers.length, timerSheetOpen, setTimerSheetOpen]);

  if (timers.length === 0 || !primaryTimer) {
    return null;
  }

  const dockBottomOffset = onTabRoute
    ? TAB_BAR_HEIGHT + insets.bottom + f.space.sm
    : computeNonTabDockBottomOffset({
        bottomInset: insets.bottom,
        bottomBarHeight,
        baseMargin: f.space.md,
        gap: f.space.sm,
      });

  const primaryElapsed =
    primaryTimer.totalSeconds > 0
      ? Math.min(1, Math.max(0, 1 - primaryTimer.remainingSeconds / primaryTimer.totalSeconds))
      : 1;

  const barSubtitle = primaryTimer.completed
    ? completedCount > 1
      ? `${completedCount} timers done · Check the food before moving on.`
      : 'Check the food before moving on.'
    : timers.length > 1
      ? `${primaryTimer.recipeTitle} · +${timers.length - 1} more`
      : primaryTimer.recipeTitle;

  return (
    <>
      {/* Persistent Floating Multi-Timer Bar (hidden in Cook Mode where CookModeTimerPill opens this sheet) */}
      {!inCookMode && (
      <View
        pointerEvents="box-none"
        onLayout={(event) => {
          const nextHeight = Math.round(event.nativeEvent.layout.height);
          if (nextHeight > 0 && nextHeight !== measuredDockHeight) {
            setMeasuredDockHeight(nextHeight);
          }
        }}
        style={[
          styles.floatingContainer,
          {
            bottom: dockBottomOffset,
            zIndex: f.zIndex.timerDock,
          },
        ]}
      >
        <AdaptivePressable
          accessibilityRole="button"
          accessibilityLabel={`Active kitchen timers (${timers.length}). ${primaryTimer.label}: ${
            primaryTimer.completed
              ? 'Done. Check the food before moving on.'
              : formatTimerRemainingForSpeech(primaryTimer.remainingSeconds)
          }. Tap to manage timers.`}
          onPress={() => {
            triggerHaptic('light');
            setTimerSheetOpen(true);
          }}
          style={({ pressed }) => [
            styles.floatingBar,
            {
              minHeight: Math.max(t.minTapHeight, FALLBACK_DOCK_HEIGHT),
              borderRadius: t.cardRadius,
              backgroundColor: t.bgForest,
              borderWidth: primaryTimer.completed ? 2 : 1,
              borderColor: primaryTimer.completed ? t.accent : t.borderOnForest,
              opacity: pressed ? 0.92 : 1,
            },
            getElevationStyle('floating', t.mode),
          ]}
        >
          <View style={styles.floatingBarRow}>
            <View
              style={[
                styles.floatingIconBadge,
                {
                  backgroundColor: primaryTimer.completed ? t.accent : t.surfaceOnForest,
                },
              ]}
            >
              <Ionicons
                name={primaryTimer.completed ? 'notifications' : 'timer-outline'}
                size={f.icon.size.lg}
                color={primaryTimer.completed ? t.accentInk : t.accentOnForest}
              />
            </View>

            <View style={styles.floatingCopy}>
              <View style={styles.floatingTitleRow}>
                <VaText
                  role="label"
                  tone="onForest"
                  numberOfLines={1}
                  style={{ flexShrink: 1 }}
                >
                  {primaryTimer.label}
                </VaText>
                {primaryTimer.completed ? (
                  <View style={[styles.inlineDonePill, { backgroundColor: t.accent }]}>
                    <VaText
                      role="caption"
                      tone="accentInk"
                      style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
                    >
                      Done
                    </VaText>
                  </View>
                ) : !primaryTimer.running ? (
                  <View style={[styles.inlineStatusPill, { backgroundColor: t.surfaceOnForest }]}>
                    <VaText role="caption" tone="onForestMuted">
                      Paused
                    </VaText>
                  </View>
                ) : null}
              </View>
              <VaText role="caption" tone="onForestMuted" numberOfLines={1}>
                {barSubtitle}
              </VaText>
            </View>

            <View style={styles.floatingRight}>
              <VaText
                role="numeric"
                tone={primaryTimer.completed ? 'accentOnForest' : 'onForest'}
                tabular
              >
                {formatCompactTimerSeconds(primaryTimer.remainingSeconds)}
              </VaText>
              <View
                style={[
                  styles.countChip,
                  {
                    backgroundColor: t.surfaceOnForest,
                    borderColor: t.borderOnForest,
                  },
                ]}
              >
                {timers.length > 1 ? (
                  <VaText role="caption" tone="onForest" tabular>
                    {timers.length}
                  </VaText>
                ) : null}
                <Ionicons name="chevron-up" size={f.icon.size.md} color={t.textOnForest} />
              </View>
            </View>
          </View>

          <View style={[styles.barTrack, { backgroundColor: t.borderOnForest }]}>
            <View
              style={[
                styles.barTrackFill,
                {
                  width: `${primaryElapsed * 100}%`,
                  backgroundColor: primaryTimer.completed ? t.accent : t.accentOnForest,
                },
              ]}
            />
          </View>
        </AdaptivePressable>
      </View>
      )}

      {/* Interactive Multi-Timer Bottom Sheet */}
      <AdaptiveSheet
        visible={timerSheetOpen}
        onClose={() => setTimerSheetOpen(false)}
        title={`Active kitchen timers (${timers.length})`}
        tone="forest"
        closeAccessibilityLabel="Close timers"
        headerAction={
          <AdaptivePressable
            accessibilityRole="button"
            accessibilityLabel={
              timerVoiceCues
                ? 'Mute spoken timer completion cues'
                : 'Enable spoken timer completion cues'
            }
            accessibilityState={{ selected: timerVoiceCues }}
            onPress={() => {
              triggerHaptic('light');
              setTimerVoiceCues(!timerVoiceCues);
            }}
            style={({ pressed }) => [
              styles.headerIconBtn,
              {
                minWidth: t.minTapHeight,
                minHeight: t.minTapHeight,
                backgroundColor: timerVoiceCues ? t.surfaceOnForest : 'transparent',
                borderColor: t.borderOnForest,
                opacity: pressed ? 0.78 : 1,
              },
            ]}
          >
            <Ionicons
              name={timerVoiceCues ? 'volume-high-outline' : 'volume-mute-outline'}
              size={f.icon.size.lg}
              color={timerVoiceCues ? t.textOnForest : t.textOnForestMuted}
            />
          </AdaptivePressable>
        }
      >
        {orderedTimers.map((timer) => {
                const elapsed =
                  timer.totalSeconds > 0
                    ? Math.min(1, Math.max(0, 1 - timer.remainingSeconds / timer.totalSeconds))
                    : 1;
                const stateLabel = timer.completed
                  ? 'Done'
                  : timer.running
                    ? 'Running'
                    : 'Paused';

                return (
                  <View
                    key={timer.id}
                    style={[
                      styles.timerCard,
                      {
                        backgroundColor: t.bgForestElevated,
                        borderRadius: t.cardRadius,
                        borderWidth: timer.completed ? 2 : 1,
                        borderColor: timer.completed ? t.accent : t.borderOnForest,
                      },
                    ]}
                  >
                    <View style={styles.cardHeaderRow}>
                      <View style={{ flex: 1, gap: 2 }}>
                        <VaText role="bodyStrong" tone="onForest">
                          {timer.label}
                        </VaText>
                        <VaText role="caption" tone="onForestMuted">
                          {timer.recipeTitle}
                        </VaText>
                      </View>

                      {timer.completed ? (
                        <View
                          style={[
                            styles.doneBadge,
                            { backgroundColor: t.accent, borderRadius: f.radius.sm },
                          ]}
                        >
                          <Ionicons name="notifications" size={f.icon.size.sm} color={t.accentInk} />
                          <VaText
                            role="caption"
                            tone="accentInk"
                            style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
                          >
                            Done
                          </VaText>
                        </View>
                      ) : (
                        <View
                          style={[
                            styles.stateBadge,
                            { backgroundColor: t.bgForest, borderRadius: f.radius.sm },
                          ]}
                        >
                          <VaText
                            role="caption"
                            tone="onForestMuted"
                            style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
                          >
                            {stateLabel}
                          </VaText>
                        </View>
                      )}
                    </View>

                    {timer.completed ? (
                      <View style={styles.completedReadoutRow}>
                        <VaText
                          role="timer"
                          tone="onForest"
                          tabular
                          accessibilityLabel={`${timer.label}: 0 seconds remaining`}
                        >
                          0:00
                        </VaText>
                        <VaText
                          role="small"
                          tone="onForestMuted"
                          align="right"
                          style={{ flex: 1 }}
                        >
                          Check the food before moving on.
                        </VaText>
                      </View>
                    ) : (
                      <>
                        <VaText
                          role="timer"
                          tone="onForest"
                          tabular
                          accessibilityLabel={`${timer.label}: ${formatTimerRemainingForSpeech(
                            timer.remainingSeconds
                          )}`}
                        >
                          {formatCompactTimerSeconds(timer.remainingSeconds)}
                        </VaText>
                        <VaCulinaryProgressBar
                          progress={elapsed}
                          forest
                          height={6}
                          showEmber={false}
                          accessibilityLabel={`${timer.label} ${Math.round(elapsed * 100)}% elapsed`}
                        />
                      </>
                    )}

                    {timer.completed ? (
                      <View style={styles.controlsRow}>
                        <AdaptivePressable
                          accessibilityRole="button"
                          accessibilityLabel={`Reset ${timer.label} timer`}
                          onPress={() => resetTimer(timer.id)}
                          style={({ pressed }) => [
                            styles.controlBtn,
                            {
                              minHeight: t.minTapHeight,
                              borderRadius: f.radius.md,
                              backgroundColor: t.bgForest,
                              borderWidth: 1,
                              borderColor: t.borderOnForest,
                              opacity: pressed ? 0.8 : 1,
                            },
                          ]}
                        >
                          <Ionicons name="refresh" size={f.icon.size.lg} color={t.textOnForest} />
                          <VaText role="label" tone="onForest">
                            Reset
                          </VaText>
                        </AdaptivePressable>

                        <AdaptivePressable
                          accessibilityRole="button"
                          accessibilityLabel={`Dismiss ${timer.label} timer`}
                          onPress={() => removeTimer(timer.id)}
                          style={({ pressed }) => [
                            styles.controlBtn,
                            {
                              minHeight: t.minTapHeight,
                              borderRadius: f.radius.md,
                              backgroundColor: t.accent,
                              opacity: pressed ? 0.85 : 1,
                            },
                          ]}
                        >
                          <Ionicons name="checkmark" size={f.icon.size.lg} color={t.accentInk} />
                          <VaText role="label" tone="accentInk">
                            Dismiss
                          </VaText>
                        </AdaptivePressable>
                      </View>
                    ) : (
                      <View style={styles.controlsRowCompact}>
                        <AdaptivePressable
                          accessibilityRole="button"
                          accessibilityLabel={`${timer.running ? 'Pause' : 'Resume'} ${timer.label} timer`}
                          onPress={() => toggleTimer(timer.id)}
                          style={({ pressed }) => [
                            styles.controlBtn,
                            {
                              minHeight: t.minTapHeight,
                              borderRadius: f.radius.md,
                              backgroundColor: t.bgForest,
                              opacity: pressed ? 0.8 : 1,
                            },
                          ]}
                        >
                          <Ionicons
                            name={timer.running ? 'pause' : 'play'}
                            size={f.icon.size.lg}
                            color={t.textOnForest}
                          />
                          <VaText role="label" tone="onForest">
                            {timer.running ? 'Pause' : 'Resume'}
                          </VaText>
                        </AdaptivePressable>

                        <AdaptivePressable
                          accessibilityRole="button"
                          accessibilityLabel={`Reset ${timer.label} timer`}
                          onPress={() => resetTimer(timer.id)}
                          style={({ pressed }) => [
                            styles.controlBtn,
                            {
                              minHeight: t.minTapHeight,
                              borderRadius: f.radius.md,
                              backgroundColor: t.bgForest,
                              opacity: pressed ? 0.8 : 1,
                            },
                          ]}
                        >
                          <Ionicons name="refresh" size={f.icon.size.lg} color={t.textOnForest} />
                          <VaText role="label" tone="onForest">
                            Reset
                          </VaText>
                        </AdaptivePressable>

                        <AdaptivePressable
                          accessibilityRole="button"
                          accessibilityLabel={`Dismiss ${timer.label} timer`}
                          onPress={() => removeTimer(timer.id)}
                          style={({ pressed }) => [
                            styles.controlBtn,
                            {
                              minHeight: t.minTapHeight,
                              borderRadius: f.radius.md,
                              backgroundColor: t.bgForest,
                              opacity: pressed ? 0.8 : 1,
                            },
                          ]}
                        >
                          <Ionicons name="close" size={f.icon.size.lg} color={t.textOnForest} />
                          <VaText role="label" tone="onForest">
                            Dismiss
                          </VaText>
                        </AdaptivePressable>
                      </View>
                    )}
                  </View>
                );
              })}
      </AdaptiveSheet>
    </>
  );
}

const styles = StyleSheet.create({
  floatingContainer: {
    position: 'absolute',
    left: f.space.lg,
    right: f.space.lg,
  },
  floatingBar: {
    overflow: 'hidden',
  },
  floatingBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: f.space.md,
    paddingHorizontal: f.space.md,
    paddingVertical: f.space.sm + 2,
  },
  floatingIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingCopy: {
    flex: 1,
    gap: 2,
  },
  floatingTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: f.space.sm,
  },
  inlineDonePill: {
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: f.radius.sm,
  },
  inlineStatusPill: {
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: f.radius.sm,
  },
  floatingRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: f.space.sm,
  },
  countChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: f.radius.md,
    borderWidth: 1,
  },
  barTrack: {
    height: 3,
    width: '100%',
    overflow: 'hidden',
  },
  barTrackFill: {
    height: '100%',
  },
  headerIconBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: f.radius.xl,
    borderWidth: 1,
  },
  timerCard: {
    padding: f.space.lg,
    gap: f.space.md,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: f.space.md,
  },
  doneBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  stateBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  completedReadoutRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: f.space.md,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: f.space.md,
    paddingTop: f.space.xs,
  },
  controlsRowCompact: {
    flexDirection: 'row',
    gap: f.space.sm,
    paddingTop: f.space.xs,
  },
  controlBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: f.space.sm,
  },
  cookPillWrap: {
    paddingHorizontal: f.space.lg,
    paddingTop: f.space.sm + 2,
    gap: f.space.xs,
  },
  cookPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: f.space.sm,
    paddingHorizontal: f.space.md + 2,
    paddingVertical: f.space.sm,
    borderRadius: f.radius.xl,
    borderWidth: 1,
  },
  cookPillLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: f.space.sm,
  },
  cookPillDot: {
    width: 8,
    height: 8,
    borderRadius: f.radius.sm,
  },
});
