import React, { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  GLOBAL_HUBS,
  HOSTING_PLAYBOOKS,
  HOSTING_SERVICES,
  hostingBriefSummary,
  hostingMenu,
  hostingSampleCities,
  hostingSamples,
  type HostingBrief,
  type HostingService,
} from '@va-dunu/core';
import {
  AdaptiveButton,
  AdaptiveCard,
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
  const { hub, setHubId } = useAppState();

  const [city, setCity] = useState('');
  const [guests, setGuests] = useState(12);
  const [date, setDate] = useState('');
  const [menuId, setMenuId] = useState(HOSTING_PLAYBOOKS[0].id);
  const [service, setService] = useState<HostingService>('dropoff');
  const [plantForward, setPlantForward] = useState(false);
  const [showPlan, setShowPlan] = useState(false);

  const brief: HostingBrief = { hubId: hub.id, city, guests, date, menuId, service, plantForward };
  const menu = hostingMenu(menuId);
  const matches = hostingSamples(brief);

  const renderChip = (key: string, label: string, selected: boolean, onPress: () => void) => (
    <AdaptiveChoice key={key} label={label} selected={selected} onPress={onPress} compact />
  );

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
              Region
            </VaText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: f.space.sm }}>
              {GLOBAL_HUBS.map((h) =>
                renderChip(h.id, h.name, h.id === hub.id, () => {
                  setHubId(h.id);
                  setCity('');
                })
              )}
            </View>
          </View>

          <View style={{ gap: f.space.sm }}>
            <VaText role="label" tone="muted">
              City
            </VaText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: f.space.sm }}>
              {hostingSampleCities(hub.id).map((c) =>
                renderChip(c, c, c === city, () => setCity(c))
              )}
            </View>
          </View>

          <AdaptiveStepper
            label="Guests"
            unitLabel="guest count"
            value={guests}
            min={1}
            max={500}
            onChange={setGuests}
            formatValue={(n) => `${n} ${n === 1 ? 'guest' : 'guests'}`}
          />

          <AdaptiveField
            label="Date (optional)"
            placeholder="YYYY-MM-DD"
            value={date}
            onChangeText={setDate}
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
                onPress={() => setService(s.id)}
              />
            ))}
            {renderChip('plant', 'Include plant-forward options', plantForward, () =>
              setPlantForward((v) => !v)
            )}
          </View>
        </AdaptiveCard>

        {/* Curated Menu Playbooks */}
        <AdaptiveCard tone="paper" style={{ gap: f.space.md }}>
          <AdaptiveSectionHeader title="Set your table" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {HOSTING_PLAYBOOKS.map((p) => {
              const selected = menuId === p.id;
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${p.title}, ${p.guestRange.join(' to ')} guests suggested`}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    triggerHaptic('light');
                    setMenuId(p.id);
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
                </Pressable>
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
              <AdaptiveStatus
                title={city ? 'No matching example profiles' : 'Choose a city'}
                detail={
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
            description="Keep a planning brief for your own use. Nothing is sent to a cook and no booking is made."
          />
          <AdaptiveButton
            label={showPlan ? 'Hide plan' : 'View my plan'}
            iconName={showPlan ? 'eye-off-outline' : 'document-text-outline'}
            onPress={() => setShowPlan((v) => !v)}
            fullWidth
          />
          {showPlan && (
            <AdaptiveCard tone="tinted" padding="md">
              <VaText role="small" tone="primary" selectable>
                {hostingBriefSummary(brief)}
              </VaText>
            </AdaptiveCard>
          )}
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
