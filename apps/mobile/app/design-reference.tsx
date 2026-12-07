import NotFoundScreen from './+not-found';
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Stack } from 'expo-router';
import { resolveDishImage } from '@/src/assets/dishImages';
import {
  AdaptiveBadge,
  AdaptiveButton,
  AdaptiveCard,
  AdaptiveField,
  AdaptiveListGroup,
  AdaptiveListRow,
  AdaptiveSectionHeader,
  AdaptiveSegmentedControl,
  AdaptiveSheet,
  AdaptiveStatus,
  AdaptiveStepper,
  AsankaGroovePattern,
  VaCulinaryProgressBar,
  VaDunuDivider,
  VaDunuMarkNative,
  VaText,
} from '@/src/components/NativePrimitives';
import {
  AdaptiveChoice,
  AdaptiveDiscoveryCard,
  AdaptiveEditorialCard,
  AdaptiveMoneyBreakdown,
  AdaptiveTimeline,
  VaSensorySwatchBar,
  type SensoryStage,
} from '@/src/components/NativePatterns';
import {
  VaDunuThemeOverrideProvider,
  designFoundations as f,
  useVaDunuTheme,
} from '@/src/theme/tokens';

const STEW_STAGES: readonly SensoryStage[] = [
  {
    id: 'simmer',
    label: 'Bright simmer',
    cue: 'Fresh blended tomatoes and red onions releasing sweet steam at medium heat.',
    tone: 'fresh',
  },
  {
    id: 'oil-rise',
    label: 'Oil rise',
    cue: 'Clear palm and vegetable oil beads separate along the edges of the pot.',
    tone: 'gold',
  },
  {
    id: 'brick',
    label: 'Deep brick',
    cue: 'Stew thickens to a glossy terracotta paste with zero raw tomato acidity.',
    tone: 'clay',
  },
  {
    id: 'smoked',
    label: 'Smoked crust',
    cue: 'High-heat rice toast locks in party Jollof aroma from the base of the pot.',
    tone: 'accent',
  },
];

// Sample-only interactive design showcase; zero backend calls, zero customer state.
export default function DesignReference() {
  const [previewTheme, setPreviewTheme] = useState<'light' | 'dark'>('light');

  if (!__DEV__) return <NotFoundScreen />;

  return (
    <VaDunuThemeOverrideProvider mode={previewTheme}>
      <DesignReferenceCanvas
        previewTheme={previewTheme}
        onChangeTheme={setPreviewTheme}
      />
    </VaDunuThemeOverrideProvider>
  );
}

