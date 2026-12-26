import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Platform, ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useKeepAwake } from 'expo-keep-awake';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import {
  DOMAIN_COPY,
  formatScaledAmount,
  formatTimerSeconds,
  getRecipeStepSegments,
  recipeForTable,
  SENSORY_GUIDES,
  splitLeadingQuantity,
  type CookTimerMetadata,
} from '@va-dunu/core';
import {
  AdaptiveButton,
  AdaptivePressable,
  AsankaGroovePattern,
  VaCulinaryProgressBar,
  VaText,
} from '@/src/components/NativePrimitives';
import { triggerHaptic } from '@/src/components/nativePrimitiveHelpers';
import { CookModeTimerPill } from '@/src/components/MobileTimerDock';
import { useMobileSpeech } from '@/src/hooks/useMobileSpeech';
import { useAppState, useCookSessions, useKitchenTimers } from '@/src/state/appState';
import { useReducedMotion } from '@/src/theme/motion';
import { BRAND_FONTS, designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

import { MissingDestination } from '@/src/components/MissingDestination';
import { resolveRecipeLink, type RecipeLink } from '@/src/navigation/recipeLink';
import { makeCookSessionKey, makeCookStepTimerId } from '@/src/navigation/cookSessionRegistry';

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
  const {
    hydrated,
    getSession,
    saveSessionStep,
    restartSession,
    finishSession,
  } = useCookSessions();

  const baseRecipe = link.recipe;
  const isKit = link.mode === 'kit' && Boolean(baseRecipe.kitMode);
  const trackMode = isKit ? ('kit' as const) : ('scratch' as const);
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
  const sessionKey = makeCookSessionKey(baseRecipe.id, guests, trackMode);
  const savedSession = getSession(sessionKey);
  const stepIdx = savedSession?.step ?? 0;

  const [voiceOn, setVoiceOn] = useState(false);
  const [panel, setPanel] = useState<'none' | 'ingredients' | 'rescue'>('none');
  const [selection, setSelection] = useState<{ step: number; id: string } | null>(null);
  const [confirmRestartOpen, setConfirmRestartOpen] = useState(false);
  const [completedSummary, setCompletedSummary] = useState<{
    recipeTitle: string;
    guests: number;
    mode: 'kit' | 'scratch';
    totalSteps: number;
    clearedTimers: number;
  } | null>(null);
  const { speakStep, stop } = useMobileSpeech();

  const currentStep = steps[stepIdx] || steps[0];
  const timerTotal = (currentStep.timerMinutes || 0) * 60;

  useEffect(() => {
    if (completedSummary) {
      stop();
      return;
    }
    if (voiceOn) {
      speakStep(recipe.id, trackMode, stepIdx, currentStep.title, currentStep.instruction, {
        rate: 0.98,
        pitch: 1.0,
      });
    } else {
      stop();
    }
  }, [stepIdx, currentStep, voiceOn, recipe.id, trackMode, speakStep, stop, completedSummary]);

  const leave = () => {
    stop();
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/recipe/[id]', params: { id: baseRecipe.id, guests: String(guests), mode: trackMode } });
  };

  const guide = currentStep.sensoryGuide && SENSORY_GUIDES[currentStep.sensoryGuide];
  const activeSwatch = selection?.step === stepIdx ? guide?.swatches.find((sw) => sw.id === selection.id) : undefined;

  const progressFraction = (stepIdx + 1) / Math.max(1, steps.length);

  if (!hydrated) {
    return <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={{ flex: 1, backgroundColor: t.bgForest, justifyContent: 'center', padding: 24 }}>
      <VaText tone="onForest" accessibilityRole="header">Opening your cook…</VaText>
    </SafeAreaView>;
  }

  if (completedSummary) {
    const modeLabel = completedSummary.mode === 'kit' ? DOMAIN_COPY.mealKit : 'From scratch';
    return (
      <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={{ flex: 1, backgroundColor: t.bgForest }}>
        <AsankaGroovePattern opacity={0.07} align="center" />
        <View
          style={{
            flex: 1,
            justifyContent: 'center',
            paddingHorizontal: f.space.xl,
            gap: f.space.lg,
          }}
        >
          <View
            style={{
              padding: f.space.xl,
              borderRadius: t.cardRadius + 4,
              backgroundColor: t.bgForestElevated,
              borderWidth: 1,
              borderColor: t.borderOnForest,
              gap: f.space.md,
              alignItems: 'center',
            }}
          >
            <View
              style={{
                width: 64,
                height: 64,
                borderRadius: f.radius.lg,
                backgroundColor: t.accent,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="checkmark" size={f.icon.size.display} color={t.accentInk} />
            </View>
            <VaText role="label" tone="accentOnForest" align="center">
              Dish complete
            </VaText>
            <VaText role="heading" tone="onForest" align="center" accessibilityRole="header">
              {completedSummary.recipeTitle}
            </VaText>
            <VaText role="body" tone="onForestMuted" align="center" tabular>
              {`${completedSummary.totalSteps} steps finished · ${completedSummary.guests} guests · ${modeLabel}`}
            </VaText>
            <VaText role="small" tone="freshOnForest" align="center" accessibilityLiveRegion="polite">
              {completedSummary.clearedTimers > 0
                ? `Cook progress saved as finished and ${completedSummary.clearedTimers} active step ${
                    completedSummary.clearedTimers === 1 ? 'timer' : 'timers'
                  } cleared.`
                : 'Saved cook progress and step timers cleared.'}
            </VaText>
            <View style={{ width: '100%', paddingTop: f.space.sm }}>
              <AdaptiveButton
                fullWidth
                iconName="checkmark"
                label="Done cooking"
                onPress={() => {
                  triggerHaptic('light');
                  leave();
                }}
              />
            </View>
          </View>
        </View>
      </SafeAreaView>
    );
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
          <VaText role="caption" tone="onForestMuted" numberOfLines={1} tabular>
            {`Step ${stepIdx + 1} of ${steps.length} · ${kitBoxes ? `${kitBoxes} ${kitBoxes === 1 ? 'box' : 'boxes'} · ` : ''}${guests} guests · ${isKit ? DOMAIN_COPY.mealKit : 'From scratch'}`}
          </VaText>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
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
              size={f.icon.size.lg}
              color={voiceOn ? t.accentInk : t.textOnForest}
            />
          </AdaptivePressable>

          <AdaptivePressable
            accessibilityRole="button"
            accessibilityLabel="Restart"
            selected={confirmRestartOpen}
            onPress={() => {
              triggerHaptic('light');
              setConfirmRestartOpen((open) => !open);
            }}
            style={{
              justifyContent: 'center',
              paddingHorizontal: f.space.sm,
              borderRadius: 10,
              backgroundColor: confirmRestartOpen ? t.surfaceOnForest : 'transparent',
              borderWidth: 1,
              borderColor: confirmRestartOpen ? t.borderOnForest : 'transparent',
            }}
          >
            <VaText role="label" tone="onForestMuted">
              Restart
            </VaText>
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
              paddingHorizontal: f.space.md,
              borderRadius: 10,
              backgroundColor: t.bgForestElevated,
              borderWidth: 1,
              borderColor: t.borderOnForest,
            }}
          >
            <VaText role="label" tone="accentOnForest">
              Done
            </VaText>
          </AdaptivePressable>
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

      {confirmRestartOpen && (
        <View
          style={{
            marginHorizontal: f.space.lg,
            marginTop: f.space.sm + 2,
            padding: f.space.md,
            borderRadius: t.cardRadius,
            backgroundColor: t.bgForestElevated,
            borderWidth: 1,
            borderColor: t.accentOnForest,
            gap: f.space.sm,
          }}
        >
          <VaText role="label" tone="onForest">
            Restart from Step 1?
          </VaText>
          <VaText role="small" tone="onForestMuted">
            Resets step progress to Step 1 and clears active timers for this dish.
          </VaText>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <AdaptiveButton
              variant="secondary"
              size="sm"
              label="Cancel"
              onPress={() => setConfirmRestartOpen(false)}
              style={{ flex: 1 }}
              fullWidth
            />
            <AdaptiveButton
              size="sm"
              label="Restart cook"
              iconName="refresh"
              onPress={() => {
                triggerHaptic('medium');
                restartSession(sessionKey);
                setConfirmRestartOpen(false);
                setPanel('none');
              }}
              style={{ flex: 1 }}
              fullWidth
            />
          </View>
        </View>
      )}

      {/* Shared Kitchen Timer Pill (opens MobileTimerDock sheet) */}
      <CookModeTimerPill currentSessionKey={sessionKey} currentStepIdx={stepIdx} />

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
            size={f.icon.size.md}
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
            borderRadius: f.radius.md,
            backgroundColor: panel === 'rescue' ? t.accent : t.bgForestElevated,
            borderWidth: 1,
            borderColor: panel === 'rescue' ? t.accent : t.borderOnForest,
          }}
        >
          <Ionicons
            name="warning-outline"
            size={f.icon.size.md}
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
              gap: f.space.xs,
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
                      <AdaptivePressable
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
                          size={f.icon.size.lg}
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
                      </AdaptivePressable>
                    );
                  })
                : recipe.ingredients.map((ing) => {
                    const checked = checkedSet.has(ing.name);
                    return (
                      <AdaptivePressable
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
                          size={f.icon.size.lg}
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
                      </AdaptivePressable>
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
              <VaText key={fm.failure} role="small" tone="onForest">
                <VaText role="small" tone="onForest" style={{ fontFamily: BRAND_FONTS.bodyBold }}>
                  {fm.failure}:{' '}
                </VaText>
                {fm.countermeasure}
              </VaText>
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
          <VaText role="heading" tone="onForest" style={{ fontFamily: BRAND_FONTS.bodyRegular }}>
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
          </VaText>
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

        {/* Live Circular Native SVG Timer Ring backed by shared KitchenTimerContext */}
        {currentStep.timerMinutes && (
          <StepTimerCard
            key={`${sessionKey}:${stepIdx}`}
            sessionKey={sessionKey}
            recipeId={baseRecipe.id}
            recipeTitle={recipe.title}
            stepIdx={stepIdx}
            guests={guests}
            mode={trackMode}
            timerMinutes={currentStep.timerMinutes}
            timerTotal={timerTotal}
            timerLabel={currentStep.timerLabel || currentStep.title}
            onEnsureSession={() => {
              saveSessionStep({
                recipeId: baseRecipe.id,
                guests,
                mode: trackMode,
                step: stepIdx,
              });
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
            saveSessionStep({
              recipeId: baseRecipe.id,
              guests,
              mode: trackMode,
              step: Math.max(0, stepIdx - 1),
            });
          }}
          style={{ flex: 0.85 }}
          fullWidth
        />
        <AdaptiveButton
          label={stepIdx < steps.length - 1 ? 'Next step' : 'Finish dish'}
          trailingIconName={stepIdx < steps.length - 1 ? 'arrow-forward' : 'checkmark'}
          onPress={() => {
            if (stepIdx < steps.length - 1) {
              saveSessionStep({
                recipeId: baseRecipe.id,
                guests,
                mode: trackMode,
                step: Math.min(steps.length - 1, stepIdx + 1),
              });
            } else {
              triggerHaptic('success');
              const clearedTimers = finishSession(sessionKey);
              setCompletedSummary({
                recipeTitle: recipe.title,
                guests,
                mode: trackMode,
                totalSteps: steps.length,
                clearedTimers,
              });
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
  sessionKey: string;
  recipeId: string;
  recipeTitle: string;
  stepIdx: number;
  guests: number;
  mode: 'kit' | 'scratch';
  timerMinutes: number;
  timerTotal: number;
  timerLabel: string;
  onEnsureSession: () => void;
}

function StepTimerCard({
  sessionKey,
  recipeId,
  recipeTitle,
  stepIdx,
  guests,
  mode,
  timerMinutes,
  timerTotal,
  timerLabel,
  onEnsureSession,
}: StepTimerCardProps) {
  const t = useVaDunuTheme();
  const { timers, startTimer, toggleTimer, resetTimer } = useKitchenTimers();

  const timerId = makeCookStepTimerId(sessionKey, stepIdx);
  const stepTimer = timers.find(
    (item) =>
      item.id === timerId ||
      (item.cookMeta?.sessionKey === sessionKey && item.cookMeta?.stepIndex === stepIdx),
  );

  const timerSec = stepTimer ? stepTimer.remainingSeconds : timerTotal;
  const timerRunning = Boolean(stepTimer && stepTimer.running && !stepTimer.completed);
  const timerExpired = Boolean(stepTimer && stepTimer.completed);
  const canReset = Boolean(stepTimer && !stepTimer.completed);

  const ringRadius = 46;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = timerTotal > 0 ? ringCirc * (1 - timerSec / timerTotal) : 0;

  const primaryLabel = timerRunning
    ? 'Pause timer'
    : timerExpired
      ? 'Restart timer'
      : stepTimer
        ? 'Resume timer'
        : 'Start timer';

  const handlePrimaryPress = () => {
    const cookMeta: CookTimerMetadata = {
      recipeId,
      stepIndex: stepIdx,
      guests,
      mode,
      sessionKey,
    };
    if (!stepTimer || stepTimer.completed) {
      onEnsureSession();
      startTimer(timerLabel, recipeTitle, timerMinutes, cookMeta);
    } else {
      toggleTimer(stepTimer.id);
    }
  };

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
        borderColor: timerExpired ? t.accent : t.borderOnForest,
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
        <VaText
          role="timerCompact"
          tone="onForest"
          align="center"
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{ position: 'absolute', width: '80%' }}
        >
          {formatTimerSeconds(timerSec)}
        </VaText>
      </View>

      <View style={{ flex: 1, paddingLeft: f.space.lg, gap: f.space.sm }}>
        <VaText role="label" tone="onForest">
          {timerLabel}
        </VaText>
        <VaText role="small" tone="onForestMuted" accessibilityLiveRegion="polite">
          {timerExpired ? 'Timer finished. Check the food before moving on.' : 'Synced with kitchen timers'}
        </VaText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <AdaptiveButton
            fullWidth
            size="sm"
            iconName={timerRunning ? 'pause' : 'play'}
            label={primaryLabel}
            onPress={handlePrimaryPress}
            style={{ flex: 1 }}
          />
          {canReset && stepTimer && (
            <AdaptivePressable
              accessibilityRole="button"
              accessibilityLabel={`Reset ${timerLabel} timer`}
              onPress={() => resetTimer(stepTimer.id)}
              style={({ pressed }) => ({
                justifyContent: 'center',
                alignItems: 'center',
                paddingHorizontal: f.space.md,
                borderRadius: t.buttonRadius,
                borderWidth: 1,
                borderColor: t.borderOnForest,
                backgroundColor: pressed ? t.surfaceOnForest : 'transparent',
              })}
            >
              <VaText role="label" tone="onForest">
                Reset
              </VaText>
            </AdaptivePressable>
          )}
        </View>
      </View>
    </View>
  );
}
