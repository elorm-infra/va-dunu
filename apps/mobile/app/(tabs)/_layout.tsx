import React, { useState } from 'react';
import { useColorScheme, View } from 'react-native';
import { Tabs, usePathname, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { ThemePreference } from '@va-dunu/core';
import { useAppState } from '@/src/state/appState';
import { AdaptiveSheet, VaDunuMarkNative, VaText, AdaptivePressable } from '@/src/components/NativePrimitives';
import { triggerHaptic } from '@/src/components/nativePrimitiveHelpers';
import {
  BRAND_FONTS,
  IS_ANDROID,
  IS_IOS,
  designFoundations,
  useVaDunuTheme,
} from '@/src/theme/tokens';
import { lidVerificationEnabled } from '@/src/utils/lidVerification';

function BrandHeaderTitle() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <VaDunuMarkNative size={22} />
      <VaText role="title" tone="primary" style={{ fontFamily: BRAND_FONTS.displayBold }}>
        Va Dunu
      </VaText>
    </View>
  );
}

const APPEARANCE_OPTIONS: readonly {
  value: ThemePreference;
  label: string;
  iosIcon: React.ComponentProps<typeof Ionicons>['name'];
  androidIcon: React.ComponentProps<typeof Ionicons>['name'];
}[] = [
  { value: 'system', label: 'System', iosIcon: 'contrast-outline', androidIcon: 'contrast' },
  { value: 'light', label: 'Light', iosIcon: 'sunny-outline', androidIcon: 'sunny' },
  { value: 'dark', label: 'Dark', iosIcon: 'moon-outline', androidIcon: 'moon' },
];

function HeaderActions({ tabName }: { tabName: string }) {
  const router = useRouter();
  const t = useVaDunuTheme();
  const systemScheme = useColorScheme();
  const { totalBagCount, themePreference, setThemePreference } = useAppState();
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const path = usePathname();
  // Once visited, inactive web tab headers stay mounted. Expose actions only for the current one.
  if (path !== (tabName === 'index' ? '/' : `/${tabName}`)) return null;

  const activeAppearanceOption =
    APPEARANCE_OPTIONS.find((option) => option.value === themePreference) ?? APPEARANCE_OPTIONS[0];
  const systemLabel = systemScheme === 'dark' ? 'Following dark mode' : 'Following light mode';
  const appearanceButtonLabel =
    themePreference === 'system'
      ? `Appearance: System (${systemScheme === 'dark' ? 'dark' : 'light'})`
      : `Appearance: ${activeAppearanceOption.label}`;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginRight: 12 }}>
      <AdaptivePressable
        accessibilityRole="button"
        accessibilityLabel={appearanceButtonLabel}
        accessibilityHint="Choose System, Light, or Dark appearance"
        onPress={() => {
          triggerHaptic('light');
          setAppearanceOpen(true);
        }}
        style={({ pressed }) => ({
          minWidth: t.minTapHeight,
          minHeight: t.minTapHeight,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: designFoundations.radius.md,
          backgroundColor: pressed ? t.surfaceTinted : 'transparent',
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <Ionicons
          name={IS_IOS ? activeAppearanceOption.iosIcon : activeAppearanceOption.androidIcon}
          size={designFoundations.icon.size.lg}
          color={t.textPrimary}
        />
      </AdaptivePressable>

      {lidVerificationEnabled && (
        <AdaptivePressable
          accessibilityRole="button"
          accessibilityLabel="Scan Box Kit QR code"
          onPress={() => {
            triggerHaptic('light');
            router.push('/scan');
          }}
          style={({ pressed }) => ({
            minWidth: t.minTapHeight,
            minHeight: t.minTapHeight,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 10,
            backgroundColor: pressed ? t.surfaceTinted : 'transparent',
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Ionicons name={IS_IOS ? 'qr-code-outline' : 'qr-code'} size={designFoundations.icon.size.lg} color={t.textPrimary} />
        </AdaptivePressable>
      )}

      <AdaptivePressable
        accessibilityRole="button"
        accessibilityLabel={`Open bag (${totalBagCount} ${totalBagCount === 1 ? 'item' : 'items'})`}
        onPress={() => {
          triggerHaptic('light');
          router.push('/bag');
        }}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          minWidth: t.minTapHeight,
          minHeight: t.minTapHeight,
          gap: 5,
          paddingHorizontal: 10,
          paddingVertical: 6,
          borderRadius: IS_ANDROID ? 18 : 10,
          backgroundColor: totalBagCount > 0 ? t.accentSoft : t.surfaceTinted,
          borderWidth: 1,
          borderColor: totalBagCount > 0 ? t.accent : t.borderHairline,
          opacity: pressed ? 0.78 : 1,
        })}
      >
        <Ionicons
          name={IS_IOS ? 'bag-outline' : 'bag'}
          size={designFoundations.icon.size.md}
          color={totalBagCount > 0 ? t.accent : t.textPrimary}
        />
        <VaText
          role="caption"
          tone={totalBagCount > 0 ? 'accent' : 'primary'}
          tabular
          style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
        >
          {totalBagCount}
        </VaText>
      </AdaptivePressable>

      {appearanceOpen && (
        <AdaptiveSheet
          visible
          onClose={() => setAppearanceOpen(false)}
          title="Appearance"
          subtitle="Choose how Va Dunu looks on this device."
        >
          <View style={{ gap: designFoundations.space.sm }}>
            {APPEARANCE_OPTIONS.map((option) => {
              const selected = themePreference === option.value;
              return (
                <AdaptivePressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={
                    option.value === 'system'
                      ? `${option.label}, ${systemLabel}`
                      : option.label
                  }
                  onPress={() => {
                    triggerHaptic('light');
                    setThemePreference(option.value);
                    setAppearanceOpen(false);
                  }}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    minHeight: Math.max(t.minTapHeight, 52),
                    paddingHorizontal: designFoundations.space.md,
                    paddingVertical: designFoundations.space.sm,
                    borderRadius: designFoundations.radius.md,
                    backgroundColor: selected
                      ? t.accentSoft
                      : pressed
                        ? t.surfaceTinted
                        : t.bgSurface,
                    borderWidth: 1,
                    borderColor: selected ? t.accent : t.borderHairline,
                  })}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: designFoundations.space.md,
                      flex: 1,
                    }}
                  >
                    <Ionicons
                      name={IS_IOS ? option.iosIcon : option.androidIcon}
                      size={designFoundations.icon.size.lg}
                      color={selected ? t.accent : t.textMuted}
                    />
                    <View style={{ gap: designFoundations.space.xs, flex: 1 }}>
                      <VaText role="bodyStrong" tone="primary">
                        {option.label}
                      </VaText>
                      {option.value === 'system' && (
                        <VaText role="caption" tone="muted">
                          {systemLabel}
                        </VaText>
                      )}
                    </View>
                  </View>
                  {selected && (
                    <Ionicons name="checkmark" size={designFoundations.icon.size.lg} color={t.accent} />
                  )}
                </AdaptivePressable>
              );
            })}
          </View>
        </AdaptiveSheet>
      )}
    </View>
  );
}

