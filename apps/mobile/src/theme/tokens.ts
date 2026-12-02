import React, { createContext, useContext } from 'react';
import { Platform, StyleSheet, useColorScheme, type ViewStyle } from 'react-native';
import {
  brandSwatches,
  designFoundations,
  designPalettes,
  type DesignPalette,
  type ElevationLevel,
  type TypographyRole,
} from '../../../../packages/core/src/design/tokens';

export const IS_IOS = Platform.OS === 'ios';
export const IS_ANDROID = Platform.OS === 'android';
export const IS_WEB = Platform.OS === 'web';

export const BRAND_FONTS = {
  displayBold: 'BricolageGrotesque_700Bold',
  displaySemiBold: 'BricolageGrotesque_600SemiBold',
  bodyRegular: 'PlusJakartaSans_400Regular',
  bodyMedium: 'PlusJakartaSans_500Medium',
  bodySemiBold: 'PlusJakartaSans_600SemiBold',
  bodyBold: 'PlusJakartaSans_700Bold',
} as const;

export type BrandFontKey = keyof typeof BRAND_FONTS;

export interface VaDunuNativePalette extends DesignPalette {
  mode: 'light' | 'dark';
  tabBarBg: string;
  cardRadius: number;
  buttonRadius: number;
  minTapHeight: number;
  separatorWidth: number;
}

const geometry = designFoundations.geometry[IS_ANDROID ? 'android' : IS_IOS ? 'ios' : 'web'];

function nativePalette(mode: 'light' | 'dark'): VaDunuNativePalette {
  const palette = designPalettes[mode];
  return {
    ...palette,
    ...geometry,
    mode,
    tabBarBg: IS_IOS ? palette.headerScrolled : palette.bgPage,
    separatorWidth: StyleSheet.hairlineWidth,
  };
}

const LIGHT_PALETTE = nativePalette('light');
const DARK_PALETTE = nativePalette('dark');

const ThemeOverrideContext = createContext<'light' | 'dark' | null>(null);

export function VaDunuThemeOverrideProvider({
  mode,
  children,
}: {
  mode: 'light' | 'dark' | null;
  children: React.ReactNode;
}) {
  return React.createElement(ThemeOverrideContext.Provider, { value: mode }, children);
}

export function getElevationStyle(level: ElevationLevel, mode: 'light' | 'dark'): ViewStyle {
  if (level === 'flat') return {};
  const spec = designFoundations.elevation[level];
  if (IS_WEB) {
    return {
      boxShadow: mode === 'dark' ? spec.webDark : spec.webLight,
    } as ViewStyle;
  }
  if (IS_ANDROID) {
    return { elevation: spec.android };
  }
  return {
    shadowColor: mode === 'dark' ? brandSwatches.forest : brandSwatches.forest,
    shadowOffset: { width: 0, height: spec.ios.offsetY },
    shadowOpacity: mode === 'dark' ? spec.ios.opacityDark : spec.ios.opacityLight,
    shadowRadius: spec.ios.radius,
  };
}

export { brandSwatches, designFoundations };
export type { ElevationLevel, TypographyRole };

export function useVaDunuTheme(): VaDunuNativePalette {
  const override = useContext(ThemeOverrideContext);
  const scheme = useColorScheme();
  const effective = override ?? (scheme === 'dark' ? 'dark' : 'light');
  return effective === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
}
