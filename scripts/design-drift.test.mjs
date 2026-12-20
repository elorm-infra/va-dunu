import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  DEFAULT_CEILINGS_PATH,
  checkCeilings,
  countDebt,
  inScope,
  isSub13FontSize,
  isUnloadedFontWeight,
  newLiterals,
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

test('detects unloaded font weights and sub-13px font sizes across units', () => {
  assert.equal(isSub13FontSize('12px'), true);
  assert.equal(isSub13FontSize('12.5'), true);
  assert.equal(isSub13FontSize('0.8rem'), true);
  assert.equal(isSub13FontSize('9pt'), true);
  assert.equal(isSub13FontSize('13px'), false);
  assert.equal(isSub13FontSize('0.8125rem'), false);

  assert.equal(isUnloadedFontWeight('750'), true);
  assert.equal(isUnloadedFontWeight('650'), true);
  assert.equal(isUnloadedFontWeight('800'), true);
  assert.equal(isUnloadedFontWeight('700'), false);
  assert.equal(isUnloadedFontWeight('600'), false);
  assert.equal(isUnloadedFontWeight('bold'), false);

  const css = '.a { color: #fff; font-size: 0.75rem; font-weight: 750; } .b { font-weight: 700; font-size: 14px; }';
  assert.deepEqual(countDebt('src/a.css', css), { hex: 1, sub13: 1, unloadedWeight: 1 });
  const tsx = 'export const x = <Text style={{ fontSize: 11, fontWeight: "750", color: "#111" }} />;';
  assert.deepEqual(countDebt('apps/mobile/app/x.tsx', tsx), { hex: 1, sub13: 1, unloadedWeight: 1 });
});

test('checkCeilings rejects both increases above ceiling and unratcheted decreases', () => {
  const manifest = {
    files: {
      'src/legacy.css': { hex: 2, sub13: 1, unloadedWeight: 1 },
    },
  };
  assert.deepEqual(checkCeilings({ 'src/legacy.css': { hex: 2, sub13: 1, unloadedWeight: 1 } }, manifest), []);

  const exceeded = checkCeilings({ 'src/legacy.css': { hex: 3, sub13: 1, unloadedWeight: 1 } }, manifest);
  assert.equal(exceeded.length, 1);
  assert.equal(exceeded[0].type, 'exceeded');
  assert.equal(exceeded[0].metric, 'hex');

  const unratcheted = checkCeilings({ 'src/legacy.css': { hex: 1, sub13: 1, unloadedWeight: 1 } }, manifest);
  assert.equal(unratcheted.length, 1);
  assert.equal(unratcheted[0].type, 'ratchet');
  assert.equal(unratcheted[0].metric, 'hex');

  const zeroed = checkCeilings({}, manifest);
  assert.equal(zeroed.length, 1);
  assert.equal(zeroed[0].type, 'ratchet');
  assert.equal(zeroed[0].metric, 'entry');
});

test('CLI ceiling check enforces ratcheting in a git workspace', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'va-dunu-design-ceilings-'));
  try {
    const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    const save = (file, value) => writeFileSync(join(cwd, file), value);
    mkdirSync(join(cwd, 'src'));
    mkdirSync(join(cwd, 'scripts'));
    git('init', '--quiet');
    save('src/legacy.css', '.a { color: #abc; font-weight: 750; }');
    git('add', '.');
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', 'commit', '--quiet', '-m', 'init');
    const base = git('rev-parse', 'HEAD');
    const script = fileURLToPath(new URL('./design-drift.mjs', import.meta.url));
    const run = (...args) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' });

    assert.equal(run('--write-ceilings').status, 0);
    assert.equal(run('--check-ceilings').status, 0);
    assert.equal(run(base).status, 0);

    // Lowering debt without ratcheting the manifest must fail
    save('src/legacy.css', '.a { color: #abc; font-weight: 700; }');
    const unratcheted = run(base);
    assert.equal(unratcheted.status, 1);
    assert.match(unratcheted.stderr, new RegExp(`ratchet ${DEFAULT_CEILINGS_PATH.replace(/\./g, '\\.')} down`));

    // Ratcheting manifest down makes it pass
    assert.equal(run('--write-ceilings').status, 0);
    assert.equal(run(base).status, 0);

    // Re-introducing unloaded font weight must fail
    save('src/legacy.css', '.a { color: #abc; font-weight: 750; }');
    const regressed = run('--check-ceilings');
    assert.equal(regressed.status, 1);
    assert.match(regressed.stderr, /unloadedWeight count 1 exceeds ceiling 0/);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
