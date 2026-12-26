import { readFileSync, writeFileSync } from 'node:fs';
import {
  designPalettes,
  highContrastPalettes,
  forcedColorsTokens,
  printPalette,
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

  const toKebab = (key) => key.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`);

  const cssVars = (entries, indent = '  ') =>
    Object.entries(entries)
      .map(([cssVar, value]) => `${indent}--${cssVar}: ${value};`)
      .join('\n');

  const indentedColors = (palette, indent = '    ') =>
    Object.entries(cssColorNames)
      .filter(([key]) => Object.hasOwn(palette, key))
      .map(([key, cssVar]) => `${indent}--${cssVar}: ${palette[key]};`)
      .join('\n');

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

  const fontMeta = {
    displayBold: { family: 'var(--font-display)', weight: 700 },
    displaySemiBold: { family: 'var(--font-display)', weight: 600 },
    bodyRegular: { family: 'var(--font-body)', weight: 400 },
    bodyMedium: { family: 'var(--font-body)', weight: 500 },
    bodySemiBold: { family: 'var(--font-body)', weight: 600 },
    bodyBold: { family: 'var(--font-body)', weight: 700 },
  };

  const formatRem = (px) => `${Number((px / 16).toFixed(4))}rem`;
  const formatLeading = (spec) => `${Number((spec.lineHeight / spec.size).toFixed(4))}`;
  const formatTracking = (px) => (px === 0 ? '0' : `${px}px`);

  const typographyVars = Object.entries(f.typography).flatMap(([role, spec]) => {
    const slug = toKebab(role);
    const sizeValue = spec.webFluid
      ? `clamp(${formatRem(spec.webFluid.min)}, ${spec.webFluid.preferred}, ${formatRem(spec.webFluid.max)})`
      : formatRem(spec.size);
    const { weight } = fontMeta[spec.font];
    const lines = [
      `  --text-${slug}: ${sizeValue};`,
      ...(role === 'small' ? ['  --text-sm: var(--text-small);'] : []),
      `  --leading-${slug}: ${formatLeading(spec)};`,
      `  --tracking-${slug}: ${formatTracking(spec.letterSpacing)};`,
      `  --weight-${slug}: ${weight};`,
    ];
    return lines;
  });

  const typographyUtilities = Object.entries(f.typography)
    .map(([role, spec]) => {
      const slug = toKebab(role);
      const { family } = fontMeta[spec.font];
      return [
        `.va-type-${slug} {`,
        `  font-family: ${family};`,
        `  font-size: var(--text-${slug});`,
        `  line-height: var(--leading-${slug});`,
        `  letter-spacing: var(--tracking-${slug});`,
        `  font-weight: var(--weight-${slug});`,
        ...(spec.tabular ? ['  font-variant-numeric: tabular-nums;'] : []),
        '}',
      ].join('\n');
    })
    .join('\n\n');

  const shared = [
    `  --font-display: '${designFonts.display}', -apple-system, BlinkMacSystemFont, sans-serif;`,
    `  --font-body: '${designFonts.body}', -apple-system, BlinkMacSystemFont, sans-serif;`,
    ...typographyVars,
    `  --container-max: ${f.layout.max}px;`,
    '  --gutter: clamp(12px, 4vw, 48px);',
    ...Object.entries(f.space).map(([k, v]) => `  --space-${k}: ${v}px;`),
    ...Object.entries(f.radius).map(([k, v]) => `  --radius-${k}: ${v}px;`),
    ...Object.entries(f.icon.size).map(([k, v]) => `  --icon-${k}: ${v}px;`),
    ...Object.entries(f.icon.stroke).map(([k, v]) => `  --icon-stroke-${k}: ${v};`),
    `  --min-tap-height: ${f.geometry.web.minTapHeight}px;`,
    `  --focus-ring-width: ${f.focus.width}px;`,
    `  --focus-ring-offset: ${f.focus.offset}px;`,
    ...Object.entries(f.zIndex).map(([k, v]) => `  --${zIndexNames[k]}: ${v};`),
    '  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);',
    ...motionDurationKeys.map(([key, cssVar]) => `  --${cssVar}: ${f.motion[key]}ms;`),
  ].join('\n');

  const printShadows = Object.keys(f.elevation)
    .filter((level) => level !== 'flat')
    .map((level) => `    --shadow-${level}: none;`)
    .join('\n');

  const reducedMotionVars = motionDurationKeys
    .map(([, cssVar]) => `--${cssVar}: 0ms;`)
    .join(' ');

  return [
    '/* Generated from packages/core/src/design/tokens.ts. Run npm run design:generate. */',
    ':root {',
    '  color-scheme: light;',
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
    '  color-scheme: dark;',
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
    '@media print {',
    '  :root,',
    "  [data-theme='dark'] {",
    indentedColors(printPalette),
    printShadows,
    '  }',
    '}',
    '',
    '@media (prefers-reduced-motion: reduce) {',
    `  :root { ${reducedMotionVars} }`,
    '  html { scroll-behavior: auto !important; }',
    '}',
    '',
    typographyUtilities,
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
