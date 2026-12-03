import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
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
  const { hub, startTimer } = useAppState();

  const baseRecipe = link.recipe;
  const isKit = link.mode === 'kit' && Boolean(baseRecipe.kitMode);
  const guests = link.guests;
  const recipe = useMemo(() => recipeForTable(baseRecipe, guests, hub.defaultUnit), [baseRecipe, guests, hub.defaultUnit]);
  const scale = guests / recipe.baseServings;
  const steps = isKit && recipe.kitMode ? recipe.kitMode.expressSteps : recipe.method;

  const [stepIdx, setStepIdx] = useState(0);
  const [voiceOn, setVoiceOn] = useState(false);
  const [panel, setPanel] = useState<'none' | 'ingredients' | 'rescue'>('none');
  const [selection, setSelection] = useState<{ step: number; id: string } | null>(null);
  const bestNativeVoiceRef = useRef<string | undefined>(undefined);

  const currentStep = steps[stepIdx] || steps[0];
  const timerTotal = (currentStep.timerMinutes || 0) * 60;
  const [timerSec, setTimerSec] = useState(timerTotal);
  const [timerRunning, setTimerRunning] = useState(false);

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
    setTimerSec((currentStep.timerMinutes || 0) * 60);
    setTimerRunning(false);
  }, [stepIdx, currentStep]);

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
    if (!timerRunning || timerSec <= 0) return;
    const interval = setInterval(() => {
      setTimerSec((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          triggerHaptic('success');
          const msg = `Timer finished for ${currentStep.title}. Check your sensory cue.`;
          if (Platform.OS === 'web') {
            speakPronunciation(msg);
          } else {
            Speech.speak(normalizeForSpeech(msg), {
              rate: 0.98,
              voice: bestNativeVoiceRef.current,
            });
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [timerRunning, timerSec, currentStep.title]);

  const guide = currentStep.sensoryGuide && SENSORY_GUIDES[currentStep.sensoryGuide];
  const activeSwatch = selection?.step === stepIdx ? guide?.swatches.find((sw) => sw.id === selection.id) : undefined;

  const ringRadius = 46;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = timerTotal > 0 ? ringCirc * (1 - timerSec / timerTotal) : 0;
  const progressFraction = (stepIdx + 1) / Math.max(1, steps.length);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bgForest }}>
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
            Step {stepIdx + 1} of {steps.length} · {guests} guests · Screen awake
          </VaText>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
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
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => {
              triggerHaptic('light');
              Speech.stop();
              if (router.canGoBack()) router.back();
              else router.replace({ pathname: '/recipe/[id]', params: { id: baseRecipe.id, guests: String(guests), mode: link.mode } });
            }}
            style={{
              minHeight: 40,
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
          </Pressable>
        </View>
      </View>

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
        </Pressable>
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
              Scaled for {guests} guests
            </VaText>
            {isKit && recipe.kitMode
              ? [...recipe.kitMode.includedInBox, ...recipe.kitMode.freshItemsNeeded].map((item) => (
                  <VaText key={item} role="small" tone="onForest">
                    • {item}
                  </VaText>
                ))
              : recipe.ingredients.map((ing) => (
                  <VaText key={ing.name} role="small" tone="onForest">
                    •{' '}
                    {hub.defaultUnit === 'us'
                      ? formatScaledAmount(ing.usAmount, ing.usUnit, scale)
                      : formatScaledAmount(ing.metricAmount, ing.metricUnit, scale)}{' '}
                    {ing.name}
                  </VaText>
                ))}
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
            {currentStep.instruction}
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
                {currentStep.timerLabel || `${currentStep.timerMinutes}-minute target`}
              </VaText>
              <AdaptiveButton
                fullWidth
                iconName={timerRunning ? 'pause' : 'play'}
                label={timerRunning ? 'Pause timer' : 'Start timer'}
                onPress={() => {
                  if (!timerRunning && timerSec === timerTotal) {
                    startTimer(currentStep.timerLabel || currentStep.title, recipe.title, currentStep.timerMinutes!);
                  }
                  setTimerRunning((r) => !r);
                }}
              />
            </View>
          </View>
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
                      gap: 7,
                      minHeight: 38,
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
          onPress={() => setStepIdx((i) => Math.max(0, i - 1))}
          style={{ flex: 0.85 }}
          fullWidth
        />
        <AdaptiveButton
          label={stepIdx < steps.length - 1 ? 'Next step' : 'Finish dish'}
          trailingIconName={stepIdx < steps.length - 1 ? 'arrow-forward' : 'checkmark'}
          onPress={() => {
            if (stepIdx < steps.length - 1) {
              setStepIdx((i) => i + 1);
            } else {
              triggerHaptic('success');
              Speech.stop();
              if (router.canGoBack()) router.back();
              else router.replace({ pathname: '/recipe/[id]', params: { id: baseRecipe.id, guests: String(guests), mode: link.mode } });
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
    <Animated.View style={{ gap: 10, opacity, transform: [{ translateX }] }}>
      {children}
    </Animated.View>
  );
}
