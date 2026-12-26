import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  checkMobileTree,
  checkWebTree,
  inScope,
  MOBILE_LAYOUT_BASELINE_REL,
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
    save('src/page.css', '.old { color: #abc; padding: var(--space-sm); }');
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

test('mobile TSX catches raw Text, raw TextInput outside NativePrimitives, and deprecated designFoundations.type references', () => {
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
      ['raw-text-input', 'JSXElement', 'TextInput', 6],
      ['legacy-type', 'designFoundations.type', 'body', 6],
    ]
  );
  // NativePrimitives.tsx is allowed to wrap raw TextInput
  assert.deepEqual(
    readLiterals('apps/mobile/src/components/NativePrimitives.tsx', 'export const f = <TextInput />;'),
    []
  );
  // Web TSX does not trigger mobile raw-text, raw-text-input, or designFoundations.type rules
  assert.deepEqual(readLiterals('src/components/Sample.tsx', 'export const x = <Text><TextInput /></Text>;'), []);
});

test('web TSX catches inline var(--state-danger) alert styles while allowing StatusNotice and FormField', () => {
  const bad = `export const alert = <p role="alert" style={{ color: 'var(--state-danger)' }}>Bad</p>;`;
  assert.deepEqual(
    readLiterals('src/components/Form.tsx', bad).map(x => [x.rule, x.key, x.value, x.line]),
    [
      ['raw-web-status-banner', 'role', 'alert', 1],
      ['inline-danger-alert', 'color', 'var(--state-danger)', 1],
    ]
  );
  const ok = `export const notice = <StatusNotice tone="error">Good</StatusNotice>;`;
  assert.deepEqual(readLiterals('src/components/Form.tsx', ok), []);
});

test('CI command blocks newly added raw Text, raw TextInput, designFoundations.type, and inline danger alert styles while grandfathering legacy counts', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'va-dunu-mobile-drift-'));
  try {
    const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    const save = (file, value) => writeFileSync(join(cwd, file), value);
    mkdirSync(join(cwd, 'apps/mobile/app'), { recursive: true });
    mkdirSync(join(cwd, 'src/components'), { recursive: true });
    git('init', '--quiet');
    save('apps/mobile/app/legacy.tsx', 'export const a = <Text>Legacy</Text>;');
    save('apps/mobile/app/screen.tsx', 'export const b = <VaText role="body">Clean</VaText>;');
    save('src/components/Form.tsx', 'export const c = <StatusNotice tone="error">Clean</StatusNotice>;');
    git('add', '.');
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', 'commit', '--quiet', '-m', 'baseline');
    const base = git('rev-parse', 'HEAD');
    const check = () => spawnSync(process.execPath,
      [fileURLToPath(new URL('./design-drift.mjs', import.meta.url)), base], { cwd, encoding: 'utf8' });

    // Moving or editing around existing legacy <Text> stays green
    save('apps/mobile/app/legacy.tsx', 'export const a = <View><Text>Legacy</Text></View>;');
    assert.equal(check().status, 0);

    // Adding a new raw <Text>, raw <TextInput>, designFoundations.type reference, or inline danger alert fails
    save('apps/mobile/app/screen.tsx', `import { designFoundations as f } from '../theme/tokens';
export const b = <View><Text style={{ fontSize: f.type.small }}>Regressed</Text><TextInput /></View>;`);
    save('src/components/Form.tsx', `export const c = <p role="alert" style={{ color: 'var(--state-danger)' }}>Oops</p>;`);
    const result = check();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /apps\/mobile\/app\/screen\.tsx:2: new raw <Text> element/);
    assert.match(result.stderr, /apps\/mobile\/app\/screen\.tsx:2: new raw <TextInput> element/);
    assert.match(result.stderr, /apps\/mobile\/app\/screen\.tsx:2: new deprecated designFoundations\.type\.small reference/);
    assert.match(result.stderr, /src\/components\/Form\.tsx:1: new inline color: var\(--state-danger\) alert style/);

    // Switching back to VaText, AdaptiveField, designFoundations.typography, and StatusNotice passes
    save('apps/mobile/app/screen.tsx', `import { designFoundations as f } from '../theme/tokens';
export const b = <View><VaText role="small" style={{ lineHeight: f.typography.small.lineHeight }}>Fixed</VaText><AdaptiveField label="Code" /></View>;`);
    save('src/components/Form.tsx', 'export const c = <StatusNotice tone="error">Fixed</StatusNotice>;');
    assert.equal(check().status, 0);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test('web files reject sub-13px font-size and unloaded font-weight outside {400, 500, 600, 700}', () => {
  const css = `.ok { font-size: var(--text-caption); font-weight: var(--weight-body); }
  .ok2 { font: 700 1rem / 1.4 var(--font-body); }
  .bad-size { font-size: 0.75rem; }
  .bad-clamp { font-size: clamp(0.75rem, 2vw, 1rem); }
  .bad-weight { font-weight: 650; }
  .bad-shorthand { font: 750 0.75rem / 1.2 var(--font-display); }`;
  assert.deepEqual(
    readLiterals('src/components/Sample.css', css).map(x => [x.rule, x.key, x.value, Boolean(x.subFloor), x.line]),
    [
      ['type', 'font-size', '0.75rem', true, 3],
      ['type', 'font-size', 'clamp(0.75rem,2vw,1rem)', true, 4],
      ['font-weight', 'font-weight', '650', false, 5],
      ['font-weight', 'font', '750', false, 6],
      ['type', 'font-size', '0.75rem', true, 6],
    ]
  );

  const tsx = `export const a = <div style={{ fontSize: 'var(--text-caption)', fontWeight: 600 }} />;
  export const b = <div style={{ fontSize: '0.75rem', fontWeight: 650 }} />;`;
  assert.deepEqual(
    readLiterals('src/components/Sample.tsx', tsx).map(x => [x.rule, x.key, x.value, Boolean(x.subFloor), x.line]),
    [
      ['type', 'fontSize', '0.75rem', true, 2],
      ['font-weight', 'fontWeight', '650', false, 2],
    ]
  );
});

