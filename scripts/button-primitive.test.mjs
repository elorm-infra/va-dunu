import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { designPalettes } from '../packages/core/src/design/tokens.ts';

const repoRoot = resolve(import.meta.dirname, '..');
const tscBin = join(repoRoot, 'node_modules', '.bin', 'tsc');
const tmpRoot = join(repoRoot, 'node_modules', '.tmp');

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

test('web Button renders all variants, aria-busy, disabled state, and inline spinner when loading', async () => {
  const server = await createServer({
    root: repoRoot,
    logLevel: 'silent',
    server: { middlewareMode: true, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const { Button } = await server.ssrLoadModule('/src/components/ui/Button.tsx');

    const variantExpectations = [
      ['primary', 'va-btn--primary'],
      ['secondary', 'va-btn--secondary'],
      ['forest', 'va-btn--forest'],
      ['ghost', 'va-btn--ghost'],
      ['danger', 'va-btn--danger'],
      ['dangerOutline', 'va-btn--danger-outline'],
    ];

    for (const [variant, expectedClass] of variantExpectations) {
      const html = renderToStaticMarkup(createElement(Button, { variant }, 'Action'));
      assert.match(html, new RegExp(`class="[^"]*\\bva-btn\\b[^"]*\\b${expectedClass}\\b`), `variant ${variant}`);
      assert.match(html, /type="button"/, `variant ${variant} defaults to type="button"`);
      assert.doesNotMatch(html, /aria-busy=/, `variant ${variant} omits aria-busy when not loading`);
      assert.doesNotMatch(html, /disabled=""/, `variant ${variant} is enabled by default`);
      assert.doesNotMatch(html, /va-btn__spinner/, `variant ${variant} omits spinner when not loading`);
    }

    const loadingHtml = renderToStaticMarkup(
      createElement(Button, { variant: 'danger', loading: true, fullWidth: true }, 'Confirm cancel'),
    );
    assert.match(loadingHtml, /aria-busy="true"/);
    assert.match(loadingHtml, /\bdisabled=""/);
    assert.match(loadingHtml, /\bva-btn--danger\b/);
    assert.match(loadingHtml, /\bva-btn--full\b/);
    assert.match(loadingHtml, /\bva-btn--loading\b/);
    assert.match(loadingHtml, /\bva-btn__spinner\b/);
    assert.match(loadingHtml, />Confirm cancel</);

    const disabledHtml = renderToStaticMarkup(
      createElement(Button, { variant: 'dangerOutline', disabled: true, size: 'sm' }, 'Clear all'),
    );
    assert.match(disabledHtml, /\bdisabled=""/);
    assert.doesNotMatch(disabledHtml, /aria-busy=/);
    assert.match(disabledHtml, /\bva-btn--danger-outline\b/);
    assert.match(disabledHtml, /\bva-btn--sm\b/);
    assert.doesNotMatch(disabledHtml, /\bva-btn__spinner\b/);
  } finally {
    await server.close();
  }
});

test('Button.css consumes semantic tokens for tap height, disabled opacity, danger variants, and reduced motion', () => {
  const css = readFileSync(join(repoRoot, 'src/components/ui/Button.css'), 'utf8');
  assert.match(css, /min-height:\s*var\(--min-tap-height\)/);
  assert.match(css, /opacity:\s*var\(--disabled-opacity\)/);
  assert.match(css, /background-color:\s*var\(--state-danger\)/);
  assert.match(css, /background-color:\s*var\(--state-danger-soft\)/);
  assert.match(css, /color:\s*var\(--danger-on-forest\)/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(css, /@media\s*\(forced-colors:\s*active\)/);
  assert.match(css, /@media\s+print/);
});

test('solid danger and dangerOutline token pairs meet 4.5:1 WCAG AA contrast in light and dark themes', () => {
  for (const [mode, palette] of Object.entries(designPalettes)) {
    const solidRatio = contrastRatio(palette.accentInk, palette.danger);
    assert.ok(solidRatio >= 4.5, `${mode}: solid danger (accentInk on danger) = ${solidRatio.toFixed(2)}`);

    const outlineRatio = contrastRatio(palette.danger, palette.bgSurface);
    assert.ok(outlineRatio >= 4.5, `${mode}: dangerOutline (danger on bgSurface) = ${outlineRatio.toFixed(2)}`);

    const outlineHoverRatio = contrastRatio(palette.danger, palette.dangerSoft, palette.bgSurface);
    assert.ok(
      outlineHoverRatio >= 4.5,
      `${mode}: dangerOutline hover (danger on dangerSoft over bgSurface) = ${outlineHoverRatio.toFixed(2)}`,
    );

    const onForestRatio = contrastRatio(palette.dangerOnForest, palette.bgForest);
    assert.ok(onForestRatio >= 4.5, `${mode}: dangerOnForest on bgForest = ${onForestRatio.toFixed(2)}`);
  }
});

test('mobile AdaptiveButton supports danger and dangerOutline variants with busy and disabled accessibility state', () => {
  const nativePrimitives = readFileSync(join(repoRoot, 'apps/mobile/src/components/NativePrimitives.tsx'), 'utf8');
  assert.match(
    nativePrimitives,
    /variant\?:\s*'primary'\s*\|\s*'secondary'\s*\|\s*'forest'\s*\|\s*'ghost'\s*\|\s*'danger'\s*\|\s*'dangerOutline'/,
  );
  assert.match(nativePrimitives, /variant === 'danger'[\s\S]*?t\.danger/);
  assert.match(nativePrimitives, /variant === 'dangerOutline'[\s\S]*?t\.bgSurface/);
  assert.match(nativePrimitives, /opacity:\s*unavailable\s*\?\s*t\.disabledOpacity\s*:\s*1/);
  assert.match(nativePrimitives, /<AdaptivePressable[\s\S]*?disabled=\{unavailable\}[\s\S]*?busy=\{loading\}/);

  const mobileTsconfigBase = join(repoRoot, 'apps/mobile/node_modules/expo/tsconfig.base.json');
  if (!existsSync(mobileTsconfigBase)) {
    return;
  }

  mkdirSync(tmpRoot, { recursive: true });
  const dir = mkdtempSync(join(tmpRoot, 'va-dunu-adaptive-button-'));
  try {
    const file = join(dir, 'check.tsx');
    const tsconfig = join(dir, 'tsconfig.json');
    const primitivesPath = join(repoRoot, 'apps/mobile/src/components/NativePrimitives').replace(/\\/g, '/');
    writeFileSync(
      file,
      `
        import type { AdaptiveButtonProps } from '${primitivesPath}';
        export const dangerProps: AdaptiveButtonProps = {
          label: 'Confirm cancel',
          variant: 'danger',
          loading: true,
          onPress: () => {},
        };
        export const dangerOutlineProps: AdaptiveButtonProps = {
          label: 'Cancel request',
          variant: 'dangerOutline',
          disabled: false,
          onPress: () => {},
        };
      `,
      'utf8',
    );
    writeFileSync(
      tsconfig,
      JSON.stringify({
        extends: join(repoRoot, 'apps/mobile/tsconfig.json'),
        compilerOptions: { noEmit: true },
        include: [file],
      }),
      'utf8',
    );
    execFileSync(tscBin, ['-p', tsconfig], { cwd: repoRoot, encoding: 'utf8', stdio: 'pipe' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('hosting and destructive button migrations remove local button forks and wire danger variants', () => {
  const wsCss = readFileSync(join(repoRoot, 'src/components/hosting/HostingRequestWorkspace.css'), 'utf8');
  assert.doesNotMatch(wsCss, /\.hosting-ws-btn\b/);

  const onboarding = readFileSync(join(repoRoot, 'src/components/hosting/ProfessionalOnboarding.tsx'), 'utf8');
  assert.doesNotMatch(onboarding, /\b(?:primaryButton|secondaryButton)\b/);
  assert.match(onboarding, /import\s*\{\s*Button\s*\}\s*from\s*'\.\.\/ui\/Button'/);

  const pilot = readFileSync(join(repoRoot, 'src/components/hosting/HostingPilot.tsx'), 'utf8');
  assert.match(pilot, /import\s*\{\s*Button\s*\}\s*from\s*'\.\.\/ui\/Button'/);
  assert.match(pilot, /<Button[^>]*loading=\{busy\}/);

  const nativeWs = readFileSync(join(repoRoot, 'apps/mobile/src/components/NativeHostingWorkspace.tsx'), 'utf8');
  assert.match(nativeWs, /variant="dangerOutline"/);
  assert.match(nativeWs, /variant="danger"[^>]*loading=\{busy\}/);
});
