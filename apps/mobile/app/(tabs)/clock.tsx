import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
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
  AdaptiveField,
  AdaptiveSectionHeader,
  AdaptiveSegmentedControl,
  AdaptiveStatus,
  AdaptiveStepper,
  AsankaGroovePattern,
  VaCulinaryProgressBar,
  VaText,
  sharedNativeStyles,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import { useAppState } from '@/src/state/AppStateContext';
import { BRAND_FONTS, IS_ANDROID, designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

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
    totalSeconds > 0
      ? Math.min(100, Math.max(0, ((totalSeconds - remainingSeconds) / totalSeconds) * 100))
      : 0;

  const activePhases = useMemo(
    () =>
      plan.phases.filter(
        (p) => minsBeforeServe <= p.startBeforeServe + 0.01 && minsBeforeServe > p.endBeforeServe
      ),
    [plan.phases, minsBeforeServe]
  );

  const primaryGrocer = getProvidersForHub(hub.id)[0];

  // Semantic, AA-safe Gantt lane palettes derived strictly from theme tokens (zero raw hexes)
  const lanePalettes = [
    { fill: t.accent, ink: t.accentInk },
    { fill: t.freshOnForest, ink: t.bgForest },
    { fill: t.gold, ink: t.mode === 'dark' ? t.bgForest : t.textOnForest },
    { fill: t.clay, ink: t.mode === 'dark' ? t.bgForest : t.textOnForest },
  ];

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: t.bgPage }}
      contentContainerStyle={{ padding: f.space.lg, gap: f.space.lg, paddingBottom: f.space.section }}
    >
      {/* Curated Multi-Dish Blueprints */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {DINNER_PRESETS.map((p) => {
          const active = p.id === presetId;
          return (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                triggerHaptic('light');
                clock.reset();
                setPresetId(p.id);
                setSelections(p.dishes);
                setGuests(p.defaultGuests);
              }}
              style={{
                minHeight: 40,
                justifyContent: 'center',
                paddingHorizontal: 14,
                paddingVertical: 9,
                borderRadius: IS_ANDROID ? 20 : 10,
                backgroundColor: active ? t.bgForest : t.bgPaper,
                borderWidth: 1,
                borderColor: active ? t.bgForest : t.borderSubtle,
              }}
            >
              <VaText
                role="caption"
                tone={active ? 'onForest' : 'primary'}
                style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
              >
                {p.name}
              </VaText>
            </Pressable>
          );
        })}
      </ScrollView>

      <AdaptiveCard tone="paper" style={{ gap: f.space.md }}>
        <AdaptiveSectionHeader title="People eating" />
        <AdaptiveStepper
          value={guests}
          min={1}
          max={40}
          unitLabel="guest count"
          onChange={setGuests}
          formatValue={(n) => `${n} ${n === 1 ? 'person' : 'people'}`}
        />
        <AdaptiveField
          label="Serve at (24-hour time)"
          value={draftTime}
          error={!validTime ? 'Enter a time from 00:00 to 23:59.' : undefined}
          placeholder="19:00"
          maxLength={5}
          onChangeText={(value) => {
            setDraftTime(value);
            if (CLOCK_TIME.test(value)) setServeTime(value);
          }}
        />
      </AdaptiveCard>

      {plan.preparedIngredients.length > 0 && (
        <AdaptiveStatus
          title="Before you start"
          detail={`Have ${plan.preparedIngredients.join(', ')} ready. Their preparation time is outside this schedule.`}
        />
      )}

      {/* Live Master Dinner Clock Deck */}
      <AdaptiveCard
        forest
        elevation="floating"
        style={{ gap: f.space.md + 2, overflow: 'hidden', position: 'relative' }}
      >
        <AsankaGroovePattern opacity={0.08} align="right" />

        <View style={{ gap: 4 }}>
          <VaText role="caption" tone="onForestMuted">
            Start {formatClockFromOffset(serveHour, serveMinute, -plan.totalLeadMinutes)} · Serve hot{' '}
            {formatClockFromOffset(serveHour, serveMinute, 0)}
          </VaText>
          <Text
            style={[
              {
                fontFamily: BRAND_FONTS.displayBold,
                fontSize: 40,
                lineHeight: 44,
                letterSpacing: -0.8,
                color: t.textOnForest,
                marginTop: 2,
              },
              sharedNativeStyles.tabular,
            ]}
          >
            {remainingSeconds === 0 ? 'SERVE HOT' : `T-${formatTimerSeconds(remainingSeconds)}`}
          </Text>
          {plan.minutesSavedByKits > 0 && (
            <VaText role="caption" tone="freshOnForest" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
              Box Kits shave {formatMinutesReadable(plan.minutesSavedByKits)} off dinner
            </VaText>
          )}
        </View>

        <VaCulinaryProgressBar
          forest
          progress={elapsedPct / 100}
          accessibilityLabel={`Dinner schedule ${Math.round(elapsedPct)}% elapsed`}
        />

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <AdaptiveButton
            style={{ flex: 1 }}
            fullWidth
            label={
              running
                ? 'Pause clock'
                : remainingSeconds > 0 && remainingSeconds < totalSeconds
                  ? 'Resume clock'
                  : speed === 1
                    ? 'Start dinner clock'
                    : 'Start rehearsal'
            }
            iconName={running ? 'pause' : 'play'}
            onPress={() => clock.toggle()}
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
          onChange={(value) => clock.setSpeed(Number(value) as ClockSpeed)}
          options={[
            { value: '1', label: 'Live · 1×' },
            { value: '30', label: 'Rehearse · 30×' },
            { value: '120', label: 'Rehearse · 120×' },
          ]}
        />

        {/* Synchronized Multi-Track Gantt Lanes */}
        <View style={{ gap: 10, paddingTop: 4 }}>
          {plan.dishes.map((entry, idx) => {
            const lanePhases = plan.phases.filter((p) => p.recipeId === entry.recipe.id);
            const lane = lanePalettes[idx % lanePalettes.length];
            const hasKit = Boolean(RECIPE_BY_ID[entry.recipe.id]?.kitMode);
            return (
              <View key={entry.recipe.id} style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <VaText role="label" tone="onForest" style={{ flex: 1 }}>
                    {entry.recipe.title}
                  </VaText>
                  {hasKit && (
                    <Pressable
                      accessibilityRole="button"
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
                        paddingHorizontal: 9,
                        paddingVertical: 4,
                        borderRadius: 7,
                        backgroundColor: t.bgForestElevated,
                        borderWidth: 1,
                        borderColor: t.borderOnForest,
                      }}
                    >
                      <VaText role="caption" tone="accentOnForest" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                        {entry.mode === 'kit' ? 'Box kit · Tap for scratch' : 'Scratch · Tap for kit'}
                      </VaText>
                    </Pressable>
                  )}
                </View>

                <View
                  style={{
                    height: 30,
                    borderRadius: 7,
                    backgroundColor: t.bgForestElevated,
                    borderWidth: 1,
                    borderColor: t.borderOnForest,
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
                          borderRadius: 5,
                          backgroundColor: isDone ? t.borderOnForest : lane.fill,
                          paddingHorizontal: 5,
                          justifyContent: 'center',
                        }}
                      >
                        <Text
                          numberOfLines={1}
                          style={{
                            fontFamily: BRAND_FONTS.bodySemiBold,
                            fontSize: 11,
                            color: isDone ? t.textOnForestMuted : lane.ink,
                          }}
                        >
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
                      backgroundColor: t.textOnForest,
                    }}
                  />
                </View>
              </View>
            );
          })}
        </View>

        {/* Active Burners Right Now */}
        {activePhases.length > 0 && (
          <View style={{ gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: t.borderOnForest }}>
            <VaText role="label" tone="freshOnForest">
              Active right now ({activePhases.length} {activePhases.length === 1 ? 'pot' : 'pots'})
            </VaText>
            {activePhases.map((phase) => (
              <View
                key={phase.id}
                style={{
                  padding: f.space.md,
                  borderRadius: f.radius.md,
                  backgroundColor: t.bgForestElevated,
                  borderWidth: 1,
                  borderColor: t.borderOnForest,
                  gap: 4,
                }}
              >
                <VaText role="label" tone="onForest">
                  {phase.recipeTitle}: {phase.stepTitle}
                </VaText>
                <VaText role="small" tone="onForestMuted">
                  {phase.instruction}
                </VaText>
                {phase.timerMinutes && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => startTimer(phase.stepTitle, phase.recipeTitle, phase.timerMinutes!)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, minHeight: 34 }}
                  >
                    <Ionicons name="timer-outline" size={16} color={t.accentOnForest} />
                    <VaText role="caption" tone="accentOnForest" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                      Start {phase.timerMinutes}m timer
                    </VaText>
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        )}
      </AdaptiveCard>

      {/* Unified Arithmetic-Merged Fresh Manifest + One-Tap Grocer Delivery */}
      <AdaptiveCard tone="paper" style={{ gap: f.space.md }}>
        <AdaptiveSectionHeader
          title={`Combined grocery list (${guests} guests)`}
          description={`Shared ingredients combined in ${hub.defaultUnit === 'metric' ? 'metric' : 'U.S.'} measures${
            plan.mergedLinesCount > 0 ? ` · ${plan.mergedLinesCount} shared lines summed` : ''
          }.`}
        />

        <AdaptiveButton
          fullWidth
          label={`Order via ${primaryGrocer.name}`}
          iconName="cart-outline"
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
        />

        <View>
          {plan.consolidatedIngredients.slice(0, 12).map((ing, idx) => (
            <View
              key={`${ing.marketSection}-${ing.name}`}
              style={{
                paddingVertical: 10,
                borderBottomWidth:
                  idx < Math.min(12, plan.consolidatedIngredients.length) - 1
                    ? Math.max(t.separatorWidth, 1)
                    : 0,
                borderBottomColor: t.borderHairline,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                <VaText
                  role={ing.mergedAcrossDishes ? 'label' : 'small'}
                  tone="primary"
                  style={{ flex: 1 }}
                >
                  {ing.name}
                </VaText>
                <VaText role="label" tone="accent" tabular>
                  {ing.amountSummary}
                </VaText>
              </View>
              <VaText role="caption" tone="muted" style={{ marginTop: 2 }}>
                {ing.sourceDishes.join(', ')}
                {ing.mergedAcrossDishes && ing.breakdownNote ? ` · Summed (${ing.breakdownNote})` : ''}
              </VaText>
            </View>
          ))}
        </View>
      </AdaptiveCard>
    </ScrollView>
  );
}
