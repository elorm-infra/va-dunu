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

  const shared = [
    `  --font-display: '${designFonts.display}', -apple-system, BlinkMacSystemFont, sans-serif;`,
    `  --font-body: '${designFonts.body}', -apple-system, BlinkMacSystemFont, sans-serif;`,
    '  --text-hero: clamp(2.125rem, 4.5vw, 3.1rem);',
    '  --text-heading: clamp(1.75rem, 2.8vw, 2.45rem);',
    `  --text-title: ${f.typography.title.size / 16}rem;`,
    `  --text-numeric: ${f.typography.numeric.size / 16}rem;`,
    '  --text-timer: clamp(2rem, 6vw, 3.25rem);',
    `  --text-timer-compact: ${f.typography.timerCompact.size / 16}rem;`,
    `  --tracking-timer: ${(f.typography.timer.letterSpacing / f.typography.timer.size).toFixed(4)}em;`,
    `  --tracking-timer-compact: ${(f.typography.timerCompact.letterSpacing / f.typography.timerCompact.size).toFixed(4)}em;`,
    `  --text-body: ${f.typography.body.size / 16}rem;`,
    `  --text-measure: ${f.typography.measure.size / 16}rem;`,
    `  --text-sm: ${f.typography.small.size / 16}rem;`,
    `  --text-caption: ${f.typography.caption.size / 16}rem;`,
    `  --text-phonetic: ${f.typography.phonetic.size / 16}rem;`,
    `  --tracking-phonetic: ${(f.typography.phonetic.letterSpacing / f.typography.phonetic.size).toFixed(4)}em;`,
    `  --container-max: ${f.layout.max}px;`,
    '  --gutter: clamp(1.25rem, 4vw, 3rem);',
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
