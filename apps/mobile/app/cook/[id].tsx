import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useKeepAwake } from 'expo-keep-awake';
import * as Speech from 'expo-speech';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import {
  formatScaledAmount,
  formatTimerSeconds,
  normalizeForSpeech,
  pickBestWebVoice,
  recipeForTable,
  SENSORY_GUIDES,
  speakPronunciation,
  speakRecipeStep,
  splitLeadingQuantity,
  stopSpeech,
} from '@va-dunu/core';
import {
  AdaptiveButton,
  AsankaGroovePattern,
  VaCulinaryProgressBar,
  VaText,
  sharedNativeStyles,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import { useAppState } from '@/src/state/AppStateContext';
import { useReducedMotion } from '@/src/theme/motion';
import { BRAND_FONTS, designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

import { MissingDestination } from '@/src/components/MissingDestination';
import { resolveRecipeLink, type RecipeLink } from '@/src/navigation/recipeLink';
import {
  changeCookTimer,
  cookRemaining,
  nextCookTimerBoundaryMs,
  nextCookTimerDeadlineMs,
  type StepTimer,
} from '@/src/navigation/cookRecovery';
import { useCookRecovery } from '@/src/navigation/useCookRecovery';

export default function FullScreenCookOSScreen() {
  const { id, guests, mode } = useLocalSearchParams();
  const link = resolveRecipeLink(id, guests, mode);
  if (!link) return <MissingDestination message="This recipe link is no longer available. Pick a dish in Cook." />;
  return <FullScreenCookOS key={[link.recipe.id, link.guests, link.mode].join(':')} link={link} />;
}

function FullScreenCookOS({ link }: { link: RecipeLink }) {
  // Keep the display awake only while a valid recipe is open.
  useKeepAwake();

  const router = useRouter();
  const t = useVaDunuTheme();
  const { hub } = useAppState();

  const baseRecipe = link.recipe;
  const isKit = link.mode === 'kit' && Boolean(baseRecipe.kitMode);
  const guests = link.guests;
  const recipe = useMemo(() => recipeForTable(baseRecipe, guests, hub.defaultUnit), [baseRecipe, guests, hub.defaultUnit]);
  const scale = guests / recipe.baseServings;
  const steps = isKit && recipe.kitMode ? recipe.kitMode.expressSteps : recipe.method;
  // Use authored steps for the storage signature; changing display units must not clear this cook.
  const authoredSteps = isKit && baseRecipe.kitMode ? baseRecipe.kitMode.expressSteps : baseRecipe.method;
  const durations = useMemo(() => authoredSteps.map(step => (step.timerMinutes || 0) * 60000), [authoredSteps]);
  const plan = useMemo(() => JSON.stringify(authoredSteps.map((step, index) => [step.title, durations[index]])), [authoredSteps, durations]);
  const storageKey = `va-dunu-native-cook-v1:${baseRecipe.id}:${guests}:${link.mode}`;
  const { session, save, finish } = useCookRecovery(storageKey, plan, durations);
  const stepIdx = session?.step ?? 0;

  const [voiceOn, setVoiceOn] = useState(false);
  const [panel, setPanel] = useState<'none' | 'ingredients' | 'rescue'>('none');
  const [selection, setSelection] = useState<{ step: number; id: string } | null>(null);
  const bestNativeVoiceRef = useRef<string | undefined>(undefined);

  const currentStep = steps[stepIdx] || steps[0];
  const timerTotal = (currentStep.timerMinutes || 0) * 60;
  const timer = session?.timers[stepIdx];
  const [now, setNow] = useState(Date.now);
  const activeTimers = Object.entries(session?.timers ?? {}).filter(([, value]) => value.deadlineAt != null && cookRemaining(value, now) > 0);
  const otherActiveSteps = activeTimers.filter(([index]) => Number(index) !== stepIdx).map(([index]) => Number(index) + 1);
  const otherExpiredSteps = Object.entries(session?.timers ?? {})
    .filter(([index, value]) => Number(index) !== stepIdx && cookRemaining(value, now) === 0)
    .map(([index]) => Number(index) + 1);
  const previousActive = useRef<Set<string>>(new Set());
  const finishing = useRef(false);


  // Pick the highest-quality Enhanced / Premium / Neural OS voice once on native iOS & Android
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
        if (chosen) {
          bestNativeVoiceRef.current = chosen.voiceURI;
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (voiceOn) {
      if (Platform.OS === 'web') {
        speakRecipeStep(recipe.id, isKit ? 'kit' : 'scratch', stepIdx, currentStep.title, currentStep.instruction);
      } else {
        Speech.stop();
        const spoken = normalizeForSpeech(`Step ${stepIdx + 1}. ${currentStep.title}. ${currentStep.instruction}`);
        Speech.speak(spoken, {
          rate: 0.98,
          pitch: 1.0,
          voice: bestNativeVoiceRef.current,
        });
      }
    } else if (Platform.OS === 'web') {
      stopSpeech();
    } else {
      Speech.stop();
    }
  }, [stepIdx, currentStep, voiceOn, recipe.id, isKit]);

  useEffect(() => {
    return () => {
      stopSpeech();
      Speech.stop();
    };
  }, []);

  useEffect(() => {
    if (!session) return;
    const delay = nextCookTimerDeadlineMs(session.timers, Date.now());
    if (delay === null) return;
    const refresh = () => setNow(Date.now());
    const timeout = setTimeout(refresh, Math.min(delay + 1, 2_147_483_647));
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => {
      clearTimeout(timeout);
      listener.remove();
    };
  }, [session, now]);

  useEffect(() => {
    if (!session) return;
    const running = new Set<string>();
    for (const [index, value] of Object.entries(session.timers)) {
      if (value.deadlineAt === null) continue;
      const id = `${index}:${value.deadlineAt}`;
      if (cookRemaining(value, now) > 0) running.add(id);
      else if (previousActive.current.has(id) && (AppState.currentState === 'active' || Platform.OS === 'web')) {
        triggerHaptic('success');
        if (voiceOn) {
          const message = `Timer finished for step ${Number(index) + 1}. Check the food before moving on.`;
          if (Platform.OS === 'web') speakPronunciation(message);
          else Speech.speak(normalizeForSpeech(message), { voice: bestNativeVoiceRef.current });
        }
      }
    }
    previousActive.current = running;
  }, [now, session, voiceOn]);

  const leave = () => {
    stopSpeech();
    Speech.stop();
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/recipe/[id]', params: { id: baseRecipe.id, guests: String(guests), mode: link.mode } });
  };

  const guide = currentStep.sensoryGuide && SENSORY_GUIDES[currentStep.sensoryGuide];
  const activeSwatch = selection?.step === stepIdx ? guide?.swatches.find((sw) => sw.id === selection.id) : undefined;

  const progressFraction = (stepIdx + 1) / Math.max(1, steps.length);

  if (!session) {
    return <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={{ flex: 1, backgroundColor: t.bgForest, justifyContent: 'center', padding: f.space.xl }}>
      <VaText tone="onForest" accessibilityRole="header">Opening your cook…</VaText>
    </SafeAreaView>;
  }

  return (
    <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={{ flex: 1, backgroundColor: t.bgForest }}>
      <AsankaGroovePattern opacity={0.05} align="right" />

      {/* Stove-Ready Top Controls: Always know how to operate & leave */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: f.space.lg,
          paddingVertical: f.space.md,
          borderBottomWidth: 1,
          borderBottomColor: t.borderOnForest,
        }}
      >
        <View style={{ flex: 1, paddingRight: f.space.md }}>
          <VaText role="bodyStrong" tone="onForest" numberOfLines={1} style={{ fontFamily: BRAND_FONTS.displaySemiBold }}>
            {recipe.title}
          </VaText>
          <VaText role="caption" tone="onForestMuted" tabular>
            Step {stepIdx + 1} of {steps.length} · {guests} guests · Screen awake
          </VaText>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: f.space.sm }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Toggle voice guide"
            accessibilityState={{ selected: voiceOn }}
            onPress={() => {
              triggerHaptic('light');
              const next = !voiceOn;
              setVoiceOn(next);
              if (!next) {
                Speech.stop();
              }
            }}
            style={{
              minWidth: 40,
              minHeight: 40,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: f.radius.md,
              backgroundColor: voiceOn ? t.accent : t.bgForestElevated,
              borderWidth: 1,
              borderColor: voiceOn ? t.accent : t.borderOnForest,
            }}
          >
            <Ionicons
              name={voiceOn ? 'volume-high' : 'volume-mute'}
              size={18}
              color={voiceOn ? t.accentInk : t.textOnForest}
            />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => {
              triggerHaptic('light');
              leave();
            }}
            style={{
              minHeight: 40,
              justifyContent: 'center',
              paddingHorizontal: f.space.md,
              borderRadius: f.radius.md,
              backgroundColor: t.bgForestElevated,
              borderWidth: 1,
              borderColor: t.borderOnForest,
            }}
          >
            <VaText role="label" tone="onForest">
              Done
            </VaText>
          </Pressable>
        </View>
      </View>

      {otherActiveSteps.length > 0 && (
        <View style={{ paddingHorizontal: f.space.lg, paddingBottom: f.space.sm }}>
          <VaText role="small" tone="onForestMuted">
            {otherActiveSteps.length === 1 ? 'Timer running on step' : 'Timers running on steps'} {otherActiveSteps.join(', ')}
          </VaText>
        </View>
      )}

      {otherExpiredSteps.length > 0 && (
        <View style={{ paddingHorizontal: f.space.lg, paddingBottom: f.space.sm }}>
          <VaText role="small" tone="onForest" accessibilityLiveRegion="polite">
            {otherExpiredSteps.length === 1 ? 'Timer finished on step' : 'Timers finished on steps'} {otherExpiredSteps.join(', ')}. Check the food.
          </VaText>
        </View>
      )}

      {/* Glowing Ember Progress Track */}
      <View style={{ paddingHorizontal: f.space.lg, paddingTop: f.space.md }}>
        <VaCulinaryProgressBar
          forest
          progress={progressFraction}
          accessibilityLabel={`Step ${stepIdx + 1} of ${steps.length}`}
        />
      </View>

      {/* Quick Overlay Drawer Toggles (Ingredients / Pot Rescue) */}
      <View style={{ flexDirection: 'row', gap: f.space.sm, paddingHorizontal: f.space.lg, paddingTop: f.space.md }}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: panel === 'ingredients' }}
          onPress={() => {
            triggerHaptic('light');
            setPanel((p) => (p === 'ingredients' ? 'none' : 'ingredients'));
          }}
          style={{
            flex: 1,
            minHeight: 40,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: f.space.sm,
            paddingVertical: f.space.sm,
            borderRadius: f.radius.md,
            backgroundColor: panel === 'ingredients' ? t.accent : t.bgForestElevated,
            borderWidth: 1,
            borderColor: panel === 'ingredients' ? t.accent : t.borderOnForest,
          }}
        >
          <Ionicons
            name="list"
            size={16}
            color={panel === 'ingredients' ? t.accentInk : t.textOnForest}
          />
          <VaText role="caption" tone={panel === 'ingredients' ? 'accentInk' : 'onForest'} style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
            Ingredients
          </VaText>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: panel === 'rescue' }}
          onPress={() => {
            triggerHaptic('light');
            setPanel((p) => (p === 'rescue' ? 'none' : 'rescue'));
          }}
          style={{
            flex: 1,
            minHeight: 40,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: f.space.sm,
            paddingVertical: f.space.sm,
            borderRadius: f.radius.md,
            backgroundColor: panel === 'rescue' ? t.accent : t.bgForestElevated,
            borderWidth: 1,
            borderColor: panel === 'rescue' ? t.accent : t.borderOnForest,
          }}
        >
          <Ionicons
            name="warning-outline"
            size={16}
            color={panel === 'rescue' ? t.accentInk : t.textOnForest}
          />
          <VaText role="caption" tone={panel === 'rescue' ? 'accentInk' : 'onForest'} style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
            Pot rescue
          </VaText>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: f.space.lg, gap: f.space.lg, paddingBottom: f.space.xxl }}>
        {panel === 'ingredients' && (
          <View
            style={{
              padding: f.space.md,
              borderRadius: f.radius.lg,
              backgroundColor: t.bgForestElevated,
              borderWidth: 1,
              borderColor: t.borderOnForest,
              gap: f.space.sm,
            }}
          >
            <VaText role="label" tone="accentOnForest">
              Scaled for {guests} guests
            </VaText>
            {isKit && recipe.kitMode
              ? [...recipe.kitMode.includedInBox, ...recipe.kitMode.freshItemsNeeded].map((item) => {
                  const { quantity, rest } = splitLeadingQuantity(item);
                  return (
                    <View
                      key={item}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'baseline',
                        justifyContent: 'space-between',
                        gap: f.space.md,
                      }}
                    >
                      <VaText role="small" tone="onForest" style={{ flex: 1 }}>
                        {quantity ? rest : item}
                      </VaText>
                      {quantity ? (
                        <VaText role="measure" tone="measureOnForest">
                          {quantity}
                        </VaText>
                      ) : null}
                    </View>
                  );
                })
              : recipe.ingredients.map((ing) => (
                  <View
                    key={ing.name}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'baseline',
                      justifyContent: 'space-between',
                      gap: f.space.md,
                    }}
                  >
                    <VaText role="small" tone="onForest" style={{ flex: 1 }}>
                      {ing.name}
                    </VaText>
                    <VaText role="measure" tone="measureOnForest">
                      {hub.defaultUnit === 'us'
                        ? formatScaledAmount(ing.usAmount, ing.usUnit, scale)
                        : formatScaledAmount(ing.metricAmount, ing.metricUnit, scale)}
                    </VaText>
                  </View>
                ))}
          </View>
        )}

        {panel === 'rescue' && (
          <View
            style={{
              padding: f.space.md,
              borderRadius: f.radius.lg,
              backgroundColor: t.bgForestElevated,
              borderWidth: 1,
              borderColor: t.borderOnForest,
              gap: f.space.sm,
            }}
          >
            <VaText role="label" tone="accentOnForest">
              Instant pot rescue matrix
            </VaText>
            {recipe.failureModes.map((fm) => (
              <Text
                key={fm.failure}
                style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 14, color: t.textOnForest, lineHeight: 20 }}
              >
                <Text style={{ fontFamily: BRAND_FONTS.bodyBold }}>{fm.failure}: </Text>
                {fm.countermeasure}
              </Text>
            ))}
          </View>
        )}

        {/* Active Step Hero Typography with reduced-motion-aware entrance */}
        <AnimatedStepStage stepKey={stepIdx}>
          <VaText role="label" tone="accentOnForest" tabular>
            Step {stepIdx + 1} of {steps.length}
          </VaText>
          <VaText role="heading" tone="onForest">
            {currentStep.title}
          </VaText>
          <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 18, lineHeight: 28, color: t.textOnForest }}>
            {currentStep.instruction}
          </Text>
        </AnimatedStepStage>

        {currentStep.checkpoint && (
          <View style={{ paddingLeft: f.space.md, borderLeftWidth: 3, borderLeftColor: t.freshOnForest }}>
            <VaText role="label" tone="freshOnForest">
              Sensory checkpoint
            </VaText>
            <VaText role="body" tone="onForestMuted" style={{ marginTop: f.space.xs }}>
              {currentStep.checkpoint}
            </VaText>
          </View>
        )}

        {/* Live Circular Native SVG Timer Ring */}
        {currentStep.timerMinutes && (
          <StepTimerCard
            key={stepIdx}
            timer={timer}
            timerTotal={timerTotal}
            timerLabel={currentStep.timerLabel || `${currentStep.timerMinutes}-minute target`}
            onToggleTimer={(time) => {
              setNow(time);
              save(previous => ({
                ...previous,
                timers: { ...previous.timers, [stepIdx]: changeCookTimer(previous.timers[stepIdx], timerTotal * 1000, time) },
              }));
            }}
          />
        )}

        {/* Ghanaian Visual Sensory Calibration Dial */}
        {guide && (
          <View
            style={{
              padding: f.space.md,
              borderRadius: f.radius.lg,
              backgroundColor: t.bgForestElevated,
              borderWidth: 1,
              borderColor: t.borderOnForest,
              gap: f.space.md,
            }}
          >
            <VaText role="bodyStrong" tone="onForest" style={{ fontFamily: BRAND_FONTS.displaySemiBold }}>
              {guide.title}
            </VaText>
            <VaText role="small" tone="onForestMuted">
              {guide.subtitle}
            </VaText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: f.space.sm }}>
              {guide.swatches.map((sw) => {
                const active = sw.id === activeSwatch?.id;
                return (
                  <Pressable
                    key={sw.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      triggerHaptic('light');
                      setSelection({ step: stepIdx, id: sw.id });
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: f.space.sm,
                      minHeight: 38,
                      paddingHorizontal: f.space.md,
                      paddingVertical: f.space.sm,
                      borderRadius: f.radius.md,
                      borderWidth: 1,
                      borderColor: active ? t.accentOnForest : t.borderOnForest,
                      backgroundColor: active ? t.accentSoft : 'transparent',
                    }}
                  >
                    <View style={{ width: 12, height: 12, borderRadius: f.radius.pill, backgroundColor: sw.color }} />
                    <VaText role="caption" tone="onForest" style={{ fontFamily: BRAND_FONTS.bodyMedium }}>
                      {sw.label}
                    </VaText>
                  </Pressable>
                );
              })}
            </View>
            {activeSwatch && (
              <VaText role="small" tone="onForestMuted" accessibilityLiveRegion="polite">
                {activeSwatch.status}. {activeSwatch.guidance}
              </VaText>
            )}
          </View>
        )}
      </ScrollView>

      {/* Bottom Thumb-Zone Step Navigation */}
      <View
        style={{
          flexDirection: 'row',
          gap: f.space.md,
          paddingHorizontal: f.space.lg,
          paddingVertical: f.space.md,
          borderTopWidth: 1,
          borderTopColor: t.borderOnForest,
        }}
      >
        <AdaptiveButton
          variant="secondary"
          disabled={stepIdx === 0}
          label="Previous"
          onPress={() => {
            setNow(Date.now());
            save(previous => ({ ...previous, step: Math.max(0, previous.step - 1) }));
          }}
          style={{ flex: 0.85 }}
          fullWidth
        />
        <AdaptiveButton
          label={stepIdx < steps.length - 1 ? 'Next step' : 'Finish dish'}
          trailingIconName={stepIdx < steps.length - 1 ? 'arrow-forward' : 'checkmark'}
          onPress={() => {
            if (stepIdx < steps.length - 1) {
              setNow(Date.now());
              save(previous => ({ ...previous, step: Math.min(steps.length - 1, previous.step + 1) }));
            } else {
              if (finishing.current) return;
              finishing.current = true;
              triggerHaptic('success');
              void finish().then(leave);
            }
          }}
          style={{ flex: 1.4 }}
          fullWidth
        />
      </View>
    </SafeAreaView>
  );
}

