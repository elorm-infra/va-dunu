import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { checkWebToggleGroups, inScope } from './web-toggle-group-check.mjs';

const repoRoot = resolve(import.meta.dirname, '..');
const tscBin = join(repoRoot, 'node_modules', '.bin', 'tsc');
const tmpRoot = join(repoRoot, 'node_modules', '.tmp');
const toggleGroupPath = join(repoRoot, 'src', 'components', 'ToggleGroup').replace(/\\/g, '/');

function typecheckSnippet(source) {
  mkdirSync(tmpRoot, { recursive: true });
  const dir = mkdtempSync(join(tmpRoot, 'va-dunu-toggle-group-'));
  try {
    const file = join(dir, 'check.tsx');
    const tsconfig = join(dir, 'tsconfig.json');
    writeFileSync(file, source, 'utf8');
    writeFileSync(
      tsconfig,
      JSON.stringify({
        compilerOptions: {
          target: 'es2023',
          lib: ['ES2023', 'DOM'],
          module: 'esnext',
          moduleResolution: 'bundler',
          jsx: 'react-jsx',
          strict: true,
          noEmit: true,
          skipLibCheck: true,
          verbatimModuleSyntax: true,
          erasableSyntaxOnly: true,
        },
        files: [file],
      }),
      'utf8'
    );
    try {
      execFileSync(tscBin, ['-p', tsconfig], {
        cwd: repoRoot,
        encoding: 'utf8',
        stdio: 'pipe',
      });
      return { ok: true, output: '' };
    } catch (error) {
      return {
        ok: false,
        output: `${error.stdout ?? ''}\n${error.stderr ?? ''}`,
      };
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('ToggleGroup accepts ariaLabel or ariaLabelledBy and rejects omitting or combining both', () => {
  const withAriaLabel = typecheckSnippet(`
    import { ToggleGroup } from '${toggleGroupPath}';
    export const valid = (
      <ToggleGroup<'a' | 'b'>
        ariaLabel="Mode"
        value="a"
        onChange={() => {}}
        options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]}
      />
    );
  `);
  assert.equal(withAriaLabel.ok, true, `Expected ariaLabel usage to compile:\n${withAriaLabel.output}`);

  const withAriaLabelledBy = typecheckSnippet(`
    import { ToggleGroup } from '${toggleGroupPath}';
    export const valid = (
      <ToggleGroup<'a' | 'b'>
        ariaLabelledBy="mode-heading"
        value="a"
        onChange={() => {}}
        options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]}
      />
    );
  `);
  assert.equal(withAriaLabelledBy.ok, true, `Expected ariaLabelledBy usage to compile:\n${withAriaLabelledBy.output}`);

  const missingBoth = typecheckSnippet(`
    import { ToggleGroup } from '${toggleGroupPath}';
    export const invalid = (
      <ToggleGroup<'a' | 'b'>
        value="a"
        onChange={() => {}}
        options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]}
      />
    );
  `);
  assert.equal(missingBoth.ok, false, 'Expected omitting both ariaLabel and ariaLabelledBy to fail typecheck');
  assert.match(missingBoth.output, /ariaLabel|ariaLabelledBy/);

  const bothProvided = typecheckSnippet(`
    import { ToggleGroup } from '${toggleGroupPath}';
    export const invalid = (
      <ToggleGroup<'a' | 'b'>
        ariaLabel="Mode"
        ariaLabelledBy="mode-heading"
        value="a"
        onChange={() => {}}
        options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]}
      />
    );
  `);
  assert.equal(bothProvided.ok, false, 'Expected providing both ariaLabel and ariaLabelledBy to fail typecheck');
});

test('ToggleGroup supports option ariaLabel, click event forwarding, and nullable value', async () => {
  const compiled = typecheckSnippet(`
    import { ToggleGroup } from '${toggleGroupPath}';
    export const valid = (
      <ToggleGroup<number>
        ariaLabel="Batch scale"
        value={null}
        onChange={(next, event) => {
          const detail: number = event.detail;
          void next;
          void detail;
        }}
        options={[
          { value: 1, label: '1x', ariaLabel: '1x batch (4 servings)' },
          { value: 2, label: '2x', ariaLabel: '2x batch (8 servings)' },
        ]}
      />
    );
  `);
  assert.equal(compiled.ok, true, `Expected ariaLabel + event onChange to compile:\n${compiled.output}`);

  mkdirSync(tmpRoot, { recursive: true });
  const dir = mkdtempSync(join(tmpRoot, 'va-dunu-toggle-group-runtime-'));
  try {
    const outDir = join(dir, 'out');
    const tsconfig = join(dir, 'tsconfig.json');
    writeFileSync(
      tsconfig,
      JSON.stringify({
        compilerOptions: {
          target: 'es2023',
          lib: ['ES2023', 'DOM'],
          module: 'esnext',
          moduleResolution: 'bundler',
          jsx: 'react-jsx',
          strict: true,
          rootDir: join(repoRoot, 'src', 'components'),
          outDir,
          skipLibCheck: true,
          verbatimModuleSyntax: true,
          erasableSyntaxOnly: true,
        },
        files: [join(repoRoot, 'src', 'components', 'ToggleGroup.tsx')],
      }),
      'utf8'
    );
    execFileSync(tscBin, ['-p', tsconfig], { cwd: repoRoot, encoding: 'utf8', stdio: 'pipe' });
    const mod = await import(pathToFileURL(join(outDir, 'ToggleGroup.js')).href);

    const calls = [];
    const tree = mod.ToggleGroup({
      ariaLabel: 'Batch scale',
      value: 1,
      onChange: (val, event) => calls.push({ val, detail: event.detail }),
      options: [
        { value: 1, label: '1x', ariaLabel: '1x batch (4 servings)' },
        { value: 2, label: '2x', ariaLabel: '2x batch (8 servings)' },
      ],
    });

    assert.equal(tree.props.role, 'group');
    assert.equal(tree.props['aria-label'], 'Batch scale');
    const buttons = tree.props.children;
    assert.equal(buttons.length, 2);
    assert.equal(buttons[0].props['aria-pressed'], true);
    assert.equal(buttons[0].props['aria-label'], '1x batch (4 servings)');
    assert.equal(buttons[1].props['aria-pressed'], false);
    assert.equal(buttons[1].props['aria-label'], '2x batch (8 servings)');

    const fakeEvent = { detail: 1 };
    buttons[1].props.onClick(fakeEvent);
    assert.deepEqual(calls, [{ val: 2, detail: 1 }]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('web-toggle-group-check scopes to src/**/*.tsx and rejects hand-rolled multi-button aria-pressed groups', () => {
  assert(inScope('src/components/ShopView.tsx'));
  assert(!inScope('src/components/ShopView.ts'));
  assert(!inScope('apps/mobile/app/(tabs)/index.tsx'));

  const directMulti = `
    export function BadDirect() {
      return (
        <div role="group" aria-label="View mode">
          <button type="button" aria-pressed={true}>A</button>
          <button type="button" aria-pressed={false}>B</button>
        </div>
      );
    }
  `;
  const directIssues = checkWebToggleGroups('src/components/Sample.tsx', directMulti);
  assert.equal(directIssues.length, 1);
  assert.equal(directIssues[0].rule, 'no-hand-rolled-toggle-group');

  // ToggleGroup.tsx itself is exempt
  assert.deepEqual(checkWebToggleGroups('src/components/ToggleGroup.tsx', directMulti), []);

  const mappedGroup = `
    export function BadMapped({ items }: { items: string[] }) {
      return (
        <div role="group" aria-label="Filters">
          {items.map((item) => (
            <button key={item} type="button" aria-pressed={item === 'a'}>{item}</button>
          ))}
        </div>
      );
    }
  `;
  const mappedIssues = checkWebToggleGroups('src/components/Sample.tsx', mappedGroup);
  assert.equal(mappedIssues.length, 1);
  assert.equal(mappedIssues[0].rule, 'no-hand-rolled-toggle-group');

  // Standalone single toggle, multi-select grid without role="group", and heterogeneous soundboard pass
  const allowed = `
    export function Allowed({ items }: { items: Array<{ id: string; playable: boolean }> }) {
      return (
        <div>
          <button type="button" aria-pressed={true}>Voice cues</button>
          <div className="pantry-grid">
            {items.map((item) => (
              <button key={item.id} type="button" aria-pressed={false}>{item.id}</button>
            ))}
          </div>
          <div role="group" aria-label="Six languages to explore">
            {items.map((item) =>
              item.playable ? (
                <button key={item.id} type="button" aria-pressed={false}>{item.id}</button>
              ) : (
                <div key={item.id}>{item.id}</div>
              )
            )}
          </div>
        </div>
      );
    }
  `;
  assert.deepEqual(checkWebToggleGroups('src/components/Sample.tsx', allowed), []);
});

test('web-toggle-group-check CLI exits 1 on hand-rolled role="group" and 0 when migrated to ToggleGroup', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'va-dunu-web-tg-'));
  const scriptPath = fileURLToPath(new URL('./web-toggle-group-check.mjs', import.meta.url));
  try {
    mkdirSync(join(cwd, 'src/components'), { recursive: true });
    const target = join(cwd, 'src/components/Fixture.tsx');
    writeFileSync(
      target,
      `export const Bad = () => (
        <div role="group" aria-label="Mode">
          <button type="button" aria-pressed={true}>A</button>
          <button type="button" aria-pressed={false}>B</button>
        </div>
      );`
    );
    const failed = spawnSync(process.execPath, [scriptPath, cwd], { encoding: 'utf8' });
    assert.equal(failed.status, 1);
    assert.match(failed.stderr, /no-hand-rolled-toggle-group/);

    writeFileSync(
      target,
      `export const Good = () => <ToggleGroup ariaLabel="Mode" value="a" onChange={() => {}} options={[]} />;`
    );
    const passed = spawnSync(process.execPath, [scriptPath, cwd], { encoding: 'utf8' });
    assert.equal(passed.status, 0);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
