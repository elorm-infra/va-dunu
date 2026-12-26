// Canonical cross-platform Va Dunu "Accra Atelier" design token contract (v2).
// Keep this module 100% dependency-free so Web CSS, Node tests, and Expo Native share one truth.
// UI components consume semantic roles, never raw brand swatches.

export const brandSwatches = {
  forest: '#0D241C',
  ivory: '#F6F6F2',
  paper: '#FAF9F5',
  scotchBonnet: '#D43E1C',
  clay: '#8C4A2F',
  gold: '#D4AA66',
} as const;

export const designPalettes = {
  light: {
    bgPage: '#F6F6F2',
    bgSurface: '#FFFFFF',
    bgPaper: '#FAF9F5',
    bgElevated: '#ECECE5',
    surfaceTinted: '#EFEFE7',
    bgInteractive: '#E2E2D9',
    bgForest: '#0D241C',
    bgForestElevated: '#15352A',
    textPrimary: '#111614',
    textMuted: '#4E5853',
    textOnForest: '#F6F6F2',
    textOnForestMuted: '#B6C7BF',
    accent: '#BA3418',
    accentHover: '#A52D15',
    accentSoft: 'rgba(186, 52, 24, 0.10)',
    accentInk: '#FFFFFF',
    accentOnForest: '#F39A82',
    measureInk: '#8C4A2F',
    measureInkOnForest: '#E4A88B',
    measureChangedBg: 'rgba(140, 74, 47, 0.10)',
    fresh: '#196A45',
    freshSoft: 'rgba(25, 106, 69, 0.09)',
    freshOnForest: '#72D4A0',
    fire: '#98500D',
    fireSoft: 'rgba(152, 80, 13, 0.09)',
    fireOnForest: '#F2B56B',
    danger: '#A52D15',
    dangerSoft: 'rgba(165, 45, 21, 0.09)',
    dangerOnForest: '#FFA48D',
    clay: '#8C4A2F',
    claySoft: 'rgba(140, 74, 47, 0.09)',
    gold: '#845912',
    goldSoft: 'rgba(132, 89, 18, 0.10)',
    goldOnForest: '#E5BD73',
    surfaceOnForest: 'rgba(246, 246, 242, 0.08)',
    focusRing: '#0D241C',
    focusRingOnForest: '#F39A82',
    borderHairline: 'rgba(17, 22, 20, 0.07)',
    borderSubtle: 'rgba(17, 22, 20, 0.11)',
    borderStrong: 'rgba(17, 22, 20, 0.24)',
    borderOnForest: 'rgba(246, 246, 242, 0.16)',
    borderControl: '#767C79',
    borderControlOnForest: '#879890',
    headerScrolled: 'rgba(246, 246, 242, 0.94)',
    scrimSubtle: 'rgba(9, 23, 18, 0.14)',
    scrimMedium: 'rgba(9, 23, 18, 0.55)',
    scrimDark: 'rgba(9, 23, 18, 0.82)',
    ripple: 'rgba(13, 36, 28, 0.12)',
    disabledOpacity: '0.48',
    disabledSurface: '#ECECE5',
    disabledBorder: 'rgba(17, 22, 20, 0.14)',
    disabledInk: '#5F6964',
    disabledInkOnForest: '#8A9B93',
    selectedSurface: '#0D241C',
    selectedInk: '#F6F6F2',
    selectedBorder: '#0D241C',
    selectedSurfaceOnForest: '#BA3418',
    selectedInkOnForest: '#FFFFFF',
  },
  dark: {
    bgPage: '#091712',
    bgSurface: '#10251E',
    bgPaper: '#122921',
    bgElevated: '#163329',
    surfaceTinted: '#142F26',
    bgInteractive: '#233F35',
    bgForest: '#06100D',
    bgForestElevated: '#132B23',
    textPrimary: '#F4F4EE',
    textMuted: '#A8BDB2',
    textOnForest: '#F4F4EE',
    textOnForestMuted: '#A8BDB2',
    accent: '#F17857',
    accentHover: '#FF987C',
    accentSoft: 'rgba(241, 120, 87, 0.14)',
    accentInk: '#091712',
    accentOnForest: '#F39A82',
    measureInk: '#E4A88B',
    measureInkOnForest: '#E4A88B',
    measureChangedBg: 'rgba(228, 168, 139, 0.16)',
    fresh: '#72C99A',
    freshSoft: 'rgba(114, 201, 154, 0.14)',
    freshOnForest: '#72C99A',
    fire: '#F09C38',
    fireSoft: 'rgba(240, 156, 56, 0.15)',
    fireOnForest: '#F09C38',
    danger: '#FFA48D',
    dangerSoft: 'rgba(255, 164, 141, 0.14)',
    dangerOnForest: '#FFA48D',
    clay: '#E4A88B',
    claySoft: 'rgba(228, 168, 139, 0.14)',
    gold: '#E4BA6F',
    goldSoft: 'rgba(228, 186, 111, 0.15)',
    goldOnForest: '#E4BA6F',
    surfaceOnForest: 'rgba(244, 244, 238, 0.08)',
    focusRing: '#F39A82',
    focusRingOnForest: '#F39A82',
    borderHairline: 'rgba(244, 244, 238, 0.09)',
    borderSubtle: 'rgba(244, 244, 238, 0.13)',
    borderStrong: 'rgba(244, 244, 238, 0.26)',
    borderOnForest: 'rgba(244, 244, 238, 0.16)',
    borderControl: '#7B8E86',
    borderControlOnForest: '#7B8E86',
    headerScrolled: 'rgba(9, 23, 18, 0.94)',
    scrimSubtle: 'rgba(6, 16, 13, 0.14)',
    scrimMedium: 'rgba(6, 16, 13, 0.55)',
    scrimDark: 'rgba(6, 16, 13, 0.86)',
    ripple: 'rgba(244, 244, 238, 0.14)',
    disabledOpacity: '0.48',
    disabledSurface: '#132B23',
    disabledBorder: 'rgba(244, 244, 238, 0.14)',
    disabledInk: '#7E948A',
    disabledInkOnForest: '#7A9086',
    selectedSurface: '#F17857',
    selectedInk: '#091712',
    selectedBorder: '#F17857',
    selectedSurfaceOnForest: '#F17857',
    selectedInkOnForest: '#091712',
  },
} as const;

