import React, { useCallback, useDeferredValue, useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type ListRenderItemInfo,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  ALL_RECIPES,
  QUICK_PANTRY_TOKENS,
  RECIPE_BY_ID,
  scoreRecipesByPantry,
  type Recipe,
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
import { RecipeCatalogRow } from '@/src/components/RecipeCatalogRow';
import { useAppState } from '@/src/state/appState';
import { lidVerificationEnabled } from '@/src/utils/lidVerification';
import {
  buildRecipeSearchIndex,
  filterIndexedRecipes,
} from '@/src/utils/recipeCatalogSearch';
import {
  BRAND_FONTS,
  IS_ANDROID,
  designFoundations as f,
  getElevationStyle,
  useVaDunuTheme,
} from '@/src/theme/tokens';

const FEATURED_LAUNCHER_IDS = ['VD-009', 'VD-010', 'VD-015', 'VD-012', 'VD-031', 'VD-025'];
const INDEXED_RECIPES = buildRecipeSearchIndex(ALL_RECIPES);
const keyExtractor = (recipe: Recipe) => recipe.id;

const CookHeroLauncher = React.memo(function CookHeroLauncher() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const { hub } = useAppState();

  const [launcherId, setLauncherId] = useState('VD-009');
  const [guests, setGuests] = useState(6);
  const [track, setTrack] = useState<'kit' | 'scratch'>('scratch');

  const selectedLauncher = RECIPE_BY_ID[launcherId] || ALL_RECIPES[0];
  const hasKit = Boolean(selectedLauncher?.kitMode);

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
          <VaText role="small" tone="onForestMuted">
            Measures for {hub.name} ({hub.defaultUnit === 'metric' ? 'Metric' : 'U.S.'} · {hub.currencyCode})
          </VaText>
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Have a Va Dunu box? Scan QR for express timers"
            onPress={() => {
              triggerHaptic('light');
              router.push('/scan');
            }}
            style={[styles.scanButton, { minHeight: t.minTapHeight }]}
          >
            <Ionicons name="qr-code-outline" size={16} color={t.accentOnForest} />
            <VaText role="caption" tone="onForestMuted">
              Have a Va Dunu box? Scan QR for express timers
            </VaText>
          </Pressable>
        )}
      </View>
    </AdaptiveCard>
  );
});

const FridgeMatcher = React.memo(function FridgeMatcher() {
  const router = useRouter();
  const t = useVaDunuTheme();

  const [pantryIds, setPantryIds] = useState<string[]>([]);
  const [matcherOpen, setMatcherOpen] = useState(false);

  const pantryMatches = useMemo(
    () => (matcherOpen ? scoreRecipesByPantry(pantryIds).slice(0, 4) : []),
    [matcherOpen, pantryIds]
  );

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
          <VaText role="bodyStrong" tone="primary">
            Tap ingredients in your kitchen
          </VaText>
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

          {pantryMatches.length > 0 && (
            <View style={styles.pantryMatchesList}>
              <VaDunuDivider />
              {pantryMatches.map((m) => (
                <Pressable
                  key={m.recipe.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${m.recipe.title}, ${m.matchPercent}% match`}
                  onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: m.recipe.id } })}
                  style={[styles.pantryMatchRow, { minHeight: t.minTapHeight }]}
                >
                  <View style={styles.pantryMatchText}>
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
    </>
  );
});

const CookCatalogHeader = React.memo(function CookCatalogHeader({
  query,
  onChangeQuery,
  matchCount,
}: {
  query: string;
  onChangeQuery: (value: string) => void;
  matchCount: number;
}) {
  const t = useVaDunuTheme();

  return (
    <View style={styles.headerContainer}>
      {/* Hero Editorial Card + Meal Launcher */}
      <CookHeroLauncher />

      {/* Search + Smart Fridge Matcher */}
      <View style={styles.searchSection}>
        <View
          style={[
            styles.searchBar,
            {
              backgroundColor: t.bgPaper,
              borderColor: t.borderSubtle,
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
            onChangeText={onChangeQuery}
            style={[styles.searchInput, { color: t.textPrimary }]}
          />
          {query.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear recipe search"
              onPress={() => onChangeQuery('')}
              style={[styles.clearSearchButton, { width: t.minTapHeight, height: t.minTapHeight }]}
            >
              <Ionicons name="close-circle" size={18} color={t.textMuted} />
            </Pressable>
          )}
        </View>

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
  const deferredQuery = useDeferredValue(query);

  const filteredRecipes = useMemo(
    () => filterIndexedRecipes(INDEXED_RECIPES, deferredQuery, ALL_RECIPES),
    [deferredQuery]
  );

  const handleSelectRecipe = useCallback(
    (recipeId: string) => {
      triggerHaptic('light');
      router.push({ pathname: '/recipe/[id]', params: { id: recipeId } });
    },
    [router]
  );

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
      />
    ),
    [query, totalRecipes]
  );

  const listEmpty = useMemo(
    () => (
      <AdaptiveCard tone="paper" padding="md" style={styles.emptyCard}>
        <VaText role="label" accessibilityLiveRegion="polite">
          No matching recipes
        </VaText>
        <VaText role="small" tone="muted">
          Try another dish name or ingredient.
        </VaText>
      </AdaptiveCard>
    ),
    []
  );

  return (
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
    gap: 4,
  },
  heroBody: {
    padding: f.space.lg,
    gap: f.space.md,
    position: 'relative',
    overflow: 'hidden',
  },
  launcherChipsRow: {
    gap: 8,
  },
  launcherChip: {
    justifyContent: 'center',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: IS_ANDROID ? 20 : 10,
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
    gap: 7,
    paddingTop: 2,
  },
  searchSection: {
    gap: f.space.sm + 2,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: IS_ANDROID ? 24 : 11,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  searchInput: {
    flex: 1,
    fontFamily: BRAND_FONTS.bodyRegular,
    fontSize: 15,
  },
  clearSearchButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  matcherCard: {
    gap: f.space.md,
  },
  pantryTokenGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pantryTokenChip: {
    justifyContent: 'center',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: IS_ANDROID ? 19 : 9,
    borderWidth: 1,
  },
  pantryTokenText: {
    fontFamily: BRAND_FONTS.bodyMedium,
  },
  pantryMatchesList: {
    gap: 8,
  },
  pantryMatchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  pantryMatchText: {
    flex: 1,
    paddingRight: 8,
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
