import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AdaptivePressable, VaText } from '@/src/components/NativePrimitives';
import { useAppState } from '@/src/state/appState';
import {
  BRAND_FONTS,
  designFoundations as f,
  useVaDunuTheme,
} from '@/src/theme/tokens';

export function MobileStorageWarningBanner() {
  const { storageWarning, dismissStorageWarning } = useAppState();
  const t = useVaDunuTheme();
  const insets = useSafeAreaInsets();

  if (!storageWarning) return null;

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={{
        backgroundColor: t.bgPage,
        paddingTop: insets.top + f.space.sm,
        paddingBottom: f.space.xs,
        paddingHorizontal: f.space.md,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: f.space.sm,
          paddingVertical: f.space.sm,
          paddingHorizontal: f.space.md,
          borderRadius: f.radius.md,
          borderWidth: 1,
          borderColor: t.borderSubtle,
          borderLeftWidth: 4,
          borderLeftColor: t.accent,
          backgroundColor: t.bgPaper,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: f.space.sm,
            flex: 1,
            minWidth: 180,
          }}
        >
          <Ionicons
            name="warning-outline"
            size={f.icon.size.md}
            color={t.accent}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
          <VaText
            role="caption"
            tone="primary"
            style={{ flex: 1, fontFamily: BRAND_FONTS.bodyMedium }}
          >
            {storageWarning}
          </VaText>
        </View>
        <AdaptivePressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss storage warning"
          onPress={dismissStorageWarning}
          style={({ pressed }) => ({
            minHeight: t.minTapHeight,
            paddingHorizontal: f.space.md,
            borderRadius: f.radius.sm,
            borderWidth: 1,
            borderColor: t.borderSubtle,
            backgroundColor: pressed ? t.bgElevated : t.bgSurface,
            alignItems: 'center',
            justifyContent: 'center',
          })}
        >
          <VaText
            role="caption"
            tone="primary"
            style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
          >
            Dismiss
          </VaText>
        </AdaptivePressable>
      </View>
    </View>
  );
}
