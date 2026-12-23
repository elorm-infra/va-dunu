import { readFileSync, writeFileSync } from 'node:fs';
import {
  designPalettes,
  highContrastPalettes,
  forcedColorsTokens,
  activeStateTokens,
  designFoundations as f,
  designFonts,
  cssColorNames,
} from '../packages/core/src/design/tokens.ts';

export function renderDesignCss() {
  const colors = (palette) =>
    Object.entries(cssColorNames)
      .filter(([key]) => Object.hasOwn(palette, key))
      .map(([key, cssVar]) => `  --${cssVar}: ${palette[key]};`)
      .join('\n');

  const cssVars = (entries, indent = '  ') =>
    Object.entries(entries)
      .map(([cssVar, value]) => `${indent}--${cssVar}: ${value};`)
      .join('\n');

  const indentedColors = (palette, indent = '    ') =>
    Object.entries(cssColorNames)
      .filter(([key]) => Object.hasOwn(palette, key))
      .map(([key, cssVar]) => `${indent}--${cssVar}: ${palette[key]};`)
      .join('\n');

  const toKebab = (key) => key.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`);

  const shadows = (mode) =>
    Object.entries(f.elevation)
      .filter(([level]) => level !== 'flat')
      .map(([level, spec]) => `  --shadow-${level}: ${mode === 'dark' ? spec.webDark : spec.webLight};`)
      .join('\n');

  const rings = (mode) =>
    Object.entries(f.rings)
      .map(([name, spec]) => `  --ring-${toKebab(name)}: ${mode === 'dark' ? spec.webDark : spec.webLight};`)
      .join('\n');

  const glows = (mode) =>
    Object.entries(f.glows)
      .map(([name, spec]) => `  --glow-${toKebab(name)}: ${mode === 'dark' ? spec.webDark : spec.webLight};`)
      .join('\n');

  const motionDurationKeys = [
    ['fast', 't-fast'],
    ['base', 't-base'],
    ['slow', 't-slow'],
    ['deliberate', 't-deliberate'],
    ['ambientFast', 't-ambient-fast'],
    ['ambientBase', 't-ambient-base'],
    ['ambientSlow', 't-ambient-slow'],
    ['ambientSteam', 't-ambient-steam'],
  ];

  const scrims = (mode) => {
    const [top, mid, bottom] = f.scrims.photoBottom[mode];
    return `  --scrim-photo-bottom: linear-gradient(180deg, ${top} 0%, ${mid} 58%, ${bottom} 100%);`;
  };

  const zIndexNames = {
    base: 'z-base',
    sticky: 'z-sticky',
    navSheet: 'z-nav-sheet',
    header: 'z-header',
    dock: 'z-dock',
    timerDock: 'z-timer-dock',
    drawer: 'z-drawer',
    cook: 'z-cook',
    modal: 'z-modal',
    toast: 'z-toast',
  };

  const shared = [
    `  --font-display: '${designFonts.display}', -apple-system, BlinkMacSystemFont, sans-serif;`,
    `  --font-body: '${designFonts.body}', -apple-system, BlinkMacSystemFont, sans-serif;`,
    '  --text-hero: clamp(2.125rem, 4.5vw, 3.1rem);',
    '  --text-heading: clamp(1.75rem, 2.8vw, 2.45rem);',
    `  --text-title: ${f.typography.title.size / 16}rem;`,
    `  --text-numeric: ${f.typography.numeric.size / 16}rem;`,
    '  --text-timer: clamp(2rem, 6vw, 3.25rem);',
    `  --text-body: ${f.typography.body.size / 16}rem;`,
    `  --text-measure: ${f.typography.measure.size / 16}rem;`,
    `  --text-sm: ${f.typography.small.size / 16}rem;`,
    `  --text-caption: ${f.typography.caption.size / 16}rem;`,
    `  --text-phonetic: ${f.typography.phonetic.size / 16}rem;`,
    `  --container-max: ${f.layout.max}px;`,
    '  --gutter: clamp(12px, 4vw, 48px);',
    ...Object.entries(f.space).map(([k, v]) => `  --space-${k}: ${v}px;`),
    ...Object.entries(f.radius).map(([k, v]) => `  --radius-${k}: ${v}px;`),
    `  --min-tap-height: ${f.geometry.web.minTapHeight}px;`,
    `  --focus-ring-width: ${f.focus.width}px;`,
    `  --focus-ring-offset: ${f.focus.offset}px;`,
    ...Object.entries(f.zIndex).map(([k, v]) => `  --${zIndexNames[k]}: ${v};`),
    '  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);',
    ...motionDurationKeys.map(([key, cssVar]) => `  --${cssVar}: ${f.motion[key]}ms;`),
  ].join('\n');

  const reducedMotionVars = motionDurationKeys
    .map(([, cssVar]) => `--${cssVar}: 0ms;`)
    .join(' ');

  return [
    '/* Generated from packages/core/src/design/tokens.ts. Run npm run design:generate. */',
    ':root {',
    colors(designPalettes.light),
    shadows('light'),
    rings('light'),
    glows('light'),
    scrims('light'),
    cssVars(activeStateTokens.default),
    shared,
    '}',
    '',
    "[data-theme='dark'] {",
    colors(designPalettes.dark),
    shadows('dark'),
    rings('dark'),
    glows('dark'),
    scrims('dark'),
    '}',
    '',
    '@media (prefers-contrast: more) {',
    '  :root {',
    indentedColors(highContrastPalettes.light),
    cssVars(activeStateTokens.highContrast, '    '),
    '  }',
    '',
    "  [data-theme='dark'] {",
    indentedColors(highContrastPalettes.dark),
    cssVars(activeStateTokens.highContrast, '    '),
    '  }',
    '}',
    '',
    '@media (forced-colors: active) {',
    '  :root,',
    "  [data-theme='dark'] {",
    indentedColors(forcedColorsTokens),
    cssVars(activeStateTokens.forcedColors, '    '),
    '  }',
    '}',
    '',
    '@media (prefers-reduced-motion: reduce) {',
    `  :root { ${reducedMotionVars} }`,
    '  html { scroll-behavior: auto !important; }',
    '}',
    '',
  ].join('\n');
}

const file = new URL('../src/styles/tokens.css', import.meta.url);
const expected = renderDesignCss();
if (process.argv.includes('--check')) {
  if (readFileSync(file, 'utf8') !== expected) {
    console.error('Design CSS drift. Run npm run design:generate.');
    process.exitCode = 1;
  }
} else {
  writeFileSync(file, expected);
}
