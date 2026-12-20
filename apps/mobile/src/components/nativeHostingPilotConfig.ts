import { Platform } from 'react-native';
import { nativeWebPilotConfig } from '@va-dunu/core';

export function getNativeHostingPilotConfig() {
  return nativeWebPilotConfig({
    platform: Platform.OS,
    buildHost: process.env.EXPO_PUBLIC_VA_DUNU_PILOT_HOST ?? '',
    origin: Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : '',
    projectUrl: process.env.EXPO_PUBLIC_VA_DUNU_STAGING_AUTH_URL,
    key: process.env.EXPO_PUBLIC_VA_DUNU_STAGING_PUBLISHABLE_KEY,
  });
}
