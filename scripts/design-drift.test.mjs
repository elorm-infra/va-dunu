import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  checkBaseline,
  inScope,
  newLiterals,
  parseFontSizePx,
  readLiterals,
  summarizeLiterals,
} from './design-drift.mjs';

const DRIFT_SCRIPT = fileURLToPath(new URL('./design-drift.mjs', import.meta.url));

test('checks web, native presentation, and .ts style helpers but not tokens, data or docs', () => {
  for (const file of [
    'src/styles/global.css',
    'src/components/Card.tsx',
    'src/utils/motion.ts',
    'apps/mobile/app/(tabs)/cook.tsx',
    'apps/mobile/src/components/commercePreview.ts',
  ]) {
    assert(inScope(file), `expected ${file} to be in scope`);
  }
  for (const file of [
    'src/styles/tokens.css',
    'apps/mobile/src/theme/tokens.ts',
    'packages/core/src/design/tokens.ts',
    'src/data/sample.ts',
    'docs/spec.md',
  ]) {
    assert(!inScope(file), `expected ${file} to be out of scope`);
  }
});

test('CSS finds literal paint and font size, not IDs, comments or URLs', () => {
  const source = `/* color:#fff */
  #abc { background: url(/sprite.svg#abc); font-size: var(--type-body); color: var(--ink); }
  .panel { color: #abcdef; font-size: 12px !important; background: linear-gradient(#abc, #ABCF); }`;
  assert.deepEqual(
    readLiterals('src/styles/global.css', source).map((x) => [x.value, x.line]),
    [
      ['#abcdef', 3],
      ['12px', 3],
      ['#abc', 3],
      ['#abcf', 3],
    ]
  );
});

test('CSS detects rgb/rgba/hsl, clamp() font sizes, z-index, box-shadow, border-radius, and spacing while allowing legitimate values', () => {
  const source = `
  .legit {
    color: transparent;
    background: none;
    box-shadow: none;
    box-shadow: var(--shadow-raised);
    border-radius: 0;
    border-radius: 50%;
    border-radius: 100%;
    border-radius: 9999px;
    z-index: 0;
    padding: 0 var(--space-md);
    margin: 0 auto;
  }
  .bad {
    color: rgba(13, 36, 28, 0.8);
    background: rgb(255, 255, 255);
    border: 1px solid hsl(120, 40%, 30%);
    font-size: clamp(0.7rem, 2vw, 1rem);
    z-index: 42;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
    border-radius: 12px;
    padding: 12px 16px;
  }`;
  const found = readLiterals('src/styles/example.css', source);
  assert.deepEqual(
    found.map((x) => [x.rule, x.key, x.value, Boolean(x.subFloor)]),
    [
      ['color', 'color', 'rgba(13, 36, 28, 0.8)', false],
      ['color', 'background', 'rgb(255, 255, 255)', false],
      ['color', 'border', 'hsl(120, 40%, 30%)', false],
      ['type', 'font-size', 'clamp(0.7rem, 2vw, 1rem)', true],
      ['zIndex', 'z-index', '42', false],
      ['shadow', 'box-shadow', '0 4px 12px rgba(0, 0, 0, 0.25)', false],
      ['radius', 'border-radius', '12px', false],
      ['spacing', 'padding', '12px 16px', false],
    ]
  );
});

test('TSX catches literal style properties or props and ignores content strings', () => {
  const code = `const message = "Color #abcd"; // color: '#fff'
  export const card = <Box color={theme.ink} fill="#123" style={{ fontSize: 12, borderColor: '#abcdef' }} />;`;
  assert.deepEqual(
    readLiterals('src/Card.tsx', code).map((x) => [x.value, x.line]),
    [
      ['#123', 2],
      ['12', 2],
      ['#abcdef', 2],
    ]
  );
});

