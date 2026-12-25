import { useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Animated, Platform } from 'react-native';
import { designFoundations } from '../../../../packages/core/src/design/tokens';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

const listeners = new Set<() => void>();
let reducedMotionSnapshot = false;
let webInitialized = false;
let nativeHydrated = false;
let nativeLiveUpdateReceived = false;
let nativeHydrationPromise: Promise<void> | null = null;
let storeEpoch = 0;
let teardownPlatformListener: (() => void) | null = null;

function notifyListeners(nextValue: boolean): void {
  if (nextValue === reducedMotionSnapshot) return;
  reducedMotionSnapshot = nextValue;
  for (const listener of listeners) {
    listener();
  }
}

function getWebMediaQueryList(): MediaQueryList | null {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia(REDUCED_MOTION_QUERY);
  }
  return null;
}

function stopPlatformSubscription(): void {
  const teardown = teardownPlatformListener;
  teardownPlatformListener = null;
  if (teardown) {
    teardown();
  }
}

function hydrateNativeReducedMotion(): void {
  if (nativeHydrated || nativeLiveUpdateReceived || nativeHydrationPromise) {
    return;
  }

  const epoch = storeEpoch;
  let queryPromise: Promise<boolean>;
  try {
    queryPromise = Promise.resolve(AccessibilityInfo.isReduceMotionEnabled());
  } catch {
    return;
  }

  nativeHydrationPromise = queryPromise
    .then((enabled) => {
      if (epoch !== storeEpoch) return;
      nativeHydrationPromise = null;
      nativeHydrated = true;
      if (nativeLiveUpdateReceived) return;
      notifyListeners(Boolean(enabled));
    })
    .catch(() => {
      if (epoch !== storeEpoch) return;
      nativeHydrationPromise = null;
    });
}

function startPlatformSubscription(): void {
  if (teardownPlatformListener) return;

  if (Platform.OS === 'web') {
    const mq = getWebMediaQueryList();
    if (!mq) return;

    webInitialized = true;
    notifyListeners(Boolean(mq.matches));

    const onChange = (event: MediaQueryListEvent) => {
      notifyListeners(Boolean(event.matches));
    };
    mq.addEventListener?.('change', onChange);
    teardownPlatformListener = () => {
      mq.removeEventListener?.('change', onChange);
    };
    return;
  }

  const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
    nativeLiveUpdateReceived = true;
    nativeHydrated = true;
    notifyListeners(Boolean(enabled));
  });
  teardownPlatformListener = () => {
    sub.remove();
  };

  hydrateNativeReducedMotion();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) {
    startPlatformSubscription();
  }

  return () => {
    if (listeners.delete(listener) && listeners.size === 0) {
      stopPlatformSubscription();
    }
  };
}

function getSnapshot(): boolean {
  if (Platform.OS === 'web' && !webInitialized) {
    const mq = getWebMediaQueryList();
    if (mq) {
      reducedMotionSnapshot = Boolean(mq.matches);
      webInitialized = true;
    }
  }
  return reducedMotionSnapshot;
}

function getServerSnapshot(): boolean {
  return false;
}

export function resetReducedMotionStore(): void {
  storeEpoch += 1;
  stopPlatformSubscription();
  listeners.clear();
  reducedMotionSnapshot = false;
  webInitialized = false;
  nativeHydrated = false;
  nativeLiveUpdateReceived = false;
  nativeHydrationPromise = null;
}

/**
 * Cross-platform reduced-motion hook:
 * - Native iOS/Android: shared AccessibilityInfo.isReduceMotionEnabled() + single live listener
 * - Expo Web: shared window.matchMedia('(prefers-reduced-motion: reduce)') + single live listener
 */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/**
 * Tactile spring compression feedback for buttons and interactive cards.
 * Uses GPU-composited transform scale and degrades cleanly to a no-op when reduced motion is active.
 */
export function usePressScale(
  targetScale: number = designFoundations.motion.pressScale,
  disabled = false
) {
  const reducedMotion = useReducedMotion();
  const scale = useState(() => new Animated.Value(1))[0];

  const onPressIn = () => {
    if (disabled || reducedMotion) return;
    Animated.spring(scale, {
      toValue: targetScale,
      tension: designFoundations.motion.springTension,
      friction: designFoundations.motion.springFriction,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  };

  const onPressOut = () => {
    if (reducedMotion) {
      scale.setValue(1);
      return;
    }
    Animated.spring(scale, {
      toValue: 1,
      tension: designFoundations.motion.springTension,
      friction: designFoundations.motion.springFriction,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  };

  return {
    scale,
    animatedStyle: { transform: [{ scale }] },
    onPressIn,
    onPressOut,
  };
}
