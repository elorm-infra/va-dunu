// Canonical cross-platform Va Dunu identity. Keep this module dependency-free.
// UI components consume semantic roles, not raw brand swatches.
export const brandSwatches = { forest: '#0D241C', ivory: '#F6F6F2', scotchBonnet: '#D43E1C', gold: '#D4AA66' } as const;
export const designPalettes = {
  "light": {
    "bgPage": "#F6F6F2",
    "bgSurface": "#FFFFFF",
    "bgElevated": "#ECECE5",
    "bgInteractive": "#E2E2D9",
    "bgForest": "#0D241C",
    "bgForestElevated": "#15352A",
    "textPrimary": "#111614",
    "textMuted": "#4E5853",
    "textOnForest": "#F6F6F2",
    "textOnForestMuted": "#B6C7BF",
    "accent": "#BA3418",
    "accentHover": "#A52D15",
    "accentSoft": "rgba(186, 52, 24, 0.10)",
    "accentInk": "#FFFFFF",
    "accentOnForest": "#F39A82",
    "fresh": "#196A45",
    "fire": "#98500D",
    "danger": "#A52D15",
    "borderSubtle": "rgba(17, 22, 20, 0.11)",
    "borderStrong": "rgba(17, 22, 20, 0.24)",
    "borderOnForest": "rgba(246, 246, 242, 0.16)",
    "headerScrolled": "rgba(246, 246, 242, 0.94)",
    "ripple": "rgba(13, 36, 28, 0.12)"
  },
  "dark": {
    "bgPage": "#091712",
    "bgSurface": "#10251E",
    "bgElevated": "#163329",
    "bgInteractive": "#233F35",
    "bgForest": "#06100D",
    "bgForestElevated": "#132B23",
    "textPrimary": "#F4F4EE",
    "textMuted": "#A8BDB2",
    "textOnForest": "#F4F4EE",
    "textOnForestMuted": "#A8BDB2",
    "accent": "#F17857",
    "accentHover": "#FF987C",
    "accentSoft": "rgba(241, 120, 87, 0.14)",
    "accentInk": "#091712",
    "accentOnForest": "#F39A82",
    "fresh": "#72C99A",
    "fire": "#F09C38",
    "danger": "#FFA48D",
    "borderSubtle": "rgba(244, 244, 238, 0.13)",
    "borderStrong": "rgba(244, 244, 238, 0.26)",
    "borderOnForest": "rgba(244, 244, 238, 0.16)",
    "headerScrolled": "rgba(9, 23, 18, 0.94)",
    "ripple": "rgba(244, 244, 238, 0.14)"
  }
} as const;
export type DesignPalette = { [K in keyof typeof designPalettes.light]: string };
export const designFoundations = {
  "space": {
    "xs": 4,
    "sm": 8,
    "md": 12,
    "lg": 16,
    "xl": 24,
    "xxl": 32,
    "section": 48
  },
  "radius": {
    "sm": 6,
    "md": 10,
    "lg": 14,
    "xl": 24
  },
  "type": {
    "caption": 12,
    "body": 16,
    "small": 14,
    "button": 15,
    "title": 22,
    "heading": 30
  },
  "motion": {
    "fast": 160,
    "base": 220
  },
  "layout": {
    "max": 1280
  },
  "geometry": {
    "ios": {
      "cardRadius": 12,
      "buttonRadius": 10,
      "minTapHeight": 44
    },
    "android": {
      "cardRadius": 16,
      "buttonRadius": 24,
      "minTapHeight": 48
    },
    "web": {
      "cardRadius": 14,
      "buttonRadius": 10,
      "minTapHeight": 44
    }
  }
} as const;
export const designFonts = { display: 'Bricolage Grotesque', body: 'Plus Jakarta Sans' } as const;
export const cssColorNames = {
  "bgPage": "bg-page",
  "bgSurface": "bg-surface",
  "bgElevated": "bg-elevated",
  "bgInteractive": "bg-interactive",
  "bgForest": "bg-forest",
  "bgForestElevated": "bg-forest-elevated",
  "textPrimary": "text-primary",
  "textMuted": "text-muted",
  "textOnForest": "text-on-forest",
  "textOnForestMuted": "text-on-forest-muted",
  "accent": "accent",
  "accentHover": "accent-hover",
  "accentSoft": "accent-soft",
  "accentInk": "accent-ink",
  "accentOnForest": "accent-on-forest",
  "fresh": "state-fresh",
  "fire": "state-fire",
  "danger": "state-danger",
  "borderSubtle": "border-subtle",
  "borderStrong": "border-strong",
  "borderOnForest": "border-on-forest",
  "headerScrolled": "bg-header-scrolled",
  "ripple": "ripple"
} as const;