test('TSX catches rgba, shorthand background/border, ternary, logical, default-prop colors, zIndex, boxShadow, borderRadius, and spacing', () => {
  const code = `
export function Pill({ color = '#112233', bg }: { color?: string; bg?: string }) {
  const active = true;
  return (
    <div
      style={{
        color: active ? '#abcdef' : 'rgba(13, 36, 28, 0.5)',
        background: bg || '#fedcba',
        border: '1px solid rgba(0, 0, 0, 0.2)',
        zIndex: 99,
        boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
        borderRadius: 12,
        padding: 16,
        margin: 0,
        borderTopLeftRadius: 9999,
      }}
    />
  );
}
export function helper(stroke = '#445566') { return stroke; }`;
  const found = readLiterals('src/components/Pill.tsx', code);
  assert.deepEqual(
    found.map((x) => [x.rule, x.key, x.value]),
    [
      ['color', 'color', '#112233'],
      ['color', 'color', '#abcdef'],
      ['color', 'color', 'rgba(13, 36, 28, 0.5)'],
      ['color', 'background', '#fedcba'],
      ['color', 'border', 'rgba(0, 0, 0, 0.2)'],
      ['zIndex', 'zIndex', '99'],
      ['shadow', 'boxShadow', '0 2px 8px rgba(0,0,0,0.1)'],
      ['radius', 'borderRadius', '12'],
      ['spacing', 'padding', '16'],
      ['color', 'stroke', '#445566'],
    ]
  );
});

test('TS style helpers catch DOM style property assignments', () => {
  const code = `
export function animateChip(chip: HTMLElement) {
  chip.style.borderRadius = '999px';
  chip.style.zIndex = '240';
  chip.style.boxShadow = '0 10px 24px rgba(13, 36, 28, 0.34)';
  chip.style.border = '2px solid #F6F6F2';
  chip.style.backgroundColor = '#D43E1C';
}`;
  const found = readLiterals('src/utils/motion.ts', code);
  assert.deepEqual(
    found.map((x) => [x.rule, x.key, x.value]),
    [
      ['zIndex', 'zIndex', '240'],
      ['shadow', 'boxShadow', '0 10px 24px rgba(13, 36, 28, 0.34)'],
      ['color', 'border', '#f6f6f2'],
      ['color', 'backgroundColor', '#d43e1c'],
    ]
  );
});

test('parseFontSizePx identifies sub-13px font sizes across units and clamp()', () => {
  assert.equal(parseFontSizePx('12px'), 12);
  assert.equal(parseFontSizePx('12'), 12);
  assert.equal(parseFontSizePx('0.75rem'), 12);
  assert.equal(parseFontSizePx('13px'), 13);
  assert.equal(parseFontSizePx('clamp(0.7rem, 2vw, 1.2rem)'), 11.2);
  assert.equal(parseFontSizePx('clamp(1rem, 2vw, 1.5rem)'), 16);

  const literals = readLiterals('src/test.css', '.a { font-size: 11px; } .b { font-size: 14px; }');
  assert.deepEqual(summarizeLiterals(literals), { total: 2, sub13: 1 });
});

test('old literals may move or be removed, but repeats and replacements fail', () => {
  const p = 'src/styles/global.css';
  const old = '.before { color: #abc; font-size: 12px; }';
  assert.deepEqual(newLiterals(p, old, '.after { font-size:12px; color:#ABC; }'), []);
  assert.deepEqual(newLiterals(p, old, '.after {color:var(--ink)}'), []);
  assert.deepEqual(
    newLiterals(p, old, '.after {color:#abc; border-color:#abc; font-size:10px}').map((x) => x.key),
    ['border-color', 'font-size']
  );
  assert.equal(newLiterals(p, old, old + '.added {color:#abc}').length, 1);
});

