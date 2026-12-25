import React, { useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  ALL_RECIPES,
  formatMinutesReadable,
  QUICK_PANTRY_TOKENS,
  RECIPE_BY_ID,
  scoreRecipesByPantry,
} from '@va-dunu/core';
import { resolveDishImage } from '@/src/assets/dishImages';
import {
  AdaptiveButton,
  AdaptiveCard,
  AdaptivePressable,
  AdaptiveSegmentedControl,
  AdaptiveStepper,
  AsankaGroovePattern,
  VaDunuDivider,
  VaGradientScrim,
  VaText,
} from '@/src/components/NativePrimitives';
import { triggerHaptic } from '@/src/components/nativePrimitiveHelpers';
import { useAppState, useCookSessions } from '@/src/state/appState';
import { lidVerificationEnabled } from '@/src/utils/lidVerification';
import {
  BRAND_FONTS,
  IS_ANDROID,
  designFoundations as f,
  getElevationStyle,
  useVaDunuTheme,
} from '@/src/theme/tokens';

const FEATURED_LAUNCHER_IDS = ['VD-009', 'VD-010', 'VD-015', 'VD-012', 'VD-031', 'VD-025'];

export default function CookTabScreen() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const { hub } = useAppState();
  const { sessions, restartSession, discardSession } = useCookSessions();

  const [launcherId, setLauncherId] = useState('VD-009');
  const [guests, setGuests] = useState(6);
  const [track, setTrack] = useState<'kit' | 'scratch'>('scratch');
  const [query, setQuery] = useState('');
  const [pantryIds, setPantryIds] = useState<string[]>([]);
  const [matcherOpen, setMatcherOpen] = useState(false);

  const selectedLauncher = RECIPE_BY_ID[launcherId] || ALL_RECIPES[0];
  const hasKit = Boolean(selectedLauncher?.kitMode);

  const pantryMatches = useMemo(
    () => (matcherOpen ? scoreRecipesByPantry(pantryIds).slice(0, 4) : []),
    [matcherOpen, pantryIds]
  );

  const filteredRecipes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ALL_RECIPES;
    return ALL_RECIPES.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        (r.localName && r.localName.toLowerCase().includes(q)) ||
        r.part.toLowerCase().includes(q) ||
        r.ingredients.some((i) => i.name.toLowerCase().includes(q))
    );
  }, [query]);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: t.bgPage }}
      contentContainerStyle={{ padding: f.space.lg, gap: f.space.xl, paddingBottom: f.space.section }}
    >
      {/* Active Cook Session Recovery Card */}
      {sessions.length > 0 && (
        <AdaptiveCard tone="paper" elevation="raised" style={{ gap: f.space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <VaText role="title" tone="primary" accessibilityRole="header">
              Continue cooking
            </VaText>
            {sessions.length > 1 && (
              <VaText role="caption" tone="muted" tabular>
                {`${sessions.length} active`}
              </VaText>
            )}
          </View>
          {sessions.map((session, idx) => {
            const trackLabel = session.mode === 'kit' ? 'Box kit' : 'From scratch';
            return (
              <View
                key={session.sessionKey}
                style={{
                  gap: f.space.sm,
                  paddingTop: idx > 0 ? f.space.md : 0,
                  borderTopWidth: idx > 0 ? Math.max(t.separatorWidth, 1) : 0,
                  borderTopColor: t.borderHairline,
                }}
              >
                <View style={{ gap: 2 }}>
                  <VaText role="bodyStrong" tone="primary">
                    {session.recipeTitle}
                  </VaText>
                  <VaText role="small" tone="muted" tabular>
                    {`Step ${session.step + 1} of ${session.totalSteps} · ${session.guests} guests · ${trackLabel}`}
                  </VaText>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <AdaptiveButton
                    size="sm"
                    iconName="play"
                    label="Resume"
                    accessibilityLabel={`Resume ${session.recipeTitle}`}
                    onPress={() =>
                      router.push({
                        pathname: '/cook/[id]',
                        params: {
                          id: session.recipeId,
                          guests: String(session.guests),
                          mode: session.mode,
                        },
                      })
                    }
                    style={{ flex: 1 }}
                  />
                  <AdaptiveButton
                    variant="secondary"
                    size="sm"
                    iconName="refresh"
                    label="Restart"
                    accessibilityLabel={`Restart ${session.recipeTitle} from Step 1`}
                    onPress={() => {
                      restartSession(session.sessionKey);
                      router.push({
                        pathname: '/cook/[id]',
                        params: {
                          id: session.recipeId,
                          guests: String(session.guests),
                          mode: session.mode,
                        },
                      });
                    }}
                  />
                  <AdaptiveButton
                    variant="ghost"
                    size="sm"
                    label="Discard"
                    accessibilityLabel={`Discard saved ${session.recipeTitle} session`}
                    onPress={() => discardSession(session.sessionKey)}
                  />
                </View>
              </View>
            );
          })}
        </AdaptiveCard>
      )}

      {/* Hero Editorial Card + Meal Launcher */}
      <AdaptiveCard
        forest
        elevation="floating"
        padding="none"
        style={{ overflow: 'hidden' }}
      >
        <View style={{ height: 205, position: 'relative', overflow: 'hidden', justifyContent: 'flex-end' }}>
          <Image
            source={resolveDishImage(selectedLauncher.featuredImage)}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
          />
          <VaGradientScrim fromOpacity={0} midOpacity={0.38} toOpacity={0.94} />
          <View style={{ paddingHorizontal: f.space.lg, paddingBottom: f.space.lg, gap: 4 }}>
            <VaText role="heading" tone="onForest" accessibilityRole="header">
              Cook Ghana anywhere
            </VaText>
            <VaText role="small" tone="onForestMuted">
              Measures for {hub.name} ({hub.defaultUnit === 'metric' ? 'Metric' : 'U.S.'} · {hub.currencyCode})
            </VaText>
          </View>
        </View>

        <View style={{ padding: f.space.lg, gap: f.space.md, position: 'relative', overflow: 'hidden', backgroundColor: t.bgForest }}>
          <AsankaGroovePattern opacity={0.07} align="right" />

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {FEATURED_LAUNCHER_IDS.map((id) => {
              const r = RECIPE_BY_ID[id];
              if (!r) return null;
              const active = id === launcherId;
              return (
                <AdaptivePressable
                  key={id}
                  accessibilityRole="button"
                  accessibilityLabel={r.title}
                  selected={active}
                  onPress={() => {
                    triggerHaptic('light');
                    setLauncherId(id);
                    if (!r.kitMode) setTrack('scratch');
                  }}
                  style={{
                    justifyContent: 'center',
                    paddingHorizontal: 13,
                    paddingVertical: 7,
                    borderRadius: IS_ANDROID ? 20 : 10,
                    backgroundColor: active ? t.accent : t.bgForestElevated,
                    borderWidth: 1,
                    borderColor: active ? t.accent : t.borderOnForest,
                  }}
                >
                  <VaText
                    role="caption"
                    tone={active ? 'accentInk' : 'onForest'}
                    style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
                  >
                    {r.title}
                  </VaText>
                </AdaptivePressable>
              );
            })}
          </ScrollView>

          <View style={{ gap: f.space.md }}>
            <AdaptiveStepper
              forest
              label="People eating"
              unitLabel="people"
              value={guests}
              min={1}
              max={40}
              onChange={setGuests}
              formatValue={(n) => `${n} ${n === 1 ? 'person' : 'people'}`}
            />

            <View style={{ gap: f.space.xs }}>
              <VaText role="label" tone="onForest">
                Cooking track
              </VaText>
              {hasKit ? (
                <AdaptiveSegmentedControl
                  inverted
                  value={track}
                  onChange={setTrack}
                  options={[
                    { value: 'kit', label: 'Box kit' },
                    { value: 'scratch', label: 'From scratch' },
                  ]}
                />
              ) : (
                <VaText role="small" tone="onForestMuted">From scratch · No box kit for this dish</VaText>
              )}
            </View>
          </View>

          <AdaptiveButton
            fullWidth
            label={`Cook ${selectedLauncher.title}`}
            trailingIconName="arrow-forward"
            onPress={() =>
              router.push({
                pathname: '/recipe/[id]',
                params: {
                  id: selectedLauncher.id,
                  guests: String(guests),
                  mode: hasKit ? track : 'scratch',
                },
              })
            }
          />

          {lidVerificationEnabled && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Have a Va Dunu box? Scan QR for express timers"
              onPress={() => {
                triggerHaptic('light');
                router.push('/scan');
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 7,
                minHeight: t.minTapHeight,
                paddingTop: 2,
              }}
            >
              <Ionicons name="qr-code-outline" size={16} color={t.accentOnForest} />
              <VaText role="caption" tone="onForestMuted">
                Have a Va Dunu box? Scan QR for express timers
              </VaText>
            </Pressable>
          )}
        </View>
      </AdaptiveCard>

      {/* Search + Smart Fridge Matcher */}
      <View style={{ gap: f.space.sm + 2 }}>
        <View
          style={[
            {
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              backgroundColor: t.bgPaper,
              borderRadius: IS_ANDROID ? 24 : 11,
              borderWidth: 1,
              borderColor: t.borderSubtle,
              paddingHorizontal: 14,
              minHeight: Math.max(t.minTapHeight + 2, 48),
            },
            getElevationStyle('raised', t.mode),
          ]}
        >
          <Ionicons name="search" size={18} color={t.textMuted} />
          <TextInput
            accessibilityLabel="Search Ghanaian meals or ingredients"
            placeholder="Search Ghanaian meals or ingredients..."
            placeholderTextColor={t.textMuted}
            value={query}
            onChangeText={setQuery}
            style={{
              flex: 1,
              fontFamily: BRAND_FONTS.bodyRegular,
              fontSize: 15,
              color: t.textPrimary,
            }}
          />
          {query.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear recipe search"
              onPress={() => setQuery('')}
              style={{ width: t.minTapHeight, height: t.minTapHeight, alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name="close-circle" size={18} color={t.textMuted} />
            </Pressable>
          )}
        </View>

        <AdaptiveButton
          variant={matcherOpen ? 'forest' : 'secondary'}
          label={matcherOpen ? 'Hide fridge matcher' : 'Cook with what you have'}
          iconName="options-outline"
          onPress={() => setMatcherOpen((o) => !o)}
        />

        {matcherOpen && (
          <AdaptiveCard tone="paper" style={{ gap: f.space.md }}>
            <VaText role="bodyStrong" tone="primary">
              Tap ingredients in your kitchen
            </VaText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: f.space.sm }}>
              {QUICK_PANTRY_TOKENS.map((tok) => {
                const active = pantryIds.includes(tok.id);
                return (
                  <AdaptivePressable
                    key={tok.id}
                    accessibilityRole="button"
                    accessibilityLabel={tok.label}
                    selected={active}
                    onPress={() => {
                      triggerHaptic('light');
                      setPantryIds((prev) =>
                        prev.includes(tok.id) ? prev.filter((x) => x !== tok.id) : [...prev, tok.id]
                      );
                    }}
                    style={{
                      justifyContent: 'center',
                      paddingHorizontal: 13,
                      paddingVertical: 7,
                      borderRadius: IS_ANDROID ? 19 : 9,
                      backgroundColor: active ? t.bgForest : t.surfaceTinted,
                      borderWidth: 1,
                      borderColor: active ? t.bgForest : t.borderHairline,
                    }}
                  >
                    <VaText
                      role="caption"
                      tone={active ? 'onForest' : 'primary'}
                      style={{ fontFamily: BRAND_FONTS.bodyMedium }}
                    >
                      {tok.label}
                    </VaText>
                  </AdaptivePressable>
                );
              })}
            </View>

            {pantryMatches.length > 0 && (
              <View style={{ gap: f.space.sm }}>
                <VaDunuDivider />
                {pantryMatches.map((m) => (
                  <Pressable
                    key={m.recipe.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${m.recipe.title}, ${m.matchPercent}% match`}
                    onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: m.recipe.id } })}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      paddingVertical: 6,
                      minHeight: t.minTapHeight,
                    }}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <VaText role="label" tone="primary">
                        {m.recipe.title}
                      </VaText>
                      <VaText role="caption" tone="muted">
                        Uses {m.matchedLabels.join(', ')}
                      </VaText>
                    </View>
                    <VaText role="label" tone="fresh" tabular>
                      {m.matchPercent}% match
                    </VaText>
                  </Pressable>
                ))}
              </View>
            )}
          </AdaptiveCard>
        )}
      </View>

      {/* Public recipe catalog */}
      <View style={{ gap: f.space.md }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <VaText role="title" tone="primary" accessibilityRole="header">
            All Ghanaian meals
          </VaText>
          <VaText role="caption" tone="muted" tabular>
            {filteredRecipes.length} dishes
          </VaText>
        </View>

        <AdaptiveCard tone="paper" padding="none" style={{ overflow: 'hidden' }}>
          {filteredRecipes.length === 0 && (
            <View style={{ gap: f.space.xs, padding: f.space.md }}>
              <VaText role="label" accessibilityLiveRegion="polite">No matching recipes</VaText>
              <VaText role="small" tone="muted">Try another dish name or ingredient.</VaText>
            </View>
          )}
          {filteredRecipes.map((recipe, idx) => (
            <Pressable
              key={recipe.id}
              accessibilityRole="button"
              accessibilityLabel={`Open ${recipe.title}`}
              android_ripple={IS_ANDROID ? { color: t.ripple } : undefined}
              onPress={() => {
                triggerHaptic('light');
                router.push({ pathname: '/recipe/[id]', params: { id: recipe.id } });
              }}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 13,
                padding: 14,
                borderBottomWidth: idx < filteredRecipes.length - 1 ? Math.max(t.separatorWidth, 1) : 0,
                borderBottomColor: t.borderHairline,
                backgroundColor: pressed ? t.surfaceTinted : 'transparent',
              })}
            >
              <Image
                source={resolveDishImage(recipe.featuredImage)}
                style={{ width: 64, height: 64, borderRadius: IS_ANDROID ? 12 : 9 }}
                resizeMode="cover"
              />
              <View style={{ flex: 1, gap: f.space.xs }}>
                <VaText role="bodyStrong" tone="primary" style={{ fontFamily: BRAND_FONTS.displaySemiBold }}>
                  {recipe.title}
                </VaText>
                <VaText role="caption" tone="muted" numberOfLines={1}>
                  {recipe.descriptor}
                </VaText>
                <VaText
                  role="caption"
                  tone={recipe.kitMode ? 'fresh' : 'muted'}
                  tabular
                  style={{ fontFamily: BRAND_FONTS.bodyMedium }}
                >
                  {recipe.part} ·{' '}
                  {recipe.kitMode
                    ? `Est. ${recipe.kitMode.expressMinutes} min kit / ${formatMinutesReadable(recipe.totalMinutes)} scratch`
                    : formatMinutesReadable(recipe.totalMinutes)}
                </VaText>
              </View>
              <Ionicons name="chevron-forward" size={18} color={t.textMuted} />
            </Pressable>
          ))}
        </AdaptiveCard>
      </View>
    </ScrollView>
  );
}
