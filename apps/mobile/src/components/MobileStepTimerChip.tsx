import React from 'react';
import {  } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatCompactTimerSeconds } from '@va-dunu/core';
import { AdaptivePressable, VaText } from './NativePrimitives';
import { useKitchenTimers } from '../state/appState';
import { designFoundations as f, useVaDunuTheme } from '../theme/tokens';

export type MobileStepTimerChipSurface = 'forest' | 'paper';

export interface MobileStepTimerChipProps {
  recipeTitle: string;
  timerLabel: string;
  timerMinutes: number;
  onStartTimer: (label: string, recipeTitle: string, minutes: number) => void;
  surface: MobileStepTimerChipSurface;
}

export function MobileStepTimerChip({
  recipeTitle,
  timerLabel,
  timerMinutes,
  onStartTimer,
  surface,
}: MobileStepTimerChipProps) {
  const t = useVaDunuTheme();
  const { timers, openTimerSheet } = useKitchenTimers();
  const activeTimer = timers.find(
    (item) => item.recipeTitle === recipeTitle && item.label === timerLabel
  );
  const isRunningOrDone = Boolean(activeTimer && (activeTimer.running || activeTimer.completed));
  const chipLabel = activeTimer
    ? activeTimer.completed
      ? 'Done · 0:00'
      : `${activeTimer.running ? 'Running' : 'Paused'} · ${formatCompactTimerSeconds(
          activeTimer.remainingSeconds
        )}`
    : `Start ${timerMinutes}m timer`;

  const isForest = surface === 'forest';
  const backgroundColor = isRunningOrDone ? t.accent : isForest ? t.surfaceOnForest : t.accentSoft;
  const borderWidth = isForest ? 1 : activeTimer && !isRunningOrDone ? 1 : 0;
  const borderColor = isForest ? (isRunningOrDone ? t.accent : t.borderOnForest) : t.accent;
  const iconColor = isRunningOrDone ? t.accentInk : isForest ? t.accentOnForest : t.accent;
  const textTone = isRunningOrDone ? 'accentInk' : isForest ? 'accentOnForest' : 'accent';

  return (
    <AdaptivePressable
      accessibilityRole="button"
      accessibilityLabel={
        activeTimer
          ? `${timerLabel} timer ${chipLabel}. Tap to manage active timers.`
          : `Start ${timerMinutes} minute timer for ${timerLabel}`
      }
      onPress={() => {
        if (activeTimer) {
          openTimerSheet();
        } else {
          onStartTimer(timerLabel, recipeTitle, timerMinutes);
        }
      }}
      style={({ pressed }) => ({
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: f.space.xs,
        marginTop: f.space.xs,
        minHeight: t.minTapHeight,
        paddingHorizontal: f.space.md,
        borderRadius: f.radius.md,
        backgroundColor,
        borderWidth,
        borderColor,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <Ionicons
        name={activeTimer?.completed ? 'notifications' : 'timer-outline'}
        size={f.icon.size.md}
        color={iconColor}
      />
      <VaText role="label" tone={textTone} tabular>
        {chipLabel}
      </VaText>
    </AdaptivePressable>
  );
}