test('CSS catches clamp() font-size, line-height, letter-spacing, and font-weight literals while allowing tokens and keywords', () => {
  const source = `.ok {
    font-size: var(--text-heading);
    line-height: var(--leading-heading);
    letter-spacing: var(--tracking-heading);
    font-weight: var(--weight-heading);
  }
  .ok-keywords { line-height: normal; letter-spacing: normal; font-weight: inherit; }
  .bad {
    font-size: clamp(1.7rem, 6vw, 2.6rem);
    line-height: 1.13;
    letter-spacing: -0.025em;
    font-weight: 700;
  }
  .bad-keyword-weight { font-weight: bold; }`;
  assert.deepEqual(
    readLiterals('src/components/Sample.css', source).map(x => [x.rule, x.key, x.value, x.line]),
    [
      ['type', 'font-size', 'clamp(1.7rem,6vw,2.6rem)', 9],
      ['type', 'line-height', '1.13', 10],
      ['type', 'letter-spacing', '-0.025em', 11],
      ['type', 'font-weight', '700', 12],
      ['type', 'font-weight', 'bold', 14],
    ]
  );
});

test('CSS catches raw spacing and border-radius literals while allowing tokens, clamp, and resets', () => {
  const source = `.ok {
    padding: 0 var(--space-md);
    margin: -1px auto 0;
    gap: var(--space-sm);
    padding-inline: clamp(1rem, 4vw, 3rem);
    padding-top: max(var(--space-md), env(safe-area-inset-top));
    border-radius: var(--radius-pill);
    border-top-left-radius: 50%;
    border-bottom-right-radius: 100%;
    border-bottom-left-radius: 0;
    margin-top: inherit;
  }
  .bad {
    padding: 12px 16px;
    margin-top: 0.75rem;
    row-gap: 10px;
    border-radius: 999px;
    border-top-right-radius: 6px;
  }`;
  assert.deepEqual(readLiterals('src/components/Sample.css', source).map(x => [x.rule, x.key, x.value, x.line]), [
    ['space', 'padding', '12px 16px', 14],
    ['space', 'margin-top', '0.75rem', 15],
    ['space', 'row-gap', '10px', 16],
    ['radius', 'border-radius', '999px', 17],
    ['radius', 'border-top-right-radius', '6px', 18],
  ]);
});

