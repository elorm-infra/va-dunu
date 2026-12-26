import React from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { EQUIPMENT_FTC_DISCLOSURE, KITCHEN_EQUIPMENT } from '@va-dunu/core';
import { AdaptiveButton, AdaptiveCard, VaText } from '@/src/components/NativePrimitives';
import { BRAND_FONTS, designFoundations as f, useVaDunuTheme } from '@/src/theme/tokens';

const MAX_CONTENT_WIDTH = 760;

export default function EquipmentGuideScreen() {
  const t = useVaDunuTheme();
  const affiliateEquipment = KITCHEN_EQUIPMENT.filter((eq) => eq.monetization === 'affiliate');

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={[styles.scroll, { backgroundColor: t.bgPage }]}
      contentContainerStyle={styles.scrollContent}
    >
      <Stack.Screen options={{ title: 'Equipment Guide' }} />
      <View style={styles.container}>
        <View style={styles.intro}>
          <VaText role="heading" tone="primary" accessibilityRole="header">
            Appliances &amp; tools that earn their place
          </VaText>
          <VaText role="small" tone="muted">
            Independent kitchen recommendations for Ghanaian cooking, kept separate from Va Dunu meal kit and pantry previews.
          </VaText>
        </View>

        <AdaptiveCard style={[styles.disclosureCard, { borderLeftColor: t.accent }]}>
          <VaText role="caption" tone="primary" style={styles.boldLabel}>
            FTC Disclosure · Partner Links
          </VaText>
          <VaText role="caption" tone="muted" style={styles.regularBody}>
            {EQUIPMENT_FTC_DISCLOSURE}
          </VaText>
        </AdaptiveCard>

        {affiliateEquipment.map((eq) => {
          const primaryOffer = eq.affiliateOffers?.[0];
          if (!primaryOffer) return null;
          return (
            <AdaptiveCard key={eq.id} style={styles.equipmentCard}>
              <View style={styles.cardHeaderRow}>
                <VaText role="caption" tone="accent" style={styles.slotLabel}>
                  {eq.slot}
                </VaText>
                <View
                  style={[
                    styles.paidBadge,
                    {
                      backgroundColor: t.bgElevated,
                      borderWidth: t.separatorWidth,
                      borderColor: t.borderStrong,
                    },
                  ]}
                >
                  <VaText role="caption" tone="primary" style={styles.boldLabel}>
                    Paid link
                  </VaText>
                </View>
              </View>
              <VaText role="bodyStrong" tone="primary" style={styles.productTitle}>
                {eq.recommendedProduct}
              </VaText>
              <VaText role="caption" tone="muted" style={styles.regularBody}>
                {eq.whyItEarnsItsPlace}
              </VaText>
              <View style={styles.cardFooterRow}>
                <VaText role="caption" tone="primary" tabular style={styles.boldLabel}>
                  {eq.priceRangeLabel}
                </VaText>
                <AdaptiveButton
                  variant="secondary"
                  label={`${primaryOffer.retailer} · Paid link`}
                  accessibilityLabel={`${primaryOffer.retailer} · Paid link for ${eq.recommendedProduct}`}
                  icon={<Ionicons name="open-outline" size={f.icon.size.sm} color={t.textPrimary} />}
                  onPress={() => {
                    void Linking.openURL(primaryOffer.url);
                  }}
                />
              </View>
            </AdaptiveCard>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: f.space.section,
    alignItems: 'center',
  },
  container: {
    width: '100%',
    maxWidth: MAX_CONTENT_WIDTH,
    padding: f.space.lg,
    gap: f.space.md,
  },
  intro: {
    gap: f.space.xs,
  },
  disclosureCard: {
    gap: f.space.xs,
    borderLeftWidth: 3,
  },
  equipmentCard: {
    gap: f.space.sm,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: f.space.sm,
  },
  slotLabel: {
    fontFamily: BRAND_FONTS.bodyBold,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    flexShrink: 1,
  },
  paidBadge: {
    paddingHorizontal: f.space.sm,
    paddingVertical: f.space.xs,
    borderRadius: f.radius.sm,
  },
  productTitle: {
    fontFamily: BRAND_FONTS.displaySemiBold,
  },
  boldLabel: {
    fontFamily: BRAND_FONTS.bodyBold,
  },
  regularBody: {
    fontFamily: BRAND_FONTS.bodyRegular,
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: f.space.sm,
    marginTop: f.space.xs,
  },
});
