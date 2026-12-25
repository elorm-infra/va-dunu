import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const repoRoot = resolve(import.meta.dirname, '..');
const tscBin = join(repoRoot, 'node_modules', '.bin', 'tsc');
const tmpRoot = join(repoRoot, 'node_modules', '.tmp');
const srOnlyContextPath = join(repoRoot, 'src', 'components', 'SrOnlyContext').replace(/\\/g, '/');
const contextualDisclosurePath = join(repoRoot, 'src', 'components', 'ContextualDisclosure').replace(/\\/g, '/');

function typecheckSnippet(source) {
  mkdirSync(tmpRoot, { recursive: true });
  const dir = mkdtempSync(join(tmpRoot, 'va-dunu-contextual-labels-'));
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

test('SrOnlyContext requires non-empty context and an explicit separator', () => {
  const validLiterals = typecheckSnippet(`
    import { SrOnlyContext } from '${srOnlyContextPath}';
    export const a = <SrOnlyContext context="Red palm oil (Zomi)" separator=" for " />;
    export const b = <SrOnlyContext context="Tomato Stew Base" separator=": " />;
    export const c = <SrOnlyContext context="Party Jollof" separator=" " />;
    export function Dynamic({ name }: { name: string }) {
      return <SrOnlyContext context={name} separator=" for " />;
    }
  `);
  assert.equal(validLiterals.ok, true, `Expected valid SrOnlyContext usage to compile:\n${validLiterals.output}`);

  const missingContext = typecheckSnippet(`
    import { SrOnlyContext } from '${srOnlyContextPath}';
    export const invalid = <SrOnlyContext separator=" for " />;
  `);
  assert.equal(missingContext.ok, false, 'Expected omitting context on SrOnlyContext to fail typecheck');
  assert.match(missingContext.output, /context/);

  const emptyContext = typecheckSnippet(`
    import { SrOnlyContext } from '${srOnlyContextPath}';
    export const invalid = <SrOnlyContext context="" separator=" for " />;
  `);
  assert.equal(emptyContext.ok, false, 'Expected empty string context on SrOnlyContext to fail typecheck');

  const missingSeparator = typecheckSnippet(`
    import { SrOnlyContext } from '${srOnlyContextPath}';
    export const invalid = <SrOnlyContext context="Red palm oil" />;
  `);
  assert.equal(missingSeparator.ok, false, 'Expected omitting separator on SrOnlyContext to fail typecheck');
  assert.match(missingSeparator.output, /separator/);

  const invalidSeparator = typecheckSnippet(`
    import { SrOnlyContext } from '${srOnlyContextPath}';
    export const invalid = <SrOnlyContext context="Red palm oil" separator="-" />;
  `);
  assert.equal(invalidSeparator.ok, false, 'Expected invalid separator on SrOnlyContext to fail typecheck');
});

test('ContextualDisclosure requires summary and non-empty context', () => {
  const validUsage = typecheckSnippet(`
    import { ContextualDisclosure } from '${contextualDisclosurePath}';
    export const a = (
      <ContextualDisclosure summary="Buying, using & storing" context="Red palm oil (Zomi)" open={false}>
        <p>Notes</p>
      </ContextualDisclosure>
    );
    export const b = (
      <ContextualDisclosure
        className="pantry-technique-steps"
        summary={<>How to do it <span>3 steps</span></>}
        context="Frying plantain"
        separator=" for "
      >
        <ol><li>Slice</li></ol>
      </ContextualDisclosure>
    );
    export function Dynamic({ title }: { title: string }) {
      return (
        <ContextualDisclosure summary="Another place to look" context={title}>
          <a href="#retailer">Retailer</a>
        </ContextualDisclosure>
      );
    }
  `);
  assert.equal(validUsage.ok, true, `Expected valid ContextualDisclosure usage to compile:\n${validUsage.output}`);

  const missingContext = typecheckSnippet(`
    import { ContextualDisclosure } from '${contextualDisclosurePath}';
    export const invalid = (
      <ContextualDisclosure summary="Buying, using & storing">
        <p>Notes</p>
      </ContextualDisclosure>
    );
  `);
  assert.equal(missingContext.ok, false, 'Expected omitting context on ContextualDisclosure to fail typecheck');
  assert.match(missingContext.output, /context/);

  const emptyContext = typecheckSnippet(`
    import { ContextualDisclosure } from '${contextualDisclosurePath}';
    export const invalid = (
      <ContextualDisclosure summary="Buying, using & storing" context="">
        <p>Notes</p>
      </ContextualDisclosure>
    );
  `);
  assert.equal(emptyContext.ok, false, 'Expected empty string context on ContextualDisclosure to fail typecheck');

  const missingSummary = typecheckSnippet(`
    import { ContextualDisclosure } from '${contextualDisclosurePath}';
    export const invalid = (
      <ContextualDisclosure context="Red palm oil">
        <p>Notes</p>
      </ContextualDisclosure>
    );
  `);
  assert.equal(missingSummary.ok, false, 'Expected omitting summary on ContextualDisclosure to fail typecheck');
  assert.match(missingSummary.output, /summary/);
});
