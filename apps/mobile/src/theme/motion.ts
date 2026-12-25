import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Platform } from 'react-native';
import { designFoundations } from '../../../../packages/core/src/design/tokens';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

/**
 * Cross-platform reduced-motion hook:
 * - Native iOS/Android: AccessibilityInfo.isReduceMotionEnabled() + live listener
 * - Expo Web: window.matchMedia('(prefers-reduced-motion: reduce)') + live listener
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });

  useEffect(() => {
    let active = true;
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      const onChange = (event: MediaQueryListEvent) => {
        if (active) setReduced(event.matches);
      };
      mq.addEventListener?.('change', onChange);
      return () => {
        active = false;
        mq.removeEventListener?.('change', onChange);
      };
    }

    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduced(enabled);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      if (active) setReduced(enabled);
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  return reduced;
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
