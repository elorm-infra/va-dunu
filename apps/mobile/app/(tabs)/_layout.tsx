import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAppState } from '@/src/state/AppStateContext';
import {
  VaDunuMarkNative,
  VaText,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import { BRAND_FONTS, IS_ANDROID, IS_IOS, useVaDunuTheme } from '@/src/theme/tokens';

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

function HeaderActions() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const { hub, totalBagCount } = useAppState();

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginRight: 14 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Scan Box Kit QR code"
        onPress={() => {
          triggerHaptic('light');
          router.push('/scan');
        }}
        style={({ pressed }) => ({
          padding: 7,
          borderRadius: 10,
          backgroundColor: pressed ? t.surfaceTinted : 'transparent',
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <Ionicons name={IS_IOS ? 'qr-code-outline' : 'qr-code'} size={21} color={t.textPrimary} />
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open bag (${totalBagCount} items)`}
        onPress={() => {
          triggerHaptic('light');
          router.push('/bag');
        }}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          paddingHorizontal: 11,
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
          size={16}
          color={totalBagCount > 0 ? t.accent : t.textPrimary}
        />
        <Text
          style={{
            fontFamily: BRAND_FONTS.bodySemiBold,
            fontSize: 13,
            color: totalBagCount > 0 ? t.accent : t.textPrimary,
            fontVariant: ['tabular-nums'],
          }}
        >
          {totalBagCount > 0 ? `${totalBagCount}` : hub.currencyCode}
        </Text>
      </Pressable>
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
        <Ionicons name={name} size={22} color={color} />
      </View>
    );
  }
  return <Ionicons name={name} size={22} color={color} />;
}

export default function TabsLayout() {
  const t = useVaDunuTheme();

  return (
    <Tabs
      screenOptions={{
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
          fontSize: 11.5,
          lineHeight: 16,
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
          fontSize: IS_IOS ? 18 : 21,
        },
        headerRight: () => <HeaderActions />,
      }}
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
          title: 'Forge & Kits',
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
