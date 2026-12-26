import React, { useEffect, useRef, useState } from 'react';
import { Image, ScrollView, Share, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  DOMAIN_COPY,
  GATHERING_PLAN_KEY,
  GLOBAL_HUBS,
  HOSTING_PLAYBOOKS,
  HOSTING_SERVICES,
  MAX_GUESTS,
  MIN_GUESTS,
  canMarkMissingPiece,
  formatGatheringPlanText,
  hostingMenu,
  hostingSampleCities,
  hostingSamples,
  isSameGatheringPlan,
  isValidGatheringDate,
  parseGatheringPlan,
  type GlobalHubId,
  type HostingBrief,
  type HostingService,
  type LocalGatheringPlan,
} from '@va-dunu/core';
import {
  AdaptiveButton,
  AdaptiveCard,
  AdaptiveEmptyState,
  AdaptiveField,
  AdaptivePressable,
  AdaptiveSectionHeader,
  AdaptiveStatus,
  AdaptiveStepper,
  AsankaGroovePattern,
  VaDunuDivider,
  VaDunuMarkNative,
  VaGradientScrim,
  VaText,
} from '@/src/components/NativePrimitives';
import { triggerHaptic } from '@/src/components/nativePrimitiveHelpers';
import { AdaptiveChoice, AdaptiveDiscoveryCard } from '@/src/components/NativePatterns';
import { NativeHostingPilot } from '@/src/components/NativeHostingPilot';
import { getNativeHostingPilotConfig } from '@/src/components/nativeHostingPilotConfig';
import { resolveDishImage } from '@/src/assets/dishImages';
import { useAppState } from '@/src/state/appState';
import { BRAND_FONTS, designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

export default function HostingScreen() {
  const config = getNativeHostingPilotConfig();
  return config ? <NativeHostingPilot role="host" config={config} /> : <HostingPlanningPreview />;
}

function HostingPlanningPreview() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const { hub } = useAppState();

  const [savedPlan, setSavedPlan] = useState<LocalGatheringPlan | null>(null);
  const [planHubId, setPlanHubId] = useState<GlobalHubId>(hub.id);
  const [city, setCity] = useState('');
  const [guests, setGuests] = useState(12);
  const [date, setDate] = useState('');
  const [dateError, setDateError] = useState('');
  const [menuId, setMenuId] = useState(HOSTING_PLAYBOOKS[0].id);
  const [service, setService] = useState<HostingService>('dropoff');
  const [plantForward, setPlantForward] = useState(false);
  const [needsStewBase, setNeedsStewBase] = useState(false);
  const [showPlan, setShowPlan] = useState(false);
  const [planNotice, setPlanNotice] = useState('');
  const hasEditedRef = useRef(false);
  const hasHydratedPlanRef = useRef(false);

  useEffect(() => {
    if (!hasEditedRef.current && !hasHydratedPlanRef.current && !savedPlan) {
      setPlanHubId(hub.id);
    }
  }, [hub.id, savedPlan]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const raw = await AsyncStorage.getItem(GATHERING_PLAN_KEY);
        const parsed = parseGatheringPlan(raw);
        if (!active) return;
        hasHydratedPlanRef.current = true;
        if (!parsed) return;
        setSavedPlan(parsed);
        if (!hasEditedRef.current) {
          setPlanHubId(parsed.hubId);
          setCity(parsed.city);
          setGuests(parsed.guests);
          setDate(parsed.date);
          setDateError('');
          setMenuId(parsed.menuId);
          setService(parsed.service);
          setPlantForward(parsed.plantForward);
          setNeedsStewBase(parsed.needsStewBase);
        }
      } catch {
        // Ignore storage hydrate failures
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const planHub = GLOBAL_HUBS.find((item) => item.id === planHubId) ?? hub;
  const normalizedDate = date.trim();
  const brief: HostingBrief = {
    hubId: planHub.id,
    city,
    guests,
    date: normalizedDate,
    menuId,
    service,
    plantForward,
  };
  const localPlan: LocalGatheringPlan = {
    ...brief,
    needsStewBase: canMarkMissingPiece(brief) && needsStewBase,
  };
  const planText = formatGatheringPlanText(localPlan, planHub.defaultUnit);
  const isSavedVersion = !!savedPlan && !dateError && isSameGatheringPlan(localPlan, savedPlan);
  const menu = hostingMenu(menuId);
  const matches = hostingSamples(brief);

  async function savePlan() {
    if (!isValidGatheringDate(normalizedDate)) {
      setDateError('Use YYYY-MM-DD or leave blank.');
      setPlanNotice('Fix the date format (YYYY-MM-DD) before saving.');
      return;
    }
    if (isSavedVersion) return;
    try {
      await AsyncStorage.setItem(GATHERING_PLAN_KEY, JSON.stringify(localPlan));
      setSavedPlan(localPlan);
      setDate(normalizedDate);
      setDateError('');
      setPlanNotice('Gathering plan saved on this device.');
      triggerHaptic('success');
    } catch {
      setShowPlan(true);
      setPlanNotice('This device couldn’t save the plan. Copy the plan text below to keep these changes.');
    }
  }

  function restoreSavedPlan() {
    if (!savedPlan) return;
    hasEditedRef.current = true;
    setPlanHubId(savedPlan.hubId);
    setCity(savedPlan.city);
    setGuests(savedPlan.guests);
    setDate(savedPlan.date);
    setDateError('');
    setMenuId(savedPlan.menuId);
    setService(savedPlan.service);
    setPlantForward(savedPlan.plantForward);
    setNeedsStewBase(savedPlan.needsStewBase);
    setPlanNotice('Saved version restored.');
    triggerHaptic('light');
  }

  async function removeSavedPlan() {
    try {
      await AsyncStorage.removeItem(GATHERING_PLAN_KEY);
      setSavedPlan(null);
      setPlanNotice('Saved plan removed. The open plan hasn’t changed.');
      triggerHaptic('light');
    } catch {
      setPlanNotice('This device couldn’t remove the saved plan.');
    }
  }

  async function sharePlan() {
    try {
      const result = await Share.share({
        title: 'Va Dunu gathering plan',
        message: planText,
      });
      if (result.action === Share.sharedAction) {
        setPlanNotice('Gathering plan shared.');
      } else if (result.action === Share.dismissedAction) {
        setPlanNotice('Sharing cancelled.');
      }
    } catch {
      setShowPlan(true);
      setPlanNotice('Sharing isn’t available here. Copy the plan text below.');
    }
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: t.bgPage }}
      contentContainerStyle={{
        alignItems: 'center',
        padding: f.space.lg,
        paddingBottom: f.space.section + 12,
      }}
    >
      <View style={{ width: '100%', maxWidth: 760, gap: f.space.xl }}>
        {/* Editorial Volta Forest Opening Band with Asanka Grooves */}
        <AdaptiveCard
          forest
          elevation="floating"
          padding="xl"
          style={{ gap: f.space.md, overflow: 'hidden', position: 'relative' }}
        >
          <AsankaGroovePattern opacity={0.1} align="right" />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
            <VaDunuMarkNative size={22} inverted />
            <VaText role="caption" tone="accentOnForest" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
              Va Dunu Hosting
            </VaText>
          </View>
          <VaText role="hero" tone="onForest" accessibilityRole="header">
            Good food. Great company.
          </VaText>
          <VaText role="body" tone="onForest">
            Plan a Ghanaian gathering that feels like home.
          </VaText>
          <VaText role="caption" tone="onForestMuted">
            Planning preview · Example menus and cooks. Bookings are not open yet.
          </VaText>
        </AdaptiveCard>

        {/* Gathering Brief Configurator */}
        <AdaptiveCard tone="paper" style={{ gap: f.space.lg }}>
          <AdaptiveSectionHeader title="Tell us about your gathering" />

          <View style={{ gap: f.space.sm }}>
            <VaText role="label" tone="muted">
              {DOMAIN_COPY.market}
            </VaText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: f.space.sm }}>
              {GLOBAL_HUBS.map((h) => (
                <AdaptiveChoice
                  key={h.id}
                  label={h.name}
                  selected={h.id === planHub.id}
                  onPress={() => {
                    hasEditedRef.current = true;
                    setPlanHubId(h.id);
                    setCity('');
                  }}
                  compact
                />
              ))}
            </View>
          </View>

          <View style={{ gap: f.space.sm }}>
            <VaText role="label" tone="muted">
              City
            </VaText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: f.space.sm }}>
              {hostingSampleCities(planHub.id).map((c) => (
                <AdaptiveChoice
                  key={c}
                  label={c}
                  selected={c === city}
                  onPress={() => {
                    hasEditedRef.current = true;
                    setCity(c);
                  }}
                  compact
                />
              ))}
            </View>
          </View>

          <AdaptiveStepper
            label="Guests"
            unitLabel="guest count"
            value={guests}
            min={MIN_GUESTS}
            max={MAX_GUESTS}
            onChange={(next) => {
              hasEditedRef.current = true;
              setGuests(next);
            }}
            formatValue={(n) => `${n} ${n === 1 ? 'guest' : 'guests'}`}
          />

          <AdaptiveField
            label="Date (optional)"
            placeholder="YYYY-MM-DD"
            value={date}
            error={dateError || undefined}
            onChangeText={(next) => {
              hasEditedRef.current = true;
              setDate(next);
              if (dateError && isValidGatheringDate(next.trim())) setDateError('');
            }}
            maxLength={10}
            clearable
          />

          <VaDunuDivider />

          <View style={{ gap: f.space.sm }}>
            <VaText role="title" tone="primary">
              How would you like to host?
            </VaText>
            {HOSTING_SERVICES.map((s) => (
              <AdaptiveChoice
                key={s.id}
                label={s.label}
                description={s.description}
                selected={service === s.id}
                onPress={() => {
                  hasEditedRef.current = true;
                  setService(s.id);
                  if (!canMarkMissingPiece({ menuId, service: s.id })) setNeedsStewBase(false);
                }}
              />
            ))}
            <AdaptiveChoice
              key="plant"
              label="Include plant-forward options"
              selected={plantForward}
              onPress={() => {
                hasEditedRef.current = true;
                setPlantForward((v) => !v);
              }}
              compact
            />
          </View>
        </AdaptiveCard>

        {/* Curated Menu Playbooks */}
        <AdaptiveCard tone="paper" style={{ gap: f.space.md }}>
          <AdaptiveSectionHeader title="Set your table" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {HOSTING_PLAYBOOKS.map((p) => {
              const selected = menuId === p.id;
              return (
                <AdaptivePressable
                  key={p.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${p.title}, ${p.guestRange.join(' to ')} guests suggested`}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    triggerHaptic('light');
                    hasEditedRef.current = true;
                    setMenuId(p.id);
                    if (!canMarkMissingPiece({ menuId: p.id, service })) setNeedsStewBase(false);
                  }}
                  style={{
                    width: 196,
                    borderRadius: f.radius.lg,
                    overflow: 'hidden',
                    backgroundColor: t.bgPaper,
                    borderWidth: selected ? 1.5 : 1,
                    borderColor: selected ? t.accent : t.borderSubtle,
                  }}
                >
                  <View style={{ height: 112, position: 'relative', overflow: 'hidden' }}>
                    <Image
                      source={resolveDishImage(p.image)}
                      style={StyleSheet.absoluteFill}
                      resizeMode="cover"
                    />
                    <VaGradientScrim fromOpacity={0} midOpacity={0.1} toOpacity={0.44} />
                  </View>
                  <View style={{ padding: 11, gap: 3 }}>
                    <VaText
                      role="label"
                      tone="primary"
                      style={{ fontFamily: BRAND_FONTS.displaySemiBold }}
                      numberOfLines={1}
                    >
                      {p.title}
                    </VaText>
                    <VaText role="caption" tone="muted">
                      {p.guestRange.join('–')} guests suggested
                    </VaText>
                  </View>
                </AdaptivePressable>
              );
            })}
          </ScrollView>

          {menu && (
            <View style={{ gap: f.space.xs + 2, paddingTop: f.space.xs }}>
              <VaDunuDivider />
              <VaText role="title" tone="primary" style={{ marginTop: f.space.xs }}>
                {menu.title}
              </VaText>
              {(guests < menu.guestRange[0] || guests > menu.guestRange[1]) && (
                <AdaptiveStatus
                  tone="warning"
                  title="Guest count outside suggested range"
                  detail="Adjust this menu for your guest count before cooking."
                />
              )}
              <View style={{ gap: 2 }}>
                {menu.dishes.map((d, i) =>
                  d.recipeId ? (
                    <AdaptivePressable
                      key={i}
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${d.name} recipe`}
                      onPress={() => {
                        triggerHaptic('light');
                        router.push({ pathname: '/recipe/[id]', params: { id: d.recipeId! } });
                      }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        borderBottomWidth: i < menu.dishes.length - 1 ? Math.max(t.separatorWidth, 1) : 0,
                        borderBottomColor: t.borderHairline,
                      }}
                    >
                      <VaText role="small" tone="accent" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                        {d.name}
                      </VaText>
                      <Ionicons name="arrow-forward" size={f.icon.size.md} color={t.accent} />
                    </AdaptivePressable>
                  ) : (
                    <View key={i} style={{ minHeight: 36, justifyContent: 'center' }}>
                      <VaText role="small" tone="muted">
                        {d.name}
                      </VaText>
                    </View>
                  )
                )}
              </View>
            </View>
          )}
        </AdaptiveCard>

        {/* Illustrative Local Cook Discovery */}
        {service !== 'cook' && (
          <View style={{ gap: f.space.md }}>
            <AdaptiveSectionHeader
              title="Explore what a cook could offer"
              description="Illustrative profiles only. Availability, pricing and credentials are not verified."
            />
            {matches.map((p) => (
              <AdaptiveDiscoveryCard
                key={p.id}
                title={p.kitchenName}
                eyebrow={`Example profile · ${p.city}`}
                description={p.dishes.join(' · ')}
                detail={`Example capacity: ${p.capacity} guests`}
                image={resolveDishImage(p.image)}
                onPress={() => router.push({ pathname: '/partner/[id]', params: { id: p.id } })}
              />
            ))}
            {matches.length === 0 && (
              <AdaptiveEmptyState
                title={city ? 'No matching example profiles' : 'Choose a city'}
                message={
                  city
                    ? 'Change your city, service or guest count.'
                    : 'Explore illustrative cook profiles.'
                }
              />
            )}
          </View>
        )}

        <VaDunuDivider ornament />

        {/* Gathering Brief Summary & Chef Studio Entry */}
        <AdaptiveCard tone="paper" style={{ gap: f.space.md }}>
          <AdaptiveSectionHeader
            title="Your gathering plan"
            description="Keep a planning brief on this device. Nothing is sent to a cook and no booking is made."
          />
          {savedPlan && (
            <VaText
              role="small"
              tone="primary"
              style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
            >
              {isSavedVersion
                ? 'Saved on this device'
                : 'Unsaved edits · Your saved version is unchanged'}
            </VaText>
          )}
          <AdaptiveButton
            label={isSavedVersion ? 'Plan saved' : savedPlan ? 'Save changes' : 'Save on this device'}
            iconName={isSavedVersion ? 'checkmark-circle-outline' : 'bookmark-outline'}
            disabled={isSavedVersion}
            onPress={() => void savePlan()}
            fullWidth
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: f.space.sm }}>
            <AdaptiveButton
              label="Share plan"
              variant="secondary"
              iconName="share-outline"
              onPress={() => void sharePlan()}
              style={{ flex: 1, minWidth: 140 }}
            />
            <AdaptiveButton
              label={showPlan ? 'Hide plan' : 'View my plan'}
              variant="secondary"
              iconName={showPlan ? 'eye-off-outline' : 'document-text-outline'}
              onPress={() => setShowPlan((v) => !v)}
              style={{ flex: 1, minWidth: 140 }}
            />
          </View>
          {savedPlan && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: f.space.sm }}>
              {!isSavedVersion && (
                <AdaptiveButton
                  label="Restore saved version"
                  variant="ghost"
                  iconName="refresh-outline"
                  onPress={restoreSavedPlan}
                  style={{ flex: 1, minWidth: 160 }}
                />
              )}
              <AdaptiveButton
                label="Remove saved plan"
                variant="ghost"
                iconName="trash-outline"
                onPress={() => void removeSavedPlan()}
                style={{ flex: 1, minWidth: 160 }}
              />
            </View>
          )}
          {showPlan && (
            <AdaptiveCard tone="tinted" padding="md">
              <VaText role="small" tone="primary" selectable>
                {planText}
              </VaText>
            </AdaptiveCard>
          )}
          {planNotice ? (
            <VaText role="caption" tone="muted" accessibilityLiveRegion="polite">
              {planNotice}
            </VaText>
          ) : null}
        </AdaptiveCard>

        <AdaptiveCard tone="tinted" style={{ gap: f.space.md }}>
          <AdaptiveSectionHeader
            title="Cook professionally?"
            description="Discover how Chef Studio will help independent cooks grow their business."
          />
          <AdaptiveButton
            label="Explore Chef Studio"
            variant="secondary"
            trailingIconName="arrow-forward"
            onPress={() => router.push('/chef-studio')}
            fullWidth
          />
        </AdaptiveCard>
      </View>
    </ScrollView>
  );
}