test('TSX catches raw spacing and borderRadius literals while allowing tokens, 0, auto, and circular percentages', () => {
  const code = `import { designFoundations as f } from '../theme/tokens';
  export const ok = <View style={{ padding: f.space.lg, marginTop: 0, marginHorizontal: 'auto', borderRadius: f.radius.pill, borderTopLeftRadius: '50%' }} />;
  export const bad = <View style={{ paddingHorizontal: 14, gap: 6, marginTop: -8, borderRadius: 999, borderBottomLeftRadius: 12 }} />;`;
  assert.deepEqual(readLiterals('apps/mobile/app/sample.tsx', code).map(x => [x.rule, x.key, x.value, x.line]), [
    ['space', 'paddingHorizontal', '14', 3],
    ['space', 'gap', '6', 3],
    ['space', 'marginTop', '-8', 3],
    ['radius', 'borderRadius', '999', 3],
    ['radius', 'borderBottomLeftRadius', '12', 3],
  ]);
});

test('CI command blocks new sub-13px font-size and unloaded font-weight in changed web files', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'va-dunu-type-floor-'));
  try {
    const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    const save = (file, value) => writeFileSync(join(cwd, file), value);
    mkdirSync(join(cwd, 'src/components'), { recursive: true });
    git('init', '--quiet');
    save('src/components/Card.css', '.card { font-size: var(--text-caption); font-weight: var(--weight-label); }');
    git('add', '.');
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', 'commit', '--quiet', '-m', 'baseline');
    const base = git('rev-parse', 'HEAD');
    const check = () => spawnSync(process.execPath,
      [fileURLToPath(new URL('./design-drift.mjs', import.meta.url)), base], { cwd, encoding: 'utf8' });

    save('src/components/Card.css', '.card { font-size: 0.75rem; font-weight: 650; }');
    const result = check();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /src\/components\/Card\.css:1: new sub-13px font-size literal 0\.75rem/);
    assert.match(result.stderr, /src\/components\/Card\.css:1: new unloaded font-weight value 650/);

    save('src/components/Card.css', '.card { font-size: var(--text-caption); font-weight: var(--weight-heading); }');
    assert.equal(check().status, 0);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test('CI command blocks newly added web CSS clamp(), line-height, letter-spacing, and font-weight literals while grandfathering baseline counts', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'va-dunu-css-type-drift-'));
  try {
    const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    const save = (file, value) => writeFileSync(join(cwd, file), value);
    mkdirSync(join(cwd, 'src/components'), { recursive: true });
    git('init', '--quiet');
    save(
      'src/components/Legacy.css',
      '.legacy { font-size: clamp(1.5rem, 4vw, 2rem); line-height: 1.2; letter-spacing: -0.02em; font-weight: 600; }\n'
    );
    git('add', '.');
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', 'commit', '--quiet', '-m', 'baseline');
    const base = git('rev-parse', 'HEAD');
    const check = () => spawnSync(
      process.execPath,
      [fileURLToPath(new URL('./design-drift.mjs', import.meta.url)), base],
      { cwd, encoding: 'utf8' }
    );

    // Reformatting or moving existing grandfathered declarations stays green
    save(
      'src/components/Legacy.css',
      '.moved {\n  font-size: clamp(1.5rem,4vw,2rem);\n  line-height: 1.2;\n  letter-spacing: -0.02em;\n  font-weight: 600;\n}\n'
    );
    assert.equal(check().status, 0);

    // Adding new raw typography literals fails with clear diagnostics
    save(
      'src/components/Legacy.css',
      `.legacy { font-size: clamp(1.5rem, 4vw, 2rem); line-height: 1.2; letter-spacing: -0.02em; font-weight: 600; }
.added { font-size: clamp(1.7rem, 6vw, 2.6rem); line-height: 1.13; letter-spacing: -0.025em; font-weight: 700; }\n`
    );
    const result = check();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /src\/components\/Legacy\.css:2: new font-size literal clamp\(1\.7rem,6vw,2\.6rem\)/);
    assert.match(result.stderr, /src\/components\/Legacy\.css:2: new line-height literal 1\.13/);
    assert.match(result.stderr, /src\/components\/Legacy\.css:2: new letter-spacing literal -0\.025em/);
    assert.match(result.stderr, /src\/components\/Legacy\.css:2: new font-weight literal 700/);

    // Migrating to canonical typography tokens passes
    save(
      'src/components/Legacy.css',
      `.legacy { font-size: var(--text-heading); line-height: var(--leading-heading); letter-spacing: var(--tracking-heading); font-weight: var(--weight-heading); }\n`
    );
    assert.equal(check().status, 0);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test('CI command blocks newly added raw spacing and border-radius literals while grandfathering baseline counts', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'va-dunu-space-radius-drift-'));
  try {
    const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    const save = (file, value) => writeFileSync(join(cwd, file), value);
    mkdirSync(join(cwd, 'src'));
    mkdirSync(join(cwd, 'apps/mobile/app'), { recursive: true });
    git('init', '--quiet');
    save('src/legacy.css', '.legacy { padding: 1.25rem; border-radius: 6px; }');
    save('apps/mobile/app/screen.tsx', 'export const card = <View style={{ padding: 10, borderRadius: 8 }} />;');
    git('add', '.');
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', 'commit', '--quiet', '-m', 'baseline');
    const base = git('rev-parse', 'HEAD');
    const check = () => spawnSync(
      process.execPath,
      [fileURLToPath(new URL('./design-drift.mjs', import.meta.url)), base],
      { cwd, encoding: 'utf8' }
    );

    // Moving unchanged legacy literals or replacing with tokens stays green
    save('src/legacy.css', '.moved { border-radius: 6px; padding: 1.25rem; gap: var(--space-sm); }');
    save('apps/mobile/app/screen.tsx', 'export const card = <View style={{ padding: f.space.md, borderRadius: f.radius.pill }} />;');
    assert.equal(check().status, 0);

    // Adding or replacing with different raw spacing/radius literals fails
    save('src/legacy.css', '.moved { border-radius: 999px; padding: 1.5rem; gap: 10px; }');
    save('apps/mobile/app/screen.tsx', 'export const card = <View style={{ padding: 14, borderRadius: 999 }} />;');
    const result = check();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /src\/legacy\.css:1: new border-radius literal 999px; use a shared radius token/);
    assert.match(result.stderr, /src\/legacy\.css:1: new padding literal 1\.5rem; use a shared spacing token/);
    assert.match(result.stderr, /src\/legacy\.css:1: new gap literal 10px; use a shared spacing token/);
    assert.match(result.stderr, /apps\/mobile\/app\/screen\.tsx:1: new padding literal 14; use a shared spacing token/);
    assert.match(result.stderr, /apps\/mobile\/app\/screen\.tsx:1: new borderRadius literal 999; use a shared radius token/);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test('web Lucide and mobile Ionicons catch literal numeric icon sizes and strokeWidth while allowing tokens and brand marks', () => {
  const webCode = `import { ArrowRight, Check } from 'lucide-react';
  import { designFoundations } from '../../packages/core/src/design/tokens';
  export const view = (
    <div>
      <VaDunuMark size={26} />
      <ArrowRight size={designFoundations.icon.size.md} />
      <ArrowRight size={15} />
      <Check size={13} strokeWidth={3} />
    </div>
  );`;
  assert.deepEqual(
    readLiterals('src/components/Sample.tsx', webCode).map(x => [x.rule, x.key, x.value, x.line]),
    [
      ['icon', 'size', '15', 7],
      ['icon', 'size', '13', 8],
      ['icon', 'strokeWidth', '3', 8],
    ]
  );

  const mobileCode = `import { Ionicons } from '@expo/vector-icons';
  import { designFoundations } from '../theme/tokens';
  export const view = (
    <View>
      <VaDunuMarkNative size={28} />
      <Ionicons name="search" size={designFoundations.icon.size.lg} />
      <Ionicons name="close" size={18} />
    </View>
  );`;
  assert.deepEqual(
    readLiterals('apps/mobile/app/sample.tsx', mobileCode).map(x => [x.rule, x.key, x.value, x.line]),
    [
      ['icon', 'size', '18', 7],
    ]
  );
});

