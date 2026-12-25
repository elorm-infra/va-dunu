import { Platform, StyleSheet } from 'react-native';
import * as Haptics from 'expo-haptics';

export function triggerHaptic(type: 'light' | 'medium' | 'success' = 'light') {
  if (Platform.OS === 'web') return;
  if (type === 'success') {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } else if (type === 'medium') {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  } else {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }
}

export const sharedNativeStyles = StyleSheet.create({
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
