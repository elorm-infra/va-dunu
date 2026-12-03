import React, { useRef, useState } from 'react';
import {
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Line, Path, Rect } from 'react-native-svg';
import { forgePieceBySku } from '@va-dunu/core';
import { resolveDishImage } from '@/src/assets/dishImages';
import {
  AdaptiveCard,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import {
  Disclosure,
  ForgeProductCard,
  PriceTag,
} from '@/src/components/ForgeCommerce';
import { useAppState } from '@/src/state/AppStateContext';
import { BRAND_FONTS, IS_ANDROID, IS_IOS, useVaDunuTheme } from '@/src/theme/tokens';

import { MissingDestination } from '@/src/components/MissingDestination';

const MAX_CONTENT_WIDTH = 760;

export default function ForgeProductDetailScreen() {
  const { sku } = useLocalSearchParams();
  const piece = typeof sku === 'string' ? forgePieceBySku(sku) : undefined;
  if (!piece) return <MissingDestination message="This Forge link is no longer available. Return to Cook to browse Va Dunu." />;
  return <ForgeProductDetail key={piece.sku} piece={piece} />;
}

function ForgeProductDetail({ piece }: { piece: NonNullable<ReturnType<typeof forgePieceBySku>> }) {
  const router = useRouter();
  const t = useVaDunuTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { hub } = useAppState();

  const galleryWidth = Math.min(width, MAX_CONTENT_WIDTH);

  const [galleryIndex, setGalleryIndex] = useState(0);
  const [finish, setFinish] = useState(piece.finishes[0].name);
  const [openSection, setOpenSection] = useState<string | null>('box');
  const galleryRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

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
        contentContainerStyle={{ alignItems: 'center', paddingBottom: 24 + insets.bottom }}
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
                    backgroundColor: i === galleryIndex ? t.textOnForest : t.borderOnForest,
                  }}
                />
              ))}
            </View>
          ) : null}
        </View>

        <View style={{ width: '100%', maxWidth: MAX_CONTENT_WIDTH, padding: 16, gap: 18 }}>
          {/* Title & pricing */}
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 12, letterSpacing: 0.7, color: t.accent }}>
                {piece.code} · {piece.category.toUpperCase()}
              </Text>
              <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 12, color: t.fresh }}>
                Planned: {piece.shipWindow}
              </Text>
            </View>

            <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 26, lineHeight: 30, color: t.textPrimary }}>
              {piece.name}
            </Text>

            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 2 }}>
              <PriceTag
                amountUsd={piece.fullPriceUsd}
                hub={hub}
                size={24}
              />
            </View>

            <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 14.5, lineHeight: 21, color: t.textMuted }}>
              {piece.subtitle}
            </Text>
          </View>

          {/* Collection preview; availability is not substantiated */}
          <AdaptiveCard forest style={{ gap: 8, paddingVertical: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13, color: t.textOnForest }}>
                Forge collection preview
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="sparkles-outline" size={14} color={t.freshOnForest} />
              <Text style={{ flex: 1, fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12, color: t.textOnForestMuted }}>
                Founding Batch #001 preview. Availability and product specifications are subject to confirmation. No payments or reservations are collected.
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

          {/* FORGE 01 thermal architecture diagram */}
          {piece.sku === 'FORGE-01' ? (
            <AdaptiveCard forest style={{ gap: 8 }}>
              <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 12.5, color: t.accentOnForest, letterSpacing: 0.4 }}>
                THERMAL GEOMETRY · FORGE 01
              </Text>
              <Svg width="100%" height={95} viewBox="0 0 360 95">
                <Path d="M 65 26 Q 180 8 295 26 L 304 32 L 56 32 Z" fill="rgba(246,246,242,0.08)" stroke={t.accentOnForest} strokeWidth={1.5} />
                <Rect x="166" y="10" width="28" height="8" rx={2} fill={t.gold} />
                <Path d="M 66 36 L 74 78 Q 77 84 85 84 L 275 84 Q 283 84 286 78 L 294 36" fill="rgba(246,246,242,0.05)" stroke={t.textOnForest} strokeWidth={2} />
                <Line x1="80" y1="62" x2="280" y2="62" stroke={t.freshOnForest} strokeWidth={1.2} strokeDasharray="4 4" />
              </Svg>
              <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12, color: t.freshOnForest, textAlign: 'center' }}>
                12.2 in extra-wide tomato evaporation floor · 5.8 kg cast-iron thermal wall
              </Text>
            </AdaptiveCard>
          ) : null}

          {/* Accordions */}
          <View style={{ borderTopWidth: t.separatorWidth, borderTopColor: t.borderHairline }}>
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
                Proposed warranty: {piece.warranty}
              </Text>
            </Disclosure>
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
                  />
                ))}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </ScrollView>

    </View>
  );
}
