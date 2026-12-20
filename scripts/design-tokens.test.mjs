import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  designPalettes,
  designFoundations as f,
  cssColorNames,
} from '../packages/core/src/design/tokens.ts';
import {
  collectInScopeFiles,
  DEFAULT_BASELINE_PATH,
  readLiterals,
} from './design-drift.mjs';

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

test('generated tokens.css has zero duplicate CSS custom property names per rule block', () => {
  const css = readFileSync('src/styles/tokens.css', 'utf8');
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
  assert.equal('type' in f, false, 'Legacy designFoundations.type must be removed');
  assert.ok(f.motion.fast <= f.motion.base);
  assert.ok(f.motion.base <= f.motion.slow);
  assert.ok(f.motion.pressScale > 0.9 && f.motion.pressScale < 1);
  assert.ok(f.focus.width >= 2);
  assert.ok(f.focus.offset >= 2);

  for (const [role, spec] of Object.entries(f.typography)) {
    assert.ok(spec.size >= 13, `Typography role ${role} must be >= 13px (got ${spec.size})`);
    assert.ok(spec.lineHeight >= spec.size, `Typography role ${role} lineHeight must be >= size`);
  }

  for (const tabularRole of ['measure', 'numeric', 'timer']) {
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
});

test('shared primitives and clean UI screens have zero raw color literals, zero brandSwatches imports, and zero legacy typography usage', () => {
  const baseline = JSON.parse(readFileSync(DEFAULT_BASELINE_PATH, 'utf8'));
  const baselineFiles = new Set(Object.keys(baseline.files ?? {}));
  const allUiFiles = collectInScopeFiles();

  const sharedNativePrimitives = [
    'apps/mobile/src/components/NativePrimitives.tsx',
    'apps/mobile/src/components/NativePatterns.tsx',
    'apps/mobile/src/components/ForgeCommerce.tsx',
    'apps/mobile/src/components/NativeHostingWorkspace.tsx',
    'apps/mobile/src/components/NativeCookProfile.tsx',
    'apps/mobile/src/components/NativeHostingPilot.tsx',
    'apps/mobile/src/components/MissingDestination.tsx',
  ];

  // Zero brandSwatches or legacy designFoundations.type usage across all UI files and mobile theme
  for (const file of [...allUiFiles, 'apps/mobile/src/theme/tokens.ts']) {
    const src = readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    assert.equal(
      /\bbrandSwatches\b/.test(src),
      false,
      `Forbidden raw brandSwatches reference found in ${file}`
    );
    assert.equal(
      /\b(?:designFoundations|f)\.type\.[a-zA-Z]+/.test(src),
      false,
      `Forbidden legacy designFoundations.type usage found in ${file}`
    );
  }

  // Zero raw color literals (#hex, rgb/rgba, hsl/hsla) in all shared native primitives
  for (const file of sharedNativePrimitives) {
    const colorLiterals = readLiterals(file, readFileSync(file, 'utf8')).filter(
      (item) => item.rule === 'color'
    );
    assert.equal(
      colorLiterals.length,
      0,
      `Raw color literal(s) found in ${file}: ${colorLiterals.map((c) => `${c.key}=${c.value}@L${c.line}`).join(', ')}`
    );
  }

  // Zero raw color literals across all UI files not grandfathered in the baseline
  for (const file of allUiFiles) {
    if (baselineFiles.has(file)) continue;
    const colorLiterals = readLiterals(file, readFileSync(file, 'utf8')).filter(
      (item) => item.rule === 'color'
    );
    assert.equal(
      colorLiterals.length,
      0,
      `Raw color literal(s) found in clean UI file ${file}: ${colorLiterals.map((c) => `${c.key}=${c.value}@L${c.line}`).join(', ')}`
    );
  }
});
