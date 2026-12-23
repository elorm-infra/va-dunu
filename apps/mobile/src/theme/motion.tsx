import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Text,
  type StyleProp,
  type TextStyle,
} from 'react-native';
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

/**
 * Smooth numeric counter transition with tabular numerals.
 * Gives steppers, guest counts, timers, and Foundry serial counters tactile physical weight.
 */
export function VaRollingCounter({
  value,
  format,
  style,
  accessibilityLabel,
}: {
  value: number;
  format?: (n: number) => string;
  style?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
}) {
  const reducedMotion = useReducedMotion();
  const prevValueRef = useRef(value);
  const translateY = useState(() => new Animated.Value(0))[0];
  const opacity = useState(() => new Animated.Value(1))[0];

  useEffect(() => {
    if (prevValueRef.current === value) return;
    const direction = value > prevValueRef.current ? 1 : -1;
    prevValueRef.current = value;

    if (reducedMotion) {
      translateY.setValue(0);
      opacity.setValue(1);
      return;
    }

    translateY.setValue(direction * 7);
    opacity.setValue(0.35);
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: 0,
        duration: designFoundations.motion.fast,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: designFoundations.motion.fast,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
  }, [value, reducedMotion, translateY, opacity]);

  const text = format ? format(value) : String(value);

  return (
    <Animated.View style={{ transform: [{ translateY }], opacity }}>
      <Text
        accessibilityLabel={accessibilityLabel}
        style={[{ fontVariant: ['tabular-nums'] }, style]}
      >
        {text}
      </Text>
    </Animated.View>
  );
}