test('baseline check rejects count increases, new sub-13px sizes, and unratcheted reductions', () => {
  const baseline = {
    version: 1,
    files: {
      'src/a.css': { total: 2, sub13: 1 },
      'src/b.css': { total: 1, sub13: 0 },
    },
  };

  assert.deepEqual(checkBaseline(baseline, baseline.files), []);

  const increased = checkBaseline(baseline, {
    'src/a.css': { total: 3, sub13: 1 },
    'src/b.css': { total: 1, sub13: 0 },
  });
  assert.equal(increased.length, 1);
  assert.equal(increased[0].type, 'exceeded');

  const newSub13 = checkBaseline(baseline, {
    'src/a.css': { total: 2, sub13: 2 },
    'src/b.css': { total: 1, sub13: 0 },
  });
  assert.equal(newSub13.length, 1);
  assert.equal(newSub13[0].type, 'sub13');

  const unratcheted = checkBaseline(baseline, {
    'src/a.css': { total: 1, sub13: 0 },
    'src/b.css': { total: 1, sub13: 0 },
  });
  assert.equal(unratcheted.length, 1);
  assert.equal(unratcheted[0].type, 'ratchet');
});

test('CI command passes unchanged legacy debt, rejects added literals, and enforces ratcheted baseline', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'va-dunu-design-gate-'));
  try {
    const git = (...args) =>
      execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    const save = (file, value) => writeFileSync(join(cwd, file), value);
    mkdirSync(join(cwd, 'src'));
    mkdirSync(join(cwd, 'scripts'));
    mkdirSync(join(cwd, 'apps/mobile/app'), { recursive: true });
    git('init', '--quiet');
    save('src/page.css', '.old { color: #abc; }');
    save('apps/mobile/app/home.tsx', 'export const label = <Text style={{ fontSize: 12 }}>Hi</Text>;');
    git('add', '.');
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', 'commit', '--quiet', '-m', 'baseline');
    const base = git('rev-parse', 'HEAD');

    const run = (...args) => spawnSync(process.execPath, [DRIFT_SCRIPT, ...args], { cwd, encoding: 'utf8' });

    // Tokenized edit passes
    save('src/page.css', '.old { color: #abc; padding: var(--space-md); }');
    assert.equal(run(base).status, 0);

    // Hard-coded spacing fails
    save('src/page.css', '.old { color: #abc; padding: 10px; }');
    const spacingRes = run(base);
    assert.equal(spacingRes.status, 1);
    assert.match(spacingRes.stderr, /src\/page\.css:1: new padding literal 10px/);

    // Added color and sub-13px font size fail
    save('src/page.css', '.old { color: #abc; } .new { color: #aaa; }');
    save('apps/mobile/app/home.tsx', 'export const label = <Text style={{ fontSize: 11 }}>Hi</Text>;');
    const result = run(base);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /src\/page\.css:1: new color literal #aaa/);
    assert.match(result.stderr, /apps\/mobile\/app\/home\.tsx:1: new fontSize literal 11/);
    assert.match(result.stderr, /below the 13px minimum floor/);

    // Clean semantic replacements pass
    save('src/page.css', '.old { color: #abc; } .new { color: var(--text-primary); }');
    save('apps/mobile/app/home.tsx', 'export const label = <VaText role="caption">Hi</VaText>;');
    assert.equal(run(base).status, 0);

    // Baseline generation and ratchet enforcement
    assert.equal(run('--update-baseline').status, 0);
    const snapshot = JSON.parse(readFileSync(join(cwd, 'scripts/design-drift-baseline.json'), 'utf8'));
    assert.deepEqual(snapshot.files, { 'src/page.css': { total: 1, sub13: 0 } });
    assert.equal(run().status, 0);

    // Removing the legacy literal without ratcheting baseline fails
    save('src/page.css', '.old { color: var(--text-primary); }');
    const ratchetFail = run();
    assert.equal(ratchetFail.status, 1);
    assert.match(ratchetFail.stderr, /--update-baseline/);

    // Ratcheting baseline downward makes it pass
    assert.equal(run('--update-baseline').status, 0);
    assert.equal(run().status, 0);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
