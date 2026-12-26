import React, { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { FlatList, Image, ScrollView, StyleSheet, View, type ListRenderItemInfo } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  ALL_RECIPES,
  buildRecipeSearchIndex,
  countActiveRecipeFilters,
  filterIndexedRecipes,
  filterRecipes,
  formatRecipeFamilyShortLabel,
  getRecipeRegionLabel,
  QUICK_PANTRY_TOKENS,
  RECIPE_BY_ID,
  scoreRecipesByPantry,
  type BookPart,
  type GhanaRegionId,
  type HeatLevel,
  type Recipe,
  type RecipeFamily,
} from '@va-dunu/core';
import { resolveDishImage } from '@/src/assets/dishImages';
import {
  AdaptiveBadge,
  AdaptiveButton,
  AdaptiveCard,
  AdaptiveField,
  AdaptivePressable,
  AdaptiveSegmentedControl,
  AdaptiveStepper,
  AsankaGroovePattern,
  VaDunuDivider,
  VaGradientScrim,
  VaText,
} from '@/src/components/NativePrimitives';
import { triggerHaptic } from '@/src/components/nativePrimitiveHelpers';
import { RecipeCatalogRow } from '@/src/components/RecipeCatalogRow';
import { RecipeFilterSheet } from '@/src/components/RecipeFilterSheet';
import { usePreferencesSheet } from '@/src/state/preferencesSheet';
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
const INDEXED_RECIPES = buildRecipeSearchIndex(ALL_RECIPES);
const KIT_RECIPE_COUNT = ALL_RECIPES.filter((r) => Boolean(r.kitMode)).length;
const keyExtractor = (recipe: Recipe) => recipe.id;

const ActiveCookSessionsCard = React.memo(function ActiveCookSessionsCard() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const { sessions, restartSession, discardSession } = useCookSessions();
  const [pendingConfirm, setPendingConfirm] = useState<{
    sessionKey: string;
    action: 'restart' | 'discard';
  } | null>(null);

  if (sessions.length === 0) return null;

  return (
    <AdaptiveCard tone="paper" elevation="raised" style={styles.sessionCard}>
      <View style={styles.sessionHeaderRow}>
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
        const rowConfirmAction =
          pendingConfirm?.sessionKey === session.sessionKey ? pendingConfirm.action : null;
        return (
          <View
            key={session.sessionKey}
            style={[
              styles.sessionItem,
              idx > 0
                ? {
                    paddingTop: f.space.md,
                    borderTopWidth: Math.max(t.separatorWidth, 1),
                    borderTopColor: t.borderHairline,
                  }
                : null,
            ]}
          >
            <View style={styles.sessionRow}>
              <View style={styles.sessionMeta}>
                <VaText role="bodyStrong" tone="primary">
                  {session.recipeTitle}
                </VaText>
                <VaText role="small" tone="muted" tabular>
                  {`Step ${session.step + 1} of ${session.totalSteps} · ${session.guests} guests · ${trackLabel}`}
                </VaText>
              </View>
              <View style={styles.sessionActions}>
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
                  style={styles.sessionResumeBtn}
                />
                <AdaptiveButton
                  variant="secondary"
                  size="sm"
                  iconName="refresh"
                  label="Restart"
                  accessibilityLabel={`Restart ${session.recipeTitle} from Step 1`}
                  expanded={rowConfirmAction === 'restart'}
                  onPress={() => {
                    triggerHaptic('light');
                    setPendingConfirm((current) =>
                      current?.sessionKey === session.sessionKey && current.action === 'restart'
                        ? null
                        : { sessionKey: session.sessionKey, action: 'restart' }
                    );
                  }}
                />
                <AdaptiveButton
                  variant="ghost"
                  size="sm"
                  label="Discard"
                  accessibilityLabel={`Discard saved ${session.recipeTitle} session`}
                  expanded={rowConfirmAction === 'discard'}
                  onPress={() => {
                    triggerHaptic('light');
                    setPendingConfirm((current) =>
                      current?.sessionKey === session.sessionKey && current.action === 'discard'
                        ? null
                        : { sessionKey: session.sessionKey, action: 'discard' }
                    );
                  }}
                />
              </View>
            </View>

            {rowConfirmAction && (
              <View
                style={[
                  styles.sessionConfirmBox,
                  {
                    backgroundColor: t.bgSurface,
                    borderColor: rowConfirmAction === 'discard' ? t.borderStrong : t.accent,
                    borderRadius: t.cardRadius,
                  },
                ]}
              >
                <VaText role="label" tone="primary">
                  {rowConfirmAction === 'restart'
                    ? `Restart ${session.recipeTitle} from Step 1?`
                    : `Discard saved ${session.recipeTitle} session?`}
                </VaText>
                <VaText role="small" tone="muted">
                  {rowConfirmAction === 'restart'
                    ? 'Resets step progress to Step 1 and clears active timers for this dish.'
                    : 'Removes saved step progress and active timers for this dish.'}
                </VaText>
                <View style={styles.sessionConfirmActions}>
                  <AdaptiveButton
                    variant="secondary"
                    size="sm"
                    label="Cancel"
                    accessibilityLabel={
                      rowConfirmAction === 'restart'
                        ? `Cancel restarting ${session.recipeTitle}`
                        : `Cancel discarding ${session.recipeTitle}`
                    }
                    onPress={() => setPendingConfirm(null)}
                    style={styles.sessionConfirmBtn}
                    fullWidth
                  />
                  {rowConfirmAction === 'restart' ? (
                    <AdaptiveButton
                      size="sm"
                      iconName="refresh"
                      label="Restart cook"
                      accessibilityLabel={`Confirm restart ${session.recipeTitle} from Step 1`}
                      onPress={() => {
                        triggerHaptic('medium');
                        setPendingConfirm(null);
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
                      style={styles.sessionConfirmBtn}
                      fullWidth
                    />
                  ) : (
                    <AdaptiveButton
                      variant="danger"
                      size="sm"
                      label="Discard session"
                      accessibilityLabel={`Confirm discard saved ${session.recipeTitle} session`}
                      onPress={() => {
                        triggerHaptic('medium');
                        setPendingConfirm(null);
                        discardSession(session.sessionKey);
                      }}
                      style={styles.sessionConfirmBtn}
                      fullWidth
                    />
                  )}
                </View>
              </View>
            )}
          </View>
        );
      })}
    </AdaptiveCard>
  );
});

