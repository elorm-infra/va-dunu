import { showCommercePreviewNotice } from '@/src/components/commercePreview';
import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Line, Path, Rect } from 'react-native-svg';
import {
  fetchForgeBatchStats,
  FORGE_FREE_SHIPPING_THRESHOLD_USD,
  FORGE_HARDWARE,
  forgePieceBySku,
  forgeSavingsUsd,
  formatHubPrice,
  submitForgePreorder,
  type ForgeBatchStatus,
  type ForgeReservationResult,
} from '@va-dunu/core';
import { resolveDishImage } from '@/src/assets/dishImages';
import {
  AdaptiveButton,
  AdaptiveCard,
  AdaptiveSegmentedControl,
  sharedNativeStyles,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import {
  Disclosure,
  ForgeProductCard,
  PriceTag,
  ProductBadge,
  StarRating,
  TrustStrip,
} from '@/src/components/ForgeCommerce';
import { useAppState } from '@/src/state/AppStateContext';
import { BRAND_FONTS, IS_ANDROID, IS_IOS, useVaDunuTheme } from '@/src/theme/tokens';

const MAX_CONTENT_WIDTH = 760;

export default function ForgeProductDetailScreen() {
  const { sku } = useLocalSearchParams<{ sku: string }>();
  const router = useRouter();
  const t = useVaDunuTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { hub, addToCart } = useAppState();

  const piece = forgePieceBySku(String(sku || 'FORGE-01')) || FORGE_HARDWARE[0];
  const galleryWidth = Math.min(width, MAX_CONTENT_WIDTH);

  const [batches, setBatches] = useState<ForgeBatchStatus[]>([]);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [finish, setFinish] = useState(piece.finishes[0].name);
  const [plan, setPlan] = useState<'deposit' | 'full'>('deposit');
  const [qty, setQty] = useState(1);
  const [openSection, setOpenSection] = useState<string | null>('box');
  const [showSerialForm, setShowSerialForm] = useState(false);
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cert, setCert] = useState<ForgeReservationResult | null>(null);
  const [addedFeedback, setAddedFeedback] = useState(false);
  const galleryRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    setFinish(piece.finishes[0].name);
    setGalleryIndex(0);
    setQty(1);
    setCert(null);
    setAddedFeedback(false);
    galleryRef.current?.scrollTo({ x: 0, animated: false });
  }, [piece.sku]);

  useEffect(() => {
    void fetchForgeBatchStats().then(({ batches: b }) => setBatches(b));
  }, []);

  const liveBatch = batches.find((b) => b.sku === piece.sku);
  const reserved = liveBatch?.reserved_count ?? 211;
  const total = liveBatch?.total_allocation ?? 350;
  const remaining = Math.max(0, total - reserved);
  const pct = Math.min(100, Math.round((reserved / total) * 100));

  const unitUsd = plan === 'full' ? piece.fullPriceUsd : piece.depositUsd;
  const lineTotalUsd = unitUsd * qty;
  const qualifiesFreeShip = piece.fullPriceUsd * qty >= FORGE_FREE_SHIPPING_THRESHOLD_USD;
  const savings = forgeSavingsUsd(piece);
  const activeFinishObj = piece.finishes.find((f) => f.name === finish) || piece.finishes[0];
  const pairedPieces = piece.pairsWith
    .map((id) => forgePieceBySku(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  const handleGalleryScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const idx = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, galleryWidth));
    if (idx !== galleryIndex && idx >= 0 && idx < piece.gallery.length) {
      setGalleryIndex(idx);
    }
  };

  const handleAddToBag = () => {
    addToCart({
      productId: `${piece.sku}-${plan}`,
      name: `${piece.code} · ${piece.name}`,
      category: 'Cookware',
      variantLabel: `${finish} · ${plan === 'deposit' ? 'Batch #001 Deposit' : 'Full Pre-Order'}`,
      unitPriceUsd: unitUsd,
      quantity: qty,
      image: piece.image,
    });
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 2200);
  };

  const handleReserveSerial = async () => {
    if (!email.includes('@')) return;
    setSubmitting(true);
    try {
      const { reservation, batches: nextBatches } = await submitForgePreorder({
        sku: piece.sku,
        finish,
        paymentPlan: plan,
        hubId: hub.id,
        currencyCode: hub.currencyCode,
        customerName: 'Mobile Founder',
        customerEmail: email.trim(),
        city: hub.cities[0] || hub.name,
      });
      triggerHaptic('success');
      setBatches(nextBatches);
      setCert(reservation);
    } catch {
      showCommercePreviewNotice();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bgPage }}>
      <Stack.Screen
        options={{
          title: piece.code,
          headerRight: () => (
            <Pressable
              accessibilityLabel="Open bag"
              onPress={() => {
                triggerHaptic('light');
                router.push('/bag');
              }}
              style={{ padding: 6 }}
            >
              <Ionicons name={IS_IOS ? 'bag-outline' : 'bag'} size={21} color={t.textPrimary} />
            </Pressable>
          ),
        }}
      />

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ alignItems: 'center', paddingBottom: 132 + insets.bottom }}
      >
        {/* Swipeable photo gallery */}
        <View style={{ width: galleryWidth, position: 'relative', backgroundColor: t.bgForest }}>
          <ScrollView
            ref={galleryRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={handleGalleryScroll}
            scrollEventThrottle={16}
          >
            {piece.gallery.map((imgPath, i) => (
              <Image
                key={`${piece.sku}-img-${i}`}
                source={resolveDishImage(imgPath)}
                style={{ width: galleryWidth, height: Math.min(340, galleryWidth * 0.82) }}
                resizeMode="cover"
              />
            ))}
          </ScrollView>

          {piece.badge ? (
            <View style={{ position: 'absolute', top: 14, left: 16 }}>
              <ProductBadge label={piece.badge} tone={piece.category === 'Bundle' ? 'forest' : 'accent'} />
            </View>
          ) : null}

          {piece.gallery.length > 1 ? (
            <View
              style={{
                position: 'absolute',
                bottom: 12,
                alignSelf: 'center',
                flexDirection: 'row',
                gap: 6,
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 12,
                backgroundColor: 'rgba(13, 36, 28, 0.72)',
              }}
            >
              {piece.gallery.map((_, i) => (
                <Pressable
                  key={i}
                  onPress={() => {
                    triggerHaptic('light');
                    setGalleryIndex(i);
                    galleryRef.current?.scrollTo({ x: i * galleryWidth, animated: true });
                  }}
                  style={{
                    width: i === galleryIndex ? 18 : 6,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: i === galleryIndex ? '#F6F6F2' : 'rgba(246,246,242,0.4)',
                  }}
                />
              ))}
            </View>
          ) : null}
        </View>

        <View style={{ width: '100%', maxWidth: MAX_CONTENT_WIDTH, padding: 16, gap: 18 }}>
          {/* Title, rating & pricing */}
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 12, letterSpacing: 0.7, color: t.accent }}>
                {piece.code} · {piece.category.toUpperCase()}
              </Text>
              <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 12, color: t.fresh }}>
                {piece.shipWindow}
              </Text>
            </View>

            <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 26, lineHeight: 30, color: t.textPrimary }}>
              {piece.name}
            </Text>

            <StarRating rating={piece.rating} count={piece.reviewCount} size={13} />

            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 2 }}>
              <PriceTag
                amountUsd={piece.fullPriceUsd}
                compareAtUsd={piece.compareAtUsd}
                hub={hub}
                size={24}
              />
              {savings > 0 ? (
                <ProductBadge label={`Save ${formatHubPrice(savings, hub)}`} tone="forest" />
              ) : null}
            </View>

            <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 14.5, lineHeight: 21, color: t.textMuted }}>
              {piece.subtitle}
            </Text>
          </View>

          {/* Live Batch #001 scarcity card */}
          <AdaptiveCard forest style={{ gap: 8, paddingVertical: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13, color: '#F6F6F2' }}>
                Founding Batch #001
              </Text>
              <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 12.5, color: '#F39A82' }, sharedNativeStyles.tabular]}>
                Only {remaining} of {total} left ({pct}% claimed)
              </Text>
            </View>
            <View style={{ height: 6, borderRadius: 4, backgroundColor: 'rgba(246,246,242,0.16)', overflow: 'hidden' }}>
              <View style={{ width: `${pct}%`, height: '100%', backgroundColor: t.accent }} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="sparkles-outline" size={14} color="#45B37C" />
              <Text style={{ flex: 1, fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12, color: t.textOnForestMuted }}>
                {piece.founderBonus}
              </Text>
            </View>
          </AdaptiveCard>

          {/* Finish Swatches */}
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 14, color: t.textPrimary }}>
                Finish: <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, color: t.textMuted }}>{activeFinishObj.name}</Text>
              </Text>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {piece.finishes.map((fin) => {
                const active = fin.name === finish;
                return (
                  <Pressable
                    key={fin.name}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      triggerHaptic('light');
                      setFinish(fin.name);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      borderRadius: IS_ANDROID ? 12 : 10,
                      borderWidth: active ? 2 : 1,
                      borderColor: active ? t.accent : t.borderStrong,
                      backgroundColor: active ? t.accentSoft : t.bgSurface,
                    }}
                  >
                    <View
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: 9,
                        backgroundColor: fin.hex,
                        borderWidth: 1,
                        borderColor: 'rgba(17,22,20,0.22)',
                      }}
                    />
                    <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13, color: t.textPrimary }}>
                      {fin.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12.5, color: t.textMuted }}>
              {activeFinishObj.note}
            </Text>
          </View>

          {/* Payment Plan & Quantity */}
          <AdaptiveCard style={{ gap: 14 }}>
            <View style={{ gap: 8 }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 14, color: t.textPrimary }}>
                Reservation option
              </Text>
              <AdaptiveSegmentedControl
                value={plan}
                onChange={setPlan}
                options={[
                  { value: 'deposit', label: `Deposit (${formatHubPrice(piece.depositUsd, hub)})` },
                  { value: 'full', label: `Pay Full (${formatHubPrice(piece.fullPriceUsd, hub)})` },
                ]}
              />
              <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12, color: t.textMuted }}>
                {plan === 'deposit'
                  ? `Pay ${formatHubPrice(piece.depositUsd, hub)} now to lock your Batch #001 serial. Remaining ${formatHubPrice(piece.fullPriceUsd - piece.depositUsd, hub)} due before dispatch.`
                  : 'Priority dispatch queue + Founder bonus included at zero extra charge.'}
              </Text>
            </View>

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingTop: 10,
                borderTopWidth: t.separatorWidth,
                borderTopColor: t.borderSubtle,
              }}
            >
              <View>
                <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 14, color: t.textPrimary }}>Quantity</Text>
                <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12, color: qualifiesFreeShip ? t.fresh : t.textMuted }}>
                  {qualifiesFreeShip
                    ? 'Qualifies for free tracked delivery'
                    : `Add ${formatHubPrice(FORGE_FREE_SHIPPING_THRESHOLD_USD - piece.fullPriceUsd * qty, hub)} for free shipping`}
                </Text>
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  borderRadius: IS_ANDROID ? 20 : 10,
                  borderWidth: 1,
                  borderColor: t.borderStrong,
                  backgroundColor: t.bgPage,
                }}
              >
                <Pressable
                  accessibilityLabel="Decrease quantity"
                  onPress={() => {
                    triggerHaptic('light');
                    setQty((n) => Math.max(1, n - 1));
                  }}
                  style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Ionicons name="remove" size={18} color={t.textPrimary} />
                </Pressable>
                <Text
                  style={[
                    { minWidth: 28, textAlign: 'center', fontFamily: BRAND_FONTS.bodyBold, fontSize: 15, color: t.textPrimary },
                    sharedNativeStyles.tabular,
                  ]}
                >
                  {qty}
                </Text>
                <Pressable
                  accessibilityLabel="Increase quantity"
                  onPress={() => {
                    triggerHaptic('light');
                    setQty((n) => Math.min(6, n + 1));
                  }}
                  style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Ionicons name="add" size={18} color={t.textPrimary} />
                </Pressable>
              </View>
            </View>

            {/* Optional direct serial reservation certificate */}
            <Pressable
              onPress={() => {
                triggerHaptic('light');
                setShowSerialForm((v) => !v);
              }}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="ribbon-outline" size={16} color={t.accent} />
                <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13.5, color: t.accent }}>
                  Lock a numbered serial certificate right now
                </Text>
              </View>
              <Ionicons name={showSerialForm ? 'chevron-up' : 'chevron-down'} size={16} color={t.accent} />
            </Pressable>

            {showSerialForm ? (
              cert ? (
                <View
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    backgroundColor: t.bgForest,
                    gap: 4,
                  }}
                >
                  <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 12.5, color: '#45B37C' }}>
                    {cert.persistedToBackend ? 'Reservation recorded' : 'Offline preview · reservation unconfirmed'}
                  </Text>
                  <Text style={[{ fontFamily: BRAND_FONTS.displayBold, fontSize: 18, color: '#F6F6F2' }, sharedNativeStyles.tabular]}>
                    {cert.sku} · {cert.persistedToBackend ? 'Serial' : 'Example serial'} #{cert.serialNumber} / {cert.totalAllocation}
                  </Text>
                  <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12, color: t.textOnForestMuted }}>
                    {cert.finish} · {cert.shipWindow} · {cert.id}
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 8 }}>
                  <TextInput
                    placeholder="Email for serial certificate (you@domain.com)"
                    placeholderTextColor={t.textMuted}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    value={email}
                    onChangeText={setEmail}
                    style={{
                      height: 44,
                      paddingHorizontal: 12,
                      borderRadius: 9,
                      borderWidth: 1,
                      borderColor: t.borderStrong,
                      backgroundColor: t.bgPage,
                      color: t.textPrimary,
                      fontFamily: BRAND_FONTS.bodyRegular,
                      fontSize: 14,
                    }}
                  />
                  <AdaptiveButton
                    variant="forest"
                    fullWidth
                    disabled={submitting || !email.includes('@')}
                    label={submitting ? 'Issuing serial...' : `Issue Serial Certificate (${formatHubPrice(unitUsd, hub)})`}
                    onPress={() => void handleReserveSerial()}
                    icon={<Ionicons name="shield-checkmark-outline" size={16} color="#F6F6F2" />}
                  />
                </View>
              )
            ) : null}
          </AdaptiveCard>

          {/* FORGE 01 thermal architecture diagram */}
          {piece.sku === 'FORGE-01' ? (
            <AdaptiveCard forest style={{ gap: 8 }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 12.5, color: '#F39A82', letterSpacing: 0.4 }}>
                THERMAL GEOMETRY · FORGE 01
              </Text>
              <Svg width="100%" height={95} viewBox="0 0 360 95">
                <Path d="M 65 26 Q 180 8 295 26 L 304 32 L 56 32 Z" fill="rgba(246,246,242,0.08)" stroke="#F39A82" strokeWidth={1.5} />
                <Rect x="166" y="10" width="28" height="8" rx={2} fill="#C97A26" />
                <Path d="M 66 36 L 74 78 Q 77 84 85 84 L 275 84 Q 283 84 286 78 L 294 36" fill="rgba(246,246,242,0.05)" stroke="#F6F6F2" strokeWidth={2} />
                <Line x1="80" y1="62" x2="280" y2="62" stroke="#45B37C" strokeWidth={1.2} strokeDasharray="4 4" />
              </Svg>
              <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12, color: '#45B37C', textAlign: 'center' }}>
                12.2 in extra-wide tomato evaporation floor · 5.8 kg cast-iron thermal wall
              </Text>
            </AdaptiveCard>
          ) : null}

          {/* Accordions */}
          <View style={{ borderTopWidth: t.separatorWidth, borderTopColor: t.borderStrong }}>
            <Disclosure
              title="What's in the box"
              icon="cube-outline"
              open={openSection === 'box'}
              onToggle={() => setOpenSection(openSection === 'box' ? null : 'box')}
            >
              {piece.inTheBox.map((item) => (
                <View key={item} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name="checkmark-circle" size={16} color={t.fresh} />
                  <Text style={{ flex: 1, fontFamily: BRAND_FONTS.bodyRegular, fontSize: 14, color: t.textPrimary }}>
                    {item}
                  </Text>
                </View>
              ))}
            </Disclosure>

            <Disclosure
              title="Materials & dimensions"
              icon="construct-outline"
              open={openSection === 'specs'}
              onToggle={() => setOpenSection(openSection === 'specs' ? null : 'specs')}
            >
              {piece.engineeringHighlights.map((h) => (
                <View key={h.label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                  <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 13.5, color: t.textMuted }}>{h.label}</Text>
                  <Text style={{ flex: 1, textAlign: 'right', fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13.5, color: t.textPrimary }}>
                    {h.value}
                  </Text>
                </View>
              ))}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 4 }}>
                <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 13.5, color: t.textMuted }}>Dimensions</Text>
                <Text style={{ flex: 1, textAlign: 'right', fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13.5, color: t.textPrimary }}>
                  {piece.dimensions}
                </Text>
              </View>
            </Disclosure>

            <Disclosure
              title="Why it matters for Ghanaian technique"
              icon="flame-outline"
              open={openSection === 'why'}
              onToggle={() => setOpenSection(openSection === 'why' ? null : 'why')}
            >
              <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 14, lineHeight: 21, color: t.textPrimary }}>
                {piece.whyItMatters}
              </Text>
            </Disclosure>

            <Disclosure
              title="Care & heirloom warranty"
              icon="shield-checkmark-outline"
              open={openSection === 'care'}
              onToggle={() => setOpenSection(openSection === 'care' ? null : 'care')}
            >
              <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 14, lineHeight: 20, color: t.textPrimary }}>
                {piece.care}
              </Text>
              <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13.5, color: t.fresh }}>
                {piece.warranty}
              </Text>
            </Disclosure>
          </View>

          <TrustStrip hub={hub} />

          {/* Verified Reviews */}
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 20, color: t.textPrimary }}>
                Reviews
              </Text>
              <StarRating rating={piece.rating} count={piece.reviewCount} size={13} />
            </View>
            {piece.reviews.map((rev, i) => (
              <AdaptiveCard key={`${rev.name}-${i}`} style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <StarRating rating={rev.rating} size={12} />
                  {rev.verified ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Ionicons name="checkmark-circle" size={13} color={t.fresh} />
                      <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 11.5, color: t.fresh }}>
                        Verified founder
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text style={{ fontFamily: BRAND_FONTS.displaySemiBold, fontSize: 15, color: t.textPrimary }}>
                  {rev.title}
                </Text>
                <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13.5, lineHeight: 20, color: t.textMuted }}>
                  “{rev.quote}”
                </Text>
                <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 12, color: t.textPrimary }}>
                  {rev.name} · {rev.city}
                </Text>
              </AdaptiveCard>
            ))}
          </View>

          {/* Pairs well with */}
          {pairedPieces.length > 0 ? (
            <View style={{ gap: 12 }}>
              <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 20, color: t.textPrimary }}>
                Pairs well with
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                {pairedPieces.map((other) => (
                  <ForgeProductCard
                    key={other.sku}
                    piece={other}
                    hub={hub}
                    width={176}
                    onPress={() => router.push({ pathname: '/forge/[sku]', params: { sku: other.sku } })}
                    onQuickAdd={() =>
                      addToCart({
                        productId: `${other.sku}-deposit`,
                        name: `${other.code} · ${other.name}`,
                        category: 'Cookware',
                        variantLabel: `${other.finishes[0].name} · Deposit`,
                        unitPriceUsd: other.depositUsd,
                        quantity: 1,
                        image: other.image,
                      })
                    }
                  />
                ))}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Sticky native bottom action bar */}
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: t.bgSurface,
          borderTopWidth: t.separatorWidth,
          borderTopColor: t.borderStrong,
          paddingTop: 12,
          paddingHorizontal: 16,
          paddingBottom: Math.max(14, insets.bottom + 8),
          alignItems: 'center',
        }}
      >
        <View style={{ width: '100%', maxWidth: MAX_CONTENT_WIDTH, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ minWidth: 92 }}>
            <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 11.5, color: t.textMuted }}>
              {plan === 'deposit' ? 'Deposit due today' : 'Full pre-order'}
            </Text>
            <Text style={[{ fontFamily: BRAND_FONTS.displayBold, fontSize: 20, color: t.textPrimary }, sharedNativeStyles.tabular]}>
              {formatHubPrice(lineTotalUsd, hub)}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <AdaptiveButton
              fullWidth
              label={
                addedFeedback
                  ? 'Added to bag'
                  : plan === 'deposit'
                    ? `Reserve · ${formatHubPrice(lineTotalUsd, hub)}`
                    : `Add to bag · ${formatHubPrice(lineTotalUsd, hub)}`
              }
              icon={<Ionicons name={addedFeedback ? 'checkmark-circle' : 'bag-add-outline'} size={17} color="#FFFFFF" />}
              onPress={handleAddToBag}
            />
          </View>
        </View>
      </View>
    </View>
  );
}
