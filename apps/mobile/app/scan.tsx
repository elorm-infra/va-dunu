import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  createLidScan,
  lidCode,
  lidScanMessage,
  type LidScanState,
} from '@va-dunu/core';
import {
  AdaptiveButton,
  AdaptiveCard,
  AdaptivePressable,
  sharedNativeStyles,
  triggerHaptic,
} from '@/src/components/NativePrimitives';
import { BRAND_FONTS, IS_IOS, useVaDunuTheme } from '@/src/theme/tokens';

export default function ScanBoxKitScreen() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [torchOn, setTorchOn] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [scan, setScan] = useState<LidScanState>({ status: 'idle' });
  const scanner = useMemo(() => createLidScan(verifyQrBatchCode, setScan), []);
  const [scanLocked, setScanLocked] = useState(false);
  const cameraArmed = useRef(true);
  const verifiedBatch = scan.status === 'verified' ? scan.batch : undefined;
  const loading = scan.status === 'checking';

  const pauseCameraScanning = useCallback(() => {
    cameraArmed.current = false;
    setScanLocked(true);
  }, []);

  const resolveBatchCode = useCallback((rawInput: string) => {
    pauseCameraScanning();
    void scanner.submit(rawInput);
  }, [pauseCameraScanning, scanner]);

  const handleBarcodeScanned = useCallback((result: BarcodeScanningResult) => {
    if (!cameraArmed.current || !result?.data) return;
    pauseCameraScanning();
    setManualCode(lidCode(result.data, true) || '');
    void scanner.submit(result.data, true);
  }, [pauseCameraScanning, scanner]);

  useEffect(() => () => scanner.cancel(), [scanner]);
  useEffect(() => {
    if (scan.status === 'verified') triggerHaptic('success');
  }, [scan]);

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
              accessibilityRole="button"
              accessibilityLabel={IS_IOS ? 'Done' : 'Close'}
              onPress={() => {
                scanner.cancel();
                if (router.canGoBack()) router.back();
                else router.replace('/');
              }}
              style={{ minHeight: t.minTapHeight, justifyContent: 'center', paddingHorizontal: 12 }}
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
            backgroundColor: t.bgForest,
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
                  borderColor: verifiedBatch ? t.freshOnForest : t.textOnForest,
                  backgroundColor: 'rgba(6, 16, 13, 0.14)',
                }}
              />
              {/* Hardware flashlight button */}
              <AdaptivePressable
                accessibilityRole="button"
                accessibilityLabel="Flashlight"
                selected={torchOn}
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
                  backgroundColor: torchOn ? t.accent : t.scrimDark,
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
                  color={torchOn ? t.accentInk : t.textOnForest}
                />
                <Text
                  style={{
                    fontFamily: BRAND_FONTS.bodySemiBold,
                    fontSize: 12.5,
                    color: torchOn ? t.accentInk : t.textOnForest,
                  }}
                >
                  {torchOn ? 'Torch On' : 'Torch'}
                </Text>
              </AdaptivePressable>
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
                  ? 'Enter your printed lid code below to check the Va Dunu batch registry.'
                  : 'Point at the QR code printed inside your Va Dunu Box Kit lid, or enter the code below.'}
              </Text>
              {!isWeb && (
                <AdaptiveButton
                  label="Allow Camera Access"
                  variant="primary"
                  iconName="camera"
                  onPress={() => void requestPermission()}
                />
              )}
            </View>
          )}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4 }}>
          {loading && <ActivityIndicator color={t.accent} />}
          <Text accessibilityLiveRegion="polite" style={{ flex: 1, fontFamily: BRAND_FONTS.bodyMedium, fontSize: 14, color: t.textOnForest }}>
            {lidScanMessage(scan)}
          </Text>
        </View>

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
                  BATCH VERIFIED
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
                label={`Start Guided Cook (${verifiedBatch.default_guests} guests)`}
                variant="primary"
                fullWidth
                iconName="flame"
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
              accessibilityLabel="Lid batch code"
              accessibilityHint={scan.status === 'invalid' ? lidScanMessage(scan) : undefined}
              {...(Platform.OS === 'web' ? ({ accessibilityInvalid: scan.status === 'invalid' } as Record<string, unknown>) : {})}
              value={manualCode}
              onChangeText={(value) => {
                pauseCameraScanning();
                scanner.reset();
                setManualCode(value);
              }}
              placeholder="VD-ABC-1234"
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

        {(scanLocked || manualCode) && (
          <AdaptiveButton
            label={isWeb ? 'Clear Lid Code' : 'Scan Another Lid'}
            variant="ghost"
            fullWidth
            onPress={() => {
              scanner.reset();
              setManualCode('');
              cameraArmed.current = true;
              setScanLocked(false);
            }}
          />
        )}
      </ScrollView>
    </>
  );
}
