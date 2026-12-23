import { readFileSync, writeFileSync } from 'node:fs';
import {
  designPalettes,
  designFoundations as f,
  designFonts,
  cssColorNames,
} from '../packages/core/src/design/tokens.ts';

export function renderDesignCss() {
  const colors = (palette) =>
    Object.entries(cssColorNames)
      .map(([key, cssVar]) => `  --${cssVar}: ${palette[key]};`)
      .join('\n');

  const shadows = (mode) =>
    Object.entries(f.elevation)
      .filter(([level]) => level !== 'flat')
      .map(([level, spec]) => `  --shadow-${level}: ${mode === 'dark' ? spec.webDark : spec.webLight};`)
      .join('\n');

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

  const toKebab = (name) => name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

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
    `  --min-tap-height: ${f.geometry.web.minTapHeight}px;`,
    `  --focus-ring-width: ${f.focus.width}px;`,
    `  --focus-ring-offset: ${f.focus.offset}px;`,
    ...Object.entries(f.zIndex).map(([k, v]) => `  --${zIndexNames[k]}: ${v};`),
    '  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);',
    `  --t-fast: ${f.motion.fast}ms;`,
    `  --t-base: ${f.motion.base}ms;`,
    `  --t-slow: ${f.motion.slow}ms;`,
  ].join('\n');

  return [
    '/* Generated from packages/core/src/design/tokens.ts. Run npm run design:generate. */',
    ':root {',
    colors(designPalettes.light),
    shadows('light'),
    scrims('light'),
    shared,
    '}',
    '',
    "[data-theme='dark'] {",
    colors(designPalettes.dark),
    shadows('dark'),
    scrims('dark'),
    '}',
    '',
    '@media (prefers-reduced-motion: reduce) {',
    '  :root { --t-fast: 0ms; --t-base: 0ms; --t-slow: 0ms; }',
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