export type DesignPalette = { [K in keyof typeof designPalettes.light]: string };

export type TypographyRole =
  | 'hero'
  | 'heading'
  | 'title'
  | 'body'
  | 'bodyStrong'
  | 'measure'
  | 'small'
  | 'label'
  | 'caption'
  | 'phonetic'
  | 'numeric'
  | 'timer'
  | 'timerCompact';

export type ElevationLevel = 'flat' | 'raised' | 'floating' | 'sheet';

export const designFoundations = {
  space: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    xxl: 32,
    section: 48,
  },
  radius: {
    sm: 6,
    md: 10,
    lg: 14,
    xl: 24,
    pill: 999,
  },
  icon: {
    size: {
      xs: 12,
      sm: 14,
      md: 16,
      lg: 20,
      xl: 24,
      display: 32,
    },
    stroke: {
      default: 2,
      emphasis: 2.5,
    },
  },
  // Canonical v2 editorial typographic ramp (2 font families + tabular-nums)
  typography: {
    hero: {
      size: 34,
      lineHeight: 38,
      letterSpacing: -0.7,
      font: 'displayBold',
      tabular: false,
      webFluid: { min: 34, preferred: '4.5vw', max: 49.6 },
    },
    heading: {
      size: 26,
      lineHeight: 31,
      letterSpacing: -0.5,
      font: 'displayBold',
      tabular: false,
      webFluid: { min: 26, preferred: '2.8vw', max: 39.2 },
    },
    title: { size: 20, lineHeight: 25, letterSpacing: -0.3, font: 'displaySemiBold', tabular: false },
    body: { size: 16, lineHeight: 24, letterSpacing: 0, font: 'bodyRegular', tabular: false },
    bodyStrong: { size: 16, lineHeight: 24, letterSpacing: 0, font: 'bodySemiBold', tabular: false },
    measure: { size: 15, lineHeight: 20, letterSpacing: 0, font: 'bodyBold', tabular: true },
    small: { size: 14, lineHeight: 20, letterSpacing: 0, font: 'bodyRegular', tabular: false },
    label: { size: 14, lineHeight: 18, letterSpacing: 0, font: 'bodySemiBold', tabular: false },
    caption: { size: 13, lineHeight: 18, letterSpacing: 0.1, font: 'bodyMedium', tabular: false },
    phonetic: { size: 13, lineHeight: 18, letterSpacing: 0.4, font: 'bodyMedium', tabular: false },
    numeric: { size: 22, lineHeight: 26, letterSpacing: -0.3, font: 'displayBold', tabular: true },
    timer: {
      size: 44,
      lineHeight: 48,
      letterSpacing: -0.8,
      font: 'displayBold',
      tabular: true,
      webFluid: { min: 32, preferred: '6vw', max: 52 },
    },
    timerCompact: { size: 22, lineHeight: 26, letterSpacing: -0.3, font: 'displayBold', tabular: true },
  },
  // Calibrated cross-platform Z-plane hierarchy
  elevation: {
    flat: {
      ios: { offsetY: 0, radius: 0, opacityLight: 0, opacityDark: 0 },
      android: 0,
      webLight: 'none',
      webDark: 'none',
    },
    raised: {
      ios: { offsetY: 2, radius: 10, opacityLight: 0.05, opacityDark: 0.22 },
      android: 2,
      webLight: '0 2px 10px rgba(13, 36, 28, 0.05), 0 1px 2px rgba(13, 36, 28, 0.04)',
      webDark: '0 4px 14px rgba(0, 0, 0, 0.28)',
    },
    floating: {
      ios: { offsetY: 8, radius: 20, opacityLight: 0.09, opacityDark: 0.34 },
      android: 5,
      webLight: '0 10px 26px rgba(13, 36, 28, 0.09), 0 2px 6px rgba(13, 36, 28, 0.04)',
      webDark: '0 12px 28px rgba(0, 0, 0, 0.42)',
    },
    sheet: {
      ios: { offsetY: -6, radius: 26, opacityLight: 0.14, opacityDark: 0.45 },
      android: 10,
      webLight: '0 -8px 32px rgba(13, 36, 28, 0.14)',
      webDark: '0 -10px 36px rgba(0, 0, 0, 0.56)',
    },
  },
  // Semantic ring shadows for active, selected, invalid, and timeline states
  rings: {
    accent: {
      webLight: '0 0 0 1px #BA3418',
      webDark: '0 0 0 1px #F17857',
    },
    onForest: {
      webLight: '0 0 0 2px #F6F6F2',
      webDark: '0 0 0 2px #F4F4EE',
    },
    danger: {
      webLight: '0 0 0 1px #A52D15',
      webDark: '0 0 0 1px #FFA48D',
    },
    dangerFocus: {
      webLight: '0 0 0 3px rgba(165, 45, 21, 0.09)',
      webDark: '0 0 0 3px rgba(255, 164, 141, 0.14)',
    },
    upcomingStart: {
      webLight: '0 0 0 1px rgba(243, 154, 130, 0.45)',
      webDark: '0 0 0 1px rgba(243, 154, 130, 0.55)',
    },
    upcomingPeak: {
      webLight: '0 0 0 3px rgba(243, 154, 130, 0.85)',
      webDark: '0 0 0 3px rgba(243, 154, 130, 0.92)',
    },
  },
  // Semantic glow and ripple tokens for playheads, scanners, timers, and atlas pulses
  glows: {
    playhead: {
      webLight: '0 0 10px rgba(243, 154, 130, 0.72)',
      webDark: '0 0 10px rgba(243, 154, 130, 0.82)',
    },
    playheadDot: {
      webLight: '0 0 8px rgba(243, 154, 130, 0.85)',
      webDark: '0 0 8px rgba(243, 154, 130, 0.92)',
    },
    scanLine: {
      webLight: '0 0 12px rgba(212, 62, 28, 0.9)',
      webDark: '0 0 12px rgba(241, 120, 87, 0.9)',
    },
    timerPulseStart: {
      webLight: '0 0 0 0 rgba(201, 122, 38, 0.65)',
      webDark: '0 0 0 0 rgba(240, 156, 56, 0.72)',
    },
    timerPulseEnd: {
      webLight: '0 0 0 26px rgba(201, 122, 38, 0)',
      webDark: '0 0 0 26px rgba(240, 156, 56, 0)',
    },
    atlasPulseStart: {
      webLight: '0 0 0 0 rgba(201, 122, 38, 0.55)',
      webDark: '0 0 0 0 rgba(240, 156, 56, 0.62)',
    },
    atlasPulsePeak: {
      webLight: '0 0 0 16px rgba(201, 122, 38, 0)',
      webDark: '0 0 0 16px rgba(240, 156, 56, 0)',
    },
    atlasPulseEnd: {
      webLight: '0 0 0 0 rgba(201, 122, 38, 0)',
      webDark: '0 0 0 0 rgba(240, 156, 56, 0)',
    },
  },
  // Shared Volta Forest photographic scrim gradient stops (Web CSS & Native SVG)
  scrims: {
    photoBottom: {
      light: ['rgba(13, 36, 28, 0)', 'rgba(13, 36, 28, 0.56)', 'rgba(9, 23, 18, 0.88)'],
      dark: ['rgba(6, 16, 13, 0)', 'rgba(6, 16, 13, 0.62)', 'rgba(6, 16, 13, 0.92)'],
    },
  },
  focus: {
    width: 2,
    offset: 2,
  },
  zIndex: {
    base: 0,
    sticky: 20,
    navSheet: 55,
    header: 60,
    dock: 94,
    timerDock: 95,
    drawer: 110,
    cook: 120,
    modal: 130,
    toast: 140,
  },
  motion: {
    fast: 160,
    base: 220,
    slow: 360,
    deliberate: 480,
    ambientFast: 760,
    ambientBase: 1400,
    ambientSlow: 2200,
    ambientSteam: 4200,
    pressScale: 0.975,
    cardPressScale: 0.985,
    springTension: 280,
    springFriction: 24,
  },
  layout: {
    max: 1280,
  },
  geometry: {
    ios: {
      cardRadius: 14,
      buttonRadius: 11,
      minTapHeight: 44,
    },
    android: {
      cardRadius: 16,
      buttonRadius: 24,
      minTapHeight: 48,
    },
    web: {
      cardRadius: 14,
      buttonRadius: 10,
      minTapHeight: 44,
    },
  },
} as const;

