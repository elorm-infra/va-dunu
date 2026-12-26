import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  brandSwatches,
  designPalettes,
  highContrastPalettes,
  forcedColorsTokens,
  printPalette,
  activeStateTokens,
  designFoundations as f,
  cssColorNames,
  resolveElevationStyle,
} from '../packages/core/src/design/tokens.ts';

function parseRgb(color) {
  if (color.startsWith('#')) {
    const [r, g, b] = color.slice(1).match(/../g).map((x) => parseInt(x, 16));
    return { r, g, b, a: 1 };
  }
  const match = color.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (!match) throw new Error(`Unsupported color format: ${color}`);
  return {
    r: Number(match[1]),
    g: Number(match[2]),
    b: Number(match[3]),
    a: match[4] !== undefined ? Number(match[4]) : 1,
  };
}

function compositeOver(fgColor, bgColor) {
  const fg = parseRgb(fgColor);
  const bg = parseRgb(bgColor);
  const a = fg.a;
  return {
    r: Math.round(fg.r * a + bg.r * (1 - a)),
    g: Math.round(fg.g * a + bg.g * (1 - a)),
    b: Math.round(fg.b * a + bg.b * (1 - a)),
    a: 1,
  };
}

function relativeLuminance(rgb) {
  const [r, g, b] = [rgb.r, rgb.g, rgb.b]
    .map((x) => x / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgColor, bgColor, backdrop = '#FFFFFF') {
  const bg = bgColor.startsWith('rgba') ? compositeOver(bgColor, backdrop) : parseRgb(bgColor);
  const fg = fgColor.startsWith('rgba') ? compositeOver(fgColor, bgColor) : parseRgb(fgColor);
  const x = relativeLuminance(fg);
  const y = relativeLuminance(bg);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

test('semantic text, action, and tinted status pairs meet 4.5:1 WCAG AA contrast in both modes', () => {
  const solidPairs = [
    ['textPrimary', 'bgPage'],
    ['textMuted', 'bgPage'],
    ['textPrimary', 'bgSurface'],
    ['textMuted', 'bgSurface'],
    ['textPrimary', 'bgPaper'],
    ['textMuted', 'bgPaper'],
    ['textPrimary', 'bgElevated'],
    ['textPrimary', 'surfaceTinted'],
    ['textMuted', 'surfaceTinted'],
    ['accentInk', 'accent'],
    ['accentInk', 'accentHover'],
    ['accent', 'bgPage'],
    ['accent', 'bgSurface'],
    ['measureInk', 'bgPage'],
    ['measureInk', 'bgPaper'],
    ['measureInk', 'bgSurface'],
    ['textOnForest', 'bgForest'],
    ['textOnForestMuted', 'bgForest'],
    ['accentOnForest', 'bgForest'],
    ['measureInkOnForest', 'bgForest'],
    ['freshOnForest', 'bgForest'],
    ['fireOnForest', 'bgForest'],
    ['goldOnForest', 'bgForest'],
    ['dangerOnForest', 'bgForest'],
    ['focusRing', 'bgPage'],
    ['focusRing', 'bgSurface'],
    ['focusRingOnForest', 'bgForest'],
    ['fresh', 'bgPage'],
    ['fresh', 'bgSurface'],
    ['danger', 'bgSurface'],
    ['fire', 'bgSurface'],
    ['clay', 'bgPage'],
    ['clay', 'bgSurface'],
    ['gold', 'bgPage'],
    ['gold', 'bgSurface'],
    ['selectedInk', 'selectedSurface'],
    ['selectedInkOnForest', 'selectedSurfaceOnForest'],
  ];

  const tintedPairs = [
    ['measureInk', 'measureChangedBg'],
    ['fresh', 'freshSoft'],
    ['fire', 'fireSoft'],
    ['danger', 'dangerSoft'],
    ['clay', 'claySoft'],
    ['gold', 'goldSoft'],
  ];

  for (const [mode, p] of Object.entries(designPalettes)) {
    for (const [foreground, background] of solidPairs) {
      const ratio = contrastRatio(p[foreground], p[background]);
      assert.ok(ratio >= 4.5, `${mode}: ${foreground} on ${background} = ${ratio.toFixed(2)}`);
    }
    for (const [foreground, softBg] of tintedPairs) {
      const ratio = contrastRatio(p[foreground], p[softBg], p.bgSurface);
      assert.ok(ratio >= 4.5, `${mode}: ${foreground} on ${softBg} over bgSurface = ${ratio.toFixed(2)}`);
      const paperRatio = contrastRatio(p[foreground], p[softBg], p.bgPaper);
      assert.ok(paperRatio >= 4.5, `${mode}: ${foreground} on ${softBg} over bgPaper = ${paperRatio.toFixed(2)}`);
    }
    assert.deepEqual(Object.keys(p).sort(), Object.keys(cssColorNames).sort());
  }
});

test('semantic control border tokens meet 3:1 WCAG 2.2 SC 1.4.11 non-text contrast across paired surfaces', () => {
  const controlSurfaces = ['bgPage', 'bgSurface', 'bgPaper', 'bgElevated', 'surfaceTinted'];
  const forestSurfaces = ['bgForest', 'bgForestElevated'];

  for (const [mode, p] of Object.entries(designPalettes)) {
    assert.match(p.borderControl, /^#[0-9A-Fa-f]{6}$/, `${mode}: borderControl must be an opaque hex color`);
    assert.match(
      p.borderControlOnForest,
      /^#[0-9A-Fa-f]{6}$/,
      `${mode}: borderControlOnForest must be an opaque hex color`
    );

    for (const surface of controlSurfaces) {
      const ratio = contrastRatio(p.borderControl, p[surface]);
      assert.ok(ratio >= 3.0, `${mode}: borderControl on ${surface} = ${ratio.toFixed(2)} (expected >= 3.00)`);
    }

    for (const surface of forestSurfaces) {
      const ratio = contrastRatio(p.borderControlOnForest, p[surface]);
      assert.ok(
        ratio >= 3.0,
        `${mode}: borderControlOnForest on ${surface} = ${ratio.toFixed(2)} (expected >= 3.00)`
      );
    }
  }

  // Light .atlas-map-plate (#0B2119) and dark .pantry-search fill (--bg-paper)
  const lightAtlasPlateRatio = contrastRatio(designPalettes.light.borderControlOnForest, '#0B2119');
  assert.ok(
    lightAtlasPlateRatio >= 3.0,
    `light: borderControlOnForest on .atlas-map-plate (#0B2119) = ${lightAtlasPlateRatio.toFixed(2)}`
  );

  const darkPantrySearchFillRatio = contrastRatio(
    designPalettes.dark.borderControlOnForest,
    designPalettes.dark.bgPaper
  );
  assert.ok(
    darkPantrySearchFillRatio >= 3.0,
    `dark: borderControlOnForest on bgPaper (.pantry-search fill) = ${darkPantrySearchFillRatio.toFixed(2)}`
  );
});

test('semantic selectedSurface and selectedBorder tokens meet 3:1 WCAG 2.2 SC 1.4.11 contrast across surfaces in both modes', () => {
  const surfaces = ['bgPage', 'bgSurface', 'bgPaper', 'surfaceTinted', 'bgElevated'];

  for (const [mode, p] of Object.entries(designPalettes)) {
    for (const token of ['selectedSurface', 'selectedBorder']) {
      assert.match(p[token], /^#[0-9A-Fa-f]{6}$/, `${mode}: ${token} must be an opaque hex color`);
      for (const surface of surfaces) {
        const ratio = contrastRatio(p[token], p[surface]);
        assert.ok(
          ratio >= 3.0,
          `${mode}: ${token} on ${surface} = ${ratio.toFixed(2)} (expected >= 3.00)`
        );
      }
    }
  }
});

function findBgForestSelectedStateViolations(entries) {
  const interactiveStateSelector =
    /(?:\.active\b|\.is-active\b|\.is-selected\b|--selected\b|\[aria-pressed\s*=\s*['"]?true['"]?\]|\[aria-current(?:=[^\]]+)?\]|\[aria-selected\s*=\s*['"]?true['"]?\])/i;
  const bgForestRef = /var\(\s*--bg-forest\s*(?:,|\))/;
  const violations = [];

  for (const { file, content } of entries) {
    const stripped = content.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const block of stripped.matchAll(/([^{}@]+)\{([^{}]+)\}/g)) {
      const rawSelector = block[1].trim();
      const body = block[2];
      if (!bgForestRef.test(body)) continue;
      const matchingSelectors = rawSelector
        .split(',')
        .map((s) => s.trim())
        .filter((s) => interactiveStateSelector.test(s));
      for (const selector of matchingSelectors) {
        violations.push({ file, selector });
      }
    }
  }
  return violations;
}

test('active, pressed, current, and selected control selectors must not use var(--bg-forest)', () => {
  const webCssFiles = walkFiles('src', (file) => file.endsWith('.css') && file !== 'src/styles/tokens.css');
  const entries = webCssFiles.map((file) => ({ file, content: readFileSync(file, 'utf8') }));
  const violations = findBgForestSelectedStateViolations(entries);
  assert.deepEqual(
    violations,
    [],
    `Found var(--bg-forest) on interactive selected/active selector(s): ${JSON.stringify(violations)}`
  );

  // Negative fixtures: var(--bg-forest) on active, pressed, current, or selected selectors must fail CI
  const fixtureViolations = findBgForestSelectedStateViolations([
    {
      file: 'src/components/Fixture.css',
      content: `
        .chip.active { background: var(--bg-forest); color: var(--text-on-forest); }
        .toggle[aria-pressed='true'] { background-color: var(--bg-forest); }
        .dock-link[aria-current] { background: var(--bg-forest); }
        .inbox-row--selected { border: 2px solid var(--bg-forest); }
        .editorial-banner { background: var(--bg-forest); }
      `,
    },
  ]);
  assert.deepEqual(fixtureViolations, [
    { file: 'src/components/Fixture.css', selector: '.chip.active' },
    { file: 'src/components/Fixture.css', selector: ".toggle[aria-pressed='true']" },
    { file: 'src/components/Fixture.css', selector: '.dock-link[aria-current]' },
    { file: 'src/components/Fixture.css', selector: '.inbox-row--selected' },
  ]);
});

test('generated tokens.css has zero duplicate CSS custom property names per rule block', () => {
  const css = readFileSync('src/styles/tokens.css', 'utf8');
  assert.match(css, /:root\s*\{[^}]*\bcolor-scheme:\s*light;/);
  assert.match(css, /\[data-theme='dark'\]\s*\{[^}]*\bcolor-scheme:\s*dark;/);
  for (const block of css.matchAll(/(?::root|\[data-theme='dark'\])\s*\{([^}]+)\}/g)) {
    const seen = new Set();
    for (const decl of block[1].matchAll(/(--[a-z0-9-]+)\s*:/gi)) {
      const prop = decl[1];
      assert.equal(seen.has(prop), false, `Duplicate CSS custom property in tokens.css: ${prop}`);
      seen.add(prop);
    }
  }
});

test('native touch targets, typography ramp, elevation ladder, and motion bounds are enforced', () => {
  assert.ok(f.geometry.ios.minTapHeight >= 44);
  assert.ok(f.geometry.android.minTapHeight >= 48);
  assert.ok(f.geometry.web.minTapHeight >= 44);
  assert.ok(f.typography.body.size >= 16);
  assert.ok(f.motion.fast <= f.motion.base);
  assert.ok(f.motion.base <= f.motion.slow);
  assert.ok(f.motion.pressScale > 0.9 && f.motion.pressScale < 1);
  assert.ok(f.focus.width >= 2);
  assert.ok(f.focus.offset >= 2);

  for (const [role, spec] of Object.entries(f.typography)) {
    assert.ok(spec.size >= 13, `Typography role ${role} must be >= 13px (got ${spec.size})`);
    assert.ok(spec.lineHeight >= spec.size, `Typography role ${role} lineHeight must be >= size`);
    if ('webFluid' in spec && spec.webFluid) {
      assert.ok(spec.webFluid.min >= 13, `Typography role ${role} webFluid.min must be >= 13px`);
      assert.ok(spec.webFluid.max >= spec.webFluid.min, `Typography role ${role} webFluid.max must be >= min`);
      assert.ok(typeof spec.webFluid.preferred === 'string' && spec.webFluid.preferred.length > 0);
    }
  }
  assert.equal(f.typography.hero.webFluid.min, f.typography.hero.size, 'hero webFluid floor must match hero.size');
  assert.equal(f.typography.heading.webFluid.min, f.typography.heading.size, 'heading webFluid floor must match heading.size');

  for (const tabularRole of ['measure', 'numeric', 'timer', 'timerCompact']) {
    assert.equal(f.typography[tabularRole].tabular, true, `Typography role ${tabularRole} must enforce tabular-nums`);
  }

  const orderedLayers = ['base', 'sticky', 'navSheet', 'header', 'dock', 'timerDock', 'drawer', 'cook', 'modal', 'toast'];
  for (let i = 1; i < orderedLayers.length; i += 1) {
    assert.ok(
      f.zIndex[orderedLayers[i]] > f.zIndex[orderedLayers[i - 1]],
      `zIndex.${orderedLayers[i]} must exceed zIndex.${orderedLayers[i - 1]}`
    );
  }

  for (const mode of ['light', 'dark']) {
    assert.equal(f.scrims.photoBottom[mode].length, 3, `scrims.photoBottom.${mode} must define 3 gradient stops`);
  }

  for (const level of ['flat', 'raised', 'floating', 'sheet']) {
    assert.ok(f.elevation[level], `Missing elevation tier: ${level}`);
  }

  assert.ok(f.motion.slow <= f.motion.deliberate);
  assert.ok(f.motion.deliberate <= f.motion.ambientFast);
  assert.ok(f.motion.ambientFast <= f.motion.ambientBase);
  assert.ok(f.motion.ambientBase <= f.motion.ambientSlow);
  assert.ok(f.motion.ambientSlow <= f.motion.ambientSteam);

  for (const [name, spec] of Object.entries(f.rings)) {
    assert.ok(spec.webLight && spec.webDark, `Ring token ${name} must define webLight and webDark`);
  }
  for (const [name, spec] of Object.entries(f.glows)) {
    assert.ok(spec.webLight && spec.webDark, `Glow token ${name} must define webLight and webDark`);
  }

  const orderedIconSizes = ['xs', 'sm', 'md', 'lg', 'xl', 'display'];
  for (let i = 1; i < orderedIconSizes.length; i += 1) {
    assert.ok(
      f.icon.size[orderedIconSizes[i]] > f.icon.size[orderedIconSizes[i - 1]],
      `icon.size.${orderedIconSizes[i]} must exceed icon.size.${orderedIconSizes[i - 1]}`
    );
  }
  assert.ok(f.icon.stroke.default < f.icon.stroke.emphasis, 'icon.stroke.emphasis must exceed icon.stroke.default');
});

test('generated tokens.css defines light/dark ring and glow tokens and zeroes all motion durations under reduced motion', () => {
  const css = readFileSync('src/styles/tokens.css', 'utf8');
  const rootBlock = css.match(/:root\s*\{([^}]+)\}/)?.[1] ?? '';
  const darkBlock = css.match(/\[data-theme='dark'\]\s*\{([^}]+)\}/)?.[1] ?? '';
  const reducedBlock = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?:root\s*\{([^}]+)\}/)?.[1] ?? '';

  const toKebab = (key) => key.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`);

  for (const [step, px] of Object.entries(f.icon.size)) {
    assert.ok(rootBlock.includes(`--icon-${step}: ${px}px;`), `tokens.css :root missing --icon-${step}`);
  }
  for (const [weight, value] of Object.entries(f.icon.stroke)) {
    assert.ok(rootBlock.includes(`--icon-stroke-${weight}: ${value};`), `tokens.css :root missing --icon-stroke-${weight}`);
  }

  for (const name of Object.keys(f.rings)) {
    const cssVar = `--ring-${toKebab(name)}`;
    assert.ok(rootBlock.includes(`${cssVar}:`), `tokens.css :root missing ${cssVar}`);
    assert.ok(darkBlock.includes(`${cssVar}:`), `tokens.css [data-theme='dark'] missing ${cssVar}`);
  }
  for (const name of Object.keys(f.glows)) {
    const cssVar = `--glow-${toKebab(name)}`;
    assert.ok(rootBlock.includes(`${cssVar}:`), `tokens.css :root missing ${cssVar}`);
    assert.ok(darkBlock.includes(`${cssVar}:`), `tokens.css [data-theme='dark'] missing ${cssVar}`);
  }
  for (const cssVar of [
    '--t-fast',
    '--t-base',
    '--t-slow',
    '--t-deliberate',
    '--t-ambient-fast',
    '--t-ambient-base',
    '--t-ambient-slow',
    '--t-ambient-steam',
  ]) {
    assert.ok(rootBlock.includes(`${cssVar}:`), `tokens.css :root missing ${cssVar}`);
    assert.ok(reducedBlock.includes(`${cssVar}: 0ms`), `tokens.css reduced-motion must zero ${cssVar}`);
  }
});

test('shared native design-system components use semantic tokens instead of hard-coded hex colors', () => {
  const guardedFiles = [
    'apps/mobile/src/components/NativePrimitives.tsx',
    'apps/mobile/src/components/nativePrimitiveHelpers.ts',
    'apps/mobile/src/components/NativePatterns.tsx',
  ];
  for (const file of guardedFiles) {
    const src = readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    const hexMatches = src.match(/#[0-9A-Fa-f]{3,8}\b/g) || [];
    assert.equal(
      hexMatches.length,
      0,
      `Hard-coded hex color(s) found in ${file}: ${hexMatches.join(', ')}`
    );
  }
});

function walkFiles(dir, predicate, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, predicate, out);
    else if (predicate(full)) out.push(full);
  }
  return out;
}

test('web stylesheets and components never pair var(--accent) fills with literal #ffffff foregrounds', () => {
  const cssFiles = walkFiles('src', (file) => file.endsWith('.css') && file !== 'src/styles/tokens.css');
  for (const file of cssFiles) {
    const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const block of css.matchAll(/([^{}]+)\{([^{}]+)\}/g)) {
      const selector = block[1].trim();
      const body = block[2];
      const hasAccentBg = /background(?:-color)?\s*:\s*[^;]*var\(--accent\)/i.test(body);
      const hasLiteralWhiteFg = /(?:^|;)\s*color\s*:\s*(?:#fff(?:fff)?\b|white\b)/i.test(body);
      assert.equal(
        hasAccentBg && hasLiteralWhiteFg,
        false,
        `${file} selector "${selector}" pairs var(--accent) background with literal white foreground; use var(--accent-ink)`
      );
    }
  }

  const cookMode = readFileSync('src/components/CookModeOverlay.tsx', 'utf8');
  assert.doesNotMatch(
    cookMode,
    /micListening\s*\?\s*['"]#fff(?:fff)?['"]/i,
    'CookModeOverlay active mic button must use var(--accent-ink) instead of literal white'
  );
  assert.doesNotMatch(
    cookMode,
    /<AcousticWaveform[^>]*color=['"]#fff(?:fff)?['"]/i,
    'CookModeOverlay AcousticWaveform must use var(--accent-ink) instead of literal white'
  );
});

test('shared on-forest button, Volta map button, and kit hero serving contrast rules remain tokenized', () => {
  const globalCss = readFileSync('src/styles/global.css', 'utf8');
  assert.match(
    globalCss,
    /\.section-forest\s+\.btn-secondary[\s\S]*?\.kit-upsell-strip\s+\.btn-secondary[\s\S]*?\.kit-edit-hero\s+\.btn-secondary\s*\{[^}]*color:\s*var\(--text-on-forest\)/,
    'global.css must share --text-on-forest and --border-on-forest across .section-forest, .kit-upsell-strip, and .kit-edit-hero .btn-secondary'
  );

  const atlasCss = readFileSync('src/components/AtlasVoltaLead.css', 'utf8');
  assert.match(
    atlasCss,
    /\.atlas-volta-map-link\s*\{[^}]*background:\s*transparent\s*;[^}]*color:\s*var\(--text-primary\)/,
    'AtlasVoltaLead.css must reset .atlas-volta-map-link background to transparent over --bg-elevated'
  );

  const kitDetail = readFileSync('src/components/KitDetailView.tsx', 'utf8');
  assert.match(
    kitDetail,
    /<header className="kit-edit-hero">[\s\S]*?className="measure-inline-subtle-on-forest"/,
    'KitDetailView.tsx must use .measure-inline-subtle-on-forest inside .kit-edit-hero'
  );
});

const EXCLUDED_WEB_CSS = new Set([
  'src/styles/tokens.css',
  'src/App.css',
  'src/index.css',
]);

function stripCssBlocks(css, atRulePattern) {
  let out = '';
  let i = 0;
  while (i < css.length) {
    const rest = css.slice(i);
    const match = rest.match(atRulePattern);
    if (!match) {
      out += rest;
      break;
    }
    const start = i + match.index;
    out += css.slice(i, start);
    let braceIdx = css.indexOf('{', start);
    if (braceIdx === -1) {
      out += css.slice(start);
      break;
    }
    let depth = 1;
    let j = braceIdx + 1;
    while (j < css.length && depth > 0) {
      if (css[j] === '{') depth += 1;
      else if (css[j] === '}') depth -= 1;
      j += 1;
    }
    out += css.slice(start, j).replace(/[^\n]/g, ' ');
    i = j;
  }
  return out;
}

function findNonColorTokenBypasses(file, rawCss) {
  const withoutComments = rawCss.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  const violations = [];

  const scanDeclarations = (css, check) => {
    for (const match of css.matchAll(/(?:^|[;{])\s*([\w-]+)\s*:\s*([^;{}]+)/g)) {
      const prop = match[1].toLowerCase();
      const val = match[2].replace(/\s*!important\s*$/i, '').trim();
      const line = css.slice(0, match.index + match[0].indexOf(match[1])).split('\n').length;
      check(prop, val, line);
    }
  };

  // Preserve @media (forced-colors: active) Highlight outlines
  const cssForOutlines = stripCssBlocks(withoutComments, /@media\s*\(\s*forced-colors\s*:\s*active\s*\)/i);
  scanDeclarations(cssForOutlines, (prop, val, line) => {
    if (prop !== 'outline' && prop !== 'outline-color' && prop !== 'outline-width') return;
    if (/^(?:none|0)$/i.test(val)) return;
    if (prop === 'outline') {
      const hasWidth = /var\(--(?:focus-ring|active-outline)-width\)/.test(val);
      const hasColor = /var\(--(?:focus-ring(?:-on-forest)?|active-outline-color)\)/.test(val);
      if (!hasWidth || !hasColor) {
        violations.push(`${file}:${line}: raw focus outline "${prop}: ${val}"; use --focus-ring-width and --focus-ring / --focus-ring-on-forest`);
      }
      return;
    }
    if (prop === 'outline-color' && !/^var\(--focus-ring(?:-on-forest)?\)$/.test(val)) {
      violations.push(`${file}:${line}: raw outline-color "${val}"; use var(--focus-ring) or var(--focus-ring-on-forest)`);
    }
    if (prop === 'outline-width' && val !== 'var(--focus-ring-width)') {
      violations.push(`${file}:${line}: raw outline-width "${val}"; use var(--focus-ring-width)`);
    }
  });

  // Reject raw elevation, ring, and glow box-shadow literals
  scanDeclarations(withoutComments, (prop, val, line) => {
    if (prop !== 'box-shadow') return;
    const clean = val.replace(/\s+/g, ' ');
    if (/^none$/i.test(clean)) return;
    const isTokenizedShadow = /^(?:var\(--(?:shadow|ring|glow)-[a-z0-9-]+\)(?:\s*,\s*var\(--(?:shadow|ring|glow)-[a-z0-9-]+\))*|0 0 0 var\(--focus-ring-offset\) var\(--focus-ring-on-forest\))$/i.test(clean);
    if (!isTokenizedShadow) {
      violations.push(`${file}:${line}: raw box-shadow "${clean}"; use --shadow-*, --ring-*, or --glow-* tokens`);
    }
  });

  // Preserve global @media (prefers-reduced-motion: reduce) 0.01ms safeguard
  const cssForMotion = stripCssBlocks(withoutComments, /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/i);
  scanDeclarations(cssForMotion, (prop, val, line) => {
    if (!/^(?:transition|animation)(?:-duration|-timing-function)?$/.test(prop)) return;
    const clean = val.replace(/\s+/g, ' ');
    if (/^none$/i.test(clean)) return;
    const withoutVars = clean.replace(/var\([^)]+\)/g, '');
    if (/\d+(?:\.\d+)?m?s\b/i.test(withoutVars) || /cubic-bezier\(|linear\b|ease(?:-in|-out|-in-out)?\b/i.test(withoutVars)) {
      violations.push(`${file}:${line}: raw motion timing "${prop}: ${clean}"; use --t-* and --ease-out tokens`);
    }
  });

  return violations;
}

test('active web stylesheets contain zero raw focus outlines, elevation/ring/glow shadows, or motion timing literals', () => {
  const cssFiles = walkFiles('src', (file) => file.endsWith('.css') && !EXCLUDED_WEB_CSS.has(file)).sort();
  const violations = [];
  for (const file of cssFiles) {
    violations.push(...findNonColorTokenBypasses(file, readFileSync(file, 'utf8')));
  }
  assert.deepEqual(violations, [], `Found non-color token bypass(es):\n${violations.join('\n')}`);
});

test('non-color token bypass guard rejects hardcoded shadows, outline colors, and motion curves', () => {
  const badShadow = findNonColorTokenBypasses('test.css', '.card { box-shadow: 0 8px 24px rgba(13, 36, 28, 0.08); }');
  assert.equal(badShadow.length, 1);
  assert.match(badShadow[0], /raw box-shadow/);

  const badOutline = findNonColorTokenBypasses('test.css', '.btn:focus-visible { outline: 2px solid var(--accent); }');
  assert.equal(badOutline.length, 1);
  assert.match(badOutline[0], /raw focus outline/);

  const badMotion = findNonColorTokenBypasses('test.css', '.panel { transition: transform 280ms cubic-bezier(0.22, 1, 0.36, 1); }');
  assert.equal(badMotion.length, 1);
  assert.match(badMotion[0], /raw motion timing/);

  const validForcedColors = findNonColorTokenBypasses(
    'test.css',
    '@media (forced-colors: active) { .link:focus-visible { outline: 2px solid Highlight; } }'
  );
  assert.deepEqual(validForcedColors, []);

  const validReducedMotion = findNonColorTokenBypasses(
    'test.css',
    '@media (prefers-reduced-motion: reduce) { * { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; } }'
  );
  assert.deepEqual(validReducedMotion, []);
});

test('iOS elevation uses pure black shadowColor in dark mode and forest shadowColor in light mode', () => {
  for (const level of ['raised', 'floating', 'sheet']) {
    const darkStyle = resolveElevationStyle(level, 'dark', 'ios');
    const lightStyle = resolveElevationStyle(level, 'light', 'ios');
    assert.equal(darkStyle.shadowColor, '#000000', `iOS dark ${level} elevation must use #000000 shadowColor`);
    assert.equal(lightStyle.shadowColor, brandSwatches.forest, `iOS light ${level} elevation must use brandSwatches.forest`);
    assert.equal(darkStyle.shadowOpacity, f.elevation[level].ios.opacityDark);
    assert.equal(lightStyle.shadowOpacity, f.elevation[level].ios.opacityLight);
  }
  assert.deepEqual(resolveElevationStyle('flat', 'dark', 'ios'), {});
  assert.deepEqual(resolveElevationStyle('floating', 'dark', 'android'), { elevation: f.elevation.floating.android });
  assert.deepEqual(resolveElevationStyle('floating', 'dark', 'web'), { boxShadow: f.elevation.floating.webDark });

  const mobileTokens = readFileSync('apps/mobile/src/theme/tokens.ts', 'utf8');
  assert.match(
    mobileTokens,
    /export function getElevationStyle[\s\S]*?resolveElevationStyle\(/,
    'apps/mobile/src/theme/tokens.ts getElevationStyle must delegate to resolveElevationStyle'
  );
});


const toKebab = (name) => name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

function parseDefinedTokens(css) {
  const defined = new Set();
  for (const block of css.matchAll(/(?::root|\[data-theme='dark'\])\s*\{([^}]+)\}/g)) {
    for (const decl of block[1].matchAll(/(--[a-z0-9-]+)\s*:/gi)) {
      defined.add(decl[1]);
    }
  }
  return defined;
}

