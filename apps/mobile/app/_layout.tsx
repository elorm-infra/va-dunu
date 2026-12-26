import { useEffect, useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { PRIMARY_NAV_BY_KEY } from '@va-dunu/core';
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
import { AsankaGroovePattern, VaDunuMarkNative, VaText } from '@/src/components/NativePrimitives';
import {
  MobileErrorBoundary,
  MobileRouteErrorBoundary,
} from '@/src/components/MobileErrorBoundary';
import { MobileStorageWarningBanner } from '@/src/components/MobileStorageWarningBanner';
import { MobileTimerDock } from '@/src/components/MobileTimerDock';
import { ToastProvider } from '@/src/components/ToastOverlay';
import { AppStateProvider } from '@/src/state/AppStateContext';
import { useAppState } from '@/src/state/appState';
import { useReducedMotion } from '@/src/theme/motion';
import {
  BRAND_FONTS,
  IS_IOS,
  VaDunuThemeOverrideProvider,
  designFoundations,
  useVaDunuTheme,
} from '@/src/theme/tokens';

if (Platform.OS !== 'web') {
  void SplashScreen.preventAutoHideAsync();
}

function BrandedLaunchOverlay({ ready }: { ready: boolean }) {
  const t = useVaDunuTheme();
  const reduceMotion = useReducedMotion();
  const [dismissed, setDismissed] = useState(false);
  const opacity = useState(() => new Animated.Value(1))[0];
  const scale = useState(() => new Animated.Value(1))[0];
  const visible = !dismissed && !(ready && reduceMotion);

  useEffect(() => {
    if (!ready || reduceMotion || dismissed) return;
    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 0,
          duration: designFoundations.motion.slow,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(scale, {
          toValue: 1.05,
          duration: designFoundations.motion.slow,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]).start(() => setDismissed(true));
    }, 280);
    return () => clearTimeout(timer);
  }, [ready, opacity, scale, reduceMotion, dismissed]);

  if (!visible) return null;

  return (
    <Animated.View
      pointerEvents={ready ? 'none' : 'auto'}
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: t.bgForest,
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 999,
          opacity,
        },
      ]}
    >
      <AsankaGroovePattern opacity={0.11} align="center" />
      <Animated.View style={{ alignItems: 'center', gap: 14, transform: [{ scale }] }}>
        <View
          style={{
            width: 88,
            height: 88,
            borderRadius: 24,
            backgroundColor: t.bgForestElevated,
            borderWidth: 1,
            borderColor: t.borderOnForest,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <VaDunuMarkNative size={52} inverted />
        </View>
        <View style={{ alignItems: 'center', gap: 4 }}>
          <VaText
            role="heading"
            tone="onForest"
            style={{ letterSpacing: 3.5 }}
          >
            VA DUNU
          </VaText>
          <VaText
            role="caption"
            tone="accentOnForest"
            style={{ letterSpacing: 1.4 }}
          >
            THE GHANA TABLE
          </VaText>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

function RootNavigator() {
  const t = useVaDunuTheme();

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.documentElement.style.colorScheme = t.mode;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', t.mode === 'dark' ? t.bgPage : t.bgForest);
    }
  }, [t.mode, t.bgPage, t.bgForest]);

  return (
    <View style={{ flex: 1, backgroundColor: t.bgPage }}>
      <StatusBar style={t.mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: t.bgPage },
          headerTintColor: t.textPrimary,
          headerTitleStyle: {
            fontFamily: BRAND_FONTS.displaySemiBold,
            fontSize: designFoundations.typography.title.size,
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
            title: 'Page unavailable',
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
          name="atlas"
          options={{
            title: PRIMARY_NAV_BY_KEY.atlas.label,
            headerLargeTitle: false,
          }}
        />
        <Stack.Screen
          name="pantry"
          options={{
            title: PRIMARY_NAV_BY_KEY.pantry.label,
            headerLargeTitle: false,
          }}
        />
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
      <MobileTimerDock />
    </View>
  );
}

function ThemedAppShell({ ready }: { ready: boolean }) {
  const { themePreference } = useAppState();
  const overrideMode = themePreference === 'system' ? null : themePreference;

  return (
    <VaDunuThemeOverrideProvider mode={overrideMode}>
      <ToastProvider>
        <View style={{ flex: 1 }}>
          <MobileStorageWarningBanner />
          <RootNavigator />
          <BrandedLaunchOverlay ready={ready} />
        </View>
      </ToastProvider>
    </VaDunuThemeOverrideProvider>
  );
}

export { MobileRouteErrorBoundary as ErrorBoundary };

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
    <MobileErrorBoundary>
      <AppStateProvider>
        <ThemedAppShell ready={ready} />
      </AppStateProvider>
    </MobileErrorBoundary>
  );
}
