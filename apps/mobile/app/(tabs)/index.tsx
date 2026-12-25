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
  countActiveRecipeFilters,
  filterRecipes,
  formatMinutesReadable,
  formatRecipeFamilyShortLabel,
  getRecipeHeatLabel,
  getRecipeRegionLabel,
  QUICK_PANTRY_TOKENS,
  RECIPE_BY_ID,
  scoreRecipesByPantry,
  type BookPart,
  type GhanaRegionId,
  type HeatLevel,
  type RecipeFamily,
} from '@va-dunu/core';
import { resolveDishImage } from '@/src/assets/dishImages';
import {
  AdaptiveBadge,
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
import { RecipeFilterSheet } from '@/src/components/RecipeFilterSheet';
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
const PANTRY_PAGE_SIZE = 4;

export default function CookTabScreen() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const { hub } = useAppState();
  const { sessions, restartSession, discardSession } = useCookSessions();

  const [launcherId, setLauncherId] = useState('VD-009');
  const [guests, setGuests] = useState(6);
  const [track, setTrack] = useState<'kit' | 'scratch'>('scratch');
  const [query, setQuery] = useState('');
  const [selectedPart, setSelectedPart] = useState<'All' | BookPart>('All');
  const [selectedFamily, setSelectedFamily] = useState<'All' | RecipeFamily>('All');
  const [selectedRegion, setSelectedRegion] = useState<'all' | GhanaRegionId>('all');
  const [selectedHeat, setSelectedHeat] = useState<'all' | HeatLevel>('all');
  const [kitOnly, setKitOnly] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [pantryIds, setPantryIds] = useState<string[]>([]);
  const [pantryExpanded, setPantryExpanded] = useState<{ key: string; limit: number }>();
  const [matcherOpen, setMatcherOpen] = useState(false);

  const selectedLauncher = RECIPE_BY_ID[launcherId] || ALL_RECIPES[0];
  const hasKit = Boolean(selectedLauncher?.kitMode);
  const pantryKey = JSON.stringify(pantryIds);
  const pantryLimit = pantryExpanded?.key === pantryKey ? pantryExpanded.limit : PANTRY_PAGE_SIZE;
  const kitRecipeCount = useMemo(
    () => ALL_RECIPES.filter((r) => Boolean(r.kitMode)).length,
    []
  );

  const allPantryMatches = useMemo(
    () => (matcherOpen ? scoreRecipesByPantry(pantryIds) : []),
    [matcherOpen, pantryIds]
  );
  const visiblePantryMatches = useMemo(
    () => allPantryMatches.slice(0, pantryLimit),
    [allPantryMatches, pantryLimit]
  );
  const nextPantryPageCount = Math.min(PANTRY_PAGE_SIZE, allPantryMatches.length - visiblePantryMatches.length);

  const activeFilterCount = useMemo(
    () =>
      countActiveRecipeFilters({
        part: selectedPart,
        family: selectedFamily,
        region: selectedRegion,
        heat: selectedHeat,
        kitOnly,
      }),
    [selectedPart, selectedFamily, selectedRegion, selectedHeat, kitOnly]
  );

  const filteredRecipes = useMemo(
    () =>
      filterRecipes(ALL_RECIPES, {
        query,
        part: selectedPart,
        family: selectedFamily,
        region: selectedRegion,
        heat: selectedHeat,
        kitOnly,
      }),
    [query, selectedPart, selectedFamily, selectedRegion, selectedHeat, kitOnly]
  );

  const resetCatalogFilters = () => {
    setSelectedPart('All');
    setSelectedFamily('All');
    setSelectedRegion('all');
    setSelectedHeat('all');
    setKitOnly(false);
  };

  const clearSearchAndFilters = () => {
    setQuery('');
    resetCatalogFilters();
  };

  const activeChips: { key: string; label: string; onRemove: () => void }[] = [];
  if (selectedPart !== 'All') {
    activeChips.push({
      key: 'part',
      label: selectedPart,
      onRemove: () => setSelectedPart('All'),
    });
  }
  if (selectedFamily !== 'All') {
    activeChips.push({
      key: 'family',
      label: formatRecipeFamilyShortLabel(selectedFamily),
      onRemove: () => setSelectedFamily('All'),
    });
  }
  if (selectedRegion !== 'all') {
    activeChips.push({
      key: 'region',
      label: getRecipeRegionLabel(selectedRegion),
      onRemove: () => setSelectedRegion('all'),
    });
  }
  if (selectedHeat !== 'all') {
    activeChips.push({
      key: 'heat',
      label: getRecipeHeatLabel(selectedHeat),
      onRemove: () => setSelectedHeat('all'),
    });
  }
  if (kitOnly) {
    activeChips.push({
      key: 'kit',
      label: 'Box kit',
      onRemove: () => setKitOnly(false),
    });
  }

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
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: f.space.sm }}>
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

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: f.space.sm }}>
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

      {/* Search, Structured Filters & Smart Fridge Matcher */}
      <View style={{ gap: f.space.sm + 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: f.space.sm }}>
          <View
            style={[
              {
                flex: 1,
                minWidth: 0,
                overflow: 'hidden',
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
              maxFontSizeMultiplier={1.45}
              placeholder="Search Ghanaian meals or ingredients..."
              placeholderTextColor={t.textMuted}
              value={query}
              onChangeText={setQuery}
              style={{
                flex: 1,
                minWidth: 0,
                fontFamily: BRAND_FONTS.bodyRegular,
                fontSize: f.typography.body.size,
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

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              activeFilterCount > 0 ? `Filters (${activeFilterCount} active)` : 'Filters'
            }
            onPress={() => {
              triggerHaptic('light');
              setFilterSheetOpen(true);
            }}
            style={[
              {
                flexShrink: 0,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: f.space.xs,
                minHeight: Math.max(t.minTapHeight + 2, 48),
                paddingHorizontal: f.space.md,
                borderRadius: IS_ANDROID ? 24 : 11,
                backgroundColor: activeFilterCount > 0 ? t.surfaceTinted : t.bgPaper,
                borderWidth: 1,
                borderColor: activeFilterCount > 0 ? t.bgForest : t.borderSubtle,
              },
              getElevationStyle('raised', t.mode),
            ]}
          >
            <Ionicons
              name="options-outline"
              size={18}
              color={activeFilterCount > 0 ? t.bgForest : t.textPrimary}
            />
            <VaText role="label" tone="primary">
              Filters
            </VaText>
            {activeFilterCount > 0 && (
              <AdaptiveBadge
                tone="forest"
                label={String(activeFilterCount)}
                style={{ alignSelf: 'center' }}
              />
            )}
          </Pressable>
        </View>

        {/* Compact horizontal filter strip: active removable chips + quick Box kit toggle */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: f.space.sm, alignItems: 'center' }}
        >
          {activeChips.map((chip) => (
            <Pressable
              key={chip.key}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${chip.label} filter`}
              onPress={() => {
                triggerHaptic('light');
                chip.onRemove();
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: f.space.xs,
                minHeight: t.minTapHeight,
                paddingHorizontal: f.space.md,
                paddingVertical: f.space.sm,
                borderRadius: f.radius.pill,
                backgroundColor: t.bgForest,
                borderWidth: 1,
                borderColor: t.bgForest,
              }}
            >
              <VaText
                role="caption"
                tone="onForest"
                style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
              >
                {chip.label}
              </VaText>
              <Ionicons name="close" size={14} color={t.textOnForest} />
            </Pressable>
          ))}

          {!kitOnly && (
            <AdaptivePressable
              accessibilityRole="button"
              accessibilityLabel="Box kit express"
              selected={false}
              onPress={() => {
                triggerHaptic('light');
                setKitOnly(true);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: f.space.xs,
                minHeight: t.minTapHeight,
                paddingHorizontal: f.space.md,
                paddingVertical: f.space.sm,
                borderRadius: f.radius.pill,
                backgroundColor: t.surfaceTinted,
                borderWidth: 1,
                borderColor: t.borderSubtle,
              }}
            >
              <Ionicons name="cube-outline" size={14} color={t.textPrimary} />
              <VaText
                role="caption"
                tone="primary"
                style={{ fontFamily: BRAND_FONTS.bodyMedium }}
              >
                Box kit express
              </VaText>
            </AdaptivePressable>
          )}
        </ScrollView>

        <AdaptiveButton
          variant={matcherOpen ? 'forest' : 'secondary'}
          label={matcherOpen ? 'Hide fridge matcher' : 'Cook with what you have'}
          iconName="options-outline"
          onPress={() => setMatcherOpen((o) => !o)}
        />

        {matcherOpen && (
          <AdaptiveCard tone="paper" style={{ gap: f.space.md }}>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: f.space.sm,
              }}
            >
              <View style={{ flex: 1, gap: f.space.xs }}>
                <VaText role="bodyStrong" tone="primary">
                  Tap ingredients in your kitchen
                </VaText>
                <VaText role="small" tone="muted">
                  Pick what you have. These ideas may still need other ingredients.
                </VaText>
              </View>
              {pantryIds.length > 0 && (
                <AdaptiveButton
                  variant="ghost"
                  size="sm"
                  label="Clear selection"
                  onPress={() => setPantryIds([])}
                />
              )}
            </View>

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
                      paddingHorizontal: f.space.md,
                      paddingVertical: f.space.sm,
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

            <VaText role="caption" tone="muted" accessibilityLiveRegion="polite">
              {pantryIds.length === 0
                ? 'Tap an ingredient to see recipe ideas.'
                : allPantryMatches.length > PANTRY_PAGE_SIZE
                  ? `Showing ${visiblePantryMatches.length} of ${allPantryMatches.length} recipe ideas`
                  : allPantryMatches.length > 0
                    ? `${allPantryMatches.length} ${allPantryMatches.length === 1 ? 'recipe idea' : 'recipe ideas'}`
                    : 'No recipe ideas for that selection. Try another ingredient.'}
            </VaText>

            {visiblePantryMatches.length > 0 && (
              <View style={{ gap: f.space.sm }}>
                <VaDunuDivider />
                {visiblePantryMatches.map((m) => {
                  const missingLabel = `${m.missingCount} other ${m.missingCount === 1 ? 'ingredient' : 'ingredients'}`;
                  return (
                    <Pressable
                      key={m.recipe.id}
                      accessibilityRole="button"
                      accessibilityLabel={`${m.recipe.title}, uses ${m.matchedLabels.join(', ')}, ${missingLabel}, ${m.matchPercent}% match`}
                      onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: m.recipe.id } })}
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        paddingVertical: f.space.xs,
                        minHeight: t.minTapHeight,
                      }}
                    >
                      <View style={{ flex: 1, paddingRight: f.space.sm }}>
                        <VaText role="label" tone="primary">
                          {m.recipe.title}
                        </VaText>
                        <VaText role="caption" tone="muted">
                          Uses {m.matchedLabels.join(', ')} · {missingLabel}
                        </VaText>
                      </View>
                      <VaText role="label" tone="fresh" tabular>
                        {m.matchPercent}% match
                      </VaText>
                    </Pressable>
                  );
                })}
                {nextPantryPageCount > 0 && (
                  <AdaptiveButton
                    variant="secondary"
                    label={`Show ${nextPantryPageCount} more ${nextPantryPageCount === 1 ? 'recipe idea' : 'recipe ideas'}`}
                    onPress={() => {
                      triggerHaptic('light');
                      setPantryExpanded({ key: pantryKey, limit: pantryLimit + PANTRY_PAGE_SIZE });
                    }}
                  />
                )}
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
            <View style={{ gap: f.space.sm, padding: f.space.lg }}>
              <VaText role="label" accessibilityLiveRegion="polite">
                No matching recipes
              </VaText>
              <VaText role="small" tone="muted">
                Try a shorter search or clear your filters.
              </VaText>
              <AdaptiveButton
                variant="secondary"
                label="Clear search and filters"
                onPress={clearSearchAndFilters}
              />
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

      <RecipeFilterSheet
        visible={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        part={selectedPart}
        onPartChange={setSelectedPart}
        family={selectedFamily}
        onFamilyChange={setSelectedFamily}
        region={selectedRegion}
        onRegionChange={setSelectedRegion}
        heat={selectedHeat}
        onHeatChange={setSelectedHeat}
        kitOnly={kitOnly}
        onKitOnlyChange={setKitOnly}
        onResetAll={resetCatalogFilters}
        activeFilterCount={activeFilterCount}
        resultCount={filteredRecipes.length}
        kitRecipeCount={kitRecipeCount}
      />
    </ScrollView>
  );
}
