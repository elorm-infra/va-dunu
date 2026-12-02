import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  buildOrchestratedDinnerPlan,
  DINNER_PRESETS,
  DinnerClock,
  type ClockSpeed,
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

const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const LANE_COLORS = ['#D43E1C', '#2A8F63', '#C97A26', '#4A7BA7'];

export default function DinnerClockTabScreen() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const { hub, startTimer, setPendingGroceryRequest } = useAppState();

  const [presetId, setPresetId] = useState(DINNER_PRESETS[0].id);
  const [selections, setSelections] = useState<DinnerDishSelection[]>(DINNER_PRESETS[0].dishes);
  const [guests, setGuests] = useState(DINNER_PRESETS[0].defaultGuests);
  const [serveTime, setServeTime] = useState('19:00');
  const [draftTime, setDraftTime] = useState(serveTime);
  const validTime = CLOCK_TIME.test(draftTime);
  const [serveHour, serveMinute] = serveTime.split(':').map(Number);

  const plan = useMemo(
    () => buildOrchestratedDinnerPlan(selections, guests, hub.defaultUnit),
    [selections, guests, hub.defaultUnit]
  );

  const totalSeconds = plan.totalLeadMinutes * 60;
  const clock = useMemo(() => new DinnerClock(totalSeconds), [totalSeconds]);
  const { remainingSeconds, running, speed } = useSyncExternalStore(clock.subscribe, clock.getSnapshot);

  useEffect(() => {
    if (remainingSeconds === 0) triggerHaptic('success');
  }, [remainingSeconds]);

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
                clock.reset();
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

      <AdaptiveCard style={{ gap: 10 }}>
        <Text style={{ color: t.textPrimary, fontFamily: BRAND_FONTS.bodySemiBold }}>People eating</Text>
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          <AdaptiveButton label="−" variant="secondary" disabled={guests <= 1} onPress={() => setGuests(guests - 1)} />
          <Text style={{ color: t.textPrimary }}>{guests} {guests === 1 ? 'person' : 'people'}</Text>
          <AdaptiveButton label="+" variant="secondary" disabled={guests >= 40} onPress={() => setGuests(guests + 1)} />
        </View>
        <Text style={{ color: t.textPrimary, fontFamily: BRAND_FONTS.bodySemiBold }}>Serve at (24-hour time)</Text>
        <TextInput
          value={draftTime}
          accessibilityLabel="Serve at (24-hour time)"
          placeholder="19:00"
          maxLength={5}
          onChangeText={value => {
            setDraftTime(value);
            if (CLOCK_TIME.test(value)) setServeTime(value);
          }}
          style={{ color: t.textPrimary, borderColor: t.borderSubtle, borderWidth: 1, padding: 10, borderRadius: 8 }}
        />
        {!validTime && <Text style={{ color: t.textMuted }}>Enter a time from 00:00 to 23:59.</Text>}
      </AdaptiveCard>

      {plan.preparedIngredients.length > 0 && (
        <Text style={{ color: t.textMuted }}>
          Before starting the clock, have {plan.preparedIngredients.join(', ')} ready.
          Their preparation time is outside this schedule.
        </Text>
      )}

      {/* Live Master Dinner Clock Deck */}
      <AdaptiveCard forest style={{ gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12.5, color: t.textOnForestMuted }}>
              Start {formatClockFromOffset(serveHour, serveMinute, -plan.totalLeadMinutes)} · Serve hot {formatClockFromOffset(serveHour, serveMinute, 0)}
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
            label={running ? 'Pause clock' : remainingSeconds > 0 && remainingSeconds < totalSeconds ? 'Resume clock' : speed === 1 ? 'Start dinner clock' : 'Start rehearsal'}
            onPress={() => clock.toggle()}
            icon={<Ionicons name={running ? 'pause' : 'play'} size={16} color="#FFFFFF" />}
          />
          <AdaptiveButton
            variant="secondary"
            label="Reset"
            onPress={() => {
              clock.reset();
            }}
          />
        </View>

        <AdaptiveSegmentedControl
          inverted
          value={String(speed)}
          onChange={value => clock.setSpeed(Number(value) as ClockSpeed)}
          options={[
            { value: '1', label: 'Live · 1×' },
            { value: '30', label: 'Rehearse · 30×' },
            { value: '120', label: 'Rehearse · 120×' },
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
                        clock.reset();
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
                    const widthPct = (phase.durationMinutes / plan.totalLeadMinutes) * 100;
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
            Combined grocery list ({guests} guests)
          </Text>
          <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, color: t.textMuted }}>
            Shared ingredients combined in {hub.defaultUnit === 'metric' ? 'metric' : 'U.S.'} measures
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
