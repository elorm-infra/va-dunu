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
  RECIPE_BY_ID,
  SENSORY_GUIDES,
  speakPronunciation,
  speakRecipeStep,
  stopSpeech,
} from '@va-dunu/core';
import {
  AdaptiveButton,
  sharedNativeStyles,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import { useAppState } from '@/src/state/AppStateContext';
import { BRAND_FONTS, useVaDunuTheme } from '@/src/theme/tokens';

export default function FullScreenCookOSScreen() {
  // Keep phone screen awake while hands are busy at the stove
  useKeepAwake();

  const { id, guests: guestsParam, mode: modeParam } = useLocalSearchParams<{
    id: string;
    guests?: string;
    mode?: string;
  }>();
  const router = useRouter();
  const t = useVaDunuTheme();
  const { hub, startTimer } = useAppState();

  const baseRecipe = (id && RECIPE_BY_ID[id]) || RECIPE_BY_ID['VD-009'];
  const isKit = modeParam === 'kit' && Boolean(baseRecipe.kitMode);
  const guests = guestsParam ? Math.max(1, Number(guestsParam) || baseRecipe.baseServings) : baseRecipe.baseServings;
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
  const activeSwatch = selection?.step === stepIdx ? guide?.swatches.find(sw => sw.id === selection.id) : undefined;

  const ringRadius = 46;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = timerTotal > 0 ? ringCirc * (1 - timerSec / timerTotal) : 0;
  const progressPct = ((stepIdx + 1) / steps.length) * 100;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.bgForest }}>
      {/* Instinctive Workout-Style Top Controls: Always know how to operate & leave */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderBottomWidth: 1,
          borderBottomColor: t.borderOnForest,
        }}
      >
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text numberOfLines={1} style={{ fontFamily: BRAND_FONTS.displaySemiBold, fontSize: 16.5, color: '#F6F6F2' }}>
            {recipe.title}
          </Text>
          <Text style={[{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12.5, color: t.textOnForestMuted }, sharedNativeStyles.tabular]}>
            Step {stepIdx + 1} of {steps.length} · {guests} guests · Screen awake
          </Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Pressable
            onPress={() => {
              triggerHaptic('light');
              const next = !voiceOn;
              setVoiceOn(next);
              if (!next) {
                Speech.stop();
              }
            }}
            style={{
              padding: 9,
              borderRadius: 10,
              backgroundColor: voiceOn ? t.accent : t.bgForestElevated,
            }}
            accessibilityLabel="Toggle voice guide"
          >
            <Ionicons name={voiceOn ? 'volume-high' : 'volume-mute'} size={18} color="#FFFFFF" />
          </Pressable>

          <Pressable
            onPress={() => {
              triggerHaptic('light');
              Speech.stop();
              router.back();
            }}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 10,
              backgroundColor: t.bgForestElevated,
              borderWidth: 1,
              borderColor: t.borderOnForest,
            }}
          >
            <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13.5, color: '#F6F6F2' }}>
              Done
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Progress Bar */}
      <View style={{ height: 4, backgroundColor: 'rgba(246,246,242,0.14)' }}>
        <View style={{ height: '100%', width: `${progressPct}%`, backgroundColor: t.accent }} />
      </View>

      {/* Quick Overlay Drawer Toggles (Ingredients / Pot Rescue) */}
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 12 }}>
        <Pressable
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
            paddingVertical: 9,
            borderRadius: 10,
            backgroundColor: panel === 'ingredients' ? t.accent : t.bgForestElevated,
          }}
        >
          <Ionicons name="list" size={15} color="#FFFFFF" />
          <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13, color: '#FFFFFF' }}>
            Ingredients
          </Text>
        </Pressable>

        <Pressable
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
            paddingVertical: 9,
            borderRadius: 10,
            backgroundColor: panel === 'rescue' ? t.accent : t.bgForestElevated,
          }}
        >
          <Ionicons name="warning-outline" size={15} color="#FFFFFF" />
          <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13, color: '#FFFFFF' }}>
            Pot rescue
          </Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 32 }}>
        {panel === 'ingredients' && (
          <View style={{ padding: 14, borderRadius: 12, backgroundColor: t.bgForestElevated, gap: 6 }}>
            <Text style={{ fontFamily: BRAND_FONTS.displaySemiBold, fontSize: 15, color: '#F39A82' }}>
              Scaled for {guests} guests
            </Text>
            {isKit && recipe.kitMode ? [...recipe.kitMode.includedInBox, ...recipe.kitMode.freshItemsNeeded].map(item => (
              <Text key={item} style={{ color: t.textOnForest }}>• {item}</Text>
            )) : recipe.ingredients.map((ing) => (
              <Text key={ing.name} style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13.5, color: '#F6F6F2' }}>
                •{' '}
                {hub.defaultUnit === 'us'
                  ? formatScaledAmount(ing.usAmount, ing.usUnit, scale)
                  : formatScaledAmount(ing.metricAmount, ing.metricUnit, scale)}{' '}
                {ing.name}
              </Text>
            ))}
          </View>
        )}

        {panel === 'rescue' && (
          <View style={{ padding: 14, borderRadius: 12, backgroundColor: t.bgForestElevated, gap: 8 }}>
            <Text style={{ fontFamily: BRAND_FONTS.displaySemiBold, fontSize: 15, color: '#F39A82' }}>
              Instant pot rescue matrix
            </Text>
            {recipe.failureModes.map((fm) => (
              <Text key={fm.failure} style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13.5, color: '#F6F6F2', lineHeight: 19 }}>
                <Text style={{ fontFamily: BRAND_FONTS.bodyBold }}>{fm.failure}: </Text>
                {fm.countermeasure}
              </Text>
            ))}
          </View>
        )}

        {/* Active Step Hero Typography with smooth spring entrance */}
        <AnimatedStepStage stepKey={stepIdx}>
          <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 13.5, color: '#F39A82' }, sharedNativeStyles.tabular]}>
            STEP {stepIdx + 1} OF {steps.length}
          </Text>
          <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 28, lineHeight: 33, color: '#F6F6F2', letterSpacing: -0.5 }}>
            {currentStep.title}
          </Text>
          <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 18, lineHeight: 28, color: '#F6F6F2' }}>
            {currentStep.instruction}
          </Text>
        </AnimatedStepStage>

        {currentStep.checkpoint && (
          <View style={{ paddingLeft: 14, borderLeftWidth: 3, borderLeftColor: '#45B37C' }}>
            <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 14, color: '#45B37C' }}>
              Sensory checkpoint
            </Text>
            <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 15, color: t.textOnForestMuted, marginTop: 2 }}>
              {currentStep.checkpoint}
            </Text>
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
                <Circle cx={54} cy={54} r={ringRadius} stroke="rgba(246,246,242,0.14)" strokeWidth={6} fill="none" />
                <Circle
                  cx={54}
                  cy={54}
                  r={ringRadius}
                  stroke={timerSec === 0 ? '#45B37C' : t.accent}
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
                  { position: 'absolute', fontFamily: BRAND_FONTS.displayBold, fontSize: 19, color: '#F6F6F2' },
                  sharedNativeStyles.tabular,
                ]}
              >
                {formatTimerSeconds(timerSec)}
              </Text>
            </View>

            <View style={{ flex: 1, paddingLeft: 16, gap: 10 }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 14, color: '#F6F6F2' }}>
                {currentStep.timerLabel || `${currentStep.timerMinutes}-minute target`}
              </Text>
              <AdaptiveButton
                fullWidth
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
        {guide && <View style={{ padding: 14, borderRadius: 12, backgroundColor: t.bgForestElevated, gap: 10 }}>
          <Text style={{ fontFamily: BRAND_FONTS.displaySemiBold, fontSize: 15, color: '#F6F6F2' }}>
            {guide.title}
          </Text>
          <Text style={{ color: t.textOnForestMuted }}>{guide.subtitle}</Text>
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
                    gap: 6,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: active ? '#F39A82' : t.borderOnForest,
                    backgroundColor: active ? 'rgba(212,62,28,0.22)' : 'transparent',
                  }}
                >
                  <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: sw.color }} />
                  <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12.5, color: '#F6F6F2' }}>
                    {sw.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {activeSwatch && <Text accessibilityLiveRegion="polite" style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13.5, color: t.textOnForestMuted, lineHeight: 19 }}>
            {activeSwatch.status}. {activeSwatch.guidance}
          </Text>}
        </View>}
      </ScrollView>

      {/* Bottom Thumb-Zone Step Navigation */}
      <View
        style={{
          flexDirection: 'row',
          gap: 12,
          paddingHorizontal: 16,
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
          onPress={() => {
            if (stepIdx < steps.length - 1) {
              setStepIdx((i) => i + 1);
            } else {
              triggerHaptic('success');
              Speech.stop();
              router.back();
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
  const opacity = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const prevKey = useRef(stepKey);

  useEffect(() => {
    if (prevKey.current === stepKey) return;
    const dir = stepKey > prevKey.current ? 1 : -1;
    prevKey.current = stepKey;
    opacity.setValue(0.15);
    translateX.setValue(dir * 22);
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(translateX, {
        toValue: 0,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();
  }, [stepKey, opacity, translateX]);

  return (
    <Animated.View style={{ gap: 10, opacity, transform: [{ translateX }] }}>
      {children}
    </Animated.View>
  );
}

