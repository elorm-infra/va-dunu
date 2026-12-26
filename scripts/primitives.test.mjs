import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const repoRoot = resolve(import.meta.dirname, '..');
const tscBin = join(repoRoot, 'node_modules', '.bin', 'tsc');
const tmpRoot = join(repoRoot, 'node_modules', '.tmp');
const tabListPath = join(repoRoot, 'src', 'components', 'TabList').replace(/\\/g, '/');
const subNavPath = join(repoRoot, 'src', 'components', 'SubNav').replace(/\\/g, '/');
const emptyStatePath = join(repoRoot, 'src', 'components', 'EmptyState').replace(/\\/g, '/');

function typecheckSnippet(source) {
  mkdirSync(tmpRoot, { recursive: true });
  const dir = mkdtempSync(join(tmpRoot, 'va-dunu-primitives-'));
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
          types: ['vite/client'],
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

test('TabList enforces ariaLabel or ariaLabelledBy and supports strip and segmented variants', () => {
  const validStrip = typecheckSnippet(`
    import { TabList } from '${tabListPath}';
    export const ok = (
      <TabList<'a' | 'b'>
        variant="strip"
        ariaLabel="Sections"
        value="a"
        onChange={() => {}}
        tabs={[
          { value: 'a', label: 'A', panelId: 'panel-a' },
          { value: 'b', label: 'B', panelId: 'panel-b' },
        ]}
      />
    );
  `);
  assert.equal(validStrip.ok, true, validStrip.output);

  const validSegmented = typecheckSnippet(`
    import { TabList } from '${tabListPath}';
    export const ok = (
      <TabList<'cart' | 'market'>
        variant="segmented"
        ariaLabelledBy="drawer-heading"
        value="cart"
        onChange={() => {}}
        tabs={[
          { value: 'cart', label: 'Bag' },
          { value: 'market', label: 'Fresh' },
        ]}
      />
    );
  `);
  assert.equal(validSegmented.ok, true, validSegmented.output);

  const missingLabel = typecheckSnippet(`
    import { TabList } from '${tabListPath}';
    export const bad = (
      <TabList<'a' | 'b'>
        value="a"
        onChange={() => {}}
        tabs={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]}
      />
    );
  `);
  assert.equal(missingLabel.ok, false, 'Expected omitting ariaLabel/ariaLabelledBy to fail');
});

test('SubNav enforces ariaLabel or ariaLabelledBy and requires href on each item', () => {
  const valid = typecheckSnippet(`
    import { SubNav } from '${subNavPath}';
    export const ok = (
      <SubNav<'kits' | 'bundle'>
        ariaLabel="Shop collections"
        activeValue="kits"
        onSelect={() => {}}
        items={[
          { value: 'kits', label: 'Meal kits', href: '#/shop' },
          { value: 'bundle', label: 'Bundles', href: '#/shop/bundle' },
        ]}
      />
    );
  `);
  assert.equal(valid.ok, true, valid.output);

  const missingHref = typecheckSnippet(`
    import { SubNav } from '${subNavPath}';
    export const bad = (
      <SubNav<'kits'>
        ariaLabel="Shop collections"
        activeValue="kits"
        items={[{ value: 'kits', label: 'Meal kits' }]}
      />
    );
  `);
  assert.equal(missingHref.ok, false, 'Expected omitting href to fail');
});

test('EmptyState requires explicit headingLevel on card and compact variants and supports inline variant', () => {
  const validCard = typecheckSnippet(`
    import { EmptyState } from '${emptyStatePath}';
    export const ok = (
      <EmptyState
        variant="card"
        headingLevel="h2"
        title="No ingredients match"
        body="Try another name."
        action={{ label: 'Clear', onClick: () => {} }}
        suggestions={{ label: 'Or try:', items: [{ label: 'Prekese', onClick: () => {} }] }}
      />
    );
  `);
  assert.equal(validCard.ok, true, validCard.output);

  const validCompact = typecheckSnippet(`
    import { EmptyState } from '${emptyStatePath}';
    export const ok = (
      <EmptyState
        variant="compact"
        headingLevel="h3"
        title="Nothing saved"
      />
    );
  `);
  assert.equal(validCompact.ok, true, validCompact.output);

  const validInline = typecheckSnippet(`
    import { EmptyState } from '${emptyStatePath}';
    export const ok = <EmptyState variant="inline" as="span">Box 1 · No kit selected</EmptyState>;
  `);
  assert.equal(validInline.ok, true, validInline.output);

  const missingHeadingLevel = typecheckSnippet(`
    import { EmptyState } from '${emptyStatePath}';
    export const bad = (
      <EmptyState
        variant="card"
        title="Missing heading level"
      />
    );
  `);
  assert.equal(missingHeadingLevel.ok, false, 'Expected omitting headingLevel on card variant to fail');

  const invalidHeadingLevel = typecheckSnippet(`
    import { EmptyState } from '${emptyStatePath}';
    export const bad = (
      <EmptyState
        variant="compact"
        headingLevel="h1"
        title="Invalid h1"
      />
    );
  `);
  assert.equal(invalidHeadingLevel.ok, false, 'Expected h1 headingLevel to be rejected');
});