function AnimatedStepStage({ stepKey, children }: { stepKey: number; children: React.ReactNode }) {
  const reducedMotion = useReducedMotion();
  const opacity = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const prevKey = useRef(stepKey);

  useEffect(() => {
    if (prevKey.current === stepKey) return;
    const dir = stepKey > prevKey.current ? 1 : -1;
    prevKey.current = stepKey;
    if (reducedMotion) {
      opacity.setValue(1);
      translateX.setValue(0);
      return;
    }
    opacity.setValue(0.15);
    translateX.setValue(dir * 22);
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: f.motion.base,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(translateX, {
        toValue: 0,
        duration: f.motion.base,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();
  }, [stepKey, reducedMotion, opacity, translateX]);

  return (
    <Animated.View style={{ gap: f.space.md, opacity, transform: [{ translateX }] }}>
      {children}
    </Animated.View>
  );
}

interface StepTimerCardProps {
  timer: StepTimer | undefined;
  timerTotal: number;
  timerLabel: string;
  onToggleTimer: (now: number) => void;
}

function StepTimerCard({ timer, timerTotal, timerLabel, onToggleTimer }: StepTimerCardProps) {
  const t = useVaDunuTheme();
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (!timer || timer.deadlineAt === null) return;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      if (timeoutId !== undefined) clearTimeout(timeoutId);
      const delay = nextCookTimerBoundaryMs(timer, Date.now());
      if (delay === null) return;
      timeoutId = setTimeout(() => {
        setNow(Date.now());
        schedule();
      }, delay);
    };
    const resync = () => {
      setNow(Date.now());
      schedule();
    };
    schedule();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') resync();
    });
    return () => {
      if (timeoutId !== undefined) clearTimeout(timeoutId);
      listener.remove();
    };
  }, [timer]);

  const timerSec = timer ? Math.ceil(cookRemaining(timer, now) / 1000) : timerTotal;
  const timerRunning = timer?.deadlineAt != null && timerSec > 0;
  const timerExpired = !!timer && timerSec === 0;
  const ringRadius = 46;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = timerTotal > 0 ? ringCirc * (1 - timerSec / timerTotal) : 0;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: f.space.lg,
        borderRadius: f.radius.lg,
        backgroundColor: t.bgForestElevated,
        borderWidth: 1,
        borderColor: t.borderOnForest,
      }}
    >
      <View style={{ width: 108, height: 108, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={108} height={108} viewBox="0 0 108 108">
          <Circle
            cx={54}
            cy={54}
            r={ringRadius}
            stroke={t.borderOnForest}
            strokeWidth={6}
            fill="none"
          />
          <Circle
            cx={54}
            cy={54}
            r={ringRadius}
            stroke={timerSec === 0 ? t.freshOnForest : t.accentOnForest}
            strokeWidth={6}
            strokeLinecap="round"
            strokeDasharray={ringCirc}
            strokeDashoffset={ringOffset}
            fill="none"
            rotation={-90}
            origin="54, 54"
          />
        </Svg>
        <Text
          style={[
            { position: 'absolute', fontFamily: BRAND_FONTS.displayBold, fontSize: 19, color: t.textOnForest },
            sharedNativeStyles.tabular,
          ]}
        >
          {formatTimerSeconds(timerSec)}
        </Text>
      </View>

      <View style={{ flex: 1, paddingLeft: f.space.lg, gap: f.space.md }}>
        <VaText role="label" tone="onForest">
          {timerLabel}
        </VaText>
        <VaText role="small" tone="onForestMuted" accessibilityLiveRegion="polite">
          {timerExpired ? 'Timer finished. Check the food before moving on.' : 'Check the timer here after leaving the app.'}
        </VaText>
        <AdaptiveButton
          fullWidth
          iconName={timerRunning ? 'pause' : 'play'}
          label={timerRunning ? 'Pause timer' : timerExpired ? 'Restart timer' : timer ? 'Resume timer' : 'Start timer'}
          onPress={() => {
            const time = Date.now();
            setNow(time);
            onToggleTimer(time);
          }}
        />
      </View>
    </View>
  );
}
