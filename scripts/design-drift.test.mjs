import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  checkCssLayers,
  inScope,
  newLiterals,
  readInvalidBreakpoints,
  readLiterals,
} from './design-drift.mjs';

test('checks web and native presentation but not tokens, data or docs', () => {
  for (const file of ['src/styles/global.css', 'src/components/Card.tsx', 'apps/mobile/app/(tabs)/cook.tsx']) assert(inScope(file));
  for (const file of ['src/styles/tokens.css', 'src/data/sample.ts', 'docs/spec.md']) assert(!inScope(file));
});

test('CSS finds literal paint and font size, not IDs, comments or URLs', () => {
  const source = `/* color:#fff */
  #abc { background: url(/sprite.svg#abc); font-size: var(--type-body); color: var(--ink); }
  .panel { color: #abcdef; font-size: 12px !important; background: linear-gradient(#abc, #ABCF); }`;
  assert.deepEqual(readLiterals('src/styles/global.css', source).map(x => [x.value, x.line]),
    [['#abcdef', 3], ['12px', 3], ['#abc', 3], ['#abcf', 3]]);
});

test('TSX catches literal style properties or props and ignores content strings', () => {
  const code = `const message = "Color #abcd"; // color: '#fff'
  export const card = <Box color={theme.ink} fill="#123" style={{ fontSize: 12, borderColor: '#abcdef' }} />;`;
  assert.deepEqual(readLiterals('src/Card.tsx', code).map(x => [x.value, x.line]),
    [['#123', 2], ['12', 2], ['#abcdef', 2]]);
});

test('old literals may move or be removed, but repeats and replacements fail', () => {
  const p = 'src/styles/global.css';
  const old = '.before { color: #abc; font-size: 12px; }';
  assert.deepEqual(newLiterals(p, old, '.after { font-size:12px; color:#ABC; }'), []);
  assert.deepEqual(newLiterals(p, old, '.after {color:var(--ink)}'), []);
  assert.deepEqual(newLiterals(p, old, '.after {color:#abc; border-color:#abc; font-size:10px}').map(x => x.key),
    ['border-color', 'font-size']);
  assert.equal(newLiterals(p, old, old + '.added {color:#abc}').length, 1);
});


test('CI command passes unchanged legacy debt but rejects added web and native literals', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'va-dunu-design-gate-'));
  try {
    const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    const save = (file, value) => writeFileSync(join(cwd, file), value);
    mkdirSync(join(cwd, 'src'));
    mkdirSync(join(cwd, 'apps/mobile/app'), { recursive: true });
    git('init', '--quiet');
    save('src/page.css', '.old { color: #abc; }');
    save('apps/mobile/app/home.tsx', 'export const label = <Text style={{ fontSize: 12 }}>Hi</Text>;');
    git('add', '.');
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', 'commit', '--quiet', '-m', 'baseline');
    const base = git('rev-parse', 'HEAD');
    const check = () => spawnSync(process.execPath,
      [fileURLToPath(new URL('./design-drift.mjs', import.meta.url)), base], { cwd, encoding: 'utf8' });
    save('src/page.css', '.old { color: #abc; padding: 10px; }');
    assert.equal(check().status, 0);
    save('src/page.css', '.old { color: #abc; } .new { color: #aaa; }');
    save('apps/mobile/app/home.tsx', 'export const label = <Text style={{ fontSize: 11 }}>Hi</Text>;');
    const result = check();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /src\/page\.css:1: new color literal #aaa/);
    assert.match(result.stderr, /apps\/mobile\/app\/home\.tsx:1: new fontSize literal 11/);
    save('src/page.css', '.old { color: #abc; } .new { color: var(--text-primary); }');
    save('apps/mobile/app/home.tsx', 'export const label = <VaText role="caption">Hi</VaText>;');
    assert.equal(check().status, 0);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test('CSS breakpoint check allows canonical tiers and rejects ad-hoc widths', () => {
  const valid = `
    @layer features {
      @media (max-width: 480px) { .a { display: grid; } }
      @media (max-width: 680px) { .a { display: block; } }
      @media (width > 960px) { .a { display: flex; } }
      @media (min-width: 1120px) { .a { max-width: 720px; } }
    }
  `;
  assert.deepEqual(readInvalidBreakpoints('src/components/Demo.css', valid), []);

  const invalid = `
    @layer features {
      @media (max-width: 730px) { .a { display: block; } }
      @media (min-width: 1041px) { .a { display: grid; } }
    }
  `;
  assert.deepEqual(
    readInvalidBreakpoints('src/components/Demo.css', invalid).map((x) => x.px),
    [730, 1041]
  );
});

test('CSS layer check requires known @layer wrappers and rejects unlayered rules', () => {
  assert.deepEqual(checkCssLayers('src/components/Demo.css', '@layer features { .a { color: var(--accent); } }'), []);
  assert.ok(checkCssLayers('src/components/Demo.css', '.a { color: var(--accent); }').length > 0);
  assert.ok(checkCssLayers('src/components/Demo.css', '@layer custom { .a { color: var(--accent); } }').length > 0);
});
