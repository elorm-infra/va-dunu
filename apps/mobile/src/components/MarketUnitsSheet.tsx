import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GLOBAL_HUBS, formatHubMetaLabel } from '@va-dunu/core';
import { useAppState } from '@/src/state/AppStateContext';
import { VaText, triggerHaptic } from '@/src/components/NativePrimitives';
import { BRAND_FONTS, designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

interface MarketUnitsSheetProps {
  visible: boolean;
  onClose: () => void;
}

export function MarketUnitsSheet({ visible, onClose }: MarketUnitsSheetProps) {
  const t = useVaDunuTheme();
  const { hubId, setHubId } = useAppState();

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close Market & units backdrop"
          onPress={onClose}
          style={[StyleSheet.absoluteFill, { backgroundColor: t.scrimDark }]}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            {
              backgroundColor: t.bgPaper,
              borderColor: t.borderSubtle,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: t.borderStrong }]} />

          <View style={styles.header}>
            <VaText
              role="title"
              tone="primary"
              accessibilityRole="header"
              style={{ fontFamily: BRAND_FONTS.displayBold }}
            >
              Market &amp; units
            </VaText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close Market & units"
              onPress={() => {
                triggerHaptic('light');
                onClose();
              }}
              style={({ pressed }) => ({
                minWidth: t.minTapHeight,
                minHeight: t.minTapHeight,
                borderRadius: 999,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: pressed ? t.bgInteractive : t.surfaceTinted,
                borderWidth: 1,
                borderColor: t.borderHairline,
              })}
            >
              <Ionicons name="close" size={20} color={t.textPrimary} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.listScroll}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {GLOBAL_HUBS.map((hub) => {
              const selected = hub.id === hubId;
              return (
                <Pressable
                  key={hub.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`${hub.name}, ${formatHubMetaLabel(hub)}`}
                  onPress={() => {
                    triggerHaptic('light');
                    setHubId(hub.id);
                    onClose();
                  }}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    minHeight: 58,
                    paddingHorizontal: f.space.lg,
                    paddingVertical: f.space.md,
                    borderRadius: t.cardRadius,
                    backgroundColor: pressed ? t.surfaceTinted : t.bgSurface,
                    borderWidth: selected ? 2 : 1,
                    borderColor: selected
                      ? t.mode === 'dark'
                        ? t.accent
                        : t.bgForest
                      : t.borderSubtle,
                    gap: f.space.md,
                  })}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <VaText
                      role="body"
                      tone="primary"
                      style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
                    >
                      {hub.name}
                    </VaText>
                    <VaText role="caption" tone="muted">
                      {formatHubMetaLabel(hub)}
                    </VaText>
                  </View>

                  {selected && (
                    <View
                      style={[
                        styles.checkCircle,
                        {
                          backgroundColor: t.mode === 'dark' ? t.accent : t.bgForest,
                        },
                      ]}
                    >
                      <Ionicons
                        name="checkmark"
                        size={14}
                        color={t.mode === 'dark' ? t.accentInk : t.textOnForest}
                      />
                    </View>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: f.space.lg,
    paddingTop: f.space.md,
    paddingBottom: f.space.xxl,
    maxHeight: '82%',
    gap: f.space.md,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 999,
    alignSelf: 'center',
    opacity: 0.4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: f.space.sm,
  },
  listScroll: {
    width: '100%',
  },
  listContent: {
    gap: f.space.sm,
    paddingBottom: f.space.sm,
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
