import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { VaText, AdaptivePressable } from '@/src/components/NativePrimitives';
import { useReducedMotion } from '@/src/theme/motion';
import {
  BRAND_FONTS,
  designFoundations as f,
  getElevationStyle,
  useVaDunuTheme,
} from '@/src/theme/tokens';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const DEFAULT_BOTTOM_OFFSET = 16;
const DEFAULT_DURATION_MS = 2600;
const ACTION_DURATION_MS = 3400;

export interface ToastAction {
  label: string;
  onPress: () => void;
}

export interface ToastOptions {
  message: string;
  action?: ToastAction;
  bottomOffset?: number;
  durationMs?: number;
}

export interface ToastContextValue {
  showToast: (input: string | ToastOptions) => void;
  dismissToast: () => void;
}

interface ActiveToast {
  id: number;
  message: string;
  action?: ToastAction;
  bottomOffset: number;
  durationMs: number;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
  dismissToast: () => {},
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seqRef = useRef(0);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const dismissToast = useCallback(() => {
    clearTimer();
    setToast(null);
  }, [clearTimer]);

  const showToast = useCallback(
    (input: string | ToastOptions) => {
      const options: ToastOptions = typeof input === 'string' ? { message: input } : input;
      const message = options.message.trim();
      if (!message) return;

      clearTimer();
      seqRef.current += 1;
      const id = seqRef.current;
      const durationMs =
        options.durationMs ?? (options.action ? ACTION_DURATION_MS : DEFAULT_DURATION_MS);

      setToast({
        id,
        message,
        action: options.action,
        bottomOffset: options.bottomOffset ?? DEFAULT_BOTTOM_OFFSET,
        durationMs,
      });

      if (Platform.OS === 'ios') {
        try {
          AccessibilityInfo.announceForAccessibility(message);
        } catch {
          // Ignore announcement errors on unsupported runtimes.
        }
      }

      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        setToast((current) => (current?.id === id ? null : current));
      }, durationMs);
    },
    [clearTimer]
  );

  useEffect(() => {
    return () => {
      clearTimer();
    };
  }, [clearTimer]);

  const contextValue = useMemo<ToastContextValue>(
    () => ({ showToast, dismissToast }),
    [showToast, dismissToast]
  );

  return (
    <ToastContext.Provider value={contextValue}>
      <View style={{ flex: 1 }}>
        {children}
        <ToastOverlayViewport toast={toast} onDismiss={dismissToast} />
      </View>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}

function ToastOverlayViewport({
  toast,
  onDismiss,
}: {
  toast: ActiveToast | null;
  onDismiss: () => void;
}) {
  const t = useVaDunuTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const opacity = useState(() => new Animated.Value(0))[0];
  const translateY = useState(() => new Animated.Value(10))[0];

  useEffect(() => {
    if (!toast) {
      opacity.setValue(0);
      translateY.setValue(10);
      return;
    }

    if (reducedMotion) {
      opacity.setValue(1);
      translateY.setValue(0);
      return;
    }

    opacity.setValue(0);
    translateY.setValue(10);
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: f.motion.fast,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: f.motion.fast,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]);
    anim.start();

    return () => {
      anim.stop();
    };
  }, [toast?.id, reducedMotion, opacity, translateY]);

  const bottomPosition = insets.bottom + (toast?.bottomOffset ?? DEFAULT_BOTTOM_OFFSET);

  return (
    <View
      pointerEvents="box-none"
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: bottomPosition,
        paddingHorizontal: f.space.lg,
        alignItems: 'center',
        zIndex: f.zIndex.toast,
      }}
    >
      {toast ? (
        <Animated.View
          key={toast.id}
          pointerEvents="box-none"
          style={{
            width: '100%',
            maxWidth: 460,
            opacity,
            transform: [{ translateY }],
          }}
        >
          <View
            pointerEvents="auto"
            accessible={false}
            style={[
              {
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: f.space.md,
                paddingHorizontal: f.space.lg,
                paddingVertical: f.space.md,
                borderRadius: f.radius.lg,
                backgroundColor: t.bgForest,
                borderWidth: 1,
                borderColor: t.borderOnForest,
              },
              getElevationStyle('floating', t.mode),
            ]}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: f.space.sm,
                flex: 1,
                minWidth: 0,
              }}
            >
              <Ionicons name="checkmark-circle" size={f.icon.size.lg} color={t.freshOnForest} />
              <VaText
                role="caption"
                tone="onForest"
                numberOfLines={2}
                style={{ fontFamily: BRAND_FONTS.bodySemiBold, flex: 1 }}
              >
                {toast.message}
              </VaText>
            </View>

            {toast.action ? (
              <AdaptivePressable
                accessibilityRole="button"
                accessibilityLabel={toast.action.label}
                hitSlop={8}
                onPress={() => {
                  const callback = toast.action?.onPress;
                  onDismiss();
                  callback?.();
                }}
                style={({ pressed }) => ({
                  paddingHorizontal: f.space.sm,
                  paddingVertical: f.space.xs,
                  minHeight: 32,
                  justifyContent: 'center',
                  opacity: pressed ? 0.72 : 1,
                })}
              >
                <VaText
                  role="caption"
                  tone="freshOnForest"
                  style={{
                    fontFamily: BRAND_FONTS.bodyBold,
                    textDecorationLine: 'underline',
                  }}
                >
                  {toast.action.label}
                </VaText>
              </AdaptivePressable>
            ) : null}
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}
