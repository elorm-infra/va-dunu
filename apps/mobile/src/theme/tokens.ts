import { Platform, StyleSheet, useColorScheme } from 'react-native';
import { designPalettes, designFoundations } from '../../../../packages/core/src/design/tokens';
import type { DesignPalette } from '../../../../packages/core/src/design/tokens';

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

export interface VaDunuNativePalette extends DesignPalette {
  mode: 'light' | 'dark';
  tabBarBg: string;
  cardRadius: number;
  buttonRadius: number;
  minTapHeight: number;
  separatorWidth: number;
}
const geometry=designFoundations.geometry[IS_ANDROID?'android':IS_IOS?'ios':'web'];
function nativePalette(mode:'light'|'dark'):VaDunuNativePalette{
  const palette=designPalettes[mode];
  return {...palette,...geometry,mode,tabBarBg:IS_IOS?palette.headerScrolled:palette.bgPage,separatorWidth:StyleSheet.hairlineWidth};
}
const LIGHT_PALETTE=nativePalette('light');
const DARK_PALETTE=nativePalette('dark');
export { designFoundations };

export function useVaDunuTheme(): VaDunuNativePalette {
  const scheme = useColorScheme();
  return scheme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
}
