import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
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
  AdaptiveSectionHeader,
  AdaptiveStatus,
  VaText,
} from '@/src/components/NativePrimitives';
import { triggerHaptic } from '@/src/components/nativePrimitiveHelpers';
import { BRAND_FONTS, IS_IOS, designFoundations, useVaDunuTheme } from '@/src/theme/tokens';
import { lidVerificationEnabled } from '@/src/utils/lidVerification';

const f = designFoundations;

function ScanCloseButton({ onPress }: { onPress: () => void }) {
  const t = useVaDunuTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={IS_IOS ? 'Done' : 'Close'}
      onPress={onPress}
      style={{ minHeight: t.minTapHeight, justifyContent: 'center', paddingHorizontal: 12 }}
    >
      <VaText role="label" tone="onForest">
        {IS_IOS ? 'Done' : 'Close'}
      </VaText>
    </Pressable>
  );
}

export default function ScanBoxKitScreen() {
  if (!lidVerificationEnabled) {
    return <ClosedLidVerificationScreen />;
  }
  return <ActiveScanBoxKitScreen />;
}

function ClosedLidVerificationScreen() {
  const router = useRouter();
  const t = useVaDunuTheme();
  const handleClose = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Scan Box Kit',
          headerRight: () => <ScanCloseButton onPress={handleClose} />,
        }}
      />

      <ScrollView
        style={{ flex: 1, backgroundColor: t.bgPage }}
        contentContainerStyle={{
          alignItems: 'center',
          padding: f.space.lg,
          paddingBottom: f.space.section,
        }}
      >
        <View style={{ width: '100%', maxWidth: 640, gap: f.space.lg }}>
          <AdaptiveCard forest padding="xl" style={{ gap: f.space.md }}>
            <AdaptiveSectionHeader
              title="Lid verification isn’t open yet"
              description="You don’t need to scan a lid to cook or see what’s inside a kit."
              forest
            />
          </AdaptiveCard>

          <AdaptiveStatus
            title="Batch verification registry is closed"
            detail="Camera scanning and printed lid code lookups are disabled until Va Dunu meal kits open to the public."
          />

          <AdaptiveButton
            label="Browse kit previews"
            variant="primary"
            fullWidth
            trailingIconName="arrow-forward"
            onPress={() => router.replace('/forge')}
          />
        </View>
      </ScrollView>
    </>
  );
}

function ActiveScanBoxKitScreen() {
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
            <ScanCloseButton
              onPress={() => {
                scanner.cancel();
                if (router.canGoBack()) router.back();
                else router.replace('/');
              }}
            />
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
            minHeight: 290,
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
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Flashlight"
                accessibilityState={{ selected: torchOn }}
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
                  minHeight: t.minTapHeight,
                  backgroundColor: torchOn ? t.accent : t.scrimDark,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: f.radius.pill,
                  borderWidth: 1,
                  borderColor: t.borderOnForest,
                }}
              >
                <Ionicons
                  name={torchOn ? 'flashlight' : 'flashlight-outline'}
                  size={designFoundations.icon.size.md}
                  color={torchOn ? t.accentInk : t.textOnForest}
                />
                <VaText
                  role="caption"
                  tone={torchOn ? 'accentInk' : 'onForest'}
                  style={{ fontFamily: BRAND_FONTS.bodySemiBold }}
                >
                  {torchOn ? 'Torch On' : 'Torch'}
                </VaText>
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
                <Ionicons name="qr-code-outline" size={designFoundations.icon.size.xl} color={t.textOnForest} />
              </View>
              <VaText role="title" tone="onForest" align="center">
                {isWeb
                  ? 'Camera QR runs natively on iPhone & Android'
                  : 'Enable Camera to Scan Box Lid'}
              </VaText>
              <VaText role="small" tone="onForestMuted" align="center">
                {isWeb
                  ? 'Enter your printed lid code below to check the Va Dunu batch registry.'
                  : 'Point at the QR code printed inside your Va Dunu Box Kit lid, or enter the code below.'}
              </VaText>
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
          <VaText
            role="small"
            tone="onForest"
            accessibilityLiveRegion="polite"
            style={{ flex: 1, fontFamily: BRAND_FONTS.bodyMedium }}
          >
            {lidScanMessage(scan)}
          </VaText>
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
                <Ionicons name="checkmark-circle" size={designFoundations.icon.size.lg} color={t.fresh} />
                <VaText
                  role="caption"
                  tone="fresh"
                  style={{
                    fontFamily: BRAND_FONTS.bodyBold,
                    letterSpacing: 0.6,
                  }}
                >
                  BATCH VERIFIED
                </VaText>
              </View>
              <VaText
                role="caption"
                tone="muted"
                tabular
                style={{ fontFamily: BRAND_FONTS.bodyBold }}
              >
                {verifiedBatch.code}
              </VaText>
            </View>

            <View style={{ gap: 4 }}>
              <VaText
                role="title"
                tone="primary"
                style={{ fontFamily: BRAND_FONTS.displayBold }}
              >
                {matchedProduct?.name || matchedRecipe.title}
              </VaText>
              <VaText role="small" tone="muted">
                {verifiedBatch.origin_trace}
              </VaText>
            </View>

            <View
              style={{
                backgroundColor: t.bgPage,
                borderRadius: 10,
                padding: 12,
                gap: 6,
              }}
            >
              <VaText role="caption" tone="primary" style={{ fontFamily: BRAND_FONTS.bodySemiBold }}>
                {verifiedBatch.packed_at_hub}
              </VaText>
              <VaText role="caption" tone="muted" style={{ fontFamily: BRAND_FONTS.bodyRegular }}>
                Heat: {verifiedBatch.heat_profile} · {verifiedBatch.fresh_date}
              </VaText>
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
          <VaText
            role="bodyStrong"
            tone="onForest"
            style={{ fontFamily: BRAND_FONTS.displaySemiBold }}
          >
            Enter Lid Batch Code Manually
          </VaText>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            <TextInput
              accessibilityLabel="Lid batch code"
              accessibilityHint={scan.status === 'invalid' ? lidScanMessage(scan) : undefined}
              maxFontSizeMultiplier={1.45}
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
                minWidth: 0,
                minHeight: t.minTapHeight,
                borderRadius: t.buttonRadius,
                paddingHorizontal: 14,
                backgroundColor: 'rgba(6, 16, 13, 0.55)',
                borderWidth: 1,
                borderColor: t.borderOnForest,
                color: t.textOnForest,
                fontFamily: BRAND_FONTS.bodySemiBold,
                fontSize: designFoundations.typography.body.size,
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