export const designFonts = {
  display: 'Bricolage Grotesque',
  body: 'Plus Jakarta Sans',
} as const;

export const cssColorNames = {
  bgPage: 'bg-page',
  bgSurface: 'bg-surface',
  bgPaper: 'bg-paper',
  bgElevated: 'bg-elevated',
  surfaceTinted: 'surface-tinted',
  bgInteractive: 'bg-interactive',
  bgForest: 'bg-forest',
  bgForestElevated: 'bg-forest-elevated',
  textPrimary: 'text-primary',
  textMuted: 'text-muted',
  textOnForest: 'text-on-forest',
  textOnForestMuted: 'text-on-forest-muted',
  accent: 'accent',
  accentHover: 'accent-hover',
  accentSoft: 'accent-soft',
  accentInk: 'accent-ink',
  accentOnForest: 'accent-on-forest',
  measureInk: 'measure-ink',
  measureInkOnForest: 'measure-ink-on-forest',
  measureChangedBg: 'measure-changed-bg',
  fresh: 'state-fresh',
  freshSoft: 'state-fresh-soft',
  freshOnForest: 'fresh-on-forest',
  fire: 'state-fire',
  fireSoft: 'state-fire-soft',
  fireOnForest: 'fire-on-forest',
  danger: 'state-danger',
  dangerSoft: 'state-danger-soft',
  dangerOnForest: 'danger-on-forest',
  clay: 'brand-clay',
  claySoft: 'brand-clay-soft',
  gold: 'brand-gold',
  goldSoft: 'brand-gold-soft',
  goldOnForest: 'gold-on-forest',
  surfaceOnForest: 'surface-on-forest',
  focusRing: 'focus-ring',
  focusRingOnForest: 'focus-ring-on-forest',
  borderHairline: 'border-hairline',
  borderSubtle: 'border-subtle',
  borderStrong: 'border-strong',
  borderOnForest: 'border-on-forest',
  borderControl: 'border-control',
  borderControlOnForest: 'border-control-on-forest',
  headerScrolled: 'bg-header-scrolled',
  scrimSubtle: 'scrim-subtle',
  scrimMedium: 'scrim-medium',
  scrimDark: 'scrim-dark',
  ripple: 'ripple',
  disabledOpacity: 'disabled-opacity',
  disabledSurface: 'disabled-surface',
  disabledBorder: 'disabled-border',
  disabledInk: 'disabled-ink',
  disabledInkOnForest: 'disabled-ink-on-forest',
  selectedSurface: 'selected-surface',
  selectedInk: 'selected-ink',
  selectedBorder: 'selected-border',
  selectedSurfaceOnForest: 'selected-surface-on-forest',
  selectedInkOnForest: 'selected-ink-on-forest',
} as const;

