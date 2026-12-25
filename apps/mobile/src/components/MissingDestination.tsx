import React from 'react';
import { View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { AdaptiveButton, VaDunuMarkNative, VaText } from '@/src/components/NativePrimitives';
import { BRAND_FONTS, useVaDunuTheme } from '@/src/theme/tokens';

export function MissingDestination({ message = 'Return to Va Dunu to pick a dish, cook step-by-step, or scan a meal kit.' }: { message?: string }) {
  const router = useRouter();
  const t = useVaDunuTheme();

  return (
    <>
      <Stack.Screen options={{ title: 'Not Found' }} />
      <View
        style={{
          flex: 1,
          backgroundColor: t.bgPage,
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          gap: 14,
        }}
      >
        <VaDunuMarkNative size={42} />
        <VaText
          role="title"
          tone="primary"
          align="center"
          accessibilityRole="header"
          style={{ fontFamily: BRAND_FONTS.displayBold }}
        >
          Screen not found
        </VaText>
        <VaText role="small" tone="muted" align="center">
          {message}
        </VaText>
        <AdaptiveButton
          label="Return to Cook"
          variant="primary"
          onPress={() => router.replace('/')}
        />
      </View>
    </>
  );
}
