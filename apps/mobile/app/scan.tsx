import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import {
  PRODUCT_BY_ID,
  RECIPE_BY_ID,
  verifyQrBatchCode,
  type QrBatchRecord,
} from '@va-dunu/core';
import {
  AdaptiveButton,
  AdaptiveCard,
  sharedNativeStyles,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import { BRAND_FONTS, IS_IOS, useVaDunuTheme } from '@/src/theme/tokens';

const LOCAL_LID_BATCHES: QrBatchRecord[] = [
  {
    code: 'VD-JLF-2604',
    product_id: 'KIT-JOLLOF',
    recipe_id: 'VD-009',
    default_guests: 6,
    origin_trace: 'Volta shallots, plum tomato reduction & aged Golden Sella basmati',
    packed_at_hub: 'Ambient retort sealed · Ready for 45-min express cook',
    fresh_date: 'Best through Aug 2027',
    heat_profile: 'House Medium Scotch Bonnet',
  },
  {
    code: 'VD-WKY-2611',
    product_id: 'KIT-WAAKYE',
    recipe_id: 'VD-010',
    default_guests: 6,
    origin_trace: 'Northern Ghana sun-dried sorghum leaves, black-eyed peas & roasted cassava gari',
    packed_at_hub: 'Ambient sealed · Ready for 50-min express cook',
    fresh_date: 'Best through Nov 2027',
    heat_profile: 'House Medium + Mahogany Shito jar',
  },
  {
    code: 'VD-CHX-2619',
    product_id: 'KIT-CHICHINGA',
    recipe_id: 'VD-031',
    default_guests: 8,
    origin_trace: 'Tamale roasted groundnut suya crust, smoked hwentia & ruby hibiscus concentrate',
    packed_at_hub: 'Fire kit sealed · Ready for 30-min live grill',
    fresh_date: 'Best through Jun 2027',
    heat_profile: 'Smoky Peanut-Ginger Medium',
  },
  {
    code: 'VD-BNK-2608',
    product_id: 'KIT-BANKU',
    recipe_id: 'VD-015',
    default_guests: 4,
    origin_trace: '2:1 calibrated fermented corn-cassava flour & coastal kpakpo herb paste',
    packed_at_hub: 'Ambient sealed · Saves 3 days fermentation',
    fresh_date: 'Best through Sep 2027',
    heat_profile: 'Coastal Aromatic Mild-Medium',
  },
  {
    code: 'VD-RDR-2614',
    product_id: 'KIT-REDRED',
    recipe_id: 'VD-012',
    default_guests: 6,
    origin_trace: 'Single-origin Volta Zomi red palm oil, quick-cook cowpeas & toasted gari',
    packed_at_hub: '100% plant-based · Ready for 35-min express cook',
    fresh_date: 'Best through Oct 2027',
    heat_profile: 'Warm Savory Mild',
  },
  {
    code: 'VD-SUP-2622',
    product_id: 'KIT-SOUPS',
    recipe_id: 'VD-022',
    default_guests: 6,
    origin_trace: 'Single-origin Ghanaian palm nut cream, stone-milled roasted groundnut paste & whole prekese pods',
    packed_at_hub: 'Double-pot ambient box · Eliminates palm fruit pounding',
    fresh_date: 'Best through Dec 2027',
    heat_profile: 'Rich Aromatic Mild + Scotch Bonnet Sachet',
  },
];

function extractCodeFromQrPayload(raw: string): string {
  const cleaned = raw.trim().toUpperCase();
  const match = cleaned.match(/VD-[A-Z]{3}-\d{4}/);
  return match ? match[0] : cleaned;
}

export default function ScanBoxKitScreen() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [torchOn, setTorchOn] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [verifiedBatch, setVerifiedBatch] = useState<QrBatchRecord | null>(null);
  const [scanLocked, setScanLocked] = useState(false);

  const resolveBatchCode = useCallback(async (rawInput: string) => {
    const code = extractCodeFromQrPayload(rawInput);
    if (!code) return;
    setLoading(true);
    setErrorMsg(null);
    setScanLocked(true);

    try {
      const serverBatch = await verifyQrBatchCode(code);
      if (serverBatch) {
        triggerHaptic('success');
        setVerifiedBatch(serverBatch);
        return;
      }

      const localMatch = LOCAL_LID_BATCHES.find((b) => b.code === code);
      if (localMatch) {
        triggerHaptic('success');
        setVerifiedBatch({ ...localMatch, verifiedByServer: false });
      } else {
        triggerHaptic('medium');
        setErrorMsg(
          `Code "${code}" was not found in Va Dunu Batch Registry. Try a sample lid code below.`
        );
        setScanLocked(false);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const handleBarcodeScanned = useCallback(
    (result: BarcodeScanningResult) => {
      if (scanLocked || loading || !result?.data) return;
      void resolveBatchCode(result.data);
    },
    [loading, resolveBatchCode, scanLocked]
  );

  useEffect(() => {
    return () => {
      setTorchOn(false);
    };
  }, []);

  const matchedRecipe = verifiedBatch ? RECIPE_BY_ID[verifiedBatch.recipe_id] : undefined;
  const matchedProduct = verifiedBatch ? PRODUCT_BY_ID[verifiedBatch.product_id] : undefined;

  const isWeb = Platform.OS === 'web';
  const cameraGranted = Boolean(permission?.granted);

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Scan Box Kit',
          headerRight: () => (
            <Pressable
              onPress={() => router.back()}
              hitSlop={10}
              style={{ paddingHorizontal: 8, paddingVertical: 4 }}
            >
              <Text
                style={{
                  fontFamily: BRAND_FONTS.bodySemiBold,
                  fontSize: 15,
                  color: t.textOnForest,
                }}
              >
                {IS_IOS ? 'Done' : 'Close'}
              </Text>
            </Pressable>
          ),
        }}
      />

      <ScrollView
        style={{ flex: 1, backgroundColor: t.bgForest }}
        contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 44 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Native Viewfinder Frame */}
        <View
          style={{
            height: 290,
            borderRadius: t.cardRadius + 4,
            overflow: 'hidden',
            backgroundColor: '#06100D',
            borderWidth: 1,
            borderColor: t.borderOnForest,
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          {!isWeb && cameraGranted ? (
            <>
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                enableTorch={torchOn}
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={scanLocked ? undefined : handleBarcodeScanned}
              />
              {/* Scanning reticle corners */}
              <View
                pointerEvents="none"
                style={{
                  width: 188,
                  height: 188,
                  borderRadius: 20,
                  borderWidth: 2,
                  borderColor: verifiedBatch ? '#45B37C' : '#F6F6F2',
                  backgroundColor: 'rgba(6, 16, 13, 0.14)',
                }}
              />
              {/* Hardware flashlight button */}
              <Pressable
                onPress={() => {
                  triggerHaptic('light');
                  setTorchOn((v) => !v);
                }}
                style={{
                  position: 'absolute',
                  bottom: 14,
                  right: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: torchOn ? t.accent : 'rgba(6, 16, 13, 0.78)',
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: t.borderOnForest,
                }}
              >
                <Ionicons
                  name={torchOn ? 'flashlight' : 'flashlight-outline'}
                  size={16}
                  color="#FFFFFF"
                />
                <Text
                  style={{
                    fontFamily: BRAND_FONTS.bodySemiBold,
                    fontSize: 12.5,
                    color: '#FFFFFF',
                  }}
                >
                  {torchOn ? 'Torch On' : 'Torch'}
                </Text>
              </Pressable>
            </>
          ) : (
            <View style={{ padding: 24, alignItems: 'center', gap: 12 }}>
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 28,
                  backgroundColor: t.bgForestElevated,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="qr-code-outline" size={28} color={t.textOnForest} />
              </View>
              <Text
                style={{
                  fontFamily: BRAND_FONTS.displaySemiBold,
                  fontSize: 18,
                  color: t.textOnForest,
                  textAlign: 'center',
                }}
              >
                {isWeb
                  ? 'Camera QR runs natively on iPhone & Android'
                  : 'Enable Camera to Scan Box Lid'}
              </Text>
              <Text
                style={{
                  fontFamily: BRAND_FONTS.bodyRegular,
                  fontSize: 13.5,
                  color: t.textOnForestMuted,
                  textAlign: 'center',
                  lineHeight: 19,
                }}
              >
                {isWeb
                  ? 'Point your iPhone or Android camera at any Va Dunu Box Kit lid to verify origin provenance and launch Express Cook OS automatically. Test any batch code below right now.'
                  : 'Point directly at the QR code stamped inside your Va Dunu Box Kit lid to verify batch provenance and load timed express steps.'}
              </Text>
              {!isWeb && (
                <AdaptiveButton
                  label="Allow Camera Access"
                  variant="primary"
                  icon={<Ionicons name="camera" size={16} color="#FFFFFF" />}
                  onPress={() => void requestPermission()}
                />
              )}
            </View>
          )}
        </View>

        {loading && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4 }}>
            <ActivityIndicator color={t.accent} />
            <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 14, color: t.textOnForest }}>
              Verifying batch lid against Va Dunu registry...
            </Text>
          </View>
        )}

        {errorMsg && (
          <View
            style={{
              backgroundColor: 'rgba(212, 62, 28, 0.2)',
              borderColor: t.accent,
              borderWidth: 1,
              borderRadius: t.cardRadius,
              padding: 14,
            }}
          >
            <Text style={{ fontFamily: BRAND_FONTS.bodyMedium, fontSize: 13.5, color: '#FFD8CE' }}>
              {errorMsg}
            </Text>
          </View>
        )}

        {/* Verified Provenance Result */}
        {verifiedBatch && matchedRecipe && (
          <AdaptiveCard
            style={{
              backgroundColor: t.bgSurface,
              borderColor: t.fresh,
              borderWidth: 1.5,
              gap: 12,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="checkmark-circle" size={18} color={t.fresh} />
                <Text
                  style={{
                    fontFamily: BRAND_FONTS.bodyBold,
                    fontSize: 12,
                    letterSpacing: 0.6,
                    color: t.fresh,
                  }}
                >
                  {verifiedBatch.verifiedByServer ? 'VERIFIED BY VA DUNU CLOUD' : 'VERIFIED BATCH LID'}
                </Text>
              </View>
              <Text
                style={[
                  sharedNativeStyles.tabular,
                  { fontFamily: BRAND_FONTS.bodyBold, fontSize: 12.5, color: t.textMuted },
                ]}
              >
                {verifiedBatch.code}
              </Text>
            </View>

            <View style={{ gap: 4 }}>
              <Text
                style={{
                  fontFamily: BRAND_FONTS.displayBold,
                  fontSize: 22,
                  color: t.textPrimary,
                }}
              >
                {matchedProduct?.name || matchedRecipe.title}
              </Text>
              <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 14, color: t.textMuted }}>
                {verifiedBatch.origin_trace}
              </Text>
            </View>

            <View
              style={{
                backgroundColor: t.bgPage,
                borderRadius: 10,
                padding: 12,
                gap: 6,
              }}
            >
              <Text style={{ fontFamily: BRAND_FONTS.bodySemiBold, fontSize: 12.5, color: t.textPrimary }}>
                {verifiedBatch.packed_at_hub}
              </Text>
              <Text style={{ fontFamily: BRAND_FONTS.bodyRegular, fontSize: 12.5, color: t.textMuted }}>
                Heat: {verifiedBatch.heat_profile} · {verifiedBatch.fresh_date}
              </Text>
            </View>

            <View style={{ gap: 10 }}>
              <AdaptiveButton
                label={`Launch Express Cook OS (${verifiedBatch.default_guests} guests)`}
                variant="primary"
                fullWidth
                icon={<Ionicons name="flame" size={17} color="#FFFFFF" />}
                onPress={() => {
                  router.replace({
                    pathname: '/cook/[id]',
                    params: {
                      id: matchedRecipe.id,
                      guests: String(verifiedBatch.default_guests),
                      mode: 'kit',
                    },
                  });
                }}
              />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <AdaptiveButton
                  label="View Recipe"
                  variant="secondary"
                  style={{ flex: 1 }}
                  fullWidth
                  onPress={() => {
                    router.replace({
                      pathname: '/recipe/[id]',
                      params: {
                        id: matchedRecipe.id,
                        guests: String(verifiedBatch.default_guests),
                        mode: 'kit',
                      },
                    });
                  }}
                />
                {matchedProduct && matchedProduct.category === 'Meal Kits' && (
                  <AdaptiveButton
                    label="Unbox Kit"
                    variant="secondary"
                    style={{ flex: 1 }}
                    fullWidth
                    onPress={() => {
                      router.replace({
                        pathname: '/kit/[id]',
                        params: { id: matchedProduct.id },
                      });
                    }}
                  />
                )}
              </View>
              <AdaptiveButton
                label="Scan Another Lid"
                variant="ghost"
                fullWidth
                onPress={() => {
                  setVerifiedBatch(null);
                  setScanLocked(false);
                }}
              />
            </View>
          </AdaptiveCard>
        )}

        {/* Manual Code Entry */}
        <View
          style={{
            backgroundColor: t.bgForestElevated,
            borderRadius: t.cardRadius,
            padding: 16,
            borderWidth: 1,
            borderColor: t.borderOnForest,
            gap: 12,
          }}
        >
          <Text
            style={{
              fontFamily: BRAND_FONTS.displaySemiBold,
              fontSize: 16,
              color: t.textOnForest,
            }}
          >
            Enter Lid Batch Code Manually
          </Text>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <TextInput
              value={manualCode}
              onChangeText={setManualCode}
              placeholder="e.g. VD-JLF-2604"
              placeholderTextColor={t.textOnForestMuted}
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="go"
              onSubmitEditing={() => void resolveBatchCode(manualCode)}
              style={{
                flex: 1,
                minHeight: t.minTapHeight,
                borderRadius: t.buttonRadius,
                paddingHorizontal: 14,
                backgroundColor: 'rgba(6, 16, 13, 0.55)',
                borderWidth: 1,
                borderColor: t.borderOnForest,
                color: t.textOnForest,
                fontFamily: BRAND_FONTS.bodySemiBold,
                fontSize: 15,
              }}
            />
            <AdaptiveButton
              label="Verify"
              variant="primary"
              disabled={!manualCode.trim() || loading}
              onPress={() => void resolveBatchCode(manualCode)}
            />
          </View>
        </View>

        {/* Quick Tap Sample Lid Codes */}
        <View style={{ gap: 10 }}>
          <Text
            style={{
              fontFamily: BRAND_FONTS.bodyBold,
              fontSize: 12,
              letterSpacing: 0.7,
              color: t.textOnForestMuted,
              textTransform: 'uppercase',
            }}
          >
            Test Verified Box Kit Lids
          </Text>
          <View style={{ gap: 8 }}>
            {LOCAL_LID_BATCHES.map((batch) => {
              const prod = PRODUCT_BY_ID[batch.product_id];
              const active = verifiedBatch?.code === batch.code;
              return (
                <Pressable
                  key={batch.code}
                  onPress={() => void resolveBatchCode(batch.code)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingHorizontal: 14,
                    paddingVertical: 12,
                    borderRadius: t.cardRadius,
                    backgroundColor: active ? t.accentSoft : t.bgForestElevated,
                    borderWidth: 1,
                    borderColor: active ? t.accent : t.borderOnForest,
                  }}
                >
                  <View style={{ flex: 1, paddingRight: 12 }}>
                    <Text
                      style={{
                        fontFamily: BRAND_FONTS.bodySemiBold,
                        fontSize: 14.5,
                        color: t.textOnForest,
                      }}
                    >
                      {prod?.name || batch.product_id}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={{
                        fontFamily: BRAND_FONTS.bodyRegular,
                        fontSize: 12.5,
                        color: t.textOnForestMuted,
                      }}
                    >
                      {batch.packed_at_hub}
                    </Text>
                  </View>
                  <View
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 999,
                      backgroundColor: 'rgba(6, 16, 13, 0.5)',
                    }}
                  >
                    <Text
                      style={[
                        sharedNativeStyles.tabular,
                        {
                          fontFamily: BRAND_FONTS.bodyBold,
                          fontSize: 12,
                          color: t.textOnForest,
                        },
                      ]}
                    >
                      {batch.code}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </>
  );
}
