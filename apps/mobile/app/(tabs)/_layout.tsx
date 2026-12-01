import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAppState } from '@/src/state/AppStateContext';
import { triggerHaptic } from '@/src/components/NativePrimitives';
import { BRAND_FONTS, IS_ANDROID, IS_IOS, useVaDunuTheme } from '@/src/theme/tokens';

function HeaderActions() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const { hub, totalBagCount } = useAppState();

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginRight: 14 }}>
      <Pressable
        accessibilityLabel="Scan Box Kit QR code"
        onPress={() => {
          triggerHaptic('light');
          router.push('/scan');
        }}
        style={({ pressed }) => ({
          padding: 6,
          borderRadius: 10,
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Ionicons name={IS_IOS ? 'qr-code-outline' : 'qr-code'} size={21} color={t.textPrimary} />
      </Pressable>

      <Pressable
        accessibilityLabel={`Open bag (${totalBagCount} items)`}
        onPress={() => {
          triggerHaptic('light');
          router.push('/bag');
        }}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          paddingHorizontal: 10,
          paddingVertical: 5,
          borderRadius: IS_ANDROID ? 18 : 9,
          backgroundColor: totalBagCount > 0 ? t.accentSoft : t.bgElevated,
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <Ionicons
          name={IS_IOS ? 'bag-outline' : 'bag'}
          size={17}
          color={totalBagCount > 0 ? t.accent : t.textPrimary}
        />
        <Text
          style={{
            fontFamily: BRAND_FONTS.bodySemiBold,
            fontSize: 12.5,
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

export default function TabsLayout() {
  const t = useVaDunuTheme();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: t.accent,
        tabBarInactiveTintColor: t.textMuted,
        tabBarStyle: {
          backgroundColor: t.tabBarBg,
          borderTopColor: t.borderSubtle,
          borderTopWidth: t.separatorWidth,
          height: IS_IOS ? undefined : 74,
          paddingBottom: IS_IOS ? undefined : 12,
          paddingTop: 4,
        },
        tabBarItemStyle: {
          paddingVertical: 2,
        },
        tabBarLabelStyle: {
          fontFamily: BRAND_FONTS.bodySemiBold,
          fontSize: 11,
          lineHeight: 16,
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
          headerTitle: 'Va Dunu',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'flame' : 'flame-outline'} size={23} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="clock"
        options={{
          title: 'Dinner Clock',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'timer' : 'timer-outline'} size={23} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="forge"
        options={{
          title: 'Forge & Kits',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'cube' : 'cube-outline'} size={23} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="partners"
        options={{
          title: 'Host & Chefs',
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'people' : 'people-outline'} size={23} color={String(color)} />
          ),
        }}
      />
    </Tabs>
  );
}