// Increased-contrast overrides for @media (prefers-contrast: more).
// Every foreground/background pair meets WCAG 2.2 SC 1.4.3 (>= 4.5:1) and
// every structural border meets SC 1.4.11 (>= 3:1).
export const highContrastPalettes = {
  light: {
    bgPage: '#FFFFFF',
    bgSurface: '#FFFFFF',
    bgPaper: '#FFFFFF',
    bgElevated: '#F0F0EC',
    surfaceTinted: '#F0F0EC',
    bgInteractive: '#E0E0D8',
    bgForest: '#000000',
    bgForestElevated: '#111C18',
    textPrimary: '#000000',
    textMuted: '#262B28',
    textOnForest: '#FFFFFF',
    textOnForestMuted: '#E2ECE7',
    accent: '#9A230B',
    accentHover: '#7A1A07',
    accentInk: '#FFFFFF',
    accentOnForest: '#FFB49E',
    focusRing: '#000000',
    focusRingOnForest: '#FFFFFF',
    borderHairline: '#4A524E',
    borderSubtle: '#262B28',
    borderStrong: '#000000',
    borderOnForest: '#FFFFFF',
    selectedSurface: '#000000',
    selectedInk: '#FFFFFF',
    selectedBorder: '#000000',
  },
  dark: {
    bgPage: '#000000',
    bgSurface: '#08120E',
    bgPaper: '#08120E',
    bgElevated: '#11221B',
    surfaceTinted: '#11221B',
    bgInteractive: '#1B342A',
    bgForest: '#000000',
    bgForestElevated: '#11221B',
    textPrimary: '#FFFFFF',
    textMuted: '#DAE6E0',
    textOnForest: '#FFFFFF',
    textOnForestMuted: '#DAE6E0',
    accent: '#FF9B7F',
    accentHover: '#FFB8A3',
    accentInk: '#000000',
    accentOnForest: '#FF9B7F',
    focusRing: '#FFFFFF',
    focusRingOnForest: '#FFFFFF',
    borderHairline: '#A8B8B0',
    borderSubtle: '#DAE6E0',
    borderStrong: '#FFFFFF',
    borderOnForest: '#FFFFFF',
    selectedSurface: '#FF9B7F',
    selectedInk: '#000000',
    selectedBorder: '#FF9B7F',
  },
} as const;

