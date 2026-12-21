import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Image, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import {
  buildOrchestratedDinnerPlan,
  DINNER_PRESETS,
  DINNER_SERVE_READY_CUE,
  DinnerClock,
  type ClockSpeed,
  formatClockFromOffset,
  formatCompactTimerSeconds,
  formatMinutesReadable,
  formatTimerSeconds,
  makePhraseClipId,
  normalizeForSpeech,
  pickBestWebVoice,
  RECIPE_BY_ID,
  speakPronunciation,
  stopSpeech,
  type DinnerDishSelection,
} from '@va-dunu/core';
import {
  AdaptiveButton,
  AdaptiveCard,
  AdaptiveSectionHeader,
  AdaptiveSegmentedControl,
  AdaptiveStepper,
  AsankaGroovePattern,
  VaCulinaryProgressBar,
  VaText,
  sharedNativeStyles,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import { resolveDishImage } from '@/src/assets/dishImages';
import { useAppState } from '@/src/state/AppStateContext';
import { BRAND_FONTS, IS_ANDROID, designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export default function DinnerClockTabScreen() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const { hub, timers, startTimer, openTimerSheet, prepareGroceryRequest } = useAppState();

  const [presetId, setPresetId] = useState(DINNER_PRESETS[0].id);
  const [selections, setSelections] = useState<DinnerDishSelection[]>(DINNER_PRESETS[0].dishes);
  const [guests, setGuests] = useState(DINNER_PRESETS[0].defaultGuests);
  const [serveTime, setServeTime] = useState('19:00');
  const [draftTime, setDraftTime] = useState(serveTime);
  const validTime = CLOCK_TIME.test(draftTime);
  const [serveHour, serveMinute] = serveTime.split(':').map(Number);
  const [prepExpanded, setPrepExpanded] = useState(false);
  const [inspectedPhaseId, setInspectedPhaseId] = useState<string | null>(null);
  const [voiceOn, setVoiceOn] = useState(false);
  const announcedIdsRef = useRef<Set<string>>(new Set());
  const finishedRef = useRef(false);
  const bestNativeVoiceRef = useRef<string | undefined>(undefined);

  const plan = useMemo(
    () => buildOrchestratedDinnerPlan(selections, guests, hub.defaultUnit),
    [selections, guests, hub.defaultUnit]
  );

  const totalSeconds = plan.totalLeadMinutes * 60;
  const clock = useMemo(() => new DinnerClock(totalSeconds), [totalSeconds]);
  const { remainingSeconds, running, speed } = useSyncExternalStore(clock.subscribe, clock.getSnapshot);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    void Speech.getAvailableVoicesAsync()
      .then((voices) => {
        const rankedInput = voices.map((v) => ({
          name: `${v.name || ''} ${v.quality === Speech.VoiceQuality.Enhanced ? 'Enhanced' : ''}`.trim(),
          lang: v.language || 'en-US',
          voiceURI: v.identifier,
        }));
        const chosen = pickBestWebVoice(rankedInput);
        if (chosen) bestNativeVoiceRef.current = chosen.voiceURI;
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      stopSpeech();
      Speech.stop();
    };
  }, []);

  useEffect(() => {
    if (remainingSeconds === 0 && !finishedRef.current) {
      triggerHaptic('success');
      if (voiceOn) {
        if (Platform.OS === 'web') {
          speakPronunciation(DINNER_SERVE_READY_CUE, {
            clipId: makePhraseClipId(DINNER_SERVE_READY_CUE),
          });
        } else {
          Speech.stop();
          Speech.speak(normalizeForSpeech(DINNER_SERVE_READY_CUE), {
            rate: 0.96,
            voice: bestNativeVoiceRef.current,
          });
        }
      }
    }
    finishedRef.current = remainingSeconds === 0;
  }, [remainingSeconds, voiceOn]);

  const minsBeforeServe = remainingSeconds / 60;

  useEffect(() => {
    if (!running || !voiceOn) return;
    const newlyActive = plan.phases.filter(
      (phase) =>
        minsBeforeServe <= phase.startBeforeServe + 0.01 &&
        minsBeforeServe > phase.endBeforeServe &&
        !announcedIdsRef.current.has(phase.id)
    );
    if (newlyActive.length > 0) {
      newlyActive.forEach((p) => announcedIdsRef.current.add(p.id));
      const first = newlyActive[0];
      const cue = `Now starting ${first.recipeTitle}: ${first.stepTitle}`;
      if (Platform.OS === 'web') {
        speakPronunciation(cue);
      } else {
        Speech.stop();
        Speech.speak(normalizeForSpeech(cue), {
          rate: 0.96,
          voice: bestNativeVoiceRef.current,
        });
      }
    }
  }, [running, voiceOn, minsBeforeServe, plan.phases]);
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

  const inspectedPhase = useMemo(() => {
    if (!inspectedPhaseId) return undefined;
    const found = plan.phases.find((p) => p.id === inspectedPhaseId);
    if (!found) return undefined;
    if (activePhases.some((a) => a.id === found.id)) return undefined;
    return found;
  }, [inspectedPhaseId, plan.phases, activePhases]);


  const buyableManifest = useMemo(
    () => plan.consolidatedIngredients.filter((ing) => ing.retailPack.pantryStatus !== 'tap_water'),
    [plan.consolidatedIngredients]
  );

  // Semantic, AA-safe Gantt lane palettes derived strictly from theme tokens (zero raw hexes)
  const lanePalettes = [
    { fill: t.accent, ink: t.accentInk },
    { fill: t.freshOnForest, ink: t.bgForest },
    { fill: t.gold, ink: t.mode === 'dark' ? t.bgForest : t.textOnForest },
    { fill: t.clay, ink: t.mode === 'dark' ? t.bgForest : t.textOnForest },
  ];

  function resetPlanClock() {
    announcedIdsRef.current.clear();
    stopSpeech();
    Speech.stop();
    setInspectedPhaseId(null);
    clock.reset();
  }

  const handleToggleDishMode = (recipeId: string) => {
    triggerHaptic('light');
    resetPlanClock();
    setSelections((prev) =>
      prev.map((s) =>
        s.recipeId === recipeId
          ? { ...s, mode: s.mode === 'kit' ? 'scratch' : 'kit' }
          : s
      )
    );
  };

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
              aria-pressed={active}
              onPress={() => {
                triggerHaptic('light');
                resetPlanClock();
                setPresetId(p.id);
                setSelections(p.dishes);
                setGuests(p.defaultGuests);
              }}
              style={{
                minHeight: t.minTapHeight,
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

      {/* Compact Table & Service Settings */}
      <AdaptiveCard tone="paper" style={{ gap: f.space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ flex: 1, gap: 6 }}>
            <VaText role="caption" tone="muted" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
              Guests
            </VaText>
            <AdaptiveStepper
              value={guests}
              min={1}
              max={40}
              unitLabel="guest count"
              onChange={(value) => { resetPlanClock(); setGuests(value); }}
              formatValue={(n) => String(n)}
            />
          </View>

          <View style={{ width: 98, gap: 6 }}>
            <VaText role="caption" tone="muted" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
              Serve hot
            </VaText>
            <TextInput
              accessibilityLabel="Serve time in 24-hour format"
              aria-invalid={!validTime}
              value={draftTime}
              placeholder="19:00"
              placeholderTextColor={t.textMuted}
              maxLength={5}
              onChangeText={(value) => {
                setDraftTime(value);
                if (CLOCK_TIME.test(value)) setServeTime(value);
              }}
              style={[
                sharedNativeStyles.tabular,
                {
                  minHeight: t.minTapHeight,
                  paddingHorizontal: 10,
                  borderRadius: f.radius.md,
                  borderWidth: 1,
                  borderColor: validTime ? t.borderSubtle : t.danger,
                  backgroundColor: t.surfaceTinted,
                  color: t.textPrimary,
                  fontFamily: BRAND_FONTS.bodySemiBold,
                  fontSize: 15,
                  textAlign: 'center',
                },
              ]}
            />
          </View>
        </View>
        {!validTime && (
          <VaText role="caption" tone="danger" aria-live="polite">
            Enter a valid time from 00:00 to 23:59. The plan still uses {serveTime}.
          </VaText>
        )}

        {/* Horizontal Photo-Led Dish Lineup Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 10, paddingTop: 2 }}
        >
          {plan.dishes.map((entry, idx) => {
            const lane = lanePalettes[idx % lanePalettes.length];
            const hasKit = Boolean(RECIPE_BY_ID[entry.recipe.id]?.kitMode);
            const finishOffset =
              entry.recipe.part === 'The Bar' || entry.recipe.part === 'Foundations' ? 12 : 0;
            const startAt = formatClockFromOffset(
              serveHour,
              serveMinute,
              -(entry.effectiveMinutes + finishOffset)
            );
            return (
              <View
                key={entry.recipe.id}
                style={{
                  width: 204,
                  padding: 10,
                  borderRadius: f.radius.md,
                  backgroundColor: t.surfaceTinted,
                  borderWidth: 1,
                  borderColor: t.borderHairline,
                  gap: 8,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
                  <View
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: f.radius.sm,
                      overflow: 'hidden',
                      backgroundColor: t.bgForest,
                    }}
                  >
                    <Image
                      source={resolveDishImage(entry.recipe.featuredImage)}
                      style={{ width: 42, height: 42 }}
                      resizeMode="cover"
                    />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <View
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 4,
                          backgroundColor: lane.fill,
                        }}
                      />
                      <VaText role="caption" tone="primary" numberOfLines={1} style={{ flex: 1, fontFamily: BRAND_FONTS.bodySemiBold }}>
                        {entry.recipe.title}
                      </VaText>
                    </View>
                    <VaText role="caption" tone="muted" tabular>
                      Start {startAt} · {entry.effectiveMinutes}m
                    </VaText>
                  </View>
                </View>

                {hasKit ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => handleToggleDishMode(entry.recipe.id)}
                    style={{
                      minHeight: 32,
                      paddingHorizontal: 10,
                      borderRadius: f.radius.sm,
                      backgroundColor: entry.mode === 'kit' ? t.bgForest : t.bgPaper,
                      borderWidth: 1,
                      borderColor: entry.mode === 'kit' ? t.bgForest : t.borderSubtle,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <VaText
                      role="caption"
                      tone={entry.mode === 'kit' ? 'onForest' : 'primary'}
                      style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
                    >
                      {entry.mode === 'kit' ? 'Box kit mode' : 'From scratch'}
                    </VaText>
                    <Ionicons
                      name="swap-horizontal"
                      size={14}
                      color={entry.mode === 'kit' ? t.accentOnForest : t.textMuted}
                    />
                  </Pressable>
                ) : (
                  <View style={{ minHeight: 32, justifyContent: 'center' }}>
                    <VaText role="caption" tone="muted">
                      Fresh prep track
                    </VaText>
                  </View>
                )}
              </View>
            );
          })}
        </ScrollView>
      </AdaptiveCard>

      {/* Collapsible Before You Start Note (keeps Master Clock above the fold) */}
      {plan.preparedIngredients.length > 0 && (
        <Pressable
          accessibilityRole="button"
          aria-expanded={prepExpanded}
          onPress={() => {
            triggerHaptic('light');
            setPrepExpanded((v) => !v);
          }}
          style={{
            paddingHorizontal: f.space.md,
            paddingVertical: 11,
            borderRadius: f.radius.md,
            backgroundColor: t.surfaceTinted,
            borderWidth: 1,
            borderColor: t.borderHairline,
            borderLeftWidth: 3,
            borderLeftColor: t.clay,
            gap: 6,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <VaText role="label" tone="primary">
              Before you start ({plan.preparedIngredients.length} {plan.preparedIngredients.length === 1 ? 'base' : 'bases'} ready)
            </VaText>
            <Ionicons
              name={prepExpanded ? 'chevron-up' : 'chevron-down'}
              size={16}
              color={t.textMuted}
            />
          </View>
          {prepExpanded && (
            <VaText role="caption" tone="muted">
              Have {plan.preparedIngredients.join(', ')} ready before starting the countdown.
            </VaText>
          )}
        </Pressable>
      )}

      {/* Live Master Dinner Clock Deck */}
      <AdaptiveCard
        forest
        elevation="floating"
        style={{ gap: f.space.md + 2, overflow: 'hidden', position: 'relative' }}
      >
        <AsankaGroovePattern opacity={0.08} align="right" />

        <View style={{ gap: 4 }}>
          <VaText role="caption" tone="onForestMuted" tabular>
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
            {remainingSeconds === 0 ? 'T-0:00' : `T-${formatTimerSeconds(remainingSeconds)}`}
          </Text>
          {remainingSeconds === 0 && (
            <VaText role="small" tone="onForest" aria-live="polite">
              Planned serve time reached. Check each dish before serving.
            </VaText>
          )}
          {plan.minutesSavedByKits > 0 && (
            <VaText role="caption" tone="freshOnForest" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
              This plan estimates {formatMinutesReadable(plan.minutesSavedByKits)} less lead time than cooking from scratch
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
            disabled={!validTime && !running}
            iconName={running ? 'pause' : 'play'}
            onPress={() => {
              if (remainingSeconds === 0) announcedIdsRef.current.clear();
              clock.toggle();
            }}
          />
          <AdaptiveButton
            variant="secondary"
            label="Reset"
            onPress={resetPlanClock}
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

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={voiceOn ? 'Mute dinner voice cues' : 'Enable dinner voice cues'}
          accessibilityState={{ selected: voiceOn }}
          onPress={() => {
            triggerHaptic('light');
            const next = !voiceOn;
            setVoiceOn(next);
            if (!next) {
              stopSpeech();
              Speech.stop();
            }
          }}
          style={{
            minHeight: t.minTapHeight,
            paddingHorizontal: 14,
            borderRadius: f.radius.sm,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            backgroundColor: t.bgForestElevated,
            borderWidth: 1,
            borderColor: voiceOn ? t.freshOnForest : t.borderOnForest,
          }}
        >
          <Ionicons
            name={voiceOn ? 'volume-high' : 'volume-mute'}
            size={16}
            color={voiceOn ? t.freshOnForest : t.textOnForestMuted}
          />
          <VaText
            role="small"
            tone={voiceOn ? 'freshOnForest' : 'onForest'}
            style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
          >
            {voiceOn ? 'Voice cues on' : 'Voice cues off'}
          </VaText>
        </Pressable>

        {/* Spacious Tappable 36px Multi-Track Gantt Lanes */}
        <View style={{ gap: 12, paddingTop: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <VaText role="caption" tone="onForestMuted" tabular>
              {formatClockFromOffset(serveHour, serveMinute, -plan.totalLeadMinutes)}
            </VaText>
            <VaText role="caption" tone="onForestMuted">
              Tap any block to inspect
            </VaText>
            <VaText role="caption" tone="accentOnForest" tabular style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
              {formatClockFromOffset(serveHour, serveMinute, 0)}
            </VaText>
          </View>

          {plan.dishes.map((entry, idx) => {
            const lanePhases = plan.phases.filter((p) => p.recipeId === entry.recipe.id);
            const lane = lanePalettes[idx % lanePalettes.length];
            return (
              <View key={entry.recipe.id} style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 }}>
                    <View
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 4,
                        backgroundColor: lane.fill,
                      }}
                    />
                    <VaText role="label" tone="onForest" numberOfLines={1} style={{ flex: 1 }}>
                      {entry.recipe.title}
                    </VaText>
                  </View>
                  <VaText role="caption" tone="onForestMuted" tabular>
                    {entry.mode === 'kit' ? 'Box kit' : 'Scratch'} · {entry.effectiveMinutes}m
                  </VaText>
                </View>

                <View
                  style={{
                    height: 36,
                    borderRadius: f.radius.sm + 2,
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
                    const isElapsed = minsBeforeServe <= phase.endBeforeServe;
                    const isSelected = inspectedPhase?.id === phase.id;
                    return (
                      <Pressable
                        key={phase.id}
                        accessibilityRole="button"
                        accessibilityLabel={`${phase.recipeTitle}: ${phase.stepTitle}${isElapsed ? ' (scheduled time passed)' : ''}`}
                        onPress={() => {
                          triggerHaptic('light');
                          setInspectedPhaseId(phase.id);
                        }}
                        style={{
                          position: 'absolute',
                          top: 3,
                          bottom: 3,
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          borderRadius: 6,
                          backgroundColor: isElapsed ? t.borderOnForest : lane.fill,
                          borderWidth: isSelected ? 2 : 0,
                          borderColor: t.textOnForest,
                          paddingHorizontal: 6,
                          justifyContent: 'center',
                        }}
                      >
                        <Text
                          numberOfLines={1}
                          style={{
                            fontFamily: BRAND_FONTS.bodySemiBold,
                            fontSize: 11.5,
                            color: isElapsed ? t.textOnForestMuted : lane.ink,
                          }}
                        >
                          {phase.stepTitle}
                        </Text>
                      </Pressable>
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

        {/* Unified Live Stage OR Inspected Step Detail */}
        {inspectedPhase ? (
          <View style={{ gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: t.borderOnForest }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <VaText role="label" tone="accentOnForest" style={{ flex: 1 }}>
                Inspecting · {inspectedPhase.recipeTitle}
              </VaText>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  triggerHaptic('light');
                  setInspectedPhaseId(null);
                }}
                style={{
                  paddingHorizontal: 10,
                  minHeight: t.minTapHeight,
                  justifyContent: 'center',
                  paddingVertical: 5,
                  borderRadius: 999,
                  backgroundColor: t.bgForestElevated,
                  borderWidth: 1,
                  borderColor: t.borderOnForest,
                }}
              >
                <VaText role="caption" tone="onForest" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                  Back to live
                </VaText>
              </Pressable>
            </View>
            <View
              style={{
                padding: f.space.md,
                borderRadius: f.radius.md,
                backgroundColor: t.bgForestElevated,
                borderWidth: 1,
                borderColor: t.borderOnForest,
                gap: 5,
              }}
            >
              <VaText role="caption" tone="freshOnForest" tabular style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                {formatClockFromOffset(serveHour, serveMinute, -inspectedPhase.startBeforeServe)} to{' '}
                {formatClockFromOffset(serveHour, serveMinute, -inspectedPhase.endBeforeServe)} ·{' '}
                {inspectedPhase.durationMinutes} min
              </VaText>
              <VaText role="label" tone="onForest">
                {inspectedPhase.stepTitle}
              </VaText>
              <VaText role="small" tone="onForestMuted">
                {inspectedPhase.instruction}
              </VaText>
              {inspectedPhase.checkpoint && (
                <View style={{ paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: t.freshOnForest, marginTop: 4 }}>
                  <VaText role="caption" tone="onForest">
                    {inspectedPhase.checkpoint}
                  </VaText>
                </View>
              )}
              {inspectedPhase.timerMinutes && (() => {
                const activeTimer = timers.find(
                  (item) =>
                    item.recipeTitle === inspectedPhase.recipeTitle &&
                    item.label === inspectedPhase.stepTitle
                );
                const isRunningOrDone = Boolean(activeTimer && (activeTimer.running || activeTimer.completed));
                const chipLabel = activeTimer
                  ? activeTimer.completed
                    ? 'Done · 0:00'
                    : `${activeTimer.running ? 'Running' : 'Paused'} · ${formatCompactTimerSeconds(
                        activeTimer.remainingSeconds
                      )}`
                  : `Start ${inspectedPhase.timerMinutes}m timer`;

                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      activeTimer
                        ? `${inspectedPhase.stepTitle} timer ${chipLabel}. Tap to manage active timers.`
                        : `Start ${inspectedPhase.timerMinutes} minute timer for ${inspectedPhase.stepTitle}`
                    }
                    onPress={() => {
                      if (activeTimer) {
                        openTimerSheet();
                      } else {
                        startTimer(
                          inspectedPhase.stepTitle,
                          inspectedPhase.recipeTitle,
                          inspectedPhase.timerMinutes!
                        );
                      }
                    }}
                    style={({ pressed }) => ({
                      alignSelf: 'flex-start',
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      marginTop: 6,
                      minHeight: t.minTapHeight,
                      paddingHorizontal: f.space.md,
                      borderRadius: f.radius.md,
                      backgroundColor: isRunningOrDone ? t.accent : t.surfaceOnForest,
                      borderWidth: 1,
                      borderColor: isRunningOrDone ? t.accent : t.borderOnForest,
                      opacity: pressed ? 0.85 : 1,
                    })}
                  >
                    <Ionicons
                      name={activeTimer?.completed ? 'notifications' : 'timer-outline'}
                      size={16}
                      color={isRunningOrDone ? t.accentInk : t.accentOnForest}
                    />
                    <VaText
                      role="label"
                      tone={isRunningOrDone ? 'accentInk' : 'accentOnForest'}
                      tabular
                    >
                      {chipLabel}
                    </VaText>
                  </Pressable>
                );
              })()}
            </View>
          </View>
        ) : activePhases.length > 0 ? (
          <View style={{ gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: t.borderOnForest }}>
            <VaText role="label" tone="freshOnForest">
              {running ? 'Scheduled now' : 'At this point in the plan'} ({activePhases.length})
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
                  gap: 5,
                }}
              >
                <VaText role="label" tone="onForest">
                  {phase.recipeTitle}: {phase.stepTitle}
                </VaText>
                <VaText role="small" tone="onForestMuted">
                  {phase.instruction}
                </VaText>
                {phase.checkpoint && (
                  <View style={{ paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: t.freshOnForest, marginTop: 2 }}>
                    <VaText role="caption" tone="onForest">
                      {phase.checkpoint}
                    </VaText>
                  </View>
                )}
                {phase.timerMinutes && (() => {
                  const activeTimer = timers.find(
                    (item) =>
                      item.recipeTitle === phase.recipeTitle &&
                      item.label === phase.stepTitle
                  );
                  const isRunningOrDone = Boolean(activeTimer && (activeTimer.running || activeTimer.completed));
                  const chipLabel = activeTimer
                    ? activeTimer.completed
                      ? 'Done · 0:00'
                      : `${activeTimer.running ? 'Running' : 'Paused'} · ${formatCompactTimerSeconds(
                          activeTimer.remainingSeconds
                        )}`
                    : `Start ${phase.timerMinutes}m timer`;

                  return (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        activeTimer
                          ? `${phase.stepTitle} timer ${chipLabel}. Tap to manage active timers.`
                          : `Start ${phase.timerMinutes} minute timer for ${phase.stepTitle}`
                      }
                      onPress={() => {
                        if (activeTimer) {
                          openTimerSheet();
                        } else {
                          startTimer(phase.stepTitle, phase.recipeTitle, phase.timerMinutes!);
                        }
                      }}
                      style={({ pressed }) => ({
                        alignSelf: 'flex-start',
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        marginTop: 6,
                        minHeight: t.minTapHeight,
                        paddingHorizontal: f.space.md,
                        borderRadius: f.radius.md,
                        backgroundColor: isRunningOrDone ? t.accent : t.surfaceOnForest,
                        borderWidth: 1,
                        borderColor: isRunningOrDone ? t.accent : t.borderOnForest,
                        opacity: pressed ? 0.85 : 1,
                      })}
                    >
                      <Ionicons
                        name={activeTimer?.completed ? 'notifications' : 'timer-outline'}
                        size={16}
                        color={isRunningOrDone ? t.accentInk : t.accentOnForest}
                      />
                      <VaText
                        role="label"
                        tone={isRunningOrDone ? 'accentInk' : 'accentOnForest'}
                        tabular
                      >
                        {chipLabel}
                      </VaText>
                    </Pressable>
                  );
                })()}
              </View>
            ))}
          </View>
        ) : null}
      </AdaptiveCard>

      {/* Store-Ready Combined Grocery Manifest + One-Tap Grocer Delivery */}
      <AdaptiveCard tone="paper" style={{ gap: f.space.md }}>
        <AdaptiveSectionHeader
          title={`Store-ready grocery list (${guests} guests)`}
          description={`Converted to real store pack sizes in ${hub.defaultUnit === 'metric' ? 'metric' : 'U.S.'} measures${
            plan.mergedLinesCount > 0 ? ` · ${plan.mergedLinesCount} shared lines totaled` : ''
          }.`}
        />

        <AdaptiveButton
          fullWidth
          label="Build grocery list"
          iconName="cart-outline"
          onPress={() => {
            const requestId = prepareGroceryRequest({
              mode: 'shopping_list',
              title: `Va Dunu Dinner Table (${selections.length} dishes · ${guests} guests)`,
              servings: guests,
              cookTimeMinutes: plan.totalLeadMinutes,
              defaultKitProductId: plan.recommendedKitProductIds[0],
              items: plan.consolidatedIngredients.map((ing) => ({
                name: ing.name,
                quantity: ing.countAmount ?? null,
                unit: ing.countUnit ?? '',
                displayAmount: ing.amountSummary,
                marketSection: ing.marketSection,
                sourceLabel: ing.sourceDishes.join(' + '),
                weightGrams: ing.weightGrams,
                volumeMl: ing.volumeMl,
                countAmount: ing.countAmount,
                countUnit: ing.countUnit,
                quantityNeedsReview: !(ing.weightGrams || ing.volumeMl || ing.countAmount),
              })),
            });
            router.push({ pathname: '/grocery', params: { requestId } });
          }}
        />

        <View>
          {buyableManifest.slice(0, 14).map((ing, idx) => (
            <View
              key={`${ing.marketSection}-${ing.name}`}
              style={{
                paddingVertical: 10,
                borderBottomWidth:
                  idx < Math.min(14, buyableManifest.length) - 1
                    ? Math.max(t.separatorWidth, 1)
                    : 0,
                borderBottomColor: t.borderHairline,
                gap: 3,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <VaText
                  role={ing.mergedAcrossDishes ? 'label' : 'small'}
                  tone="primary"
                  style={{ flex: 1 }}
                >
                  {ing.retailPack.retailName}
                </VaText>
                <View
                  style={{
                    paddingHorizontal: 9,
                    paddingVertical: 4,
                    borderRadius: f.radius.sm,
                    backgroundColor: t.measureChangedBg,
                    borderWidth: 1,
                    borderColor: t.borderHairline,
                  }}
                >
                  <VaText role="measure" tone="measure">
                    {ing.retailPack.retailSummary}
                  </VaText>
                </View>
              </View>
              <VaText role="caption" tone="muted">
                Recipe needs <VaText role="caption" tone="measure" tabular style={{ fontFamily: BRAND_FONTS.bodyBold }}>{ing.amountSummary}</VaText> · {ing.sourceDishes.join(', ')}
                {ing.retailPack.pantryStatus === 'pantry_staple' ? ' · Pantry staple' : ''}
              </VaText>
            </View>
          ))}
        </View>
      </AdaptiveCard>
    </ScrollView>
  );
}
