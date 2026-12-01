import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  buildOrchestratedDinnerPlan,
  DINNER_PRESETS,
  formatClockFromOffset,
  formatMinutesReadable,
  formatTimerSeconds,
  getProvidersForHub,
  RECIPE_BY_ID,
  type DinnerDishSelection,
} from '@va-dunu/core';
import {
  AdaptiveButton,
  AdaptiveCard,
  AdaptiveSegmentedControl,
  sharedNativeStyles,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import { useAppState } from '@/src/state/AppStateContext';
import { BRAND_FONTS, IS_ANDROID, useVaDunuTheme } from '@/src/theme/tokens';

const LANE_COLORS = ['#D43E1C', '#2A8F63', '#C97A26', '#4A7BA7'];

export default function DinnerClockTabScreen() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const { hub, startTimer, setPendingGroceryRequest } = useAppState();

  const [presetId, setPresetId] = useState(DINNER_PRESETS[0].id);
  const [selections, setSelections] = useState<DinnerDishSelection[]>(DINNER_PRESETS[0].dishes);
  const [guests, setGuests] = useState(DINNER_PRESETS[0].defaultGuests);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState<'1' | '30' | '120'>('30');

  const plan = useMemo(
    () => buildOrchestratedDinnerPlan(selections, guests, hub.defaultUnit),
    [selections, guests, hub.defaultUnit]
  );

  const totalSeconds = plan.totalLeadMinutes * 60;
  const [remainingSeconds, setRemainingSeconds] = useState(totalSeconds);

  useEffect(() => {
    if (!running) setRemainingSeconds(totalSeconds);
  }, [totalSeconds, running]);

  useEffect(() => {
    if (!running) return;
    const mult = Number(speed);
    const id = setInterval(() => {
      setRemainingSeconds((prev) => {
        const next = Math.max(0, prev - mult);
        if (next === 0) {
          setRunning(false);
          triggerHaptic('success');
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, speed]);

  const minsBeforeServe = remainingSeconds / 60;
  const elapsedPct =
    totalSeconds > 0 ? Math.min(100, Math.max(0, ((totalSeconds - remainingSeconds) / totalSeconds) * 100)) : 0;

  const activePhases = useMemo(
    () =>
      plan.phases.filter(
        (p) => minsBeforeServe <= p.startBeforeServe + 0.01 && minsBeforeServe > p.endBeforeServe
      ),
    [plan.phases, minsBeforeServe]
  );

  const primaryGrocer = getProvidersForHub(hub.id)[0];

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: t.bgPage }}
      contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 44 }}
    >
      {/* Curated Multi-Dish Blueprints */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {DINNER_PRESETS.map((p) => {
          const active = p.id === presetId;
          return (
            <Pressable
              key={p.id}
              onPress={() => {
                triggerHaptic('light');
                setRunning(false);
                setPresetId(p.id);
                setSelections(p.dishes);
                setGuests(p.defaultGuests);
              }}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 9,
                borderRadius: IS_ANDROID ? 20 : 10,
                backgroundColor: active ? t.bgForest : t.bgSurface,
                borderWidth: 1,
                borderColor: active ? t.bgForest : t.borderSubtle,
              }}
            >
              <Text
                style={{
                  fontFamily: BRAND_FONTS.bodySemiBold,
                  fontSize: 13,
                  color: active ? '#FFFFFF' : t.textPrimary,
                }}
              >
                {p.name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Live Master Dinner Clock Deck */}
      <AdaptiveCard forest style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12.5, color: t.textOnForestMuted }}>
              Start {formatClockFromOffset(19, 0, -plan.totalLeadMinutes)} · Serve hot 7:00 PM
            </Text>
            <Text
              style={[
                { fontFamily: BRAND_FONTS.displayBold, fontSize: 40, color: '#F6F6F2', marginTop: 2 },
                sharedNativeStyles.tabular,
              ]}
            >
              {remainingSeconds === 0 ? 'SERVE HOT' : `T-${formatTimerSeconds(remainingSeconds)}`}
            </Text>
            {plan.minutesSavedByKits > 0 && (
              <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 12.5, color: '#45B37C' }}>
                Box Kits shave {formatMinutesReadable(plan.minutesSavedByKits)} off dinner
              </Text>
            )}
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <AdaptiveButton
            style={{ flex: 1 }}
            fullWidth
            label={running ? 'Pause clock' : 'Start dinner clock'}
            onPress={() => setRunning((r) => !r)}
            icon={<Ionicons name={running ? 'pause' : 'play'} size={16} color="#FFFFFF" />}
          />
          <AdaptiveButton
            variant="secondary"
            label="Reset"
            onPress={() => {
              setRunning(false);
              setRemainingSeconds(totalSeconds);
            }}
          />
        </View>

        <AdaptiveSegmentedControl
          inverted
          value={speed}
          onChange={setSpeed}
          options={[
            { value: '1', label: '1x live' },
            { value: '30', label: '30x sim' },
            { value: '120', label: '120x sim' },
          ]}
        />

        {/* Synchronized Multi-Track Gantt Lanes */}
        <View style={{ gap: 10, paddingTop: 6 }}>
          {plan.dishes.map((entry, idx) => {
            const lanePhases = plan.phases.filter((p) => p.recipeId === entry.recipe.id);
            const laneColor = LANE_COLORS[idx % LANE_COLORS.length];
            const hasKit = Boolean(RECIPE_BY_ID[entry.recipe.id]?.kitMode);
            return (
              <View key={entry.recipe.id} style={{ gap: 5 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13.5, color: '#F6F6F2' }}>
                    {entry.recipe.title}
                  </Text>
                  {hasKit && (
                    <Pressable
                      onPress={() => {
                        triggerHaptic('light');
                        setRunning(false);
                        setSelections((prev) =>
                          prev.map((s) =>
                            s.recipeId === entry.recipe.id
                              ? { ...s, mode: s.mode === 'kit' ? 'scratch' : 'kit' }
                              : s
                          )
                        );
                      }}
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        borderRadius: 6,
                        backgroundColor: t.bgForestElevated,
                        borderWidth: 1,
                        borderColor: t.borderOnForest,
                      }}
                    >
                      <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 11.5, color: '#F39A82' }}>
                        {entry.mode === 'kit' ? 'Box kit · Tap for scratch' : 'Scratch · Tap for kit'}
                      </Text>
                    </Pressable>
                  )}
                </View>

                <View
                  style={{
                    height: 28,
                    borderRadius: 6,
                    backgroundColor: 'rgba(246, 246, 242, 0.08)',
                    overflow: 'hidden',
                    position: 'relative',
                  }}
                >
                  {lanePhases.map((phase) => {
                    const leftPct =
                      ((plan.totalLeadMinutes - phase.startBeforeServe) / plan.totalLeadMinutes) * 100;
                    const widthPct = Math.max(5, (phase.durationMinutes / plan.totalLeadMinutes) * 100);
                    const isDone = minsBeforeServe <= phase.endBeforeServe;
                    return (
                      <View
                        key={phase.id}
                        style={{
                          position: 'absolute',
                          top: 3,
                          bottom: 3,
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          borderRadius: 4,
                          backgroundColor: isDone ? 'rgba(246,246,242,0.18)' : laneColor,
                          paddingHorizontal: 4,
                          justifyContent: 'center',
                        }}
                      >
                        <Text numberOfLines={1} style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 10, color: '#FFFFFF' }}>
                          {phase.stepTitle}
                        </Text>
                      </View>
                    );
                  })}
                  <View
                    style={{
                      position: 'absolute',
                      top: 0,
                      bottom: 0,
                      left: `${elapsedPct}%`,
                      width: 2,
                      backgroundColor: '#FFFFFF',
                    }}
                  />
                </View>
              </View>
            );
          })}
        </View>

        {/* Active Burners Right Now */}
        {activePhases.length > 0 && (
          <View style={{ gap: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: t.borderOnForest }}>
            <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13.5, color: '#45B37C' }}>
              Active right now ({activePhases.length} {activePhases.length === 1 ? 'pot' : 'pots'})
            </Text>
            {activePhases.map((phase) => (
              <View
                key={phase.id}
                style={{
                  padding: 12,
                  borderRadius: 10,
                  backgroundColor: t.bgForestElevated,
                  gap: 4,
                }}
              >
                <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 14, color: '#F6F6F2' }}>
                  {phase.recipeTitle}: {phase.stepTitle}
                </Text>
                <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, color: t.textOnForestMuted }}>
                  {phase.instruction}
                </Text>
                {phase.timerMinutes && (
                  <Pressable
                    onPress={() => startTimer(phase.stepTitle, phase.recipeTitle, phase.timerMinutes!)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 }}
                  >
                    <Ionicons name="timer-outline" size={15} color="#F39A82" />
                    <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13, color: '#F39A82' }}>
                      Start {phase.timerMinutes}m timer
                    </Text>
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        )}
      </AdaptiveCard>

      {/* Unified Arithmetic-Merged Fresh Manifest + One-Tap Instacart / Grocer Delivery */}
      <AdaptiveCard style={{ gap: 12 }}>
        <View style={{ gap: 4 }}>
          <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 19, color: t.textPrimary }}>
            Unified fresh manifest ({guests} guests)
          </Text>
          <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, color: t.textMuted }}>
            Arithmetic unit merging in {hub.defaultUnit === 'metric' ? 'metric' : 'U.S.'} units
            {plan.mergedLinesCount > 0 ? ` · ${plan.mergedLinesCount} shared lines summed` : ''}.
          </Text>
        </View>

        <AdaptiveButton
          fullWidth
          label={`Order via ${primaryGrocer.name}`}
          onPress={() => {
            setPendingGroceryRequest({
              mode: 'shopping_list',
              title: `Va Dunu Dinner Table (${selections.length} dishes · ${guests} guests)`,
              servings: guests,
              cookTimeMinutes: plan.totalLeadMinutes,
              defaultKitProductId: plan.recommendedKitProductIds[0],
              items: plan.consolidatedIngredients.map((ing) => ({
                name: ing.name,
                quantity: 1,
                unit: 'each',
                displayAmount: ing.amountSummary,
                marketSection: ing.marketSection,
                sourceLabel: ing.sourceDishes.join(' + '),
              })),
            });
            router.push('/grocery');
          }}
          icon={<Ionicons name="cart-outline" size={17} color="#FFFFFF" />}
        />

        <View>
          {plan.consolidatedIngredients.slice(0, 12).map((ing, idx) => (
            <View
              key={`${ing.marketSection}-${ing.name}`}
              style={{
                paddingVertical: 9,
                borderBottomWidth: idx < Math.min(12, plan.consolidatedIngredients.length) - 1 ? t.separatorWidth : 0,
                borderBottomColor: t.borderSubtle,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                <Text style={{ fontFamily: ing.mergedAcrossDishes ? BRAND_FONTS.bodySemiBold : BRAND_FONTS.bodyRegular, fontSize: 14, color: t.textPrimary, flex: 1 }}>
                  {ing.name}
                </Text>
                <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 14, color: t.accent }, sharedNativeStyles.tabular]}>
                  {ing.amountSummary}
                </Text>
              </View>
              <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12, color: t.textMuted, marginTop: 2 }}>
                {ing.sourceDishes.join(', ')}
                {ing.mergedAcrossDishes && ing.breakdownNote ? ` · Summed (${ing.breakdownNote})` : ''}
              </Text>
            </View>
          ))}
        </View>
      </AdaptiveCard>
    </ScrollView>
  );
}