const CookHeroLauncher = React.memo(function CookHeroLauncher() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const { hub } = useAppState();
  const { openPreferences } = usePreferencesSheet();

  const [launcherId, setLauncherId] = useState('VD-009');
  const [guests, setGuests] = useState(6);
  const [track, setTrack] = useState<'kit' | 'scratch'>('scratch');

  const selectedLauncher = RECIPE_BY_ID[launcherId] || ALL_RECIPES[0];
  const hasKit = Boolean(selectedLauncher?.kitMode);
  const marketUnitLabel = hub.defaultUnit === 'metric' ? 'Metric' : 'U.S.';
  const marketPillLabel = `Measures for ${hub.name} (${marketUnitLabel} · ${hub.currencyCode})`;

  return (
    <AdaptiveCard
      forest
      elevation="floating"
      padding="none"
      style={styles.heroCard}
    >
      <View style={styles.heroImageWrap}>
        <Image
          source={resolveDishImage(selectedLauncher.featuredImage)}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
        <VaGradientScrim fromOpacity={0} midOpacity={0.38} toOpacity={0.94} />
        <View style={styles.heroHeadlineWrap}>
          <VaText role="heading" tone="onForest" accessibilityRole="header">
            Cook Ghana anywhere
          </VaText>
          <AdaptivePressable
            accessibilityRole="button"
            accessibilityLabel={marketPillLabel}
            accessibilityHint="Open preferences to change market, currency, and appearance"
            onPress={() => {
              triggerHaptic('light');
              openPreferences();
            }}
            style={({ pressed }) => [
              styles.heroMarketPill,
              {
                minHeight: t.minTapHeight,
                backgroundColor: pressed ? t.bgForestElevated : t.surfaceOnForest,
                borderColor: t.borderOnForest,
              },
            ]}
          >
            <VaText role="caption" tone="onForest" style={styles.heroMarketPillText}>
              {marketPillLabel}
            </VaText>
            <Ionicons name="chevron-forward" size={f.icon.size.sm} color={t.textOnForest} />
          </AdaptivePressable>
        </View>
      </View>

      <View style={[styles.heroBody, { backgroundColor: t.bgForest }]}>
        <AsankaGroovePattern opacity={0.07} align="right" />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.launcherChipsRow}>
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
                style={[
                  styles.launcherChip,
                  {
                    backgroundColor: active ? t.accent : t.bgForestElevated,
                    borderColor: active ? t.accent : t.borderOnForest,
                  },
                ]}
              >
                <VaText
                  role="caption"
                  tone={active ? 'accentInk' : 'onForest'}
                  style={styles.launcherChipText}
                >
                  {r.title}
                </VaText>
              </AdaptivePressable>
            );
          })}
        </ScrollView>

        <View style={styles.launcherControls}>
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

          <View style={styles.trackSection}>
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
          <AdaptivePressable
            accessibilityRole="button"
            accessibilityLabel="Have a Va Dunu box? Scan QR for express timers"
            onPress={() => {
              triggerHaptic('light');
              router.push('/scan');
            }}
            style={[styles.scanButton, { minHeight: t.minTapHeight }]}
          >
            <Ionicons name="qr-code-outline" size={f.icon.size.md} color={t.accentOnForest} />
            <VaText role="caption" tone="onForestMuted">
              Have a Va Dunu box? Scan QR for express timers
            </VaText>
          </AdaptivePressable>
        )}
      </View>
    </AdaptiveCard>
  );
});

