import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useKeepAwake } from 'expo-keep-awake';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import {
  formatScaledAmount,
  formatTimerSeconds,
  getRecipeStepSegments,
  recipeForTable,
  SENSORY_GUIDES,
  splitLeadingQuantity,
} from '@va-dunu/core';
import {
  AdaptiveButton,
  AdaptivePressable,
  AsankaGroovePattern,
  VaCulinaryProgressBar,
  VaText,
} from '@/src/components/NativePrimitives';
import { sharedNativeStyles, triggerHaptic } from '@/src/components/nativePrimitiveHelpers';
import { useMobileSpeech } from '@/src/hooks/useMobileSpeech';
import { useAppState } from '@/src/state/appState';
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
  const { hub, prepChecksByRecipe, togglePrepCheck } = useAppState();

  const baseRecipe = link.recipe;
  const isKit = link.mode === 'kit' && Boolean(baseRecipe.kitMode);
  const guests = link.guests;
  const kitBoxes =
    isKit && baseRecipe.kitMode
      ? Math.max(1, Math.min(6, Math.round(guests / baseRecipe.kitMode.baseBoxServings)))
      : undefined;
  const recipe = useMemo(
    () => recipeForTable(baseRecipe, guests, hub.defaultUnit, kitBoxes),
    [baseRecipe, guests, hub.defaultUnit, kitBoxes]
  );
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
  const { speak, speakStep, stop } = useMobileSpeech();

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


  useEffect(() => {
    if (voiceOn) {
      speakStep(recipe.id, isKit ? 'kit' : 'scratch', stepIdx, currentStep.title, currentStep.instruction, {
        rate: 0.98,
        pitch: 1.0,
      });
    } else {
      stop();
    }
  }, [stepIdx, currentStep, voiceOn, recipe.id, isKit, speakStep, stop]);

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
          speak(message, { interrupt: false });
        }
      }
    }
    previousActive.current = running;
  }, [now, session, voiceOn, speak]);

  const leave = () => {
    stop();
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/recipe/[id]', params: { id: baseRecipe.id, guests: String(guests), mode: link.mode } });
  };

  const guide = currentStep.sensoryGuide && SENSORY_GUIDES[currentStep.sensoryGuide];
  const activeSwatch = selection?.step === stepIdx ? guide?.swatches.find((sw) => sw.id === selection.id) : undefined;

  const progressFraction = (stepIdx + 1) / Math.max(1, steps.length);

  if (!session) {
    return <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={{ flex: 1, backgroundColor: t.bgForest, justifyContent: 'center', padding: 24 }}>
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
        <View style={{ flex: 1, paddingRight: 10 }}>
          <VaText role="bodyStrong" tone="onForest" numberOfLines={1} style={{ fontFamily: BRAND_FONTS.displaySemiBold }}>
            {recipe.title}
          </VaText>
          <VaText role="caption" tone="onForestMuted" tabular>
            Step {stepIdx + 1} of {steps.length} · {kitBoxes ? `${kitBoxes} ${kitBoxes === 1 ? 'box' : 'boxes'} · ` : ''}{guests} guests · Screen awake
          </VaText>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <AdaptivePressable
            accessibilityRole="button"
            accessibilityLabel="Toggle voice guide"
            selected={voiceOn}
            onPress={() => {
              triggerHaptic('light');
              const next = !voiceOn;
              setVoiceOn(next);
              if (!next) {
                stop();
              }
            }}
            style={{
              minWidth: t.minTapHeight,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 10,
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
          </AdaptivePressable>

          <AdaptivePressable
            accessibilityRole="button"
            accessibilityLabel="Done"
            onPress={() => {
              triggerHaptic('light');
              leave();
            }}
            style={{
              justifyContent: 'center',
              paddingHorizontal: 14,
              borderRadius: 10,
              backgroundColor: t.bgForestElevated,
              borderWidth: 1,
              borderColor: t.borderOnForest,
            }}
          >
            <VaText role="label" tone="onForest">
              Done
            </VaText>
          </AdaptivePressable>
        </View>
      </View>

      {otherActiveSteps.length > 0 && (
        <View style={{ paddingHorizontal: f.space.lg, paddingBottom: 8 }}>
          <VaText role="small" tone="onForestMuted">
            {otherActiveSteps.length === 1 ? 'Timer running on step' : 'Timers running on steps'} {otherActiveSteps.join(', ')}
          </VaText>
        </View>
      )}

      {otherExpiredSteps.length > 0 && (
        <View style={{ paddingHorizontal: f.space.lg, paddingBottom: 8 }}>
          <VaText role="small" tone="onForest" accessibilityLiveRegion="polite">
            {otherExpiredSteps.length === 1 ? 'Timer finished on step' : 'Timers finished on steps'} {otherExpiredSteps.join(', ')}. Check the food.
          </VaText>
        </View>
      )}

      {/* Glowing Ember Progress Track */}
      <View style={{ paddingHorizontal: f.space.lg, paddingTop: 10 }}>
        <VaCulinaryProgressBar
          forest
          progress={progressFraction}
          accessibilityLabel={`Step ${stepIdx + 1} of ${steps.length}`}
        />
      </View>

      {/* Quick Overlay Drawer Toggles (Ingredients / Pot Rescue) */}
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: f.space.lg, paddingTop: 10 }}>
        <AdaptivePressable
          accessibilityRole="button"
          accessibilityLabel="Ingredients"
          selected={panel === 'ingredients'}
          onPress={() => {
            triggerHaptic('light');
            setPanel((p) => (p === 'ingredients' ? 'none' : 'ingredients'));
          }}
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            paddingVertical: 8,
            borderRadius: 10,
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
        </AdaptivePressable>

        <AdaptivePressable
          accessibilityRole="button"
          accessibilityLabel="Pot rescue"
          selected={panel === 'rescue'}
          onPress={() => {
            triggerHaptic('light');
            setPanel((p) => (p === 'rescue' ? 'none' : 'rescue'));
          }}
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            paddingVertical: 8,
            borderRadius: 10,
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
        </AdaptivePressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 32 }}>
        {panel === 'ingredients' && (
          <View
            style={{
              padding: 14,
              borderRadius: 12,
              backgroundColor: t.bgForestElevated,
              borderWidth: 1,
              borderColor: t.borderOnForest,
              gap: 6,
            }}
          >
            <VaText role="label" tone="accentOnForest">
              {kitBoxes ? `${kitBoxes} ${kitBoxes === 1 ? 'box' : 'boxes'} · ` : ''}Scaled for {guests} guests
            </VaText>
            {(() => {
              const checkedSet = new Set(prepChecksByRecipe[recipe.id] ?? []);
              return isKit && recipe.kitMode
                ? [...recipe.kitMode.includedInBox, ...recipe.kitMode.freshItemsNeeded].map((item) => {
                    const { quantity, rest } = splitLeadingQuantity(item);
                    const checked = checkedSet.has(item);
                    return (
                      <Pressable
                        key={item}
                        accessibilityRole="checkbox"
                        accessibilityLabel={`Mark ${item} as prepped`}
                        accessibilityState={{ checked }}
                        onPress={() => togglePrepCheck(recipe.id, item)}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          minHeight: t.minTapHeight,
                        }}
                      >
                        <Ionicons
                          name={checked ? 'checkbox' : 'square-outline'}
                          size={20}
                          color={checked ? t.freshOnForest : t.textOnForestMuted}
                        />
                        <VaText
                          role="small"
                          tone={checked ? 'onForestMuted' : 'onForest'}
                          style={{ flex: 1, textDecorationLine: checked ? 'line-through' : 'none' }}
                        >
                          {quantity ? rest : item}
                        </VaText>
                        {quantity ? (
                          <VaText role="measure" tone="measureOnForest">
                            {quantity}
                          </VaText>
                        ) : null}
                      </Pressable>
                    );
                  })
                : recipe.ingredients.map((ing) => {
                    const checked = checkedSet.has(ing.name);
                    return (
                      <Pressable
                        key={ing.name}
                        accessibilityRole="checkbox"
                        accessibilityLabel={`Mark ${ing.name} as prepped`}
                        accessibilityState={{ checked }}
                        onPress={() => togglePrepCheck(recipe.id, ing.name)}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          minHeight: t.minTapHeight,
                        }}
                      >
                        <Ionicons
                          name={checked ? 'checkbox' : 'square-outline'}
                          size={20}
                          color={checked ? t.freshOnForest : t.textOnForestMuted}
                        />
                        <VaText
                          role="small"
                          tone={checked ? 'onForestMuted' : 'onForest'}
                          style={{ flex: 1, textDecorationLine: checked ? 'line-through' : 'none' }}
                        >
                          {ing.name}
                        </VaText>
                        <VaText role="measure" tone="measureOnForest">
                          {hub.defaultUnit === 'us'
                            ? formatScaledAmount(ing.usAmount, ing.usUnit, scale)
                            : formatScaledAmount(ing.metricAmount, ing.metricUnit, scale)}
                        </VaText>
                      </Pressable>
                    );
                  });
            })()}
          </View>
        )}

        {panel === 'rescue' && (
          <View
            style={{
              padding: 14,
              borderRadius: 12,
              backgroundColor: t.bgForestElevated,
              borderWidth: 1,
              borderColor: t.borderOnForest,
              gap: 8,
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
            {getRecipeStepSegments(
              baseRecipe,
              stepIdx,
              isKit ? 'kit' : 'scratch',
              guests,
              hub.defaultUnit,
              kitBoxes
            ).map((segment, segIdx) =>
              segment.isScaledAmount ? (
                <VaText
                  key={segIdx}
                  role="body"
                  tone="measureOnForest"
                  tabular
                  style={{ fontFamily: BRAND_FONTS.bodyBold }}
                >
                  {segment.text}
                </VaText>
              ) : (
                segment.text
              )
            )}
          </Text>
        </AnimatedStepStage>

        {currentStep.checkpoint && (
          <View style={{ paddingLeft: 14, borderLeftWidth: 3, borderLeftColor: t.freshOnForest }}>
            <VaText role="label" tone="freshOnForest">
              Sensory checkpoint
            </VaText>
            <VaText role="body" tone="onForestMuted" style={{ marginTop: 2 }}>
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
              padding: 14,
              borderRadius: 12,
              backgroundColor: t.bgForestElevated,
              borderWidth: 1,
              borderColor: t.borderOnForest,
              gap: 10,
            }}
          >
            <VaText role="bodyStrong" tone="onForest" style={{ fontFamily: BRAND_FONTS.displaySemiBold }}>
              {guide.title}
            </VaText>
            <VaText role="small" tone="onForestMuted">
              {guide.subtitle}
            </VaText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {guide.swatches.map((sw) => {
                const active = sw.id === activeSwatch?.id;
                return (
                  <AdaptivePressable
                    key={sw.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${guide.title}: ${sw.label}`}
                    selected={active}
                    onPress={() => {
                      triggerHaptic('light');
                      setSelection({ step: stepIdx, id: sw.id });
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 7,
                      paddingHorizontal: 11,
                      paddingVertical: 7,
                      borderRadius: 9,
                      borderWidth: 1,
                      borderColor: active ? t.accentOnForest : t.borderOnForest,
                      backgroundColor: active ? t.accentSoft : 'transparent',
                    }}
                  >
                    <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: sw.color }} />
                    <VaText role="caption" tone="onForest" style={{ fontFamily: BRAND_FONTS.bodyMedium }}>
                      {sw.label}
                    </VaText>
                  </AdaptivePressable>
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
          gap: 12,
          paddingHorizontal: f.space.lg,
          paddingVertical: 14,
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
  const opacity = useState(() => new Animated.Value(1))[0];
  const translateX = useState(() => new Animated.Value(0))[0];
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
    <Animated.View style={{ gap: 10, opacity, transform: [{ translateX }] }}>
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
        padding: 16,
        borderRadius: 14,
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

      <View style={{ flex: 1, paddingLeft: 16, gap: 10 }}>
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