test('CI command blocks newly added raw numeric icon sizes on web and mobile while allowing designFoundations.icon tokens', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'va-dunu-icon-drift-'));
  try {
    const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    const save = (file, value) => writeFileSync(join(cwd, file), value);
    mkdirSync(join(cwd, 'src/components'), { recursive: true });
    mkdirSync(join(cwd, 'apps/mobile/app'), { recursive: true });
    git('init', '--quiet');
    save('src/components/Btn.tsx', `import { ArrowRight } from 'lucide-react';
export const Btn = () => <ArrowRight size={designFoundations.icon.size.md} />;`);
    save('apps/mobile/app/btn.tsx', `import { Ionicons } from '@expo/vector-icons';
export const Btn = () => <Ionicons name="arrow-forward" size={designFoundations.icon.size.md} />;`);
    git('add', '.');
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', 'commit', '--quiet', '-m', 'baseline');
    const base = git('rev-parse', 'HEAD');
    const check = () => spawnSync(process.execPath,
      [fileURLToPath(new URL('./design-drift.mjs', import.meta.url)), base], { cwd, encoding: 'utf8' });

    // Adding raw numeric icon sizes fails
    save('src/components/Btn.tsx', `import { ArrowRight } from 'lucide-react';
export const Btn = () => <ArrowRight size={15} strokeWidth={1.85} />;`);
    save('apps/mobile/app/btn.tsx', `import { Ionicons } from '@expo/vector-icons';
export const Btn = () => <Ionicons name="arrow-forward" size={17} />;`);
    const result = check();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /src\/components\/Btn\.tsx:2: new icon size literal 15; use designFoundations\.icon\.size\./);
    assert.match(result.stderr, /src\/components\/Btn\.tsx:2: new icon strokeWidth literal 1\.85; use designFoundations\.icon\.stroke\./);
    assert.match(result.stderr, /apps\/mobile\/app\/btn\.tsx:2: new icon size literal 17; use designFoundations\.icon\.size\./);

    // Switching to tokenized icon sizes passes
    save('src/components/Btn.tsx', `import { ArrowRight } from 'lucide-react';
export const Btn = () => <ArrowRight size={designFoundations.icon.size.lg} strokeWidth={designFoundations.icon.stroke.emphasis} />;`);
    save('apps/mobile/app/btn.tsx', `import { Ionicons } from '@expo/vector-icons';
export const Btn = () => <Ionicons name="arrow-forward" size={designFoundations.icon.size.lg} />;`);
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