function TabIcon({
  name,
  focused,
  color,
}: {
  name: React.ComponentProps<typeof Ionicons>['name'];
  focused: boolean;
  color: string;
}) {
  const t = useVaDunuTheme();
  if (IS_ANDROID) {
    return (
      <View
        style={{
          paddingHorizontal: 14,
          paddingVertical: 3,
          borderRadius: 16,
          backgroundColor: focused ? t.accentSoft : 'transparent',
        }}
      >
        <Ionicons name={name} size={designFoundations.icon.size.xl} color={color} />
      </View>
    );
  }
  return <Ionicons name={name} size={designFoundations.icon.size.xl} color={color} />;
}

export default function TabsLayout() {
  const t = useVaDunuTheme();

  return (
    <Tabs
      screenOptions={({ route }) => ({
        tabBarActiveTintColor: t.accent,
        tabBarInactiveTintColor: t.textMuted,
        tabBarStyle: {
          backgroundColor: t.tabBarBg,
          borderTopColor: t.borderHairline,
          borderTopWidth: Math.max(t.separatorWidth, 1),
          height: IS_IOS ? undefined : 76,
          paddingBottom: IS_IOS ? undefined : 14,
          paddingTop: 6,
        },
        tabBarItemStyle: {
          paddingVertical: 2,
        },
        tabBarLabelStyle: {
          fontFamily: BRAND_FONTS.bodySemiBold,
          fontSize: designFoundations.typography.caption.size,
          lineHeight: designFoundations.typography.caption.lineHeight,
          paddingBottom: 2,
        },
        headerStyle: {
          backgroundColor: t.bgPage,
        },
        headerShadowVisible: false,
        headerTintColor: t.textPrimary,
        headerTitleAlign: IS_IOS ? 'center' : 'left',
        headerTitleStyle: {
          fontFamily: BRAND_FONTS.displayBold,
          fontSize: IS_IOS ? designFoundations.typography.heading.size : designFoundations.typography.title.size,
        },
        headerRight: () => <HeaderActions tabName={route.name} />,
      })}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Cook',
          headerTitle: () => <BrandHeaderTitle />,
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              name={focused ? 'flame' : 'flame-outline'}
              focused={focused}
              color={String(color)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="clock"
        options={{
          title: 'Dinner Clock',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              name={focused ? 'timer' : 'timer-outline'}
              focused={focused}
              color={String(color)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="forge"
        options={{
          title: 'Shop',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              name={focused ? 'cube' : 'cube-outline'}
              focused={focused}
              color={String(color)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="partners"
        options={{
          title: 'Hosting',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              name={focused ? 'people' : 'people-outline'}
              focused={focused}
              color={String(color)}
            />
          ),
        }}
      />
    </Tabs>
  );
}
