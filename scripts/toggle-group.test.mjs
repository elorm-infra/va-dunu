import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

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