test('web TSX catches raw form controls outside FormField/ChoiceField while allowing range sliders and src/components/ui/', () => {
  const bad = `export const form = (
    <form>
      <input type="text" />
      <select><option>A</option></select>
      <textarea />
      <input type="checkbox" />
      <input type="radio" name="g" />
      <FormField id="ok" label="Ok"><input id="ok" type="text" /></FormField>
      <FormField id="bad-cb" label="Bad"><input id="bad-cb" type="checkbox" /></FormField>
      <input type="range" min={1} max={10} />
      <ChoiceField type="checkbox" label="Good" checked onChange={() => {}} />
    </form>
  );`;
  const findings = readLiterals('src/components/SampleForm.tsx', bad);
  assert.deepEqual(
    findings.map(x => [x.rule, x.key, x.value, x.line]),
    [
      ['raw-web-form-control', 'JSXElement', 'input', 3],
      ['raw-web-form-control', 'JSXElement', 'select', 4],
      ['raw-web-form-control', 'JSXElement', 'textarea', 5],
      ['raw-web-form-control', 'JSXElement', 'checkbox', 6],
      ['raw-web-form-control', 'JSXElement', 'radio', 7],
      ['raw-web-form-control', 'JSXElement', 'checkbox', 9],
    ],
  );
  // Primitives under src/components/ui/ are allowed to render raw controls.
  assert.deepEqual(
    readLiterals('src/components/ui/ChoiceField.tsx', 'export const ok = <input type="checkbox" />;'),
    [],
  );
});

