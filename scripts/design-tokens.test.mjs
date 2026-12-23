import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  designPalettes,
  designFoundations as f,
  cssColorNames,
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

test('shared native design-system components use semantic tokens instead of hard-coded hex colors', () => {
  const guardedFiles = [
    'apps/mobile/src/components/NativePrimitives.tsx',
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

  for (const [role, spec] of Object.entries(typography)) {
    const slug = toKebab(role);
    for (const prop of [`--text-${slug}`, `--leading-${slug}`, `--tracking-${slug}`, `--weight-${slug}`]) {
      assert.ok(defined.has(prop), `tokens.css is missing typography variable ${prop} for role "${role}"`);
    }

    const utilMatch = css.match(new RegExp(`\\.va-type-${slug}\\s*\\{([^}]+)\\}`));
    assert.ok(utilMatch, `tokens.css is missing atomic typography utility .va-type-${slug}`);
    const body = utilMatch[1];
    const expectedFamily = spec.font.startsWith('display') ? 'var(--font-display)' : 'var(--font-body)';
    assert.match(body, new RegExp(`font-family:\\s*${expectedFamily.replace(/[()]/g, '\\$&')};`));
    assert.match(body, new RegExp(`font-size:\\s*var\\(--text-${slug}\\);`));
    assert.match(body, new RegExp(`line-height:\\s*var\\(--leading-${slug}\\);`));
    assert.match(body, new RegExp(`letter-spacing:\\s*var\\(--tracking-${slug}\\);`));
    assert.match(body, new RegExp(`font-weight:\\s*var\\(--weight-${slug}\\);`));
    if (spec.tabular) {
      assert.match(body, /font-variant-numeric:\s*tabular-nums;/);
    } else {
      assert.doesNotMatch(body, /font-variant-numeric:\s*tabular-nums;/);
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
  '--brand-clay-soft',
  '--brand-gold-soft',
  '--gold-on-forest',
  '--surface-on-forest',
  '--ripple',
  '--shadow-sheet',
  '--scrim-photo-bottom',
  '--z-base',
  '--z-sticky',
]);

test('generated tokens.css covers all 12 typography roles with variables and .va-type-* utilities', () => {
  const css = readFileSync('src/styles/tokens.css', 'utf8');
  assert.equal(Object.keys(f.typography).length, 12);
  assertTypographyCssCoverage(css, f.typography);

  // Negative fixture: omitting a role variable must fail coverage verification
  const missingRoleCss = css.replace(/^\s*--text-label:.*$/m, '');
  assert.throws(
    () => assertTypographyCssCoverage(missingRoleCss, f.typography),
    /missing typography variable --text-label/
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

  // Track unused generated tokens: every token in tokens.css must be referenced in src/,
  // wired into a generated .va-type-* utility, or explicitly documented as cross-platform reserved.
  const referencedInSrc = new Set();
  for (const { content } of entries) {
    for (const m of content.matchAll(/var\(\s*(--[a-z0-9-]+)/gi)) {
      referencedInSrc.add(m[1]);
    }
  }
  const utilitySection = tokensCss.slice(tokensCss.indexOf('.va-type-'));
  const referencedByUtilities = new Set(
    [...utilitySection.matchAll(/var\(\s*(--[a-z0-9-]+)/gi)].map((m) => m[1])
  );
  const untrackedUnused = [...definedTokens].filter(
    (token) =>
      !referencedInSrc.has(token) &&
      !referencedByUtilities.has(token) &&
      !RESERVED_CROSS_PLATFORM_TOKENS.has(token)
  );
  assert.deepEqual(
    untrackedUnused,
    [],
    `Untracked unused generated token(s) in src/styles/tokens.css: ${untrackedUnused.join(', ')}`
  );
});

