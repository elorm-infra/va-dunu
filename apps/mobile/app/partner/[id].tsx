import { showCommercePreviewNotice } from '@/src/components/commercePreview';
import React, { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  CERTIFIED_PARTNERS,
  formatHubPrice,
  loadLocalChefReviews,
  submitChefReview,
  type SubmittedChefReview,
} from '@va-dunu/core';
import { resolveDishImage } from '@/src/assets/dishImages';
import {
  AdaptiveButton,
  AdaptiveCard,
  sharedNativeStyles,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import { useAppState } from '@/src/state/AppStateContext';
import { BRAND_FONTS, useVaDunuTheme } from '@/src/theme/tokens';

export default function PartnerProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const t = useVaDunuTheme();
  const { hub, addToCart } = useAppState();

  const chef = useMemo(
    () => CERTIFIED_PARTNERS.find((p) => p.id === id) || CERTIFIED_PARTNERS[0],
    [id]
  );

  const [extraReviews, setExtraReviews] = useState<SubmittedChefReview[]>(() =>
    loadLocalChefReviews(chef.id)
  );
  const [composerOpen, setComposerOpen] = useState(false);
  const [hostName, setHostName] = useState('');
  const [quote, setQuote] = useState('');
  const [rating, setRating] = useState(5);
  const [submitting, setSubmitting] = useState(false);
  const [bookedFeedback, setBookedFeedback] = useState(false);

  const allReviews = useMemo(
    () => [...extraReviews, ...chef.reviews],
    [extraReviews, chef.reviews]
  );

  const handlePublishReview = async () => {
    if (!quote.trim() || submitting) return;
    setSubmitting(true);
    try {
      const created = await submitChefReview(chef.id, {
        hostName: hostName.trim() || 'Verified Host',
        city: chef.city,
        occasion: 'Ghanaian Gathering',
        guests: 24,
        rating,
        quote: quote.trim(),
        repeatHost: true,
      });
      triggerHaptic('success');
      setExtraReviews((prev) => [created, ...prev]);
      setHostName('');
      setQuote('');
      setComposerOpen(false);
    } catch {
      showCommercePreviewNotice();
    } finally {
      setSubmitting(false);
    }
  };

  const handleBookChef = () => {
    triggerHaptic('success');
    const depositUsd = Math.round(chef.baseFeePerGuestUsd * 24 * 0.25);
    addToCart({
      productId: `CHEF-BOOK-${chef.id}`,
      name: `${chef.kitchenName} — 24-Guest Table Deposit`,
      category: 'Event Fulfillment',
      variantLabel: `Chef ${chef.name} (${chef.city}) · 25% Date Deposit`,
      unitPriceUsd: depositUsd,
      quantity: 1,
      image: chef.image,
    });
    setBookedFeedback(true);
    setTimeout(() => {
      router.push('/bag');
    }, 350);
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bgPage }}>
      <Stack.Screen options={{ title: chef.name }} />

      <ScrollView
        contentContainerStyle={{ paddingBottom: 110 + insets.bottom }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ position: 'relative', height: 230 }}>
          <Image
            source={resolveDishImage(chef.image)}
            style={{ width: '100%', height: '100%' }}
            resizeMode="cover"
          />
          <View
            style={{
              position: 'absolute',
              bottom: 12,
              left: 16,
              right: 16,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <View
              style={{
                backgroundColor: 'rgba(13, 36, 28, 0.9)',
                paddingHorizontal: 11,
                paddingVertical: 5,
                borderRadius: 999,
              }}
            >
              <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 12, color: '#F6F6F2' }}>
                {chef.tier} · {chef.nextAvailableLabel}
              </Text>
            </View>
          </View>
        </View>

        <View style={{ padding: 16, gap: 16 }}>
          <View style={{ gap: 6 }}>
            <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 25, color: t.textPrimary }}>
              {chef.kitchenName}
            </Text>
            <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 14, color: t.textMuted }}>
              Chef {chef.name} · {chef.neighborhood}, {chef.city}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 }}>
              <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 13.5, color: t.accent }, sharedNativeStyles.tabular]}>
                ★ {chef.rating.toFixed(1)} ({chef.reviewCount + extraReviews.length} reviews)
              </Text>
              <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 13.5, color: t.fresh }}>
                {chef.repeatRatePct}% of hosts rebook
              </Text>
              <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13.5, color: t.textMuted }}>
                {chef.responseTimeLabel}
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {chef.badges.map((badge) => (
              <View
                key={badge}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 999,
                  backgroundColor: 'rgba(35, 122, 83, 0.13)',
                }}
              >
                <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 12, color: t.fresh }}>
                  ✓ {badge}
                </Text>
              </View>
            ))}
          </View>

          <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 15, color: t.textPrimary, lineHeight: 22 }}>
            {chef.bio}
          </Text>

          {/* 4-Axis Rating Breakdown */}
          <AdaptiveCard style={{ gap: 10 }}>
            <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 17, color: t.textPrimary }}>
              Verified host ratings
            </Text>
            {(
              [
                ['Taste & Authenticity', chef.ratingBreakdown.taste],
                ['On-Time Arrival & Heat', chef.ratingBreakdown.punctuality],
                ['Table Presentation', chef.ratingBreakdown.presentation],
                ['Host Hospitality', chef.ratingBreakdown.hospitality],
              ] as const
            ).map(([label, score]) => (
              <View key={label} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 13, color: t.textPrimary }}>
                    {label}
                  </Text>
                  <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 13, color: t.textPrimary }, sharedNativeStyles.tabular]}>
                    {score.toFixed(1)}
                  </Text>
                </View>
                <View style={{ height: 6, borderRadius: 3, backgroundColor: t.bgElevated, overflow: 'hidden' }}>
                  <View
                    style={{
                      height: '100%',
                      width: `${Math.min(100, (score / 5) * 100)}%`,
                      backgroundColor: t.bgForest,
                      borderRadius: 3,
                    }}
                  />
                </View>
              </View>
            ))}
          </AdaptiveCard>

          {/* Featured Signature Dishes */}
          <AdaptiveCard style={{ gap: 10 }}>
            <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 17, color: t.textPrimary }}>
              Signature gathering dishes
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {chef.featuredDishes.map((dish) => (
                <View
                  key={dish}
                  style={{
                    paddingHorizontal: 11,
                    paddingVertical: 6,
                    borderRadius: 8,
                    backgroundColor: t.bgElevated,
                  }}
                >
                  <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13, color: t.textPrimary }}>
                    {dish}
                  </Text>
                </View>
              ))}
            </View>
          </AdaptiveCard>

          {/* Verified Reviews + Inline Review Composer */}
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 18, color: t.textPrimary }}>
                Host reviews ({allReviews.length})
              </Text>
              <Pressable
                onPress={() => {
                  triggerHaptic('light');
                  setComposerOpen((v) => !v);
                }}
              >
                <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13.5, color: t.accent }}>
                  {composerOpen ? 'Cancel' : '+ Write review'}
                </Text>
              </Pressable>
            </View>

            {composerOpen && (
              <AdaptiveCard style={{ gap: 10 }}>
                <TextInput
                  placeholder="Your name (e.g. Akua M.)"
                  placeholderTextColor={t.textMuted}
                  value={hostName}
                  onChangeText={setHostName}
                  style={{
                    borderWidth: 1,
                    borderColor: t.borderSubtle,
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    color: t.textPrimary,
                    fontFamily: BRAND_FONTS.bodyRegular,
                  }}
                />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Pressable
                      key={n}
                      onPress={() => setRating(n)}
                      style={{
                        padding: 8,
                        borderRadius: 8,
                        backgroundColor: n <= rating ? t.accentSoft : t.bgElevated,
                      }}
                    >
                      <Ionicons
                        name={n <= rating ? 'star' : 'star-outline'}
                        size={18}
                        color={n <= rating ? t.accent : t.textMuted}
                      />
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  placeholder="Share how the table, heat, and hospitality went..."
                  placeholderTextColor={t.textMuted}
                  multiline
                  numberOfLines={3}
                  value={quote}
                  onChangeText={setQuote}
                  style={{
                    borderWidth: 1,
                    borderColor: t.borderSubtle,
                    borderRadius: 10,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    minHeight: 76,
                    color: t.textPrimary,
                    fontFamily: BRAND_FONTS.bodyRegular,
                    textAlignVertical: 'top',
                  }}
                />
                <AdaptiveButton
                  fullWidth
                  label={submitting ? 'Publishing...' : 'Publish Verified Review'}
                  onPress={() => void handlePublishReview()}
                />
              </AdaptiveCard>
            )}

            {allReviews.map((rev) => (
              <AdaptiveCard key={rev.id} style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 14, color: t.textPrimary }}>
                    {rev.hostName}
                  </Text>
                  <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 13, color: t.accent }, sharedNativeStyles.tabular]}>
                    ★ {rev.rating}.0
                  </Text>
                </View>
                <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13.5, color: t.textPrimary, lineHeight: 20 }}>
                  “{rev.quote}”
                </Text>
                <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12, color: t.textMuted }}>
                  {rev.occasion} · {rev.guests} guests · {rev.dateLabel}
                  {rev.repeatHost ? ' · Repeat Host' : ''}
                </Text>
              </AdaptiveCard>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* Sticky Safe-Area Bottom Booking Bar */}
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: t.bgSurface,
          borderTopWidth: t.separatorWidth,
          borderTopColor: t.borderSubtle,
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: Math.max(14, insets.bottom + 6),
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <View>
          <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12, color: t.textMuted }}>
            Starting from
          </Text>
          <Text style={[{ fontFamily: BRAND_FONTS.displayBold, fontSize: 18, color: t.textPrimary }, sharedNativeStyles.tabular]}>
            {formatHubPrice(chef.baseFeePerGuestUsd, hub)} / guest
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <AdaptiveButton
            fullWidth
            label={bookedFeedback ? 'Added to Bag' : `Book ${chef.name}`}
            onPress={handleBookChef}
            icon={<Ionicons name="calendar-outline" size={17} color="#FFFFFF" />}
          />
        </View>
      </View>
    </View>
  );
}
