import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { inScope, newLiterals, readLiterals } from './design-drift.mjs';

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


test('CSS catches rgba/rgb color literals and font/font-family shorthands while allowing tokens and inherit', () => {
  const source = `.ok { color: var(--text-primary); font: inherit; font-family: var(--font-display); }
  .ok-shorthand { font: 700 clamp(1.5rem, 3vw, 2.5rem) / 1.1 var(--font-display); }
  .bad { background-color: rgba(246, 246, 242, 0.97); border: 1px solid rgb(17, 22, 20); font: 700 1.5rem / 1.1 Georgia, serif; }
  .bad-family { font-family: 'Georgia', serif; }`;
  assert.deepEqual(readLiterals('src/styles/global.css', source).map(x => [x.rule, x.key, x.value, x.line]), [
    ['color', 'background-color', 'rgba(246,246,242,0.97)', 3],
    ['color', 'border', 'rgb(17,22,20)', 3],
    ['type', 'font', '700 1.5rem / 1.1 georgia, serif', 3],
    ['type', 'font-family', "'georgia', serif", 4],
  ]);
});

test('TSX catches rgba/rgb color literals and fontFamily overrides while allowing tokens and inherit', () => {
  const code = `export const ok = <Box style={{ background: 'var(--bg-surface)', font: 'inherit', fontFamily: 'var(--font-display)' }} />;
  export const bad = <Box style={{ backgroundColor: 'rgba(246, 246, 242, 0.97)', color: 'rgb(17, 22, 20)', fontFamily: 'Georgia, serif' }} />;`;
  assert.deepEqual(readLiterals('apps/mobile/app/home.tsx', code).map(x => [x.rule, x.key, x.value, x.line]), [
    ['color', 'backgroundColor', 'rgba(246,246,242,0.97)', 2],
    ['color', 'color', 'rgb(17,22,20)', 2],
    ['type', 'fontFamily', 'georgia, serif', 2],
  ]);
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
    save('src/page.css', '.old { color: #abc; } .new { color: #aaa; background: rgba(255, 255, 255, 0.9); font: 700 1.5rem / 1.1 Georgia, serif; }');
    save('apps/mobile/app/home.tsx', "export const label = <Text style={{ fontSize: 11, fontFamily: 'Georgia' }}>Hi</Text>;");
    const result = check();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /src\/page\.css:1: new color literal #aaa/);
    assert.match(result.stderr, /src\/page\.css:1: new background literal rgba\(255,255,255,0\.9\)/);
    assert.match(result.stderr, /src\/page\.css:1: new font literal 700 1\.5rem \/ 1\.1 georgia, serif/);
    assert.match(result.stderr, /apps\/mobile\/app\/home\.tsx:1: new fontSize literal 11/);
    assert.match(result.stderr, /apps\/mobile\/app\/home\.tsx:1: new fontFamily literal georgia/);
    save('src/page.css', '.old { color: #abc; } .new { color: var(--text-primary); font: 700 1.5rem / 1.1 var(--font-display); }');
    save('apps/mobile/app/home.tsx', 'export const label = <VaText role="caption">Hi</VaText>;');
    assert.equal(check().status, 0);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test('mobile TSX catches raw Text elements and deprecated designFoundations.type references', () => {
  const code = `import { designFoundations as f } from '../theme/tokens';
  export const view = (
    <View>
      <VaText role="body">Canonical</VaText>
      <Text style={{ fontSize: designFoundations.type.small }}>Raw</Text>
      <TextInput style={{ fontSize: f.type.body }} />
    </View>
  );`;
  const findings = readLiterals('apps/mobile/app/sample.tsx', code);
  assert.deepEqual(
    findings.map(x => [x.rule, x.key, x.value, x.line]),
    [
      ['raw-text', 'JSXElement', 'Text', 5],
      ['legacy-type', 'designFoundations.type', 'small', 5],
      ['legacy-type', 'designFoundations.type', 'body', 6],
    ]
  );
  // Web TSX does not trigger mobile raw-text or designFoundations.type rules
  assert.deepEqual(readLiterals('src/components/Sample.tsx', 'export const x = <Text>Hi</Text>;'), []);
});

test('CI command blocks newly added raw Text or designFoundations.type in apps/mobile/ while grandfathering legacy counts', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'va-dunu-mobile-drift-'));
  try {
    const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    const save = (file, value) => writeFileSync(join(cwd, file), value);
    mkdirSync(join(cwd, 'apps/mobile/app'), { recursive: true });
    git('init', '--quiet');
    save('apps/mobile/app/legacy.tsx', 'export const a = <Text>Legacy</Text>;');
    save('apps/mobile/app/screen.tsx', 'export const b = <VaText role="body">Clean</VaText>;');
    git('add', '.');
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', 'commit', '--quiet', '-m', 'baseline');
    const base = git('rev-parse', 'HEAD');
    const check = () => spawnSync(process.execPath,
      [fileURLToPath(new URL('./design-drift.mjs', import.meta.url)), base], { cwd, encoding: 'utf8' });

    // Moving or editing around existing legacy <Text> stays green
    save('apps/mobile/app/legacy.tsx', 'export const a = <View><Text>Legacy</Text></View>;');
    assert.equal(check().status, 0);

    // Adding a new raw <Text> or designFoundations.type reference fails
    save('apps/mobile/app/screen.tsx', `import { designFoundations as f } from '../theme/tokens';
export const b = <Text style={{ fontSize: f.type.small }}>Regressed</Text>;`);
    const result = check();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /apps\/mobile\/app\/screen\.tsx:2: new raw <Text> element/);
    assert.match(result.stderr, /apps\/mobile\/app\/screen\.tsx:2: new deprecated designFoundations\.type\.small reference/);

    // Switching back to VaText and designFoundations.typography passes
    save('apps/mobile/app/screen.tsx', `import { designFoundations as f } from '../theme/tokens';
export const b = <VaText role="small" style={{ lineHeight: f.typography.small.lineHeight }}>Fixed</VaText>;`);
    assert.equal(check().status, 0);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test('web TSX catches raw <dialog> and role="dialog" outside ModalDialog.tsx', () => {
  const code = `export const bad = (
    <div>
      <dialog open>Raw</dialog>
      <div role="dialog">Non-native</div>
    </div>
  );`;
  const findings = readLiterals('src/components/SampleModal.tsx', code);
  assert.deepEqual(
    findings.map(x => [x.rule, x.key, x.value, x.line]),
    [
      ['raw-dialog', 'JSXElement', 'dialog', 3],
      ['raw-dialog', 'role', 'dialog', 4],
    ],
  );
  // ModalDialog.tsx itself is allowed to render the native <dialog> element.
  assert.deepEqual(
    readLiterals('src/components/ModalDialog.tsx', 'export const ok = <dialog data-va-dunu-dialog="" />;'),
    [],
  );
});

test('repository has zero raw <dialog> or role="dialog" elements outside src/components/ModalDialog.tsx', () => {
  const srcRoot = fileURLToPath(new URL('../src', import.meta.url));
  const violations = [];
  const walk = (dir, relDir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = join(dir, entry.name);
      const relPath = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(fullPath, relPath);
      } else if (entry.isFile() && entry.name.endsWith('.tsx')) {
        const repoPath = `src/${relPath}`;
        if (repoPath === 'src/components/ModalDialog.tsx') continue;
        const source = readFileSync(fullPath, 'utf8');
        for (const finding of readLiterals(repoPath, source)) {
          if (finding.rule === 'raw-dialog') {
            violations.push(`${repoPath}:${finding.line}: ${finding.key}=${finding.value}`);
          }
        }
      }
    }
  };
  walk(srcRoot, '');
  assert.deepEqual(violations, [], `Found raw <dialog> or role="dialog" outside ModalDialog.tsx:\n${violations.join('\n')}`);
});
