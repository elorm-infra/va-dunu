import { Platform, StyleSheet, useColorScheme } from 'react-native';

export const IS_IOS = Platform.OS === 'ios';
export const IS_ANDROID = Platform.OS === 'android';

export const BRAND_FONTS = {
  displayBold: 'BricolageGrotesque_700Bold',
  displaySemiBold: 'BricolageGrotesque_600SemiBold',
  bodyRegular: 'PlusJakartaSans_400Regular',
  bodyMedium: 'PlusJakartaSans_500Medium',
  bodySemiBold: 'PlusJakartaSans_600SemiBold',
  bodyBold: 'PlusJakartaSans_700Bold',
} as const;

export interface VaDunuNativePalette {
  bgPage: string;
  bgSurface: string;
  bgElevated: string;
  bgForest: string;
  bgForestElevated: string;
  textPrimary: string;
  textMuted: string;
  textOnForest: string;
  textOnForestMuted: string;
  accent: string;
  accentSoft: string;
  accentInk: string;
  fresh: string;
  borderSubtle: string;
  borderStrong: string;
  borderOnForest: string;
  tabBarBg: string;
  ripple: string;
  // Platform-adaptive HIG vs Material 3 geometry
  cardRadius: number;
  buttonRadius: number;
  minTapHeight: number;
  separatorWidth: number;
}

const LIGHT_PALETTE: VaDunuNativePalette = {
  bgPage: '#F6F6F2',
  bgSurface: '#FFFFFF',
  bgElevated: '#ECECE5',
  bgForest: '#0D241C',
  bgForestElevated: '#16372C',
  textPrimary: '#111614',
  textMuted: '#4E5853',
  textOnForest: '#F6F6F2',
  textOnForestMuted: '#B6C7BF',
  accent: '#D43E1C',
  accentSoft: 'rgba(212, 62, 28, 0.12)',
  accentInk: '#FFFFFF',
  fresh: '#237A53',
  borderSubtle: 'rgba(17, 22, 20, 0.11)',
  borderStrong: 'rgba(17, 22, 20, 0.24)',
  borderOnForest: 'rgba(246, 246, 242, 0.16)',
  tabBarBg: IS_IOS ? 'rgba(246, 246, 242, 0.94)' : '#F6F6F2',
  ripple: 'rgba(13, 36, 28, 0.12)',
  // Apple HIG uses 12-14pt inset cards & 10pt buttons; Material 3 uses 16dp cards & full pill buttons
  cardRadius: IS_ANDROID ? 16 : 12,
  buttonRadius: IS_ANDROID ? 24 : 10,
  minTapHeight: IS_ANDROID ? 48 : 44,
  separatorWidth: StyleSheet.hairlineWidth,
};

const DARK_PALETTE: VaDunuNativePalette = {
  bgPage: '#091712',
  bgSurface: '#10251E',
  bgElevated: '#163329',
  bgForest: '#06100D',
  bgForestElevated: '#132B23',
  textPrimary: '#F4F4EE',
  textMuted: '#9FB4A8',
  textOnForest: '#F4F4EE',
  textOnForestMuted: '#A8BDB2',
  accent: '#EB5430',
  accentSoft: 'rgba(235, 84, 48, 0.18)',
  accentInk: '#FFFFFF',
  fresh: '#45B37C',
  borderSubtle: 'rgba(244, 244, 238, 0.13)',
  borderStrong: 'rgba(244, 244, 238, 0.26)',
  borderOnForest: 'rgba(244, 244, 238, 0.16)',
  tabBarBg: IS_IOS ? 'rgba(9, 23, 18, 0.94)' : '#10251E',
  ripple: 'rgba(244, 244, 238, 0.14)',
  cardRadius: IS_ANDROID ? 16 : 12,
  buttonRadius: IS_ANDROID ? 24 : 10,
  minTapHeight: IS_ANDROID ? 48 : 44,
  separatorWidth: StyleSheet.hairlineWidth,
};

export function useVaDunuTheme(): VaDunuNativePalette {
  const scheme = useColorScheme();
  return scheme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
}
