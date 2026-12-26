import React, { useCallback, useMemo, useState } from 'react';
import { StyleSheet, useColorScheme, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DOMAIN_COPY, GLOBAL_HUBS } from '@va-dunu/core';
import {
  AdaptivePressable,
  AdaptiveSheet,
  VaDunuDivider,
  VaText,
} from '@/src/components/NativePrimitives';
import { triggerHaptic } from '@/src/components/nativePrimitiveHelpers';
import { useAppState } from '@/src/state/appState';
import {
  APPEARANCE_OPTIONS,
  PreferencesSheetContext,
  type PreferencesSheetContextValue,
} from '@/src/state/preferencesSheet';
import { designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

function PreferencesSheet({ onClose }: { onClose: () => void }) {
  const t = useVaDunuTheme();
  const systemScheme = useColorScheme();
  const { hubId, setHubId, themePreference, setThemePreference } = useAppState();

  const systemLabel = systemScheme === 'dark' ? 'Following dark mode' : 'Following light mode';

  return (
    <AdaptiveSheet
      visible
      onClose={onClose}
      title="Preferences"
      closeAccessibilityLabel="Close preferences"
    >
      <View style={styles.sheetSections}>
        <View style={styles.section}>
          <VaText role="label" tone="muted" accessibilityRole="header">
            {DOMAIN_COPY.marketAndCurrency}
          </VaText>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={DOMAIN_COPY.marketAndCurrency}
            style={styles.marketList}
          >
            {GLOBAL_HUBS.map((option) => {
              const selected = hubId === option.id;
              const unitLabel = option.defaultUnit === 'metric' ? 'Metric' : 'U.S.';
              return (
                <AdaptivePressable
                  key={option.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`${option.name} (${unitLabel} · ${option.currencyCode})`}
                  onPress={() => {
                    triggerHaptic('light');
                    setHubId(option.id);
                    onClose();
                  }}
                  style={({ pressed }) => [
                    styles.marketRow,
                    {
                      minHeight: t.minTapHeight,
                      backgroundColor: selected
                        ? t.accentSoft
                        : pressed
                          ? t.surfaceTinted
                          : t.bgSurface,
                      borderColor: selected ? t.accent : t.borderHairline,
                    },
                  ]}
                >
                  <View style={styles.marketRowText}>
                    <VaText role="bodyStrong" tone="primary">
                      {option.name}
                    </VaText>
                    <VaText role="small" tone="muted">
                      {`${unitLabel} · ${option.currencyCode}`}
                    </VaText>
                  </View>
                  {selected && (
                    <Ionicons
                      name="checkmark"
                      size={f.icon.size.lg}
                      color={t.accent}
                    />
                  )}
                </AdaptivePressable>
              );
            })}
          </View>
        </View>

        <VaDunuDivider />

        <View style={styles.section}>
          <VaText role="label" tone="muted" accessibilityRole="header">
            Appearance
          </VaText>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Appearance"
            style={[
              styles.appearanceTrack,
              {
                backgroundColor: t.surfaceTinted,
                borderColor: t.borderHairline,
              },
            ]}
          >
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
                    onClose();
                  }}
                  style={({ pressed }) => [
                    styles.appearanceSegment,
                    {
                      minHeight: t.minTapHeight,
                      backgroundColor: selected
                        ? t.accent
                        : pressed
                          ? t.bgInteractive
                          : 'transparent',
                    },
                  ]}
                >
                  <VaText
                    role="label"
                    tone={selected ? 'accentInk' : 'primary'}
                    align="center"
                  >
                    {option.label}
                  </VaText>
                </AdaptivePressable>
              );
            })}
          </View>
          {themePreference === 'system' && (
            <VaText role="caption" tone="muted">
              {systemLabel}
            </VaText>
          )}
        </View>
      </View>
    </AdaptiveSheet>
  );
}

export function PreferencesSheetProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);

  const openPreferences = useCallback(() => {
    setOpen(true);
  }, []);

  const closePreferences = useCallback(() => {
    setOpen(false);
  }, []);

  const contextValue = useMemo<PreferencesSheetContextValue>(
    () => ({ openPreferences }),
    [openPreferences]
  );

  return (
    <PreferencesSheetContext.Provider value={contextValue}>
      {children}
      {open && <PreferencesSheet onClose={closePreferences} />}
    </PreferencesSheetContext.Provider>
  );
}

const styles = StyleSheet.create({
  sheetSections: {
    gap: f.space.lg,
  },
  section: {
    gap: f.space.sm,
  },
  marketList: {
    gap: f.space.sm,
  },
  marketRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: f.space.md,
    paddingHorizontal: f.space.md,
    paddingVertical: f.space.sm,
    borderRadius: f.radius.md,
    borderWidth: 1,
  },
  marketRowText: {
    flex: 1,
    gap: f.space.xs,
  },
  appearanceTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: f.space.xs,
    padding: f.space.xs,
    borderRadius: f.radius.md,
    borderWidth: 1,
  },
  appearanceSegment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: f.space.sm,
    paddingVertical: f.space.sm,
    borderRadius: f.radius.sm,
  },
});
