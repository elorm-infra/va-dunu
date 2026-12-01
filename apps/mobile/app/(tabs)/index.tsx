import React, { useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  Text,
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
  AdaptiveSegmentedControl,
  sharedNativeStyles,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import { useAppState } from '@/src/state/AppStateContext';
import { BRAND_FONTS, IS_ANDROID, useVaDunuTheme } from '@/src/theme/tokens';

const FEATURED_LAUNCHER_IDS = ['VD-009', 'VD-010', 'VD-015', 'VD-012', 'VD-031', 'VD-025'];

export default function CookTabScreen() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const { hub, timers } = useAppState();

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
      contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 40 }}
    >
      {/* Active Kitchen Timers Banner when timers are running */}
      {timers.length > 0 && (
        <AdaptiveCard forest style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, color: t.textOnForest, fontSize: 14 }}>
              {timers[0].label}
            </Text>
            <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, color: t.textOnForestMuted, fontSize: 12.5 }}>
              {timers[0].recipeTitle} · {timers.length} active {timers.length === 1 ? 'timer' : 'timers'}
            </Text>
          </View>
          <Text style={[{ fontFamily: BRAND_FONTS.displayBold, color: '#F39A82', fontSize: 20 }, sharedNativeStyles.tabular]}>
            {Math.floor(timers[0].remainingSeconds / 60)}:{String(timers[0].remainingSeconds % 60).padStart(2, '0')}
          </Text>
        </AdaptiveCard>
      )}

      {/* Hero Editorial Card + Meal Launcher */}
      <AdaptiveCard forest style={{ padding: 0, overflow: 'hidden' }}>
        <View style={{ height: 185, position: 'relative' }}>
          <Image
            source={resolveDishImage(selectedLauncher.featuredImage)}
            style={{ width: '100%', height: '100%' }}
            resizeMode="cover"
          />
          <View
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              padding: 16,
              backgroundColor: 'rgba(13, 36, 28, 0.78)',
            }}
          >
            <Text
              style={{
                fontFamily: BRAND_FONTS.displayBold,
                fontSize: 28,
                lineHeight: 30,
                color: '#F6F6F2',
                letterSpacing: -0.6,
              }}
            >
              Cook Ghana anywhere
            </Text>
            <Text
              style={{
                fontFamily: BRAND_FONTS.bodyRegular,
                fontSize: 13.5,
                color: t.textOnForestMuted,
                marginTop: 4,
              }}
            >
              Calibrated for {hub.name} ({hub.defaultUnit === 'metric' ? 'Metric' : 'U.S.'} · {hub.currencyCode})
            </Text>
          </View>
        </View>

        <View style={{ padding: 16, gap: 12 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {FEATURED_LAUNCHER_IDS.map((id) => {
              const r = RECIPE_BY_ID[id];
              if (!r) return null;
              const active = id === launcherId;
              return (
                <Pressable
                  key={id}
                  onPress={() => {
                    triggerHaptic('light');
                    setLauncherId(id);
                    if (!r.kitMode) setTrack('scratch');
                  }}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: IS_ANDROID ? 20 : 9,
                    backgroundColor: active ? t.accent : t.bgForestElevated,
                    borderWidth: 1,
                    borderColor: active ? t.accent : t.borderOnForest,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: BRAND_FONTS.bodySemiBold,
                      fontSize: 13,
                      color: '#F6F6F2',
                    }}
                  >
                    {r.title}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12.5, color: t.textOnForestMuted, marginBottom: 6 }}>
                People eating
              </Text>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderRadius: IS_ANDROID ? 20 : 10,
                  borderWidth: 1,
                  borderColor: t.borderOnForest,
                  backgroundColor: t.bgForestElevated,
                  height: 40,
                  paddingHorizontal: 8,
                }}
              >
                <Pressable
                  onPress={() => {
                    triggerHaptic('light');
                    setGuests((g) => Math.max(1, g - 1));
                  }}
                  style={{ padding: 6 }}
                >
                  <Ionicons name="remove" size={18} color="#F6F6F2" />
                </Pressable>
                <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 14, color: '#F6F6F2' }, sharedNativeStyles.tabular]}>
                  {guests} {guests === 1 ? 'person' : 'people'}
                </Text>
                <Pressable
                  onPress={() => {
                    triggerHaptic('light');
                    setGuests((g) => Math.min(40, g + 1));
                  }}
                  style={{ padding: 6 }}
                >
                  <Ionicons name="add" size={18} color="#F6F6F2" />
                </Pressable>
              </View>
            </View>

            <View style={{ flex: 1.15 }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12.5, color: t.textOnForestMuted, marginBottom: 6 }}>
                Cooking track
              </Text>
              <AdaptiveSegmentedControl
                inverted
                value={hasKit ? track : 'scratch'}
                onChange={(val) => {
                  if (val === 'kit' && !hasKit) return;
                  setTrack(val);
                }}
                options={[
                  { value: 'kit', label: 'Box kit' },
                  { value: 'scratch', label: 'Scratch' },
                ]}
              />
            </View>
          </View>

          <AdaptiveButton
            fullWidth
            label={`Cook ${selectedLauncher.title}`}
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
            icon={<Ionicons name="arrow-forward" size={17} color="#FFFFFF" />}
          />

          <Pressable
            onPress={() => {
              triggerHaptic('light');
              router.push('/scan');
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              paddingTop: 4,
            }}
          >
            <Ionicons name="qr-code-outline" size={15} color="#F39A82" />
            <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 13, color: t.textOnForestMuted }}>
              Have a Va Dunu box? Scan QR for instant express timers
            </Text>
          </Pressable>
        </View>
      </AdaptiveCard>

      {/* Search + Smart Fridge Matcher */}
      <View style={{ gap: 10 }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: t.bgSurface,
            borderRadius: IS_ANDROID ? 24 : 10,
            borderWidth: 1,
            borderColor: t.borderSubtle,
            paddingHorizontal: 14,
            height: 46,
          }}
        >
          <Ionicons name="search" size={18} color={t.textMuted} />
          <TextInput
            placeholder="Search 47 Ghanaian meals or ingredients..."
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
            <Pressable onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color={t.textMuted} />
            </Pressable>
          )}
        </View>

        <AdaptiveButton
          variant={matcherOpen ? 'forest' : 'secondary'}
          label={matcherOpen ? 'Hide fridge matcher' : 'Cook with what you have'}
          onPress={() => setMatcherOpen((o) => !o)}
          icon={<Ionicons name="options-outline" size={16} color={matcherOpen ? '#FFFFFF' : t.textPrimary} />}
        />

        {matcherOpen && (
          <AdaptiveCard style={{ gap: 12 }}>
            <Text style={{ fontFamily: BRAND_FONTS.displaySemiBold, fontSize: 16, color: t.textPrimary }}>
              Tap ingredients in your kitchen
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {QUICK_PANTRY_TOKENS.map((tok) => {
                const active = pantryIds.includes(tok.id);
                return (
                  <Pressable
                    key={tok.id}
                    onPress={() => {
                      triggerHaptic('light');
                      setPantryIds((prev) =>
                        prev.includes(tok.id) ? prev.filter((x) => x !== tok.id) : [...prev, tok.id]
                      );
                    }}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: IS_ANDROID ? 18 : 9,
                      backgroundColor: active ? t.bgForest : t.bgElevated,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: BRAND_FONTS.bodyMedium,
                        fontSize: 13,
                        color: active ? '#FFFFFF' : t.textPrimary,
                      }}
                    >
                      {tok.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {pantryMatches.length > 0 && (
              <View style={{ gap: 8, paddingTop: 8, borderTopWidth: t.separatorWidth, borderTopColor: t.borderSubtle }}>
                {pantryMatches.map((m) => (
                  <Pressable
                    key={m.recipe.id}
                    onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: m.recipe.id } })}
                    style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 }}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 14.5, color: t.textPrimary }}>
                        {m.recipe.title}
                      </Text>
                      <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12.5, color: t.textMuted }}>
                        Uses {m.matchedLabels.join(', ')}
                      </Text>
                    </View>
                    <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 13.5, color: t.fresh }, sharedNativeStyles.tabular]}>
                      {m.matchPercent}% match
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </AdaptiveCard>
        )}
      </View>

      {/* Full 47-Meal Architectural List */}
      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 20, color: t.textPrimary }}>
            All Ghanaian meals
          </Text>
          <Text style={[{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 13, color: t.textMuted }, sharedNativeStyles.tabular]}>
            {filteredRecipes.length} dishes
          </Text>
        </View>

        <AdaptiveCard style={{ padding: 0, overflow: 'hidden' }}>
          {filteredRecipes.map((recipe, idx) => (
            <Pressable
              key={recipe.id}
              android_ripple={IS_ANDROID ? { color: t.ripple } : undefined}
              onPress={() => {
                triggerHaptic('light');
                router.push({ pathname: '/recipe/[id]', params: { id: recipe.id } });
              }}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                padding: 14,
                borderBottomWidth: idx < filteredRecipes.length - 1 ? t.separatorWidth : 0,
                borderBottomColor: t.borderSubtle,
                opacity: !IS_ANDROID && pressed ? 0.65 : 1,
              })}
            >
              <Image
                source={resolveDishImage(recipe.featuredImage)}
                style={{ width: 62, height: 62, borderRadius: IS_ANDROID ? 12 : 8 }}
                resizeMode="cover"
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontFamily: BRAND_FONTS.displaySemiBold, fontSize: 15.5, color: t.textPrimary }}>
                  {recipe.title}
                </Text>
                <Text numberOfLines={1} style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, color: t.textMuted }}>
                  {recipe.descriptor}
                </Text>
                <Text style={[{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12, color: recipe.kitMode ? t.fresh : t.textMuted }, sharedNativeStyles.tabular]}>
                  {recipe.part} ·{' '}
                  {recipe.kitMode
                    ? `${recipe.kitMode.expressMinutes} min box kit / ${formatMinutesReadable(recipe.totalMinutes)} scratch`
                    : formatMinutesReadable(recipe.totalMinutes)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={t.textMuted} />
            </Pressable>
          ))}
        </AdaptiveCard>
      </View>
    </ScrollView>
  );
}
