import { useEffect } from 'react';
import { Platform } from 'react-native';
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
import { AppStateProvider } from '@/src/state/AppStateContext';
import { BRAND_FONTS, IS_IOS, useVaDunuTheme } from '@/src/theme/tokens';

if (Platform.OS !== 'web') {
  void SplashScreen.preventAutoHideAsync();
}

function RootNavigator() {
  const t = useVaDunuTheme();

  return (
    <>
      <StatusBar style={t.bgPage === '#091712' ? 'light' : 'dark'} />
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
            presentation: Platform.OS === 'ios' ? 'formSheet' : 'modal',
          }}
        />
        <Stack.Screen
          name="bag"
          options={{
            title: 'Bag & Fresh List',
            presentation: Platform.OS === 'ios' ? 'formSheet' : 'modal',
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

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (Platform.OS !== 'web' && !fontsLoaded && !fontError) {
    return null;
  }

  return (
    <AppStateProvider>
      <RootNavigator />
    </AppStateProvider>
  );
}
