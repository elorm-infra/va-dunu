import React from 'react';
import { useColorScheme, View } from 'react-native';
import { Tabs, usePathname, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { EXPLORE_NAV_LABEL, PRIMARY_NAV_BY_KEY } from '@va-dunu/core';
import { useAppState } from '@/src/state/appState';
import { VaDunuMarkNative, VaText, AdaptivePressable } from '@/src/components/NativePrimitives';
import { triggerHaptic } from '@/src/components/nativePrimitiveHelpers';
import { PreferencesSheetProvider } from '@/src/components/PreferencesSheet';
import { APPEARANCE_OPTIONS, usePreferencesSheet } from '@/src/state/preferencesSheet';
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

function HeaderActions({ tabName }: { tabName: string }) {
  const router = useRouter();
  const t = useVaDunuTheme();
  const systemScheme = useColorScheme();
  const { hub, totalBagCount, themePreference } = useAppState();
  const { openPreferences } = usePreferencesSheet();
  const path = usePathname();
  // Once visited, inactive web tab headers stay mounted. Expose actions only for the current one.
  if (path !== (tabName === 'index' ? '/' : `/${tabName}`)) return null;

  const activeAppearanceOption =
    APPEARANCE_OPTIONS.find((option) => option.value === themePreference) ?? APPEARANCE_OPTIONS[0];
  const preferencesButtonLabel =
    themePreference === 'system'
      ? `Preferences: ${hub.name}, System (${systemScheme === 'dark' ? 'dark' : 'light'})`
      : `Preferences: ${hub.name}, ${activeAppearanceOption.label}`;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginRight: 12 }}>
      <AdaptivePressable
        accessibilityRole="button"
        accessibilityLabel={preferencesButtonLabel}
        accessibilityHint="Choose market, currency, and appearance"
        onPress={() => {
          triggerHaptic('light');
          openPreferences();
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
          name={IS_IOS ? 'options-outline' : 'options'}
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
    <PreferencesSheetProvider>
      <Tabs
      screenOptions={({ route }) => ({
        tabBarActiveTintColor: t.accent,
        tabBarInactiveTintColor: t.textMuted,
        tabBarStyle: {
          backgroundColor: t.tabBarBg,
          borderTopColor: t.borderHairline,
          borderTopWidth: Math.max(t.separatorWidth, 1),
          height: IS_IOS ? undefined : 84,
          minHeight: 72,
          paddingBottom: designFoundations.space.sm,
          paddingTop: designFoundations.space.xs,
        },
        tabBarItemStyle: {
          minHeight: 48,
          justifyContent: 'center',
        },
        tabBarLabel: ({ color, children }) => (
          <VaText
            role="caption"
            numberOfLines={2}
            style={{
              color,
              fontFamily: BRAND_FONTS.bodySemiBold,
              textAlign: 'center',
            }}
          >
            {children}
          </VaText>
        ),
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
          title: PRIMARY_NAV_BY_KEY.home.label,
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
          title: PRIMARY_NAV_BY_KEY.dinner.label,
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
        name="explore"
        options={{
          title: EXPLORE_NAV_LABEL,
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              name={focused ? 'compass' : 'compass-outline'}
              focused={focused}
              color={String(color)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="forge"
        options={{
          title: PRIMARY_NAV_BY_KEY.shop.label,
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
          title: PRIMARY_NAV_BY_KEY.partners.label,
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
    </PreferencesSheetProvider>
  );
}
