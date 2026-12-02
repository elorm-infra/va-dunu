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

  const shared = [
    `  --font-display: '${designFonts.display}', -apple-system, BlinkMacSystemFont, sans-serif;`,
    `  --font-body: '${designFonts.body}', -apple-system, BlinkMacSystemFont, sans-serif;`,
    '  --text-heading: clamp(1.75rem, 2.8vw, 2.45rem);',
    `  --text-body: ${f.type.body / 16}rem;`,
    `  --text-sm: ${f.type.small / 16}rem;`,
    `  --container-max: ${f.layout.max}px;`,
    '  --gutter: clamp(1.25rem, 4vw, 3rem);',
    ...Object.entries(f.space).map(([k, v]) => `  --space-${k}: ${v}px;`),
    ...Object.entries(f.radius).map(([k, v]) => `  --radius-${k}: ${v}px;`),
    `  --min-tap-height: ${f.geometry.web.minTapHeight}px;`,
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
    shared,
    '}',
    '',
    "[data-theme='dark'] {",
    colors(designPalettes.dark),
    shadows('dark'),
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