const FridgeMatcher = React.memo(function FridgeMatcher() {
  const router = useRouter();
  const t = useVaDunuTheme();

  const [pantryIds, setPantryIds] = useState<string[]>([]);
  const [pantryExpanded, setPantryExpanded] = useState<{ key: string; limit: number }>();
  const [matcherOpen, setMatcherOpen] = useState(false);

  const pantryKey = JSON.stringify(pantryIds);
  const pantryLimit = pantryExpanded?.key === pantryKey ? pantryExpanded.limit : PANTRY_PAGE_SIZE;

  const allPantryMatches = useMemo(
    () => (matcherOpen ? scoreRecipesByPantry(pantryIds) : []),
    [matcherOpen, pantryIds]
  );
  const visiblePantryMatches = useMemo(
    () => allPantryMatches.slice(0, pantryLimit),
    [allPantryMatches, pantryLimit]
  );
  const nextPantryPageCount = Math.min(PANTRY_PAGE_SIZE, allPantryMatches.length - visiblePantryMatches.length);

  return (
    <>
      <AdaptiveButton
        variant={matcherOpen ? 'forest' : 'secondary'}
        label={matcherOpen ? 'Hide fridge matcher' : 'Cook with what you have'}
        iconName="options-outline"
        onPress={() => setMatcherOpen((o) => !o)}
      />

      {matcherOpen && (
        <AdaptiveCard tone="paper" style={styles.matcherCard}>
          <View style={styles.matcherHeaderRow}>
            <View style={styles.matcherHeaderText}>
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

          <View style={styles.pantryTokenGrid}>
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
                  style={[
                    styles.pantryTokenChip,
                    {
                      backgroundColor: active ? t.bgForest : t.surfaceTinted,
                      borderColor: active ? t.bgForest : t.borderHairline,
                    },
                  ]}
                >
                  <VaText
                    role="caption"
                    tone={active ? 'onForest' : 'primary'}
                    style={styles.pantryTokenText}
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
            <View style={styles.pantryMatchesList}>
              <VaDunuDivider />
              {visiblePantryMatches.map((m) => {
                const missingLabel = `${m.missingCount} other ${m.missingCount === 1 ? 'ingredient' : 'ingredients'}`;
                return (
                  <AdaptivePressable
                    key={m.recipe.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${m.recipe.title}, uses ${m.matchedLabels.join(', ')}, ${missingLabel}, ${m.matchPercent}% match`}
                    onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: m.recipe.id } })}
                    style={[styles.pantryMatchRow, { minHeight: t.minTapHeight }]}
                  >
                    <View style={styles.pantryMatchText}>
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
                  </AdaptivePressable>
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
    </>
  );
});

interface ActiveFilterChip {
  key: string;
  label: string;
  onRemove: () => void;
}

const CookCatalogHeader = React.memo(function CookCatalogHeader({
  query,
  onChangeQuery,
  matchCount,
  activeFilterCount,
  activeChips,
  kitOnly,
  onEnableKitOnly,
  onOpenFilters,
}: {
  query: string;
  onChangeQuery: (value: string) => void;
  matchCount: number;
  activeFilterCount: number;
  activeChips: ActiveFilterChip[];
  kitOnly: boolean;
  onEnableKitOnly: () => void;
  onOpenFilters: () => void;
}) {
  const t = useVaDunuTheme();

  return (
    <View style={styles.headerContainer}>
      {/* Active Cook Session Recovery Card */}
      <ActiveCookSessionsCard />

      {/* Hero Editorial Card + Meal Launcher */}
      <CookHeroLauncher />

      {/* Search + Filters + Smart Fridge Matcher */}
      <View style={styles.searchSection}>
        <View style={styles.searchRow}>
          <AdaptiveField
            label="Search Ghanaian meals or ingredients"
            hideLabel
            leadingIcon="search"
            clearable
            clearAccessibilityLabel="Clear recipe search"
            placeholder="Search Ghanaian meals or ingredients..."
            value={query}
            onChangeText={onChangeQuery}
            style={styles.searchField}
          />

          <AdaptivePressable
            accessibilityRole="button"
            accessibilityLabel={
              activeFilterCount > 0 ? `Filters (${activeFilterCount} active)` : 'Filters'
            }
            onPress={() => {
              triggerHaptic('light');
              onOpenFilters();
            }}
            style={[
              styles.filtersButton,
              {
                minHeight: Math.max(t.minTapHeight + 2, 48),
                backgroundColor: activeFilterCount > 0 ? t.surfaceTinted : t.bgPaper,
                borderColor: activeFilterCount > 0 ? t.bgForest : t.borderSubtle,
              },
              getElevationStyle('raised', t.mode),
            ]}
          >
            <Ionicons
              name="options-outline"
              size={f.icon.size.lg}
              color={activeFilterCount > 0 ? t.bgForest : t.textPrimary}
            />
            <VaText role="label" tone="primary">
              Filters
            </VaText>
            {activeFilterCount > 0 && (
              <AdaptiveBadge
                tone="forest"
                label={String(activeFilterCount)}
                tabular
                style={styles.filterBadge}
              />
            )}
          </AdaptivePressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterStripContent}
        >
          {activeChips.map((chip) => (
            <AdaptivePressable
              key={chip.key}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${chip.label} filter`}
              onPress={() => {
                triggerHaptic('light');
                chip.onRemove();
              }}
              style={[
                styles.filterChip,
                {
                  minHeight: t.minTapHeight,
                  backgroundColor: t.bgForest,
                  borderColor: t.bgForest,
                },
              ]}
            >
              <VaText role="caption" tone="onForest" style={styles.filterChipActiveText}>
                {chip.label}
              </VaText>
              <Ionicons name="close" size={f.icon.size.sm} color={t.textOnForest} />
            </AdaptivePressable>
          ))}

          {!kitOnly && (
            <AdaptivePressable
              accessibilityRole="button"
              accessibilityLabel="Box kit express"
              selected={false}
              onPress={() => {
                triggerHaptic('light');
                onEnableKitOnly();
              }}
              style={[
                styles.filterChip,
                {
                  minHeight: t.minTapHeight,
                  backgroundColor: t.surfaceTinted,
                  borderColor: t.borderSubtle,
                },
              ]}
            >
              <Ionicons name="cube-outline" size={f.icon.size.sm} color={t.textPrimary} />
              <VaText role="caption" tone="primary" style={styles.pantryTokenText}>
                Box kit express
              </VaText>
            </AdaptivePressable>
          )}
        </ScrollView>

        <FridgeMatcher />
      </View>

      {/* Public recipe catalog section heading */}
      <View style={styles.catalogHeaderRow}>
        <VaText role="title" tone="primary" accessibilityRole="header">
          All Ghanaian meals
        </VaText>
        <VaText role="caption" tone="muted" tabular>
          {matchCount} dishes
        </VaText>
      </View>
    </View>
  );
});

export default function CookTabScreen() {
  const router = useRouter();
  const t = useVaDunuTheme();

  const [query, setQuery] = useState('');
  const [selectedPart, setSelectedPart] = useState<'All' | BookPart>('All');
  const [selectedFamily, setSelectedFamily] = useState<'All' | RecipeFamily>('All');
  const [selectedRegion, setSelectedRegion] = useState<'all' | GhanaRegionId>('all');
  const [selectedHeat, setSelectedHeat] = useState<'all' | HeatLevel>('all');
  const [kitOnly, setKitOnly] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  const deferredQuery = useDeferredValue(query);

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

  const filteredRecipes = useMemo(() => {
    const byQuery = filterIndexedRecipes(INDEXED_RECIPES, deferredQuery, ALL_RECIPES);
    if (activeFilterCount === 0) return byQuery;
    return filterRecipes(byQuery, {
      part: selectedPart,
      family: selectedFamily,
      region: selectedRegion,
      heat: selectedHeat,
      kitOnly,
    });
  }, [deferredQuery, activeFilterCount, selectedPart, selectedFamily, selectedRegion, selectedHeat, kitOnly]);

  const resetCatalogFilters = useCallback(() => {
    setSelectedPart('All');
    setSelectedFamily('All');
    setSelectedRegion('all');
    setSelectedHeat('all');
    setKitOnly(false);
  }, []);

  const clearSearchAndFilters = useCallback(() => {
    setQuery('');
    resetCatalogFilters();
  }, [resetCatalogFilters]);

  const activeChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (selectedPart !== 'All') {
      chips.push({ key: 'part', label: selectedPart, onRemove: () => setSelectedPart('All') });
    }
    if (selectedFamily !== 'All') {
      chips.push({
        key: 'family',
        label: formatRecipeFamilyShortLabel(selectedFamily),
        onRemove: () => setSelectedFamily('All'),
      });
    }
    if (selectedRegion !== 'all') {
      chips.push({
        key: 'region',
        label: getRecipeRegionLabel(selectedRegion),
        onRemove: () => setSelectedRegion('all'),
      });
    }
    if (selectedHeat !== 'all') {
      chips.push({
        key: 'heat',
        label: `${selectedHeat} heat`,
        onRemove: () => setSelectedHeat('all'),
      });
    }
    if (kitOnly) {
      chips.push({
        key: 'kit',
        label: 'Box kit express',
        onRemove: () => setKitOnly(false),
      });
    }
    return chips;
  }, [selectedPart, selectedFamily, selectedRegion, selectedHeat, kitOnly]);

  const handleSelectRecipe = useCallback(
    (recipeId: string) => {
      triggerHaptic('light');
      router.push({ pathname: '/recipe/[id]', params: { id: recipeId } });
    },
    [router]
  );

  const handleEnableKitOnly = useCallback(() => setKitOnly(true), []);
  const handleOpenFilters = useCallback(() => setFilterSheetOpen(true), []);

  const totalRecipes = filteredRecipes.length;
  const renderItem = useCallback(
    ({ item, index }: ListRenderItemInfo<Recipe>) => (
      <RecipeCatalogRow
        recipe={item}
        isFirst={index === 0}
        isLast={index === totalRecipes - 1}
        onSelectRecipe={handleSelectRecipe}
      />
    ),
    [handleSelectRecipe, totalRecipes]
  );

  const listHeader = useMemo(
    () => (
      <CookCatalogHeader
        query={query}
        onChangeQuery={setQuery}
        matchCount={totalRecipes}
        activeFilterCount={activeFilterCount}
        activeChips={activeChips}
        kitOnly={kitOnly}
        onEnableKitOnly={handleEnableKitOnly}
        onOpenFilters={handleOpenFilters}
      />
    ),
    [query, totalRecipes, activeFilterCount, activeChips, kitOnly, handleEnableKitOnly, handleOpenFilters]
  );

  const listEmpty = useMemo(
    () => (
      <AdaptiveCard tone="paper" padding="md" style={styles.emptyCard}>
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
      </AdaptiveCard>
    ),
    [clearSearchAndFilters]
  );

  return (
    <>
      <FlatList
        data={filteredRecipes}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={listEmpty}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={5}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        style={[styles.list, { backgroundColor: t.bgPage }]}
        contentContainerStyle={styles.listContent}
      />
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
        kitRecipeCount={KIT_RECIPE_COUNT}
      />
    </>
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  listContent: {
    padding: f.space.lg,
    paddingBottom: f.space.section,
  },
  headerContainer: {
    gap: f.space.xl,
    marginBottom: f.space.md,
  },
  sessionCard: {
    gap: f.space.sm,
  },
  sessionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sessionItem: {
    gap: f.space.sm,
    paddingVertical: f.space.sm,
  },
  sessionRow: {
    gap: f.space.sm,
  },
  sessionConfirmBox: {
    padding: f.space.md,
    borderWidth: 1,
    gap: f.space.sm,
  },
  sessionConfirmActions: {
    flexDirection: 'row',
    gap: f.space.sm,
  },
  sessionConfirmBtn: {
    flex: 1,
  },
  sessionMeta: {
    gap: f.space.xs,
  },
  sessionActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: f.space.sm,
  },
  sessionResumeBtn: {
    paddingHorizontal: f.space.md,
    borderRadius: f.radius.pill,
    justifyContent: 'center',
  },
  heroCard: {
    overflow: 'hidden',
  },
  heroImageWrap: {
    height: 205,
    position: 'relative',
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  heroHeadlineWrap: {
    paddingHorizontal: f.space.lg,
    paddingBottom: f.space.lg,
    gap: f.space.sm,
  },
  heroMarketPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: f.space.xs,
    paddingHorizontal: f.space.md,
    paddingVertical: f.space.sm,
    borderRadius: f.radius.pill,
    borderWidth: 1,
  },
  heroMarketPillText: {
    flexShrink: 1,
    fontFamily: BRAND_FONTS.bodySemiBold,
  },
  heroBody: {
    padding: f.space.lg,
    gap: f.space.md,
    position: 'relative',
    overflow: 'hidden',
  },
  launcherChipsRow: {
    gap: f.space.sm,
  },
  launcherChip: {
    justifyContent: 'center',
    paddingHorizontal: f.space.md,
    paddingVertical: f.space.sm,
    borderRadius: IS_ANDROID ? f.radius.xl : f.radius.md,
    borderWidth: 1,
  },
  launcherChipText: {
    fontFamily: BRAND_FONTS.bodySemiBold,
  },
  launcherControls: {
    gap: f.space.md,
  },
  trackSection: {
    gap: f.space.xs,
  },
  scanButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: f.space.sm,
    paddingTop: f.space.xs,
  },
  searchSection: {
    gap: f.space.sm,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: f.space.sm,
  },
  searchField: {
    flex: 1,
    minWidth: 0,
  },
  searchBar: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: f.space.sm,
    borderRadius: IS_ANDROID ? f.radius.xl : f.radius.md,
    borderWidth: 1,
    paddingHorizontal: f.space.md,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: BRAND_FONTS.bodyRegular,
    fontSize: f.typography.body.size,
  },
  clearSearchButton: {
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filtersButton: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: f.space.xs,
    paddingHorizontal: f.space.md,
    borderRadius: IS_ANDROID ? f.radius.xl : f.radius.md,
    borderWidth: 1,
  },
  filterBadge: {
    minWidth: f.space.lg,
    paddingHorizontal: f.space.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterStripContent: {
    gap: f.space.sm,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: f.space.xs,
    paddingHorizontal: f.space.md,
    paddingVertical: f.space.xs,
    borderRadius: f.radius.pill,
    borderWidth: 1,
  },
  filterChipActiveText: {
    fontFamily: BRAND_FONTS.bodySemiBold,
  },
  matcherCard: {
    gap: f.space.md,
  },
  matcherHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: f.space.sm,
  },
  matcherHeaderText: {
    flex: 1,
    gap: f.space.xs,
  },
  pantryTokenGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: f.space.sm,
  },
  pantryTokenChip: {
    justifyContent: 'center',
    paddingHorizontal: f.space.md,
    paddingVertical: f.space.sm,
    borderRadius: IS_ANDROID ? f.radius.xl : f.radius.md,
    borderWidth: 1,
  },
  pantryTokenText: {
    fontFamily: BRAND_FONTS.bodyMedium,
  },
  pantryMatchesList: {
    gap: f.space.sm,
  },
  pantryMatchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: f.space.sm,
  },
  pantryMatchText: {
    flex: 1,
    paddingRight: f.space.sm,
  },
  catalogHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  emptyCard: {
    gap: f.space.xs,
  },
});
