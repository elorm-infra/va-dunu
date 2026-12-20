import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  designPalettes,
  designFoundations as f,
  cssColorNames,
} from '../packages/core/src/design/tokens.ts';
import {
  ALLOWED_BREAKPOINTS,
  checkCssLayers,
  readInvalidBreakpoints,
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
    ['clockLane1Ink', 'clockLane1Bg'],
    ['clockLane2Ink', 'clockLane2Bg'],
    ['clockLane3Ink', 'clockLane3Bg'],
    ['clockLane4Ink', 'clockLane4Bg'],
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
  assert.ok(f.type.body >= 16);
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

function walkCssFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkCssFiles(full));
    else if (entry.name.endsWith('.css')) out.push(full);
  }
  return out.sort();
}

test('CSS layers, canonical breakpoints, dark color-scheme, and domain stylesheet deduplication are enforced', () => {
  const canonicalBreakpoints = Object.values(f.breakpoints).sort((a, b) => a - b);
  assert.deepEqual(
    [...ALLOWED_BREAKPOINTS].sort((a, b) => a - b),
    canonicalBreakpoints,
    'design-drift.mjs ALLOWED_BREAKPOINTS must match packages/core/src/design/tokens.ts'
  );

  const tokensCss = readFileSync('src/styles/tokens.css', 'utf8');
  assert.match(
    tokensCss,
    /^@layer tokens, base, components, features, overrides;$/m,
    'src/styles/tokens.css must declare the canonical @layer cascade order'
  );
  assert.match(
    tokensCss,
    /\[data-theme='dark'\]\s*\{[^}]*color-scheme:\s*dark;/s,
    'src/styles/tokens.css must set color-scheme: dark on [data-theme="dark"]'
  );

  const cssFiles = walkCssFiles('src');
  assert.ok(cssFiles.length > 0, 'Expected CSS files under src/');

  for (const file of cssFiles) {
    const text = readFileSync(file, 'utf8');
    const layerIssues = checkCssLayers(file, text);
    assert.equal(
      layerIssues.length,
      0,
      `Layer violation(s) in ${file}: ${layerIssues.map((i) => `L${i.line} ${i.message}`).join('; ')}`
    );
    const bpIssues = readInvalidBreakpoints(file, text);
    assert.equal(
      bpIssues.length,
      0,
      `Non-canonical breakpoint(s) in ${file}: ${bpIssues.map((i) => `L${i.line} ${i.raw}`).join('; ')}`
    );
  }

  // Ensure zero duplicate top-level single-class selectors across src/styles/*.css
  const styleFiles = walkCssFiles('src/styles').filter((p) => !p.endsWith('tokens.css'));
  const seenSelectors = new Map();
  for (const file of styleFiles) {
    const clean = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    let depth = 0;
    let buf = '';
    for (let i = 0; i < clean.length; i += 1) {
      const ch = clean[i];
      if (ch === '{') {
        if (depth === 1) {
          const sel = buf.trim().replace(/\s+/g, ' ');
          if (/^\.[a-zA-Z0-9_-]+$/.test(sel)) {
            assert.equal(
              seenSelectors.has(sel),
              false,
              `Duplicate top-level single-class selector ${sel} in ${file} (already in ${seenSelectors.get(sel)})`
            );
            seenSelectors.set(sel, file);
          }
        }
        buf = '';
        depth += 1;
      } else if (ch === '}') {
        depth = Math.max(0, depth - 1);
        buf = '';
      } else if (depth === 1) {
        buf += ch;
      }
    }
  }
});

test('shared native design-system components use semantic tokens instead of hard-coded hex colors', () => {
  const guardedFiles = [
    'apps/mobile/src/components/NativePrimitives.tsx',
    'apps/mobile/src/components/NativePatterns.tsx',
    'apps/mobile/src/components/ForgeCommerce.tsx',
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