// System color keyword mappings for @media (forced-colors: active).
export const forcedColorsTokens = {
  bgPage: 'Canvas',
  bgSurface: 'Canvas',
  bgPaper: 'Canvas',
  bgElevated: 'Canvas',
  surfaceTinted: 'Canvas',
  bgInteractive: 'ButtonFace',
  bgForest: 'Canvas',
  bgForestElevated: 'Canvas',
  textPrimary: 'CanvasText',
  textMuted: 'CanvasText',
  textOnForest: 'CanvasText',
  textOnForestMuted: 'CanvasText',
  accent: 'ButtonFace',
  accentHover: 'ButtonFace',
  accentInk: 'ButtonText',
  accentOnForest: 'Highlight',
  focusRing: 'Highlight',
  focusRingOnForest: 'Highlight',
  borderHairline: 'CanvasText',
  borderSubtle: 'CanvasText',
  borderStrong: 'CanvasText',
  borderOnForest: 'CanvasText',
  selectedSurface: 'Highlight',
  selectedInk: 'HighlightText',
  selectedBorder: 'Highlight',
} as const;

// Semantic structural active-state tokens shared across default, high-contrast,
// and forced-colors modes so inactive controls reserve border geometry without layout shifts.
export const activeStateTokens = {
  default: {
    'active-border-color': 'transparent',
    'active-border-on-forest': 'transparent',
    'active-indicator-color': 'var(--accent)',
    'active-indicator-on-forest': 'var(--accent-on-forest)',
    'active-outline-width': '0px',
    'active-outline-color': 'transparent',
  },
  highContrast: {
    'active-border-color': 'var(--text-primary)',
    'active-border-on-forest': 'var(--text-on-forest)',
    'active-indicator-color': 'var(--text-primary)',
    'active-indicator-on-forest': 'var(--text-on-forest)',
    'active-outline-width': '2px',
    'active-outline-color': 'var(--text-primary)',
  },
  forcedColors: {
    'active-border-color': 'Highlight',
    'active-border-on-forest': 'Highlight',
    'active-indicator-color': 'Highlight',
    'active-indicator-on-forest': 'Highlight',
    'active-outline-width': '2px',
    'active-outline-color': 'Highlight',
  },
} as const;

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export function readThemePreference(raw: unknown): ThemePreference {
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  return 'system';
}

export function resolveThemePreference(
  preference: ThemePreference,
  systemTheme: ResolvedTheme,
): ResolvedTheme {
  return preference === 'system' ? systemTheme : preference;
}

export type ElevationPlatform = 'ios' | 'android' | 'web';

export function resolveElevationStyle(
  level: ElevationLevel,
  mode: 'light' | 'dark',
  platform: ElevationPlatform
): Record<string, unknown> {
  if (level === 'flat') return {};
  const spec = designFoundations.elevation[level];
  if (platform === 'web') {
    return {
      boxShadow: mode === 'dark' ? spec.webDark : spec.webLight,
    };
  }
  if (platform === 'android') {
    return { elevation: spec.android };
  }
  return {
    shadowColor: mode === 'dark' ? '#000000' : brandSwatches.forest,
    shadowOffset: { width: 0, height: spec.ios.offsetY },
    shadowOpacity: mode === 'dark' ? spec.ios.opacityDark : spec.ios.opacityLight,
    shadowRadius: spec.ios.radius,
  };
}
