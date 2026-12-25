import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import { designFoundations } from '../../../../packages/core/src/design/tokens';
import { VaText } from '../components/NativePrimitives';
import { useReducedMotion } from './motion';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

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
      <VaText
        tabular
        accessibilityLabel={accessibilityLabel}
        style={style}
      >
        {text}
      </VaText>
    </Animated.View>
  );
}