test('web TSX catches raw visible role="alert"/"status" banners while allowing StatusNotice, sr-only, and lightweight counts', () => {
  const code = `export const notices = (
    <div>
      <div role="alert" className="custom-alert">Error</div>
      <p role="status" className="custom-banner">Saved</p>
      <StatusNotice tone="info" role="status">Canonical</StatusNotice>
      <div role="status" className="sr-only">Announced</div>
      <p role="status" className="meta-line">12 recipes</p>
      <p role="status" className="gear-count">5 items</p>
      <p role="status" className="bundle-edit-progress">2 of 3</p>
      <span role="status" className="acoustic-wave" />
      <div role="status" aria-live="polite" aria-atomic="true">
        {ready && <StatusNotice tone="success" role="none">Ready</StatusNotice>}
      </div>
    </div>
  );`;
  const findings = readLiterals('src/components/SampleBanner.tsx', code);
  assert.deepEqual(
    findings.map(x => [x.rule, x.key, x.value, x.line]),
    [
      ['raw-web-status-banner', 'role', 'alert', 3],
      ['raw-web-status-banner', 'role', 'status', 4],
    ],
  );
  // StatusNotice itself is allowed to render role="status" / role="alert".
  assert.deepEqual(
    readLiterals('src/components/ui/StatusNotice.tsx', 'export const ok = <div role="alert">Err</div>;'),
    [],
  );
});

test('repository has zero raw web form controls or status banners outside src/components/ui/', () => {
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
        if (repoPath.startsWith('src/components/ui/')) continue;
        const source = readFileSync(fullPath, 'utf8');
        for (const finding of readLiterals(repoPath, source)) {
          if (finding.rule === 'raw-web-form-control' || finding.rule === 'raw-web-status-banner') {
            violations.push(`${repoPath}:${finding.line}: ${finding.rule} (${finding.key}=${finding.value})`);
          }
        }
      }
    }
  };
  walk(srcRoot, '');
  assert.deepEqual(
    violations,
    [],
    `Found raw web form controls or status banners outside src/components/ui/:\n${violations.join('\n')}`,
  );
});