function assertTypographyCssCoverage(css, typography) {
  const defined = parseDefinedTokens(css);
  assert.ok(defined.has('--text-sm'), 'tokens.css must preserve backward-compatible --text-sm alias');
  assert.doesNotMatch(css, /\.va-type-/, 'tokens.css must not emit unused .va-type-* utility classes');

  for (const role of Object.keys(typography)) {
    const slug = toKebab(role);
    for (const prop of [`--text-${slug}`, `--leading-${slug}`, `--tracking-${slug}`, `--weight-${slug}`]) {
      assert.ok(defined.has(prop), `tokens.css is missing typography variable ${prop} for role "${role}"`);
    }
  }
}

function findUndefinedCssTokenRefs(definedTokens, entries) {
  const localDefined = new Set();
  const refs = [];
  for (const { file, content } of entries) {
    const stripped = content.replace(/\/\*[\s\S]*?\*\//g, '');
    if (file.endsWith('.css')) {
      for (const m of stripped.matchAll(/(?:^|[;{\s])(--[a-z0-9-]+)\s*:/gi)) {
        localDefined.add(m[1]);
      }
    } else {
      for (const m of stripped.matchAll(/['"](--[a-z0-9-]+)['"]\s*:/gi)) {
        localDefined.add(m[1]);
      }
      for (const m of stripped.matchAll(/setProperty\(\s*['"](--[a-z0-9-]+)['"]/gi)) {
        localDefined.add(m[1]);
      }
    }
    for (const m of stripped.matchAll(/var\(\s*(--[a-z0-9-]+)/gi)) {
      refs.push({ file, token: m[1] });
    }
  }
  return refs.filter(({ token }) => !definedTokens.has(token) && !localDefined.has(token));
}

// Cross-platform tokens intentionally emitted in src/styles/tokens.css for native/web parity
// even when not yet directly referenced outside tokens.css. Adopting any token below stays green.
const RESERVED_CROSS_PLATFORM_TOKENS = new Set([
  '--fire-on-forest',
  '--danger-on-forest',
  '--state-danger-soft',
  '--brand-clay-soft',
  '--brand-gold-soft',
  '--gold-on-forest',
  '--surface-on-forest',
  '--ripple',
  '--shadow-sheet',
  '--glow-scan-line',
  '--t-ambient-slow',
  '--scrim-photo-bottom',
  '--z-base',
  '--z-sticky',
  '--icon-xs',
  '--icon-sm',
  '--icon-md',
  '--icon-lg',
  '--icon-xl',
  '--icon-display',
  '--icon-stroke-default',
  '--icon-stroke-emphasis',
  '--scrim-subtle',
  '--scrim-medium',
  // Typography custom properties emitted for cross-platform role parity (previously masked by .va-type-* self-references)
  '--text-hero',
  '--leading-hero',
  '--tracking-hero',
  '--weight-hero',
  '--tracking-body',
  '--weight-body',
  '--text-body-strong',
  '--leading-body-strong',
  '--tracking-body-strong',
  '--weight-body-strong',
  '--leading-measure',
  '--tracking-measure',
  '--weight-measure',
  '--text-small',
  '--tracking-small',
  '--text-label',
  '--tracking-label',
  '--tracking-caption',
  '--leading-phonetic',
  '--leading-numeric',
  '--tracking-numeric',
  '--weight-numeric',
  '--weight-timer-compact',
]);

test('generated tokens.css covers all 13 typography roles with custom properties and zero .va-type-* utilities', () => {
  const css = readFileSync('src/styles/tokens.css', 'utf8');
  assert.equal(Object.keys(f.typography).length, 13);
  assertTypographyCssCoverage(css, f.typography);

  // Negative fixture: omitting a role variable must fail coverage verification
  const missingRoleCss = css.replace(/^\s*--text-label:.*$/m, '');
  assert.throws(
    () => assertTypographyCssCoverage(missingRoleCss, f.typography),
    /missing typography variable --text-label/
  );

  // Negative fixture: re-introducing an unused .va-type-* utility class must fail coverage verification
  const withUtilityCss = `${css}\n.va-type-body { font-size: var(--text-body); }\n`;
  assert.throws(
    () => assertTypographyCssCoverage(withUtilityCss, f.typography),
    /must not emit unused \.va-type-\* utility classes/
  );
});

test('src/ has zero undefined CSS custom property references and explicitly tracks unused generated tokens', () => {
  const tokensCss = readFileSync('src/styles/tokens.css', 'utf8');
  const definedTokens = parseDefinedTokens(tokensCss);
  const srcFiles = walkFiles(
    'src',
    (file) => /\.(?:css|ts|tsx)$/.test(file) && file !== 'src/styles/tokens.css'
  );
  const entries = srcFiles.map((file) => ({ file, content: readFileSync(file, 'utf8') }));

  const undefinedRefs = findUndefinedCssTokenRefs(definedTokens, entries);
  assert.deepEqual(
    undefinedRefs,
    [],
    `Undefined CSS custom property reference(s) in src/: ${undefinedRefs.map((r) => `${r.file}:${r.token}`).join(', ')}`
  );

  // Negative fixture: an undefined --text-h3 reference must be caught
  const fixtureUndefined = findUndefinedCssTokenRefs(definedTokens, [
    { file: 'src/components/Fixture.css', content: '.dialog h2 { font-size: var(--text-h3, 1.35rem); }' },
  ]);
  assert.deepEqual(fixtureUndefined, [{ file: 'src/components/Fixture.css', token: '--text-h3' }]);

  // Track unused generated tokens: every token in tokens.css must be referenced in src/
  // or explicitly documented as cross-platform reserved.
  const referencedInSrc = new Set();
  for (const { content } of entries) {
    for (const m of content.matchAll(/var\(\s*(--[a-z0-9-]+)/gi)) {
      referencedInSrc.add(m[1]);
    }
  }
  const untrackedUnused = [...definedTokens].filter(
    (token) =>
      !referencedInSrc.has(token) &&
      !RESERVED_CROSS_PLATFORM_TOKENS.has(token)
  );
  assert.deepEqual(
    untrackedUnused,
    [],
    `Untracked unused generated token(s) in src/styles/tokens.css: ${untrackedUnused.join(', ')}`
  );
});

test('primary, secondary, and on-forest buttons define unified disabled rules and selected controls use semantic tokens', () => {
  const globalCss = readFileSync('src/styles/global.css', 'utf8');

  assert.match(
    globalCss,
    /\.btn-primary:disabled,\s*\.btn-primary\[aria-disabled='true'\]\s*\{[^}]*background-color:\s*var\(--disabled-surface\)[^}]*border-color:\s*var\(--disabled-border\)[^}]*color:\s*var\(--disabled-ink\)[^}]*opacity:\s*var\(--disabled-opacity\)[^}]*cursor:\s*not-allowed[^}]*transform:\s*none/s,
    'global.css must define unified :disabled and [aria-disabled="true"] rules for .btn-primary using semantic disabled tokens'
  );

  assert.match(
    globalCss,
    /\.btn-secondary:disabled,\s*\.btn-secondary\[aria-disabled='true'\]\s*\{[^}]*background-color:\s*var\(--disabled-surface\)[^}]*border-color:\s*var\(--disabled-border\)[^}]*color:\s*var\(--disabled-ink\)[^}]*opacity:\s*var\(--disabled-opacity\)[^}]*cursor:\s*not-allowed[^}]*transform:\s*none/s,
    'global.css must define unified :disabled and [aria-disabled="true"] rules for .btn-secondary using semantic disabled tokens'
  );

  assert.match(
    globalCss,
    /\.section-forest\s+\.btn-primary:disabled[\s\S]*?\.kit-edit-hero\s+\.btn-secondary\[aria-disabled='true'\]\s*\{[^}]*color:\s*var\(--disabled-ink-on-forest\)[^}]*opacity:\s*var\(--disabled-opacity\)[^}]*cursor:\s*not-allowed/s,
    'global.css must define on-forest disabled rules for .btn-primary and .btn-secondary'
  );

  const atlasViewCss = readFileSync('src/components/AtlasView.css', 'utf8');
  assert.match(
    atlasViewCss,
    /\.atlas-lens-btn\.active\s*\{[^}]*background-color:\s*var\(--selected-surface-on-forest\)[^}]*color:\s*var\(--selected-ink-on-forest\)/s,
    'AtlasView.css .atlas-lens-btn.active must use semantic on-forest selected tokens instead of hardcoded #d43e1c'
  );

  const cssFiles = [];
  const walkCss = (dir, relDir = 'src') => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = join(dir, entry.name);
      const relPath = `${relDir}/${entry.name}`;
      if (entry.isDirectory()) {
        walkCss(fullPath, relPath);
      } else if (entry.isFile() && entry.name.endsWith('.css') && relPath !== 'src/styles/tokens.css') {
        cssFiles.push(relPath);
      }
    }
  };
  walkCss('src');
  cssFiles.sort((a, b) => a.localeCompare(b));
  assert.ok(cssFiles.length > 5, `Expected recursive CSS walk to scan more than 5 stylesheets, found ${cssFiles.length}`);

  for (const file of cssFiles) {
    const css = readFileSync(file, 'utf8');
    for (const block of css.matchAll(/([^{}]*(?::disabled|\[aria-disabled=['"]true['"]\])[^{}]*)\{([^{}]+)\}/g)) {
      const selector = block[1].trim();
      const body = block[2];
      assert.doesNotMatch(
        body,
        /opacity\s*:\s*0?\.\d+/,
        `${file} disabled selector "${selector}" must use var(--disabled-opacity) instead of a literal opacity`
      );
      assert.doesNotMatch(
        body,
        /cursor\s*:\s*default/,
        `${file} disabled selector "${selector}" must use cursor: not-allowed instead of cursor: default`
      );
    }
  }
});

test('high-contrast, forced-colors, and print palettes enforce 58-key parity, contrast, monotonic borders, and generated CSS blocks', () => {
  const expectedKeys = Object.keys(cssColorNames).sort();
  assert.equal(expectedKeys.length, 58, 'cssColorNames must define 58 semantic color keys');

  assert.deepEqual(
    Object.keys(highContrastPalettes.light).sort(),
    expectedKeys,
    'highContrastPalettes.light must define all 58 DesignPalette keys'
  );
  assert.deepEqual(
    Object.keys(highContrastPalettes.dark).sort(),
    expectedKeys,
    'highContrastPalettes.dark must define all 58 DesignPalette keys'
  );
  assert.deepEqual(
    Object.keys(forcedColorsTokens).sort(),
    expectedKeys,
    'forcedColorsTokens must define all 58 DesignPalette keys'
  );
  assert.deepEqual(
    Object.keys(printPalette).sort(),
    expectedKeys,
    'printPalette must define all 58 DesignPalette keys'
  );

  const textPairs = [
    ['textPrimary', 'bgPage'],
    ['textMuted', 'bgPage'],
    ['textPrimary', 'bgSurface'],
    ['textMuted', 'bgSurface'],
    ['textPrimary', 'bgPaper'],
    ['textMuted', 'bgPaper'],
    ['textPrimary', 'bgElevated'],
    ['textPrimary', 'surfaceTinted'],
    ['accentInk', 'accent'],
    ['accentInk', 'accentHover'],
    ['accent', 'bgPage'],
    ['accent', 'bgSurface'],
    ['textOnForest', 'bgForest'],
    ['textOnForestMuted', 'bgForest'],
    ['accentOnForest', 'bgForest'],
    ['focusRing', 'bgPage'],
    ['focusRing', 'bgSurface'],
    ['focusRingOnForest', 'bgForest'],
    ['disabledInk', 'disabledSurface'],
    ['disabledInk', 'bgSurface'],
    ['disabledInkOnForest', 'bgForest'],
    ['disabledInkOnForest', 'bgForestElevated'],
  ];

  const aaaStatusAndSelectedPairs = [
    ['measureInk', 'bgSurface'],
    ['measureInk', 'bgPage'],
    ['measureInkOnForest', 'bgForest'],
    ['fresh', 'bgSurface'],
    ['fresh', 'bgPage'],
    ['freshOnForest', 'bgForest'],
    ['fire', 'bgSurface'],
    ['fireOnForest', 'bgForest'],
    ['danger', 'bgSurface'],
    ['dangerOnForest', 'bgForest'],
    ['clay', 'bgSurface'],
    ['gold', 'bgSurface'],
    ['goldOnForest', 'bgForest'],
    ['selectedInk', 'selectedSurface'],
    ['selectedInkOnForest', 'selectedSurfaceOnForest'],
  ];

  const tintedPairs = [
    ['accent', 'accentSoft'],
    ['measureInk', 'measureChangedBg'],
    ['fresh', 'freshSoft'],
    ['fire', 'fireSoft'],
    ['danger', 'dangerSoft'],
    ['clay', 'claySoft'],
    ['gold', 'goldSoft'],
  ];

  const borderPairs = [
    ['borderHairline', 'bgPage'],
    ['borderHairline', 'bgSurface'],
    ['borderHairline', 'bgElevated'],
    ['borderSubtle', 'bgPage'],
    ['borderSubtle', 'bgSurface'],
    ['borderSubtle', 'bgElevated'],
    ['borderStrong', 'bgPage'],
    ['borderStrong', 'bgSurface'],
    ['borderControl', 'bgPage'],
    ['borderControl', 'bgSurface'],
    ['borderControl', 'bgElevated'],
    ['borderOnForest', 'bgForest'],
    ['selectedSurface', 'bgPage'],
    ['selectedSurface', 'bgSurface'],
    ['selectedSurface', 'bgPaper'],
    ['selectedSurface', 'surfaceTinted'],
    ['selectedSurface', 'bgElevated'],
    ['selectedBorder', 'bgPage'],
    ['selectedBorder', 'bgSurface'],
    ['selectedBorder', 'bgPaper'],
    ['selectedBorder', 'surfaceTinted'],
    ['selectedBorder', 'bgElevated'],
    ['borderControlOnForest', 'bgForest'],
    ['borderControlOnForest', 'bgForestElevated'],
    ['disabledBorder', 'bgSurface'],
    ['disabledBorder', 'disabledSurface'],
  ];

  for (const mode of ['light', 'dark']) {
    const p = highContrastPalettes[mode];
    for (const [fg, bg] of textPairs) {
      const ratio = contrastRatio(p[fg], p[bg]);
      assert.ok(ratio >= 4.5, `highContrast.${mode}: ${fg} on ${bg} = ${ratio.toFixed(2)} (< 4.5)`);
    }
    for (const [fg, bg] of aaaStatusAndSelectedPairs) {
      const ratio = contrastRatio(p[fg], p[bg]);
      assert.ok(ratio >= 7.0, `highContrast.${mode}: ${fg} on ${bg} = ${ratio.toFixed(2)} (< 7.0)`);
    }
    for (const [fg, softBg] of tintedPairs) {
      const surfaceRatio = contrastRatio(p[fg], p[softBg], p.bgSurface);
      assert.ok(
        surfaceRatio >= 4.5,
        `highContrast.${mode}: ${fg} on ${softBg} over bgSurface = ${surfaceRatio.toFixed(2)} (< 4.5)`
      );
      const paperRatio = contrastRatio(p[fg], p[softBg], p.bgPaper);
      assert.ok(
        paperRatio >= 4.5,
        `highContrast.${mode}: ${fg} on ${softBg} over bgPaper = ${paperRatio.toFixed(2)} (< 4.5)`
      );
    }
    for (const [border, bg] of borderPairs) {
      const ratio = contrastRatio(p[border], p[bg]);
      assert.ok(ratio >= 3.0, `highContrast.${mode}: ${border} on ${bg} = ${ratio.toFixed(2)} (< 3.0)`);
    }
    assert.ok(
      Number(p.disabledOpacity) >= 0.75,
      `highContrast.${mode}: disabledOpacity must be >= 0.75, got ${p.disabledOpacity}`
    );

    // Monotonic border contrast ordering: borderControl >= borderSubtle >= borderHairline
    for (const surface of ['bgSurface', 'bgElevated']) {
      const hairlineRatio = contrastRatio(p.borderHairline, p[surface]);
      const subtleRatio = contrastRatio(p.borderSubtle, p[surface]);
      const controlRatio = contrastRatio(p.borderControl, p[surface]);
      assert.ok(
        subtleRatio >= hairlineRatio,
        `highContrast.${mode}: borderSubtle (${subtleRatio.toFixed(2)}) must be >= borderHairline (${hairlineRatio.toFixed(2)}) on ${surface}`
      );
      assert.ok(
        controlRatio >= subtleRatio,
        `highContrast.${mode}: borderControl (${controlRatio.toFixed(2)}) must be >= borderSubtle (${subtleRatio.toFixed(2)}) on ${surface}`
      );
    }
  }

  const allowedSystemColors = new Set([
    'Canvas',
    'CanvasText',
    'ButtonFace',
    'ButtonText',
    'Highlight',
    'HighlightText',
    'SelectedItem',
    'SelectedItemText',
    'GrayText',
    'LinkText',
  ]);
  const forcedColorsOverlayKeys = new Set(['scrimSubtle', 'scrimMedium', 'scrimDark', 'ripple']);

  assert.equal(forcedColorsTokens.disabledOpacity, '1', 'forcedColorsTokens.disabledOpacity must be "1"');
  assert.equal(forcedColorsTokens.selectedSurface, 'SelectedItem');
  assert.equal(forcedColorsTokens.selectedInk, 'SelectedItemText');
  assert.equal(forcedColorsTokens.selectedBorder, 'SelectedItem');
  assert.equal(forcedColorsTokens.selectedSurfaceOnForest, 'SelectedItem');
  assert.equal(forcedColorsTokens.selectedInkOnForest, 'SelectedItemText');
  assert.equal(forcedColorsTokens.disabledSurface, 'Canvas');
  assert.equal(forcedColorsTokens.disabledBorder, 'GrayText');
  assert.equal(forcedColorsTokens.disabledInk, 'GrayText');
  assert.equal(forcedColorsTokens.disabledInkOnForest, 'GrayText');
  for (const key of ['borderControl', 'borderControlOnForest']) {
    assert.ok(
      forcedColorsTokens[key] === 'CanvasText' || forcedColorsTokens[key] === 'ButtonText',
      `forcedColorsTokens.${key} must use CanvasText or ButtonText, got "${forcedColorsTokens[key]}"`
    );
  }
  for (const [key, value] of Object.entries(forcedColorsTokens)) {
    if (key === 'disabledOpacity') continue;
    if (forcedColorsOverlayKeys.has(key)) {
      assert.ok(
        value === 'transparent' || value === 'Canvas',
        `forcedColorsTokens.${key} must use transparent or Canvas, got "${value}"`
      );
      continue;
    }
    assert.ok(allowedSystemColors.has(value), `forcedColorsTokens.${key} must use a CSS system color keyword, got "${value}"`);
  }
  assert.equal(activeStateTokens.forcedColors['active-border-color'], 'Highlight');
  assert.equal(activeStateTokens.forcedColors['active-indicator-color'], 'Highlight');

  // Monochrome print palette validation
  const printSurfaceKeys = [
    'bgPage', 'bgSurface', 'bgPaper', 'bgElevated', 'surfaceTinted', 'bgInteractive',
    'bgForest', 'bgForestElevated', 'surfaceOnForest', 'headerScrolled',
    'disabledSurface', 'selectedSurface', 'selectedSurfaceOnForest',
  ];
  for (const key of printSurfaceKeys) {
    assert.equal(printPalette[key], '#FFFFFF', `printPalette.${key} must be #FFFFFF, got "${printPalette[key]}"`);
  }
  const printInkKeys = [
    'textPrimary', 'textMuted', 'textOnForest', 'textOnForestMuted',
    'accent', 'accentHover', 'accentInk', 'accentOnForest',
    'measureInk', 'measureInkOnForest', 'fresh', 'freshOnForest',
    'fire', 'fireOnForest', 'danger', 'dangerOnForest',
    'clay', 'gold', 'goldOnForest', 'focusRing', 'focusRingOnForest',
    'selectedInk', 'selectedInkOnForest',
  ];
  for (const key of printInkKeys) {
    assert.equal(printPalette[key], '#171717', `printPalette.${key} must be #171717, got "${printPalette[key]}"`);
  }
  assert.equal(printPalette.disabledOpacity, '1', 'printPalette.disabledOpacity must be "1"');
  for (const key of ['disabledInk', 'disabledInkOnForest']) {
    const ratio = contrastRatio(printPalette[key], '#FFFFFF');
    assert.ok(ratio >= 4.5, `printPalette.${key} on #FFFFFF = ${ratio.toFixed(2)} (< 4.5)`);
  }
  for (const key of ['borderControl', 'borderControlOnForest', 'selectedBorder']) {
    const ratio = contrastRatio(printPalette[key], '#FFFFFF');
    assert.ok(ratio >= 3.0, `printPalette.${key} on #FFFFFF = ${ratio.toFixed(2)} (< 3.0)`);
  }
  for (const [key, value] of Object.entries(printPalette)) {
    assert.notEqual(value.toUpperCase(), '#0D241C', `printPalette.${key} must not use dark forest #0D241C`);
    assert.notEqual(value.toUpperCase(), '#F17857', `printPalette.${key} must not use vermilion #F17857`);
    if (value.startsWith('#')) {
      const { r, g, b } = parseRgb(value);
      assert.ok(r === g && g === b, `printPalette.${key} (${value}) must be monochrome grayscale`);
    }
  }

  const css = readFileSync('src/styles/tokens.css', 'utf8');
  const hcBlock = css.match(/@media\s*\(prefers-contrast:\s*more\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? '';
  const hcLightBlock = hcBlock.match(/:root\s*\{([^}]+)\}/)?.[1] ?? '';
  const hcDarkBlock = hcBlock.match(/\[data-theme='dark'\]\s*\{([^}]+)\}/)?.[1] ?? '';
  const fcBlock = css.match(/@media\s*\(forced-colors:\s*active\)\s*\{[\s\S]*?\{([^}]+)\}\s*\}/)?.[1] ?? '';
  const printBlock = css.match(/@media\s+print\s*\{[\s\S]*?\{([^}]+)\}\s*\}/)?.[1] ?? '';

  assert.ok(hcLightBlock.length > 0, 'tokens.css must emit :root inside @media (prefers-contrast: more)');
  assert.ok(hcDarkBlock.length > 0, "tokens.css must emit [data-theme='dark'] inside @media (prefers-contrast: more)");
  assert.ok(fcBlock.length > 0, 'tokens.css must emit @media (forced-colors: active)');
  assert.ok(printBlock.length > 0, 'tokens.css must emit @media print');

  for (const cssVar of Object.values(cssColorNames)) {
    assert.ok(hcLightBlock.includes(`--${cssVar}:`), `tokens.css high-contrast light missing --${cssVar}`);
    assert.ok(hcDarkBlock.includes(`--${cssVar}:`), `tokens.css high-contrast dark missing --${cssVar}`);
    assert.ok(fcBlock.includes(`--${cssVar}:`), `tokens.css forced-colors missing --${cssVar}`);
    assert.ok(printBlock.includes(`--${cssVar}:`), `tokens.css print missing --${cssVar}`);
  }
  for (const shadowVar of ['--shadow-raised', '--shadow-floating', '--shadow-sheet']) {
    assert.ok(printBlock.includes(`${shadowVar}: none;`), `tokens.css print missing ${shadowVar}: none;`);
  }

  const globalCss = readFileSync('src/styles/global.css', 'utf8');
  const globalPrintIdx = globalCss.indexOf('@media print');
  assert.ok(globalPrintIdx !== -1, 'global.css must retain @media print layout and chrome-hiding rules');
  const globalPrintBlock = globalCss.slice(globalPrintIdx);
  assert.doesNotMatch(
    globalPrintBlock,
    /--(?:bg|text|border|selected|disabled|shadow)-[a-z0-9-]+\s*:/,
    'global.css @media print must not duplicate palette or shadow custom property declarations from tokens.css'
  );
});



test('pill radius token is exposed in TS and CSS and no hardcoded 999px/999 pill radii remain', () => {
  assert.equal(f.radius.pill, 999);
  const tokensCss = readFileSync('src/styles/tokens.css', 'utf8');
  assert.match(tokensCss, /--radius-pill:\s*999px;/);

  const webCssFiles = walkFiles('src', (file) => file.endsWith('.css') && file !== 'src/styles/tokens.css');
  for (const file of webCssFiles) {
    const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(
      css,
      /border(?:-[a-z]+)*-radius\s*:\s*[^;]*\b999px\b/i,
      `${file} must use var(--radius-pill) instead of hardcoded 999px`
    );
  }

  const mobileTsxFiles = [
    ...walkFiles('apps/mobile/app', (file) => file.endsWith('.tsx')),
    ...walkFiles('apps/mobile/src', (file) => file.endsWith('.tsx')),
  ];
  for (const file of mobileTsxFiles) {
    const src = readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(
      src,
      /\bborder(?:[A-Z][a-zA-Z]*)?Radius\s*:\s*999\b/,
      `${file} must use designFoundations.radius.pill instead of hardcoded 999`
    );
  }
});

function assertDesignSystemDocSync(doc, typography, designCheckCommand) {
  for (const role of Object.keys(typography)) {
    const escapedRole = role.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.match(
      doc,
      new RegExp(`\`${escapedRole}\``),
      `docs/DESIGN_SYSTEM.md is missing typography role "${role}"`
    );
  }

  const checkScripts = [...new Set([...designCheckCommand.matchAll(/scripts\/([\w.-]+\.mjs)/g)].map((m) => m[1]))];
  assert.ok(checkScripts.length > 0, 'package.json design:check must invoke at least one script');
  for (const scriptName of checkScripts) {
    const escapedScript = scriptName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.match(
      doc,
      new RegExp(`\\b${escapedScript}\\b`),
      `docs/DESIGN_SYSTEM.md is missing design:check script "${scriptName}"`
    );
  }
}

test('docs/DESIGN_SYSTEM.md stays in sync with typography roles and package.json design:check scripts', () => {
  const doc = readFileSync('docs/DESIGN_SYSTEM.md', 'utf8');
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  const designCheckCommand = pkg.scripts?.['design:check'] ?? '';

  assertDesignSystemDocSync(doc, f.typography, designCheckCommand);

  // Negative fixture: omitting a typography role must fail doc-sync verification
  const missingRoleDoc = doc.replace(/`timerCompact`/g, '`removedRole`');
  assert.throws(
    () => assertDesignSystemDocSync(missingRoleDoc, f.typography, designCheckCommand),
    /missing typography role "timerCompact"/
  );

  // Negative fixture: omitting a design:check script must fail doc-sync verification
  const missingScriptDoc = doc.replace(/web-toggle-group-check\.mjs/g, 'removed-check.mjs');
  assert.throws(
    () => assertDesignSystemDocSync(missingScriptDoc, f.typography, designCheckCommand),
    /missing design:check script "web-toggle-group-check\.mjs"/
  );
});

test('mobile theme exposes numeric disabledOpacity, controls reject hardcoded disabled opacity literals, and AdaptiveButton uses AdaptivePressable and icon size tokens', () => {
  for (const mode of ['light', 'dark']) {
    const parsed = Number(designPalettes[mode].disabledOpacity);
    assert.equal(parsed, 0.48, `designPalettes.${mode}.disabledOpacity must parse to 0.48`);
  }

  const mobileTokensSrc = readFileSync('apps/mobile/src/theme/tokens.ts', 'utf8');
  assert.match(
    mobileTokensSrc,
    /disabledOpacity\s*:\s*number\b/,
    'apps/mobile/src/theme/tokens.ts must type VaDunuNativePalette.disabledOpacity as number'
  );
  assert.match(
    mobileTokensSrc,
    /disabledOpacity\s*:\s*Number\(\s*palette\.disabledOpacity\s*\)/,
    'apps/mobile/src/theme/tokens.ts must parse disabledOpacity numerically from palette.disabledOpacity'
  );

  const mobileSourceFiles = [
    ...walkFiles('apps/mobile/app', (file) => file.endsWith('.ts') || file.endsWith('.tsx')),
    ...walkFiles('apps/mobile/src', (file) => file.endsWith('.ts') || file.endsWith('.tsx')),
  ];
  for (const file of mobileSourceFiles) {
    const src = readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    assert.doesNotMatch(
      src,
      /\bopacity\s*:\s*(?:!?\s*)?(?:disabled|unavailable)\s*\?\s*(?:1\s*:\s*)?0?\.\d+/,
      `${file} must use t.disabledOpacity instead of a hardcoded disabled opacity literal`
    );
  }

  const primitivesSrc = readFileSync('apps/mobile/src/components/NativePrimitives.tsx', 'utf8');
  const buttonStart = primitivesSrc.indexOf('export function AdaptiveButton(');
  const buttonEnd = primitivesSrc.indexOf('export interface AdaptiveSegmentedControlProps');
  assert.ok(buttonStart !== -1 && buttonEnd > buttonStart, 'Unable to locate AdaptiveButton in NativePrimitives.tsx');
  const buttonBody = primitivesSrc.slice(buttonStart, buttonEnd);

  assert.match(
    buttonBody,
    /<AdaptivePressable\b/,
    'AdaptiveButton must compose AdaptivePressable instead of raw Pressable'
  );
  assert.doesNotMatch(
    buttonBody,
    /<Pressable\b/,
    'AdaptiveButton must not render a raw Pressable'
  );
  assert.doesNotMatch(
    buttonBody,
    /IS_IOS\s*&&\s*pressed/,
    'AdaptiveButton must not gate pressed opacity behind IS_IOS'
  );
  assert.match(
    buttonBody,
    /opacity\s*:\s*unavailable\s*\?\s*t\.disabledOpacity\s*:\s*1/,
    'AdaptiveButton must apply t.disabledOpacity when unavailable'
  );
  assert.match(
    buttonBody,
    /const\s+iconSize\s*=\s*size\s*===\s*['"]sm['"]\s*\?\s*designFoundations\.icon\.size\.md\s*:\s*designFoundations\.icon\.size\.lg\s*;/,
    'AdaptiveButton must map iconSize to designFoundations.icon.size.md and designFoundations.icon.size.lg'
  );
  assert.doesNotMatch(
    buttonBody,
    /\biconSize\s*=\s*[^;]*\b\d+\b/,
    'AdaptiveButton must not hardcode raw numeric iconSize literals'
  );
  assert.doesNotMatch(
    buttonBody,
    /<Ionicons[^>]*\bsize=\{\s*\d+\s*\}/,
    'AdaptiveButton Ionicons must not hardcode raw numeric size literals'
  );

  for (const mode of ['light', 'dark']) {
    const p = designPalettes[mode];
    const onForestRatio = contrastRatio(p.accentOnForest, p.bgForestElevated);
    assert.ok(
      onForestRatio >= 4.5,
      `${mode}: AdaptiveBadge onForest (accentOnForest on bgForestElevated) = ${onForestRatio.toFixed(2)} (< 4.5)`
    );
    const clayOnElevatedRatio = contrastRatio(p.clay, p.claySoft, p.bgElevated);
    assert.ok(
      clayOnElevatedRatio >= 4.5,
      `${mode}: AdaptiveBadge clay on bgElevated = ${clayOnElevatedRatio.toFixed(2)} (< 4.5)`
    );
  }
});
