import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Image, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import {
  buildOrchestratedDinnerPlan,
  computeRestoredRemainingSeconds,
  DINNER_DELAY_OPTIONS,
  DINNER_PRESETS,
  DINNER_SERVE_READY_CUE,
  DinnerClock,
  dinnerRunOfShow,
  dinnerScheduleKey,
  type ClockSpeed,
  type DinnerDelayMinutes,
  type DinnerRecovery,
  type OrchestratedDinnerPlan,
  type ScheduledPhase,
  formatClockFromOffset,
  formatCompactTimerSeconds,
  formatMinutesReadable,
  formatShiftedServeTime,
  formatTimerSeconds,
  makePhraseClipId,
  normalizeForSpeech,
  pickBestWebVoice,
  RECIPE_BY_ID,
  speakPronunciation,
  stopSpeech,
  validateDinnerRecovery,
  type DinnerDishSelection,
  type WebKitchenTimer,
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
import { useDinnerClockControls, useDinnerClockSnapshot } from '@/src/utils/useDinnerClock';

const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const LIVE_DINNER_STORAGE_KEY = 'va-dunu-mobile-live-dinner-v1';
const MOBILE_RECOVERY_PATH = 'mobile:clock';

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
  const [runStarted, setRunStarted] = useState(false);
  const [serveShift, setServeShift] = useState(0);
  const [delayedDeadline, setDelayedDeadline] = useState<number | null>(null);
  const [delayOpen, setDelayOpen] = useState(false);
  const [delayMinutes, setDelayMinutes] = useState<DinnerDelayMinutes>(5);
  const [savedDinner, setSavedDinner] = useState<DinnerRecovery | null>(null);
  const [recoveryNotice, setRecoveryNotice] = useState('');
  const [checkpoint, setCheckpoint] = useState<{ seconds: number; running: boolean } | null>(null);
  const [catchUpPhases, setCatchUpPhases] = useState<ScheduledPhase[]>([]);
  const [prepExpanded, setPrepExpanded] = useState(false);
  const [inspectedPhaseId, setInspectedPhaseId] = useState<string | null>(null);
  const [voiceOn, setVoiceOn] = useState(false);
  const announcedIdsRef = useRef<Set<string>>(new Set());
  const finishedRef = useRef(false);
  const prevMinutesRef = useRef<number | null>(null);
  const wasRunningRef = useRef(false);
  const wakeSyncRef = useRef(false);
  const bestNativeVoiceRef = useRef<string | undefined>(undefined);
  const voiceOnRef = useRef(voiceOn);

  useEffect(() => {
    voiceOnRef.current = voiceOn;
  }, [voiceOn]);

  const [serveHour, serveMinute] = useMemo(() => {
    const [h, m] = serveTime.split(':').map(Number);
    const baseMinutes = (Number.isFinite(h) ? h : 19) * 60 + (Number.isFinite(m) ? m : 0) + serveShift;
    return [Math.floor(baseMinutes / 60), baseMinutes % 60];
  }, [serveTime, serveShift]);

  const plan = useMemo(
    () => buildOrchestratedDinnerPlan(selections, guests, hub.defaultUnit),
    [selections, guests, hub.defaultUnit]
  );

  const totalSeconds = (plan.totalLeadMinutes + serveShift) * 60;
  const clock = useMemo(() => {
    const timer = new DinnerClock(totalSeconds);
    if (checkpoint) {
      timer.seek(checkpoint.seconds);
      if (checkpoint.running && checkpoint.seconds > 0) timer.toggle();
    }
    return timer;
  }, [totalSeconds, checkpoint]);
  const { running, speed } = useDinnerClockControls(clock);

  const showLiveSummary = runStarted && speed === 1;
  const serveLabel = formatShiftedServeTime(serveTime, serveShift);

  // Hydrate saved live dinner clock from AsyncStorage
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const raw = await AsyncStorage.getItem(LIVE_DINNER_STORAGE_KEY);
        if (!raw || !active) return;
        const parsed: unknown = JSON.parse(raw);
        const valid = validateDinnerRecovery(
          parsed,
          MOBILE_RECOVERY_PATH,
          Date.now(),
          (id) => Object.hasOwn(RECIPE_BY_ID, id)
        );
        if (valid && active) {
          setSavedDinner(valid);
        } else {
          await AsyncStorage.removeItem(LIVE_DINNER_STORAGE_KEY);
        }
      } catch {
        // Ignore storage hydrate failures
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Persist live (speed === 1) clock transitions to AsyncStorage; never persist rehearsals
  useEffect(() => {
    if (!runStarted || speed !== 1) return;
    const payload: DinnerRecovery = {
      path: MOBILE_RECOVERY_PATH,
      savedAt: Date.now(),
      remainingSeconds: clock.getSnapshot().remainingSeconds,
      running,
      guests,
      serveTime,
      serveShift,
      selections,
      schedule: dinnerScheduleKey(plan.phases),
      ...(delayedDeadline === null ? {} : { delayedDeadline }),
    };
    void AsyncStorage.setItem(LIVE_DINNER_STORAGE_KEY, JSON.stringify(payload)).catch(() => {});
  }, [runStarted, speed, clock, running, guests, serveTime, serveShift, selections, plan.phases, delayedDeadline]);

  // Resync immediately on React Native AppState foreground transitions (and web visibility/pageshow)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        wakeSyncRef.current = true;
        clock.sync();
      }
    });
    if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof window !== 'undefined') {
      const handleWebWake = () => {
        if (document.visibilityState === 'hidden') return;
        wakeSyncRef.current = true;
        clock.sync();
      };
      document.addEventListener('visibilitychange', handleWebWake);
      window.addEventListener('pageshow', handleWebWake);
      return () => {
        sub.remove();
        document.removeEventListener('visibilitychange', handleWebWake);
        window.removeEventListener('pageshow', handleWebWake);
      };
    }
    return () => sub.remove();
  }, [clock]);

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

  // Fire finish haptic/voice and phase-activation alerts imperatively so ticks never re-render the root screen
  useEffect(() => {
    const handleClockUpdate = () => {
      const { remainingSeconds, running: isRunning, speed: currentSpeed } = clock.getSnapshot();
      if (remainingSeconds === 0 && !finishedRef.current) {
        triggerHaptic('success');
        if (voiceOnRef.current) {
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

      const minsBeforeServe = remainingSeconds / 60;
      const isTickingOrJustFinished = isRunning || (wasRunningRef.current && remainingSeconds === 0);
      const prevMinutes = prevMinutesRef.current;
      prevMinutesRef.current = minsBeforeServe;
      wasRunningRef.current = isRunning;
      if (!isTickingOrJustFinished) return;

      const newlyCrossed = plan.phases.filter(
        (phase) =>
          minsBeforeServe <= phase.startBeforeServe + 0.01 &&
          !announcedIdsRef.current.has(phase.id)
      );
      if (newlyCrossed.length === 0) {
        wakeSyncRef.current = false;
        return;
      }

      newlyCrossed.forEach((p) => announcedIdsRef.current.add(p.id));
      const missedFinished = newlyCrossed.filter(
        (phase) => minsBeforeServe <= phase.endBeforeServe
      );
      const jumpedWhileAway =
        currentSpeed === 1 &&
        (missedFinished.length > 0 ||
          wakeSyncRef.current ||
          (prevMinutes !== null && prevMinutes - minsBeforeServe >= 0.5));
      wakeSyncRef.current = false;

      if (jumpedWhileAway) {
        setCatchUpPhases((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          const additions = newlyCrossed.filter((p) => !seen.has(p.id));
          return additions.length > 0 ? [...prev, ...additions] : prev;
        });
      }

      if (!voiceOnRef.current) return;
      const cue = jumpedWhileAway
        ? newlyCrossed.length === 1
          ? `Synced after sleep. ${newlyCrossed[0].recipeTitle}: ${newlyCrossed[0].stepTitle}.`
          : `Synced after sleep. ${newlyCrossed.length} steps started while away: ${newlyCrossed
              .slice(0, 3)
              .map((p) => `${p.recipeTitle} ${p.stepTitle}`)
              .join(', ')}.`
        : `Now starting ${newlyCrossed[0].recipeTitle}: ${newlyCrossed[0].stepTitle}`;
      if (Platform.OS === 'web') {
        speakPronunciation(cue);
      } else {
        Speech.stop();
        Speech.speak(normalizeForSpeech(cue), {
          rate: 0.96,
          voice: bestNativeVoiceRef.current,
        });
      }
    };

    handleClockUpdate();
    return clock.subscribe(handleClockUpdate);
  }, [clock, plan.phases]);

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
    finishedRef.current = false;
    prevMinutesRef.current = null;
    wasRunningRef.current = false;
    wakeSyncRef.current = false;
    stopSpeech();
    Speech.stop();
    setInspectedPhaseId(null);
    setCatchUpPhases([]);
    setRunStarted(false);
    setServeShift(0);
    setDelayedDeadline(null);
    setDelayOpen(false);
    setCheckpoint(null);
    setSavedDinner(null);
    setRecoveryNotice('');
    void AsyncStorage.removeItem(LIVE_DINNER_STORAGE_KEY).catch(() => {});
    clock.reset();
  }

  function restoreSavedDinner() {
    if (!savedDinner) return;
    const restored = buildOrchestratedDinnerPlan(savedDinner.selections, savedDinner.guests, hub.defaultUnit);
    if (
      dinnerScheduleKey(restored.phases) !== savedDinner.schedule ||
      savedDinner.remainingSeconds > (restored.totalLeadMinutes + savedDinner.serveShift) * 60
    ) {
      void AsyncStorage.removeItem(LIVE_DINNER_STORAGE_KEY).catch(() => {});
      setSavedDinner(null);
      setRecoveryNotice('The saved schedule has changed. Review your plan before starting.');
      return;
    }
    const seconds = computeRestoredRemainingSeconds(savedDinner, Date.now());
    announcedIdsRef.current = new Set(
      restored.phases.filter((p) => seconds / 60 <= p.startBeforeServe).map((p) => p.id)
    );
    prevMinutesRef.current = seconds / 60;
    wasRunningRef.current = savedDinner.running;
    wakeSyncRef.current = false;
    finishedRef.current = seconds === 0;
    setSelections(savedDinner.selections);
    setGuests(savedDinner.guests);
    setServeTime(savedDinner.serveTime);
    setDraftTime(savedDinner.serveTime);
    setServeShift(savedDinner.serveShift);
    setDelayedDeadline(savedDinner.delayedDeadline ?? null);
    setCheckpoint({ seconds, running: savedDinner.running });
    setSavedDinner(null);
    setRecoveryNotice('');
    setCatchUpPhases([]);
    setRunStarted(true);
  }

  function toggleRun() {
    if (totalSeconds <= 0) return;
    const currentRemaining = clock.getSnapshot().remainingSeconds;
    if (!runStarted) {
      if (savedDinner) {
        void AsyncStorage.removeItem(LIVE_DINNER_STORAGE_KEY).catch(() => {});
        setSavedDinner(null);
      }
      setRunStarted(true);
    }
    if (currentRemaining === 0) {
      announcedIdsRef.current.clear();
      finishedRef.current = false;
      prevMinutesRef.current = null;
      wasRunningRef.current = false;
      wakeSyncRef.current = false;
      setCatchUpPhases([]);
      setDelayedDeadline(null);
    } else if (delayedDeadline !== null) {
      const seconds = Math.max(0, Math.ceil((delayedDeadline - Date.now()) / 1000));
      setDelayedDeadline(null);
      clock.seek(seconds);
      if (seconds === 0) return;
    }
    clock.toggle();
  }

  function applyDelay() {
    const snap = clock.getSnapshot();
    if (!runStarted || snap.remainingSeconds <= 0 || !delayOpen) return;
    triggerHaptic('light');
    if (snap.running) clock.toggle();
    const now = Date.now();
    const deadline =
      (delayedDeadline ?? now + clock.getSnapshot().remainingSeconds * 1000) + delayMinutes * 60000;
    const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
    setCheckpoint({ seconds, running: false });
    setDelayedDeadline(seconds > 0 ? deadline : null);
    setServeShift((shift) => shift + delayMinutes);
    setDelayOpen(false);
  }

  const handleToggleDishMode = (recipeId: string) => {
    if (runStarted) return;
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
      {/* Saved Live Dinner Recovery Banner */}
      {savedDinner && !runStarted && (
        <AdaptiveCard tone="paper" style={{ gap: f.space.sm }}>
          <VaText role="title" tone="primary">
            Continue your dinner
          </VaText>
          <VaText role="small" tone="muted">
            Restore the last live clock saved on this device, or start a new plan.
          </VaText>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
            <AdaptiveButton
              style={{ flex: 1 }}
              label="Restore live dinner"
              iconName="play"
              onPress={restoreSavedDinner}
            />
            <AdaptiveButton
              variant="secondary"
              label="Start a new plan"
              onPress={resetPlanClock}
            />
          </View>
        </AdaptiveCard>
      )}

      {recoveryNotice !== '' && (
        <VaText role="caption" tone="muted" aria-live="polite">
          {recoveryNotice}
        </VaText>
      )}

      {/* Live Now / Next / Serve Summary */}
      {showLiveSummary && (
        <MobileLiveSummary
          clock={clock}
          phases={plan.phases}
          serveTime={serveTime}
          serveShift={serveShift}
          serveLabel={serveLabel}
          delayOpen={delayOpen}
          delayMinutes={delayMinutes}
          onDelayOpenChange={setDelayOpen}
          onDelayMinutesChange={setDelayMinutes}
          onApplyDelay={applyDelay}
          onInspectPhase={setInspectedPhaseId}
        />
      )}

      {/* Curated Multi-Dish Blueprints */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {DINNER_PRESETS.map((p) => {
          const active = p.id === presetId;
          return (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              aria-pressed={active}
              disabled={runStarted}
              onPress={() => {
                if (runStarted) return;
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
      <MobileLiveClockDeck
        clock={clock}
        plan={plan}
        totalSeconds={totalSeconds}
        serveHour={serveHour}
        serveMinute={serveMinute}
        serveLabel={serveLabel}
        validTime={validTime}
        runStarted={runStarted}
        voiceOn={voiceOn}
        inspectedPhaseId={inspectedPhaseId}
        catchUpPhases={catchUpPhases}
        lanePalettes={lanePalettes}
        timers={timers}
        onToggleRun={toggleRun}
        onReset={resetPlanClock}
        onSelectSpeed={(nextSpeed) => {
          if (runStarted) return;
          clock.setSpeed(nextSpeed);
        }}
        onDismissCatchUp={() => setCatchUpPhases([])}
        onToggleVoice={() => {
          triggerHaptic('light');
          const next = !voiceOn;
          setVoiceOn(next);
          if (!next) {
            stopSpeech();
            Speech.stop();
          }
        }}
        onSelectInspectedPhase={setInspectedPhaseId}
        onStartTimer={startTimer}
        onOpenTimerSheet={openTimerSheet}
      />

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

interface MobileLiveSummaryProps {
  clock: DinnerClock;
  phases: ScheduledPhase[];
  serveTime: string;
  serveShift: number;
  serveLabel: string;
  delayOpen: boolean;
  delayMinutes: DinnerDelayMinutes;
  onDelayOpenChange: (open: boolean) => void;
  onDelayMinutesChange: (mins: DinnerDelayMinutes) => void;
  onApplyDelay: () => void;
  onInspectPhase: (phaseId: string) => void;
}

function MobileLiveSummary({
  clock,
  phases,
  serveTime,
  serveShift,
  serveLabel,
  delayOpen,
  delayMinutes,
  onDelayOpenChange,
  onDelayMinutesChange,
  onApplyDelay,
  onInspectPhase,
}: MobileLiveSummaryProps) {
  const t = useVaDunuTheme();
  const { remainingSeconds, running } = useDinnerClockSnapshot(clock);
  const flow = useMemo(() => dinnerRunOfShow(phases, remainingSeconds), [phases, remainingSeconds]);

  return (
    <View style={{ gap: f.space.md }}>
      <AdaptiveCard tone="paper" style={{ gap: f.space.sm, borderColor: t.borderStrong }}>
        <VaText role="title" tone="primary">
          Now
        </VaText>
        {remainingSeconds === 0 ? (
          <VaText role="small" tone="muted">
            The schedule has ended.
          </VaText>
        ) : flow.now.length === 0 ? (
          <VaText role="small" tone="muted">
            No step scheduled right now.
          </VaText>
        ) : (
          <View style={{ gap: f.space.sm }}>
            {flow.now.map((phase, idx) => (
              <View
                key={phase.id}
                style={{
                  gap: 3,
                  paddingTop: idx > 0 ? f.space.sm : 0,
                  borderTopWidth: idx > 0 ? Math.max(t.separatorWidth, 1) : 0,
                  borderTopColor: t.borderHairline,
                }}
              >
                <VaText role="caption" tone="muted">
                  {phase.recipeTitle}
                </VaText>
                <VaText role="label" tone="primary">
                  {phase.stepTitle}
                </VaText>
                <VaText role="small" tone="muted">
                  {phase.instruction}
                </VaText>
              </View>
            ))}
          </View>
        )}
      </AdaptiveCard>

      <AdaptiveCard tone="paper" style={{ gap: f.space.sm }}>
        <VaText role="title" tone="primary">
          Next
        </VaText>
        {remainingSeconds === 0 || flow.next.length === 0 ? (
          <VaText role="small" tone="muted">
            No upcoming steps.
          </VaText>
        ) : (
          <View style={{ gap: f.space.sm }}>
            {flow.next.map((phase) => (
              <Pressable
                key={phase.id}
                accessibilityRole="button"
                accessibilityLabel={`Inspect ${phase.stepTitle} for ${phase.recipeTitle}`}
                onPress={() => {
                  triggerHaptic('light');
                  onInspectPhase(phase.id);
                }}
                style={{
                  minHeight: t.minTapHeight,
                  paddingHorizontal: f.space.md,
                  paddingVertical: f.space.sm,
                  borderRadius: f.radius.md,
                  backgroundColor: t.surfaceTinted,
                  borderWidth: 1,
                  borderColor: t.borderHairline,
                  justifyContent: 'center',
                  gap: 2,
                }}
              >
                <VaText role="caption" tone="muted">
                  {phase.recipeTitle}
                </VaText>
                <VaText role="label" tone="primary">
                  {phase.stepTitle}
                </VaText>
              </Pressable>
            ))}
          </View>
        )}
      </AdaptiveCard>

      <AdaptiveCard tone="paper" style={{ gap: f.space.sm }}>
        <VaText role="title" tone="primary">
          Serve
        </VaText>
        <VaText role="small" tone="primary">
          Planned serve time:{' '}
          <VaText role="label" tone="primary" tabular>
            {serveLabel}
          </VaText>
        </VaText>
        {remainingSeconds === 0 ? (
          <VaText role="small" tone="muted" aria-live="polite">
            The schedule has ended. Check each dish before serving.
          </VaText>
        ) : (
          <View style={{ gap: f.space.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: f.space.sm, flexWrap: 'wrap' }}>
              <VaText role="numeric" tone="primary" tabular>
                {formatTimerSeconds(Math.max(0, remainingSeconds))}
              </VaText>
              <VaText role="caption" tone="muted">
                {running ? 'until planned serve' : 'remaining · clock paused'}
              </VaText>
            </View>

            <AdaptiveButton
              variant="secondary"
              label={delayOpen ? 'Close delay options' : 'Running late?'}
              onPress={() => onDelayOpenChange(!delayOpen)}
            />

            {delayOpen && (
              <View
                style={{
                  gap: f.space.sm,
                  paddingTop: f.space.sm,
                  borderTopWidth: Math.max(t.separatorWidth, 1),
                  borderTopColor: t.borderHairline,
                }}
              >
                <VaText role="caption" tone="muted">
                  Delay serve time
                </VaText>
                <View style={{ flexDirection: 'row', gap: f.space.sm }}>
                  {DINNER_DELAY_OPTIONS.map((mins) => {
                    const selected = delayMinutes === mins;
                    return (
                      <Pressable
                        key={mins}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => {
                          triggerHaptic('light');
                          onDelayMinutesChange(mins);
                        }}
                        style={{
                          flex: 1,
                          minHeight: t.minTapHeight,
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderRadius: f.radius.md,
                          backgroundColor: selected ? t.bgForest : t.surfaceTinted,
                          borderWidth: 1,
                          borderColor: selected ? t.bgForest : t.borderSubtle,
                        }}
                      >
                        <VaText
                          role="label"
                          tone={selected ? 'onForest' : 'primary'}
                          tabular
                        >
                          +{mins}m
                        </VaText>
                      </Pressable>
                    );
                  })}
                </View>
                <VaText role="caption" tone="muted" tabular>
                  Current: {serveLabel} · Proposed: {formatShiftedServeTime(serveTime, serveShift + delayMinutes)}
                </VaText>
                <VaText role="caption" tone="muted">
                  Reminders pause until you resume. Time spent paused counts toward the new serve target.
                </VaText>
                <View style={{ flexDirection: 'row', gap: f.space.sm }}>
                  <AdaptiveButton
                    style={{ flex: 1 }}
                    label="Apply delay"
                    onPress={onApplyDelay}
                  />
                  <AdaptiveButton
                    variant="secondary"
                    label="Keep current plan"
                    onPress={() => onDelayOpenChange(false)}
                  />
                </View>
              </View>
            )}
          </View>
        )}
      </AdaptiveCard>
    </View>
  );
}

interface MobileLiveClockDeckProps {
  clock: DinnerClock;
  plan: OrchestratedDinnerPlan;
  totalSeconds: number;
  serveHour: number;
  serveMinute: number;
  serveLabel: string;
  validTime: boolean;
  runStarted: boolean;
  voiceOn: boolean;
  inspectedPhaseId: string | null;
  catchUpPhases: ScheduledPhase[];
  lanePalettes: Array<{ fill: string; ink: string }>;
  timers: WebKitchenTimer[];
  onToggleRun: () => void;
  onReset: () => void;
  onSelectSpeed: (speed: ClockSpeed) => void;
  onDismissCatchUp: () => void;
  onToggleVoice: () => void;
  onSelectInspectedPhase: (phaseId: string | null) => void;
  onStartTimer: (label: string, recipeTitle: string, minutes: number) => void;
  onOpenTimerSheet: () => void;
}

function MobileLiveClockDeck({
  clock,
  plan,
  totalSeconds,
  serveHour,
  serveMinute,
  serveLabel,
  validTime,
  runStarted,
  voiceOn,
  inspectedPhaseId,
  catchUpPhases,
  lanePalettes,
  timers,
  onToggleRun,
  onReset,
  onSelectSpeed,
  onDismissCatchUp,
  onToggleVoice,
  onSelectInspectedPhase,
  onStartTimer,
  onOpenTimerSheet,
}: MobileLiveClockDeckProps) {
  const t = useVaDunuTheme();
  const { remainingSeconds, running, speed } = useDinnerClockSnapshot(clock);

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

  const inspectedPhase = useMemo(() => {
    if (!inspectedPhaseId) return undefined;
    return plan.phases.find((p) => p.id === inspectedPhaseId);
  }, [inspectedPhaseId, plan.phases]);

  return (
    <AdaptiveCard
      forest
      elevation="floating"
      style={{ gap: f.space.md + 2, overflow: 'hidden', position: 'relative' }}
    >
      <AsankaGroovePattern opacity={0.08} align="right" />

      <View style={{ gap: 4 }}>
        <VaText role="caption" tone="onForestMuted" tabular>
          Start {formatClockFromOffset(serveHour, serveMinute, -plan.totalLeadMinutes)} · Serve hot{' '}
          {serveLabel}
        </VaText>
        <VaText role="timer" tone="onForest" tabular style={{ marginTop: 2 }}>
          {remainingSeconds === 0 ? 'T-0:00' : `T-${formatTimerSeconds(remainingSeconds)}`}
        </VaText>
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
              : runStarted && remainingSeconds > 0
                ? 'Resume clock'
                : speed === 1
                  ? 'Start dinner clock'
                  : 'Start rehearsal'
          }
          disabled={(!validTime && !running) || totalSeconds <= 0}
          iconName={running ? 'pause' : 'play'}
          onPress={onToggleRun}
        />
        <AdaptiveButton
          variant="secondary"
          label="Reset"
          onPress={onReset}
        />
      </View>

      <AdaptiveSegmentedControl
        inverted
        value={String(speed)}
        onChange={(value) => onSelectSpeed(Number(value) as ClockSpeed)}
        options={[
          { value: '1', label: 'Live · 1×' },
          { value: '30', label: 'Rehearse · 30×' },
          { value: '120', label: 'Rehearse · 120×' },
        ]}
      />

      {catchUpPhases.length > 0 && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: f.space.sm,
            paddingHorizontal: f.space.md,
            paddingVertical: f.space.sm,
            borderRadius: f.radius.md,
            backgroundColor: t.bgForestElevated,
            borderWidth: 1,
            borderColor: t.borderOnForest,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: f.space.sm, flex: 1 }}>
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: t.freshOnForest,
              }}
            />
            <View style={{ flex: 1, gap: 2 }}>
              <VaText role="caption" tone="onForest" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                Synced after sleep · {catchUpPhases.length}{' '}
                {catchUpPhases.length === 1 ? 'step' : 'steps'} started while away
              </VaText>
              <VaText role="caption" tone="onForestMuted">
                {catchUpPhases.map((p) => `${p.recipeTitle}: ${p.stepTitle}`).join(' · ')}
              </VaText>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss sync notice"
            onPress={onDismissCatchUp}
            style={{
              minWidth: t.minTapHeight,
              minHeight: t.minTapHeight,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="close" size={18} color={t.textOnForestMuted} />
          </Pressable>
        </View>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={voiceOn ? 'Mute dinner voice cues' : 'Enable dinner voice cues'}
        accessibilityState={{ selected: voiceOn }}
        onPress={onToggleVoice}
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
                {lanePhases.map((phase, pIdx) => {
                  const leftPct =
                    ((plan.totalLeadMinutes - phase.startBeforeServe) / plan.totalLeadMinutes) * 100;
                  const widthPct = (phase.durationMinutes / plan.totalLeadMinutes) * 100;
                  const isElapsed = minsBeforeServe <= phase.endBeforeServe;
                  const isSelected = inspectedPhase?.id === phase.id;
                  const isNarrow = widthPct < 14;
                  const stepNumber = pIdx + 1;
                  return (
                    <Pressable
                      key={phase.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Step ${stepNumber}, ${phase.recipeTitle}: ${phase.stepTitle} (${phase.durationMinutes} min)${isElapsed ? ' (scheduled time passed)' : ''}`}
                      onPress={() => {
                        triggerHaptic('light');
                        onSelectInspectedPhase(phase.id);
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
                        paddingHorizontal: isNarrow ? 0 : 6,
                        alignItems: isNarrow ? 'center' : 'flex-start',
                        justifyContent: 'center',
                      }}
                    >
                      <VaText
                        role="caption"
                        numberOfLines={1}
                        style={{
                          fontFamily: BRAND_FONTS.bodySemiBold,
                          color: isElapsed ? t.textOnForestMuted : lane.ink,
                        }}
                      >
                        {isNarrow ? String(stepNumber) : phase.stepTitle}
                      </VaText>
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
                onSelectInspectedPhase(null);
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
                      onOpenTimerSheet();
                    } else {
                      onStartTimer(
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
                        onOpenTimerSheet();
                      } else {
                        onStartTimer(phase.stepTitle, phase.recipeTitle, phase.timerMinutes!);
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
  );
}