test('CI command allows moving unchanged CSS literals across stylesheets while still rejecting net-new literals', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'va-dunu-css-move-drift-'));
  try {
    const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    const save = (file, value) => writeFileSync(join(cwd, file), value);
    mkdirSync(join(cwd, 'src/styles'), { recursive: true });
    mkdirSync(join(cwd, 'src/components'), { recursive: true });
    git('init', '--quiet');
    save('src/styles/global.css', '.entry { color: var(--text-primary); }\n.route { padding: 1.25rem; color: #abcdef; }\n');
    git('add', '.');
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', 'commit', '--quiet', '-m', 'baseline');
    const base = git('rev-parse', 'HEAD');
    const check = () => spawnSync(
      process.execPath,
      [fileURLToPath(new URL('./design-drift.mjs', import.meta.url)), base],
      { cwd, encoding: 'utf8' }
    );

    // Extracting .route verbatim into a new route stylesheet stays green
    save('src/styles/global.css', '.entry { color: var(--text-primary); }\n');
    save('src/components/Route.css', '.route { padding: 1.25rem; color: #abcdef; }\n');
    git('add', '-N', 'src/components/Route.css');
    assert.equal(check().status, 0);

    // Adding a net-new literal alongside the moved rule still fails
    save('src/components/Route.css', '.route { padding: 1.25rem; color: #abcdef; margin: 14px; }\n');
    const result = check();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /src\/components\/Route\.css:1: new margin literal 14px/);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test('--web-all checks full src/ tree for zero-tolerance web rules while allowing legacy non-zero-tolerance CSS literals', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'va-dunu-web-all-'));
  try {
    const save = (file, value) => writeFileSync(join(cwd, file), value);
    mkdirSync(join(cwd, 'src/styles'), { recursive: true });
    mkdirSync(join(cwd, 'src/components'), { recursive: true });
    const runWebAll = () => spawnSync(
      process.execPath,
      [fileURLToPath(new URL('./design-drift.mjs', import.meta.url)), '--web-all', cwd],
      { encoding: 'utf8' }
    );

    // tokens.css is excluded even if it has raw font-size; legacy CSS color/space/radius is allowed in --web-all
    save('src/styles/tokens.css', ':root { font-size: 10px; font-weight: 800; }');
    save('src/styles/page.css', '.legacy { color: #abcdef; padding: 12px; border-radius: 6px; font-size: var(--text-caption); }');
    save('src/components/ModalDialog.tsx', 'export const ModalDialog = () => <dialog open />;');
    save('src/components/Good.tsx', `import { Check } from 'lucide-react';
export const Good = () => <Check size={designFoundations.icon.size.sm} strokeWidth={designFoundations.icon.stroke.emphasis} />;`);

    const cleanTree = checkWebTree(cwd);
    assert.equal(cleanTree.files.length, 3);
    assert.deepEqual(cleanTree.issues, []);
    const cleanCli = runWebAll();
    assert.equal(cleanCli.status, 0);
    assert.match(cleanCli.stdout, /Zero Accra Atelier zero-tolerance violations across 3 web UI files\./);

    // Introducing each zero-tolerance violation fails --web-all
    save('src/styles/page.css', '.bad { font-size: 0.74rem; font-weight: 650; }');
    save('src/components/Bad.tsx', `import { Check } from 'lucide-react';
export const Bad = () => (
  <div>
    <Check size={14} strokeWidth={2.5} />
    <dialog open />
    <p style={{ color: 'var(--state-danger)' }}>Alert</p>
  </div>
);`);

    const dirtyTree = checkWebTree(cwd);
    assert.deepEqual(
      dirtyTree.issues.map(i => [i.file, i.rule, i.key, i.value, Boolean(i.subFloor)]),
      [
        ['src/components/Bad.tsx', 'icon', 'size', '14', false],
        ['src/components/Bad.tsx', 'icon', 'strokeWidth', '2.5', false],
        ['src/components/Bad.tsx', 'raw-dialog', 'JSXElement', 'dialog', false],
        ['src/components/Bad.tsx', 'inline-danger-alert', 'color', 'var(--state-danger)', false],
        ['src/styles/page.css', 'type', 'font-size', '0.74rem', true],
        ['src/styles/page.css', 'font-weight', 'font-weight', '650', false],
      ]
    );
    const dirtyCli = runWebAll();
    assert.equal(dirtyCli.status, 1);
    assert.match(dirtyCli.stderr, /src\/components\/Bad\.tsx:4: icon size literal 14; use designFoundations\.icon\.size\./);
    assert.match(dirtyCli.stderr, /src\/components\/Bad\.tsx:4: icon strokeWidth literal 2\.5; use designFoundations\.icon\.stroke\./);
    assert.match(dirtyCli.stderr, /src\/components\/Bad\.tsx:5: raw <dialog> element/);
    assert.match(dirtyCli.stderr, /src\/components\/Bad\.tsx:6: inline color: var\(--state-danger\) alert style/);
    assert.match(dirtyCli.stderr, /src\/styles\/page\.css:1: sub-13px font-size literal 0\.74rem/);
    assert.match(dirtyCli.stderr, /src\/styles\/page\.css:1: unloaded font-weight value 650/);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test('--mobile-all enforces per-file space/radius baseline ratchet and requires lowering stale caps', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'va-dunu-mobile-ratchet-'));
  try {
    const save = (file, value) => writeFileSync(join(cwd, file), value);
    mkdirSync(join(cwd, 'apps/mobile/app'), { recursive: true });
    mkdirSync(join(cwd, 'apps/mobile/src/components'), { recursive: true });
    mkdirSync(join(cwd, 'scripts'), { recursive: true });
    const runMobileAll = () => spawnSync(
      process.execPath,
      [fileURLToPath(new URL('./design-drift.mjs', import.meta.url)), '--mobile-all', cwd],
      { encoding: 'utf8' }
    );

    save('apps/mobile/app/legacy.tsx', 'export const Legacy = () => <View style={{ padding: 10, gap: 6, borderRadius: 8 }} />;');
    save('apps/mobile/src/components/Clean.tsx', 'export const Clean = () => <View style={{ padding: designFoundations.space.md, borderRadius: designFoundations.radius.md }} />;');
    save(MOBILE_LAYOUT_BASELINE_REL, JSON.stringify({
      'apps/mobile/app/legacy.tsx': { space: 2, radius: 1 },
    }, null, 2));

    // Exact baseline match passes
    assert.deepEqual(checkMobileTree(cwd).issues, []);
    const passCli = runMobileAll();
    assert.equal(passCli.status, 0);
    assert.match(passCli.stdout, /Zero Accra Atelier token bypasses across 2 mobile TSX files\./);

    // Exceeding baseline in a tracked file fails (unit + CLI)
    save('apps/mobile/app/legacy.tsx', 'export const Legacy = () => <View style={{ padding: 10, gap: 6, marginTop: 4, borderRadius: 8 }} />;');
    const exceedCli = runMobileAll();
    assert.equal(exceedCli.status, 1);
    assert.match(exceedCli.stderr, /apps\/mobile\/app\/legacy\.tsx:1: mobile space literal count is 3 \(baseline cap: 2\)/);

    // Introducing a literal in an unlisted file fails
    save('apps/mobile/app/legacy.tsx', 'export const Legacy = () => <View style={{ padding: 10, gap: 6, borderRadius: 8 }} />;');
    save('apps/mobile/src/components/Clean.tsx', 'export const Clean = () => <View style={{ padding: 12, borderRadius: 9 }} />;');
    assert.deepEqual(
      checkMobileTree(cwd).issues.map(i => [i.file, i.rule, i.key, i.value]),
      [
        ['apps/mobile/src/components/Clean.tsx', 'space', 'padding', '12'],
        ['apps/mobile/src/components/Clean.tsx', 'radius', 'borderRadius', '9'],
      ]
    );

    // Removing a legacy literal without lowering the baseline fails (ratchet-down enforcement, unit + CLI)
    save('apps/mobile/src/components/Clean.tsx', 'export const Clean = () => <View style={{ padding: designFoundations.space.md }} />;');
    save('apps/mobile/app/legacy.tsx', 'export const Legacy = () => <View style={{ padding: 10, borderRadius: designFoundations.radius.md }} />;');
    const staleTree = checkMobileTree(cwd);
    assert.deepEqual(
      staleTree.issues.map(i => [i.file, i.rule, i.key, i.expected, i.actual]),
      [
        ['apps/mobile/app/legacy.tsx', 'mobile-ratchet-stale', 'space', 2, 1],
        ['apps/mobile/app/legacy.tsx', 'mobile-ratchet-stale', 'radius', 1, 0],
      ]
    );
    const staleCli = runMobileAll();
    assert.equal(staleCli.status, 1);
    assert.match(staleCli.stderr, /mobile space literal count dropped from 2 to 1; lower the cap in scripts\/mobile-layout-baseline\.json/);
    assert.match(staleCli.stderr, /mobile radius literal count dropped from 1 to 0; lower the cap in scripts\/mobile-layout-baseline\.json/);

    // Deleting a tracked file without removing its baseline entry fails; lowering the baseline restores green
    save(MOBILE_LAYOUT_BASELINE_REL, JSON.stringify({
      'apps/mobile/app/legacy.tsx': { space: 1, radius: 0 },
      'apps/mobile/app/deleted.tsx': { space: 3, radius: 1 },
    }, null, 2));
    assert.deepEqual(
      checkMobileTree(cwd).issues.map(i => [i.file, i.rule, i.key]),
      [['apps/mobile/app/deleted.tsx', 'mobile-ratchet-stale', 'missing-file']]
    );

    save(MOBILE_LAYOUT_BASELINE_REL, JSON.stringify({
      'apps/mobile/app/legacy.tsx': { space: 1, radius: 0 },
    }, null, 2));
    assert.deepEqual(checkMobileTree(cwd).issues, []);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