function DesignReferenceCanvas({
  previewTheme,
  onChangeTheme,
}: {
  previewTheme: 'light' | 'dark';
  onChangeTheme: (mode: 'light' | 'dark') => void;
}) {
  const t = useVaDunuTheme();
  const [track, setTrack] = useState<'kit' | 'scratch' | 'fire'>('kit');
  const [guests, setGuests] = useState(8);
  const [choice, setChoice] = useState<'dropoff' | 'livefire'>('dropoff');
  const [selectedCook, setSelectedCook] = useState(true);
  const [cityInput, setCityInput] = useState('Accra');
  const [stewStage, setStewStage] = useState('oil-rise');
  const [progress, setProgress] = useState(0.62);
  const [sheetOpen, setSheetOpen] = useState(false);

  const cityError =
    cityInput.trim().length === 0 ? 'Enter a city to check local sample kitchens.' : undefined;

  const materialSwatches = [
    { name: 'Sunlit Limestone', token: 'bgPage', swatch: t.bgPage, border: true },
    { name: 'Warm Paper', token: 'bgPaper', swatch: t.bgPaper, border: true },
    { name: 'Inset Stone', token: 'surfaceTinted', swatch: t.surfaceTinted, border: true },
    { name: 'Volta Forest', token: 'bgForest', swatch: t.bgForest, border: false },
    { name: 'Scotch Bonnet', token: 'accent', swatch: t.accent, border: false },
    { name: 'Kpando Clay', token: 'clay', swatch: t.clay, border: false },
    { name: 'Ashanti Brass', token: 'gold', swatch: t.gold, border: false },
    { name: 'Kontomire Fresh', token: 'fresh', swatch: t.fresh, border: false },
  ];

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: t.bgPage }}
      contentContainerStyle={{
        padding: f.space.lg,
        paddingBottom: f.space.section + 16,
        alignItems: 'center',
      }}
    >
      <Stack.Screen
        options={{
          title: 'Design system',
          headerStyle: { backgroundColor: t.bgPage },
          headerTintColor: t.textPrimary,
        }}
      />

      <View style={{ width: '100%', maxWidth: 760, gap: f.space.xl }}>
        {/* Volta Forest Masthead with Kpando Asanka Grooves + Live Light/Dark Switcher */}
        <AdaptiveCard
          forest
          padding="xl"
          style={{ gap: f.space.lg, overflow: 'hidden', position: 'relative' }}
        >
          <AsankaGroovePattern opacity={0.1} align="right" />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <VaDunuMarkNative size={26} inverted />
              <VaText role="label" tone="accentOnForest">
                Accra Atelier · v2
              </VaText>
            </View>
            <AdaptiveBadge label={t.mode === 'dark' ? 'Dark palette' : 'Sunlit palette'} tone="forest" />
          </View>

          <View style={{ gap: f.space.sm }}>
            <VaText role="hero" tone="onForest" accessibilityRole="header">
              Gather around good food.
            </VaText>
            <VaText role="body" tone="onForestMuted">
              Live cross-platform specimen for Va Dunu typography, Ghanaian materiality, tactile physics, and hosting patterns. Sample data only.
            </VaText>
          </View>

          <AdaptiveSegmentedControl
            inverted
            value={previewTheme}
            onChange={onChangeTheme}
            options={[
              { value: 'light', label: 'Sunlit Light' },
              { value: 'dark', label: 'Volta Dark' },
            ]}
          />
        </AdaptiveCard>

        {/* 1. Materiality & Contrast Palette */}
        <View style={{ gap: f.space.md }}>
          <AdaptiveSectionHeader
            title="Ghanaian material palette"
            description="Every semantic foreground/background pair is verified at or above 4.5:1 WCAG AA in both modes."
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: f.space.sm }}>
            {materialSwatches.map((item) => (
              <View
                key={item.token}
                style={{
                  flexBasis: '23%',
                  minWidth: 150,
                  flexGrow: 1,
                  backgroundColor: t.bgPaper,
                  borderRadius: f.radius.md,
                  borderWidth: 1,
                  borderColor: t.borderSubtle,
                  padding: f.space.sm,
                  gap: f.space.sm,
                }}
              >
                <View
                  style={{
                    height: 44,
                    borderRadius: f.radius.sm,
                    backgroundColor: item.swatch,
                    borderWidth: item.border ? 1 : 0,
                    borderColor: t.borderSubtle,
                  }}
                />
                <View style={{ gap: 1 }}>
                  <VaText role="caption" tone="primary" style={{ fontWeight: '600' }}>
                    {item.name}
                  </VaText>
                  <VaText role="caption" tone="muted">
                    {item.token}
                  </VaText>
                </View>
              </View>
            ))}
          </View>
        </View>

        <VaDunuDivider ornament />

        {/* 2. Typography Specimen */}
        <View style={{ gap: f.space.md }}>
          <AdaptiveSectionHeader
            title="Typography scale"
            description="Bricolage Grotesque for warm editorial authority paired with Plus Jakarta Sans and tabular numerals."
          />
          <AdaptiveCard tone="paper" style={{ gap: f.space.md }}>
            <VaText role="hero">Party Jollof for twelve</VaText>
            <VaDunuDivider />
            <VaText role="heading">Cook Ghana anywhere</VaText>
            <VaDunuDivider />
            <VaText role="title">Slow-reduced tomato stew base</VaText>
            <VaDunuDivider />
            <VaText role="body">
              Balanced body copy at 16px with 1.5x breathing room so stove instructions scan cleanly at arm&apos;s length.
            </VaText>
            <VaDunuDivider />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 12 }}>
              <VaText role="bodyStrong" tone="primary">
                Jasmine rice (long grain)
              </VaText>
              <View
                style={{
                  backgroundColor: t.measureChangedBg,
                  paddingHorizontal: f.space.sm,
                  paddingVertical: 2,
                  borderRadius: f.radius.sm,
                }}
              >
                <VaText role="measure" tone="measure">
                  3 cups · 600 g
                </VaText>
              </View>
            </View>
            <VaDunuDivider />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 12 }}>
              <View style={{ gap: 2 }}>
                <VaText role="phonetic" tone="muted">
                  WAY-zaw · VAH doo noo
                </VaText>
                <VaText role="caption" tone="muted">
                  Minimum 13px caption &amp; phonetic floor
                </VaText>
              </View>
              <VaText role="numeric" tone="accent" tabular>
                T-00:42:18
              </VaText>
            </View>
          </AdaptiveCard>
        </View>

        {/* 3. Elevation & Surface Rhythm */}
        <View style={{ gap: f.space.md }}>
          <AdaptiveSectionHeader
            title="Surface rhythm & elevation"
            description="Material separation replaces stacked identical boxes."
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: f.space.md }}>
            <AdaptiveCard tone="tinted" elevation="flat" style={{ flex: 1, minWidth: 160, gap: 4 }}>
              <VaText role="label">Inset Stone</VaText>
              <VaText role="caption" tone="muted">
                Flat · supporting bands & receipts
              </VaText>
            </AdaptiveCard>
            <AdaptiveCard tone="paper" elevation="raised" style={{ flex: 1, minWidth: 160, gap: 4 }}>
              <VaText role="label">Warm Paper</VaText>
              <VaText role="caption" tone="muted">
                Raised · primary interactive objects
              </VaText>
            </AdaptiveCard>
            <AdaptiveCard tone="surface" elevation="floating" style={{ flex: 1, minWidth: 160, gap: 4 }}>
              <VaText role="label">Floating Card</VaText>
              <VaText role="caption" tone="muted">
                Floating · featured photography
              </VaText>
            </AdaptiveCard>
          </View>
        </View>

        <VaDunuDivider ornament />

        {/* 4. Interactive Tactile Controls & Motion Lab */}
        <View style={{ gap: f.space.md }}>
          <AdaptiveSectionHeader
            title="Controls & spring physics"
            description="Sliding segmented pill, animated counter, auto-tinted icons, and bottom sheet."
          />

          <AdaptiveCard tone="paper" style={{ gap: f.space.lg }}>
            <View style={{ gap: f.space.xs }}>
              <VaText role="label">Cooking track (spring sliding thumb)</VaText>
              <AdaptiveSegmentedControl
                value={track}
                onChange={setTrack}
                options={[
                  { value: 'kit', label: 'Box kit' },
                  { value: 'scratch', label: 'From scratch' },
                  { value: 'fire', label: 'Live fire' },
                ]}
              />
            </View>

            <AdaptiveStepper
              label="Table size (VaRollingCounter)"
              value={guests}
              min={2}
              max={40}
              step={2}
              onChange={setGuests}
              formatValue={(n) => `${n} guests`}
            />

            <View style={{ gap: f.space.sm }}>
              <VaText role="label">Action hierarchy</VaText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: f.space.sm }}>
                <AdaptiveButton
                  label="Start cooking"
                  iconName="flame-outline"
                  onPress={() => setProgress((p) => (p >= 1 ? 0.25 : Math.min(1, p + 0.19)))}
                />
                <AdaptiveButton
                  label="Volta forest"
                  variant="forest"
                  iconName="timer-outline"
                  onPress={() => setSheetOpen(true)}
                />
                <AdaptiveButton
                  label="Open sheet"
                  variant="secondary"
                  iconName="layers-outline"
                  onPress={() => setSheetOpen(true)}
                />
                <AdaptiveButton
                  label="Ghost action"
                  variant="ghost"
                  trailingIconName="arrow-forward"
                  onPress={() => setGuests((g) => (g >= 40 ? 6 : g + 2))}
                />
              </View>
            </View>

            <View style={{ gap: f.space.sm }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <VaText role="label">Cook progress rail</VaText>
                <VaText role="caption" tone="accent" tabular>
                  {Math.round(progress * 100)}% complete
                </VaText>
              </View>
              <VaCulinaryProgressBar progress={progress} />
            </View>

            <AdaptiveField
              label="Gathering city"
              value={cityInput}
              onChangeText={setCityInput}
              clearable
              helper="Clear the input to preview accessible error validation."
              error={cityError}
              placeholder="e.g. Accra, London, Washington DC"
            />
          </AdaptiveCard>

          <AdaptiveListGroup
            header="Inset grouped list (iOS HIG / Material 3)"
            footer="Indented hairline rules align cleanly with leading icon slots."
          >
            <AdaptiveListRow
              iconName="flame-outline"
              iconTone="accent"
              title="Smoky Party Jollof"
              subtitle="45 min scratch · 18 min box kit"
              value="6 servings"
              onPress={() => setSheetOpen(true)}
            />
            <AdaptiveListRow
              iconName="leaf-outline"
              iconTone="fresh"
              title="Kontomire Palava Sauce"
              subtitle="Melon seed egusi and tender cocoyam greens"
              value="40 min"
              onPress={() => setSheetOpen(true)}
            />
            <AdaptiveListRow
              iconName="ribbon-outline"
              iconTone="gold"
              title="Kpando Clay Asanka · Batch 01"
              subtitle="Hand-scored earthenware vessel with tapoli"
              value="$92"
              isLast
              onPress={() => setSheetOpen(true)}
            />
          </AdaptiveListGroup>
        </View>

        <VaDunuDivider ornament />

        {/* 5. Signature Culinary & Hosting Patterns */}
        <View style={{ gap: f.space.md }}>
          <AdaptiveSectionHeader
            title="Culinary & hosting patterns"
            description="Photographic clearing, sensory calibration, choice tiles, and transparent receipts."
          />

          <AdaptiveEditorialCard
            image={resolveDishImage('images/dish-party-jollof.jpg')}
            meta="Signature centerpiece · 45 min"
            title="Accra Party Jollof"
            subtitle="Deep brick tomato reduction toasted over high heat for authentic smoky crust."
            actionLabel="Preview cook sheet"
            onPress={() => setSheetOpen(true)}
          />

          <AdaptiveCard tone="paper" style={{ gap: f.space.md }}>
            <VaSensorySwatchBar
              title="Stew reduction sensory cue"
              stages={STEW_STAGES}
              activeId={stewStage}
              onSelect={setStewStage}
            />
          </AdaptiveCard>

          <AdaptiveCard tone="paper" style={{ gap: f.space.md }}>
            <AdaptiveSectionHeader title="Choose your service" />
            <AdaptiveChoice
              label="Chef-prepared delivery"
              description="Food prepared and delivered warm for your gathering."
              selected={choice === 'dropoff'}
              onPress={() => setChoice('dropoff')}
            />
            <AdaptiveChoice
              label="Cook at my event"
              description="On-site preparation, live fire finish, and table service."
              selected={choice === 'livefire'}
              onPress={() => setChoice('livefire')}
            />
          </AdaptiveCard>

          <AdaptiveDiscoveryCard
            title="Sample kitchen"
            eyebrow="Illustrative profile · Accra"
            description="Ghanaian family-style catering with party Jollof, grilled tilapia, and kelewele."
            detail="Example capacity: 40 guests"
            image={resolveDishImage('images/dish-banku-tilapia.jpg')}
            selected={selectedCook}
            onPress={() => setSelectedCook((x) => !x)}
          />

          <AdaptiveCard tone="paper" style={{ gap: f.space.lg }}>
            <AdaptiveSectionHeader title="Your enquiry" />
            <AdaptiveTimeline
              steps={[
                { id: 'request', title: 'Request sent', state: 'complete' },
                {
                  id: 'quote',
                  title: 'Quote received',
                  state: 'current',
                  detail: 'Review the example total before deciding.',
                },
                { id: 'accept', title: 'Quote acceptance', state: 'upcoming' },
              ]}
            />
            <AdaptiveMoneyBreakdown
              lines={[
                { label: 'Food and service', value: '$450.00' },
                { label: 'Illustrative fees', value: '$45.00' },
                { label: 'Illustrative tax', value: '$27.00' },
              ]}
              total="$522.00"
            />
            <View style={{ gap: f.space.sm }}>
              <AdaptiveStatus
                tone="neutral"
                title="Example only"
                detail="No request, booking, or payment is created from this reference screen."
              />
              <AdaptiveStatus
                tone="success"
                title="Contrast verified"
                detail="All semantic status surfaces exceed 4.5:1 AA contrast over both Light and Dark paper."
              />
              <AdaptiveStatus
                tone="warning"
                title="Prep reminder"
                detail="Soak dried hibiscus petals 20 minutes before starting the dinner clock."
              />
              <AdaptiveStatus
                tone="error"
                title="Quote expired"
                detail="Ask the cook to refresh pricing before accepting."
              />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: f.space.sm }}>
              <AdaptiveBadge label="Box kit ready" tone="fresh" iconName="cube-outline" />
              <AdaptiveBadge label="Kpando clay" tone="clay" />
              <AdaptiveBadge label="Heirloom brass" tone="gold" iconName="star" />
              <AdaptiveBadge label="Scotch bonnet" tone="accent" iconName="flame-outline" />
              <AdaptiveBadge label="Attention needed" tone="fire" />
            </View>
            <AdaptiveButton
              label="Acceptance unavailable in this reference"
              disabled
              fullWidth
              onPress={() => {}}
            />
          </AdaptiveCard>
        </View>
      </View>

      <AdaptiveSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Accra Atelier Sheet"
        subtitle="Cross-platform spring bottom sheet with safe-area padding."
      >
        <VaText role="body" tone="muted">
          Use AdaptiveSheet for ingredient swaps, hub region changes, or quick cook actions without leaving the active kitchen flow.
        </VaText>
        <AdaptiveStatus
          tone="success"
          title="Motion respects system accessibility"
          detail="When Reduce Motion is enabled, spring sheets snap smoothly into place."
        />
        <AdaptiveButton
          label="Done"
          fullWidth
          iconName="checkmark"
          onPress={() => setSheetOpen(false)}
        />
      </AdaptiveSheet>
    </ScrollView>
  );
}
