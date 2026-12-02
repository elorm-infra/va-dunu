import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import {
  useFonts,
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_700Bold,
} from '@expo-google-fonts/bricolage-grotesque';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { VaDunuMarkNative } from '@/src/components/NativePrimitives';
import { AppStateProvider } from '@/src/state/AppStateContext';
import { BRAND_FONTS, IS_IOS, useVaDunuTheme } from '@/src/theme/tokens';

if (Platform.OS !== 'web') {
  void SplashScreen.preventAutoHideAsync();
}

function BrandedLaunchOverlay({ ready }: { ready: boolean }) {
  const [visible, setVisible] = useState(true);
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if(active) setReduceMotion(value); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active = false; subscription.remove(); };
  }, []);
  const opacity = useRef(new Animated.Value(1)).current;
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!ready) return;
    if (reduceMotion) { setVisible(false); return; }
    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 0,
          duration: 360,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(scale, {
          toValue: 1.06,
          duration: 360,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]).start(() => setVisible(false));
    }, 320);
    return () => clearTimeout(timer);
  }, [ready, opacity, scale, reduceMotion]);

  if (!visible) return null;

  return (
    <Animated.View
      pointerEvents={ready ? 'none' : 'auto'}
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: '#0D241C',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 999,
          opacity,
        },
      ]}
    >
      <Animated.View style={{ alignItems: 'center', gap: 14, transform: [{ scale }] }}>
        <View
          style={{
            width: 88,
            height: 88,
            borderRadius: 24,
            backgroundColor: '#133529',
            borderWidth: 1,
            borderColor: 'rgba(246, 246, 242, 0.14)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <VaDunuMarkNative size={52} inverted />
        </View>
        <View style={{ alignItems: 'center', gap: 4 }}>
          <Text
            style={{
              fontFamily: BRAND_FONTS.displayBold,
              fontSize: 28,
              letterSpacing: 3.5,
              color: '#F6F6F2',
            }}
          >
            VA DUNU
          </Text>
          <Text
            style={{
              fontFamily: BRAND_FONTS.bodyMedium,
              fontSize: 13,
              letterSpacing: 1.1,
              color: '#F39A82',
            }}
          >
            GHANAIAN CULINARY OS
          </Text>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

function RootNavigator() {
  const t = useVaDunuTheme();

  return (
    <>
      <StatusBar style={t.mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: t.bgPage },
          headerTintColor: t.textPrimary,
          headerTitleStyle: {
            fontFamily: BRAND_FONTS.displaySemiBold,
            fontSize: 18,
          },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: t.bgPage },
          headerBackButtonDisplayMode: 'minimal',
          animation: IS_IOS ? 'default' : 'slide_from_right',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="recipe/[id]"
          options={{
            title: 'Recipe',
            headerLargeTitle: false,
          }}
        />
        <Stack.Screen
          name="forge/[sku]"
          options={{
            title: 'Va Dunu Forge',
            headerLargeTitle: false,
          }}
        />
        <Stack.Screen
          name="kit/[id]"
          options={{
            title: 'Meal Kit',
            headerLargeTitle: false,
          }}
        />
        <Stack.Screen name="chef-studio" options={{ title: 'Chef Studio' }} />
        <Stack.Screen
          name="partner/[id]"
          options={{
            title: 'Chef Profile',
            headerLargeTitle: false,
          }}
        />
        <Stack.Screen
          name="cook/[id]"
          options={{
            headerShown: false,
            presentation: 'fullScreenModal',
            gestureEnabled: false,
            animation: 'slide_from_bottom',
          }}
        />
        <Stack.Screen
          name="scan"
          options={{
            title: 'Scan Box Kit',
            presentation: IS_IOS ? 'modal' : 'fullScreenModal',
            headerStyle: { backgroundColor: t.bgForest },
            headerTintColor: t.textOnForest,
          }}
        />
        <Stack.Screen
          name="grocery"
          options={{
            title: 'Order Ingredients',
            presentation: IS_IOS ? 'formSheet' : 'modal',
            ...(IS_IOS ? { sheetAllowedDetents: [0.7, 1.0], sheetGrabberVisible: true } : {}),
          }}
        />
        <Stack.Screen
          name="bag"
          options={{
            title: 'Bag & Fresh List',
            presentation: IS_IOS ? 'formSheet' : 'modal',
            ...(IS_IOS ? { sheetAllowedDetents: [0.7, 1.0], sheetGrabberVisible: true } : {}),
          }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  const ready = fontsLoaded || Boolean(fontError);

  useEffect(() => {
    if (ready) {
      void SplashScreen.hideAsync();
    }
  }, [ready]);

  if (Platform.OS !== 'web' && !ready) {
    return null;
  }

  return (
    <AppStateProvider>
      <View style={{ flex: 1, backgroundColor: '#0D241C' }}>
        <RootNavigator />
        <BrandedLaunchOverlay ready={ready} />
      </View>
    </AppStateProvider>
  );
}
