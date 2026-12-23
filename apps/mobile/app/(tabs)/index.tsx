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
  AdaptiveSegmentedControl,
  AdaptiveStepper,
  AsankaGroovePattern,
  VaDunuDivider,
  VaGradientScrim,
  VaText,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import { RecipeFilterSheet } from '@/src/components/RecipeFilterSheet';
import { useAppState } from '@/src/state/AppStateContext';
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
  const { hub, timers } = useAppState();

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
  const [matcherOpen, setMatcherOpen] = useState(false);

  const selectedLauncher = RECIPE_BY_ID[launcherId] || ALL_RECIPES[0];
  const hasKit = Boolean(selectedLauncher?.kitMode);
  const kitRecipeCount = useMemo(
    () => ALL_RECIPES.filter((r) => Boolean(r.kitMode)).length,
    []
  );

  const pantryMatches = useMemo(
    () => (matcherOpen ? scoreRecipesByPantry(pantryIds).slice(0, 4) : []),
    [matcherOpen, pantryIds]
  );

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
      {/* Active Kitchen Timers Banner when timers are running */}
      {timers.length > 0 && (
        <AdaptiveCard
          forest
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingVertical: f.space.md,
          }}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <VaText role="label" tone="onForest">
              {timers[0].label}
            </VaText>
            <VaText role="caption" tone="onForestMuted">
              {timers[0].recipeTitle} · {timers.length} active {timers.length === 1 ? 'timer' : 'timers'}
            </VaText>
          </View>
          <VaText role="numeric" tone="accentOnForest" tabular>
            {Math.floor(timers[0].remainingSeconds / 60)}:
            {String(timers[0].remainingSeconds % 60).padStart(2, '0')}
          </VaText>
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
                <Pressable
                  key={id}
                  accessibilityRole="button"
                  aria-pressed={active}
                  onPress={() => {
                    triggerHaptic('light');
                    setLauncherId(id);
                    if (!r.kitMode) setTrack('scratch');
                  }}
                  style={{
                    minHeight: t.minTapHeight,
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
                </Pressable>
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
              placeholder="Search Ghanaian meals or ingredients..."
              placeholderTextColor={t.textMuted}
              value={query}
              onChangeText={setQuery}
              style={{
                flex: 1,
                minWidth: 0,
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
                gap: 6,
                minHeight: Math.max(t.minTapHeight + 2, 48),
                paddingHorizontal: 13,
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
          contentContainerStyle={{ gap: 8, alignItems: 'center' }}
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
                gap: 6,
                minHeight: t.minTapHeight,
                paddingHorizontal: 13,
                paddingVertical: 7,
                borderRadius: 999,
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
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: false }}
              aria-pressed={false}
              onPress={() => {
                triggerHaptic('light');
                setKitOnly(true);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                minHeight: t.minTapHeight,
                paddingHorizontal: 13,
                paddingVertical: 7,
                borderRadius: 999,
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
            </Pressable>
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
              <View style={{ flex: 1, gap: 2 }}>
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

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {QUICK_PANTRY_TOKENS.map((tok) => {
                const active = pantryIds.includes(tok.id);
                return (
                  <Pressable
                    key={tok.id}
                    accessibilityRole="button"
                    aria-pressed={active}
                    onPress={() => {
                      triggerHaptic('light');
                      setPantryIds((prev) =>
                        prev.includes(tok.id) ? prev.filter((x) => x !== tok.id) : [...prev, tok.id]
                      );
                    }}
                    style={{
                      minHeight: t.minTapHeight,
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
                  </Pressable>
                );
              })}
            </View>

            <VaText
              role="caption"
              tone="muted"
              accessibilityLiveRegion="polite"
              aria-live="polite"
            >
              {pantryIds.length === 0
                ? 'Choose an ingredient to see recipe ideas.'
                : pantryMatches.length > 0
                  ? `${pantryMatches.length} ${pantryMatches.length === 1 ? 'recipe idea' : 'recipe ideas'}; check the full ingredient lists.`
                  : 'No recipe ideas for that selection. Try another ingredient.'}
            </VaText>

            {pantryMatches.length > 0 && (
              <View style={{ gap: 8 }}>
                <VaDunuDivider />
                {pantryMatches.map((m) => (
                  <Pressable
                    key={m.recipe.id}
                    accessibilityRole="button"
                    onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: m.recipe.id } })}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: f.space.sm,
                      paddingVertical: 6,
                      minHeight: t.minTapHeight,
                    }}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <VaText role="label" tone="primary">
                        {m.recipe.title}
                      </VaText>
                      <VaText role="caption" tone="muted">
                        Uses {m.matchedLabels.join(', ')}
                      </VaText>
                      <VaText role="caption" tone="muted">
                        Approximate match · needs {m.missingCount}+ other {m.missingCount === 1 ? 'ingredient' : 'ingredients'}
                      </VaText>
                    </View>
                    <AdaptiveBadge
                      tone="fresh"
                      label={`${m.matchedLabels.length} matched`}
                    />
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
            <View style={{ gap: f.space.sm, padding: f.space.lg }}>
              <VaText role="label" accessibilityLiveRegion="polite" aria-live="polite">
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
              <View style={{ flex: 1, gap: 2 }}>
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
