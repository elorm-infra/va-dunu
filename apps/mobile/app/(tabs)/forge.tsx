import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Line, Path, Rect } from 'react-native-svg';
import {
  fetchForgeBatchStats,
  FORGE_HARDWARE,
  formatHubPrice,
  STORE_PRODUCTS,
  submitForgePreorder,
  type ForgeBatchStatus,
  type ForgeHardwarePiece,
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
import { useAppState } from '@/src/state/AppStateContext';
import { BRAND_FONTS, IS_ANDROID, useVaDunuTheme } from '@/src/theme/tokens';

export default function ForgeAndKitsTabScreen() {
  const t = useVaDunuTheme();
  const { hub, addToCart } = useAppState();

  const [batches, setBatches] = useState<ForgeBatchStatus[]>([]);
  const [selectedSku, setSelectedSku] = useState<ForgeHardwarePiece['sku']>('FORGE-01');
  const [finish, setFinish] = useState(FORGE_HARDWARE[0].finishes[0].name);
  const [plan, setPlan] = useState<'deposit' | 'full'>('deposit');
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cert, setCert] = useState<ForgeReservationResult | null>(null);

  useEffect(() => {
    void fetchForgeBatchStats().then(({ batches: b }) => setBatches(b));
  }, []);

  const piece = FORGE_HARDWARE.find((p) => p.sku === selectedSku) || FORGE_HARDWARE[0];
  const liveBatch = batches.find((b) => b.sku === piece.sku);
  const reserved = liveBatch?.reserved_count ?? 318;
  const total = liveBatch?.total_allocation ?? 500;
  const pct = Math.min(100, Math.round((reserved / total) * 100));
  const priceUsd = plan === 'full' ? piece.fullPriceUsd : piece.depositUsd;

  const kitsAndPantry = STORE_PRODUCTS.filter((p) => p.category !== 'Cookware');

  const handleReserve = async () => {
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
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: t.bgPage }}
      contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: 44 }}
    >
      {/* Va Dunu Forge Flagship Founding Batch #001 Pre-Order Card */}
      <AdaptiveCard forest style={{ gap: 14 }}>
        <View style={{ gap: 4 }}>
          <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 24, color: '#F6F6F2', lineHeight: 28 }}>
            Va Dunu Forge: Batch #001
          </Text>
          <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 13.5, color: '#F39A82' }}>
            Architectural Ghanaian cookware · Serialized pre-order
          </Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {FORGE_HARDWARE.map((item) => {
            const active = item.sku === piece.sku;
            return (
              <Pressable
                key={item.sku}
                onPress={() => {
                  triggerHaptic('light');
                  setSelectedSku(item.sku);
                  setFinish(item.finishes[0].name);
                  setCert(null);
                }}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                  borderRadius: IS_ANDROID ? 14 : 10,
                  backgroundColor: active ? 'rgba(212, 62, 28, 0.22)' : t.bgForestElevated,
                  borderWidth: 1,
                  borderColor: active ? t.accent : t.borderOnForest,
                }}
              >
                <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 11.5, color: '#F39A82' }}>
                  {item.code}
                </Text>
                <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 13.5, color: '#F6F6F2' }}>
                  {item.name.split('(')[0].trim()}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Image
          source={resolveDishImage(piece.image)}
          style={{ width: '100%', height: 170, borderRadius: 10 }}
          resizeMode="cover"
        />

        {/* FORGE 01 Cross-Section Thermal SVG */}
        {piece.sku === 'FORGE-01' && (
          <View
            style={{
              padding: 12,
              borderRadius: 10,
              backgroundColor: 'rgba(7, 20, 15, 0.55)',
              borderWidth: 1,
              borderColor: t.borderOnForest,
            }}
          >
            <Svg width="100%" height={95} viewBox="0 0 360 95">
              <Path d="M 65 26 Q 180 8 295 26 L 304 32 L 56 32 Z" fill="rgba(246,246,242,0.08)" stroke="#F39A82" strokeWidth={1.5} />
              <Rect x="166" y="10" width="28" height="8" rx={2} fill="#C97A26" />
              <Path d="M 66 36 L 74 78 Q 77 84 85 84 L 275 84 Q 283 84 286 78 L 294 36" fill="rgba(246,246,242,0.05)" stroke="#F6F6F2" strokeWidth={2} />
              <Line x1="80" y1="62" x2="280" y2="62" stroke="#45B37C" strokeWidth={1.2} strokeDasharray="4 4" />
            </Svg>
            <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12, color: '#45B37C', textAlign: 'center' }}>
              12.2 in extra-wide tomato evaporation floor · 5.8 kg cast iron wall
            </Text>
          </View>
        )}

        {/* Batch Allocation Bar */}
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12.5, color: t.textOnForestMuted }}>
              Founding Batch #001
            </Text>
            <Text style={[{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 12.5, color: '#F39A82' }, sharedNativeStyles.tabular]}>
              {reserved} / {total} reserved ({pct}%)
            </Text>
          </View>
          <View style={{ height: 6, borderRadius: 4, backgroundColor: 'rgba(246,246,242,0.14)', overflow: 'hidden' }}>
            <View style={{ width: `${pct}%`, height: '100%', backgroundColor: t.accent }} />
          </View>
        </View>

        {/* Finish Swatches */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {piece.finishes.map((fin) => {
            const active = fin.name === finish;
            return (
              <Pressable
                key={fin.name}
                onPress={() => {
                  triggerHaptic('light');
                  setFinish(fin.name);
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 10,
                  paddingVertical: 7,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: active ? '#F39A82' : t.borderOnForest,
                  backgroundColor: active ? 'rgba(212,62,28,0.2)' : 'transparent',
                }}
              >
                <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: fin.hex, borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)' }} />
                <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12.5, color: '#F6F6F2' }}>
                  {fin.name}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <AdaptiveSegmentedControl
          inverted
          value={plan}
          onChange={setPlan}
          options={[
            { value: 'deposit', label: `Deposit (${formatHubPrice(piece.depositUsd, hub)})` },
            { value: 'full', label: `Full (${formatHubPrice(piece.fullPriceUsd, hub)})` },
          ]}
        />

        {cert ? (
          <View
            style={{
              padding: 14,
              borderRadius: 10,
              backgroundColor: 'rgba(7, 20, 15, 0.7)',
              borderWidth: 1,
              borderColor: '#45B37C',
              gap: 6,
            }}
          >
            <Text style={{ fontFamily: BRAND_FONTS.bodyBold, fontSize: 13, color: '#45B37C' }}>
              {cert.persistedToBackend ? 'Reservation recorded' : 'Offline preview · reservation unconfirmed'}
            </Text>
            <Text style={[{ fontFamily: BRAND_FONTS.displayBold, fontSize: 20, color: '#F6F6F2' }, sharedNativeStyles.tabular]}>
              {cert.sku} · {cert.persistedToBackend ? 'Serial' : 'Example serial'} #{cert.serialNumber} / {cert.totalAllocation}
            </Text>
            <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12.5, color: t.textOnForestMuted }}>
              {cert.finish} · {cert.shipWindow} · {cert.id}
            </Text>
            <AdaptiveButton
              fullWidth
              label={cert.persistedToBackend ? 'Add reservation to bag' : 'Add cookware to bag'}
              onPress={() =>
                addToCart({
                  productId: `${piece.sku}-${plan}`,
                  name: cert.persistedToBackend ? `${piece.name} (#${cert.serialNumber})` : piece.name,
                  category: 'Cookware',
                  variantLabel: `${cert.finish} · Batch #001`,
                  unitPriceUsd: priceUsd,
                  quantity: 1,
                  image: piece.image,
                })
              }
            />
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <TextInput
              placeholder="Email for serial certificate (you@domain.com)"
              placeholderTextColor={t.textOnForestMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              value={email}
              onChangeText={setEmail}
              style={{
                height: 44,
                paddingHorizontal: 12,
                borderRadius: 9,
                borderWidth: 1,
                borderColor: t.borderOnForest,
                backgroundColor: 'rgba(13,36,28,0.75)',
                color: '#F6F6F2',
                fontFamily: BRAND_FONTS.bodyRegular,
                fontSize: 14,
              }}
            />
            <AdaptiveButton
              fullWidth
              disabled={submitting || !email.includes('@')}
              label={submitting ? 'Reserving serial...' : `Reserve Batch #001 (${formatHubPrice(priceUsd, hub)})`}
              onPress={() => void handleReserve()}
              icon={<Ionicons name="shield-checkmark-outline" size={16} color="#FFFFFF" />}
            />
          </View>
        )}
      </AdaptiveCard>

      {/* Meal Kits in a Box & Pantry Bases */}
      <Text style={{ fontFamily: BRAND_FONTS.displayBold, fontSize: 20, color: t.textPrimary }}>
        Meal kits &amp; pantry foundations
      </Text>

      <View style={{ gap: 12 }}>
        {kitsAndPantry.map((prod) => (
          <AdaptiveCard key={prod.id} style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <Image
                source={resolveDishImage(prod.image)}
                style={{ width: 76, height: 76, borderRadius: 10 }}
                resizeMode="cover"
              />
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 }}>
                  <Text style={{ fontFamily: BRAND_FONTS.displaySemiBold, fontSize: 15.5, color: t.textPrimary, flex: 1 }}>
                    {prod.name}
                  </Text>
                  <Text style={[{ fontFamily: BRAND_FONTS.displayBold, fontSize: 15.5, color: t.accent }, sharedNativeStyles.tabular]}>
                    {formatHubPrice(prod.priceUsd, hub)}
                  </Text>
                </View>
                <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 12, color: t.fresh }}>
                  {prod.category} · {prod.timeSavedLabel || prod.servingsOrSize}
                </Text>
                <Text numberOfLines={2} style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 13, color: t.textMuted }}>
                  {prod.tagline}
                </Text>
              </View>
            </View>
            <AdaptiveButton
              variant="secondary"
              fullWidth
              label={`Add to bag (${formatHubPrice(prod.priceUsd, hub)})`}
              onPress={() =>
                addToCart({
                  productId: prod.id,
                  name: prod.name,
                  category: prod.category,
                  variantLabel: prod.servingsOrSize,
                  unitPriceUsd: prod.priceUsd,
                  quantity: 1,
                  image: prod.image,
                })
              }
              icon={<Ionicons name="bag-add-outline" size={16} color={t.textPrimary} />}
            />
          </AdaptiveCard>
        ))}
      </View>
    </ScrollView>
  );
}
