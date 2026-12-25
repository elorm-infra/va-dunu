import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const WORKFLOWS_DIR = join(REPO_ROOT, '.github', 'workflows');
const ACTIONS_DIR = join(REPO_ROOT, '.github', 'actions');
const COMPOSITE_ACTION_FILENAMES = new Set(['action.yml', 'action.yaml']);
const SHA_PIN_PATTERN = /^[0-9a-f]{40}$/;
const USES_LINE_PATTERN = /^(\s*)(?:-\s+)?uses:\s*(.+)$/;
const BLOCK_SCALAR_PATTERN = /^(\s*)(?:-\s+)?[^#\s][^:]*:\s*[|>][+-]?\d*(?:\s+#.*)?$/;

function stripYamlValue(rawValue) {
  const trimmed = rawValue.trim();
  if (trimmed.startsWith("'") || trimmed.startsWith('"')) {
    const quote = trimmed[0];
    const closingIndex = trimmed.indexOf(quote, 1);
    if (closingIndex !== -1) {
      return trimmed.slice(1, closingIndex).trim();
    }
  }
  return trimmed.replace(/\s+#.*$/, '').trim();
}

export function scanWorkflowActionPins(content, filePath = 'workflow.yml') {
  const violations = [];
  let checkedRemoteCount = 0;
  let blockScalarIndent = null;

  const lines = content.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const trimmed = line.trim();

    if (blockScalarIndent !== null) {
      if (trimmed === '') {
        continue;
      }
      const indent = line.length - line.trimStart().length;
      if (indent > blockScalarIndent) {
        continue;
      }
      blockScalarIndent = null;
    }

    if (trimmed === '' || trimmed.startsWith('#')) {
      continue;
    }

    const blockMatch = line.match(BLOCK_SCALAR_PATTERN);
    if (blockMatch) {
      blockScalarIndent = blockMatch[1].length;
      continue;
    }

    const usesMatch = line.match(USES_LINE_PATTERN);
    if (!usesMatch) {
      continue;
    }

    const reference = stripYamlValue(usesMatch[2]);
    if (!reference || reference.startsWith('./') || reference.startsWith('docker://')) {
      continue;
    }

    checkedRemoteCount += 1;
    const atIndex = reference.lastIndexOf('@');
    const ref = atIndex === -1 ? '' : reference.slice(atIndex + 1);

    if (!SHA_PIN_PATTERN.test(ref)) {
      violations.push({
        filePath,
        line: index + 1,
        reference,
      });
    }
  }

  return { checkedRemoteCount, violations };
}

export function findCompositeActionFiles(actionsDir = ACTIONS_DIR, relativePrefix = '.github/actions') {
  if (!existsSync(actionsDir)) {
    return [];
  }

  const discovered = [];
  const walk = (currentDir, currentPrefix) => {
    const entries = readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const nextPath = join(currentDir, entry.name);
      const nextRelativePath = currentPrefix ? `${currentPrefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(nextPath, nextRelativePath);
      } else if (entry.isFile() && COMPOSITE_ACTION_FILENAMES.has(entry.name)) {
        discovered.push(nextRelativePath);
      }
    }
  };

  walk(actionsDir, relativePrefix);
  return discovered.sort();
}

test('every remote GitHub Actions uses: reference in .github/workflows/ and .github/actions/ is pinned to a 40-char lowercase SHA', () => {
  const workflowFiles = readdirSync(WORKFLOWS_DIR)
    .filter((entry) => entry.endsWith('.yml') || entry.endsWith('.yaml'))
    .sort();
  const compositeActionFiles = findCompositeActionFiles(ACTIONS_DIR);

  assert.ok(workflowFiles.length > 0, 'Expected at least one workflow file in .github/workflows/');
  assert.ok(compositeActionFiles.length > 0, 'Expected at least one composite action file in .github/actions/');

  const filesToScan = [
    ...workflowFiles.map((fileName) => ({
      relativePath: `.github/workflows/${fileName}`,
      fullPath: join(WORKFLOWS_DIR, fileName),
    })),
    ...compositeActionFiles.map((relativePath) => ({
      relativePath,
      fullPath: join(REPO_ROOT, relativePath),
    })),
  ];

  let totalRemoteActions = 0;
  const allViolations = [];

  for (const { relativePath, fullPath } of filesToScan) {
    const content = readFileSync(fullPath, 'utf8');
    const { checkedRemoteCount, violations } = scanWorkflowActionPins(content, relativePath);
    totalRemoteActions += checkedRemoteCount;
    allViolations.push(...violations);
  }

  assert.ok(totalRemoteActions > 0, 'Expected at least one remote GitHub Actions reference to be checked');
  assert.deepEqual(
    allViolations,
    [],
    `Found unpinned GitHub Actions references:\n${allViolations
      .map((item) => `  ${item.filePath}:${item.line} -> ${item.reference}`)
      .join('\n')}`
  );
});

test('workflow pin scanner rejects mutable tags, branches, short or uppercase SHAs, and missing refs', () => {
  const syntheticWorkflow = [
    'name: Synthetic',
    'jobs:',
    '  test:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '      - name: Branch ref',
    '        uses: actions/setup-node@main',
    '      - uses: "actions/upload-artifact@ea165f8"',
    '      - uses: actions/deploy-pages@D6DB90164AC5ED86F2B6AED7E0FEBAC5B3C0C03E',
    '      - uses: org/repo/.github/workflows/reusable.yml@v1',
    '      - uses: actions/missing-ref',
  ].join('\n');

  const { checkedRemoteCount, violations } = scanWorkflowActionPins(
    syntheticWorkflow,
    '.github/workflows/synthetic.yml'
  );

  assert.equal(checkedRemoteCount, 6);
  assert.deepEqual(violations, [
    { filePath: '.github/workflows/synthetic.yml', line: 6, reference: 'actions/checkout@v4' },
    { filePath: '.github/workflows/synthetic.yml', line: 8, reference: 'actions/setup-node@main' },
    { filePath: '.github/workflows/synthetic.yml', line: 9, reference: 'actions/upload-artifact@ea165f8' },
    {
      filePath: '.github/workflows/synthetic.yml',
      line: 10,
      reference: 'actions/deploy-pages@D6DB90164AC5ED86F2B6AED7E0FEBAC5B3C0C03E',
    },
    {
      filePath: '.github/workflows/synthetic.yml',
      line: 11,
      reference: 'org/repo/.github/workflows/reusable.yml@v1',
    },
    { filePath: '.github/workflows/synthetic.yml', line: 12, reference: 'actions/missing-ref' },
  ]);
});

test('workflow pin scanner accepts 40-char lowercase SHAs, local actions, docker refs, comments, and run blocks', () => {
  const validWorkflow = [
    'name: Valid',
    'jobs:',
    '  build:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      # uses: actions/checkout@v4',
    '      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4',
    "      - uses: 'actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020' # v4",
    '      - uses: ./local/action',
    '      - uses: docker://alpine:3.20',
    '      - name: Script mentioning uses',
    '        run: |',
    '          echo "uses: actions/checkout@v4"',
    '          cat <<EOF',
    '          - uses: actions/setup-node@v4',
    '          EOF',
  ].join('\n');

  const { checkedRemoteCount, violations } = scanWorkflowActionPins(
    validWorkflow,
    '.github/workflows/valid.yml'
  );

  assert.equal(checkedRemoteCount, 2);
  assert.deepEqual(violations, []);
});

test('workflow pin scanner rejects unpinned remote refs in composite action manifests', () => {
  const compositeManifest = [
    'name: Synthetic Composite',
    'description: >-',
    '  Mentions uses: actions/cache@v4 in a folded block scalar.',
    'runs:',
    '  using: composite',
    '  steps:',
    '    - name: Unpinned tag',
    '      uses: actions/cache@v4',
    '    - uses: actions/setup-node@main',
    '    - uses: "actions/upload-artifact@ea165f8"',
    '    - uses: actions/cache@0057852BFAA89A56745CBA8C7296529D2FC39830',
    '    - uses: actions/missing-ref',
  ].join('\n');

  const { checkedRemoteCount, violations } = scanWorkflowActionPins(
    compositeManifest,
    '.github/actions/synthetic/action.yml'
  );

  assert.equal(checkedRemoteCount, 5);
  assert.deepEqual(violations, [
    { filePath: '.github/actions/synthetic/action.yml', line: 8, reference: 'actions/cache@v4' },
    { filePath: '.github/actions/synthetic/action.yml', line: 9, reference: 'actions/setup-node@main' },
    { filePath: '.github/actions/synthetic/action.yml', line: 10, reference: 'actions/upload-artifact@ea165f8' },
    {
      filePath: '.github/actions/synthetic/action.yml',
      line: 11,
      reference: 'actions/cache@0057852BFAA89A56745CBA8C7296529D2FC39830',
    },
    { filePath: '.github/actions/synthetic/action.yml', line: 12, reference: 'actions/missing-ref' },
  ]);
});

test('workflow pin scanner accepts 40-char lowercase SHAs and skips block scalars, comments, local, and docker refs in composite actions', () => {
  const validCompositeManifest = [
    'name: Valid Composite',
    'description: >-',
    '  Installs dependencies and mentions uses: actions/cache@v4',
    '  across multiple folded lines.',
    'runs:',
    '  using: composite',
    '  steps:',
    '    # uses: actions/cache@v4',
    '    - name: Cache driver',
    '      uses: actions/cache@0057852bfaa89a56745cba8c7296529d2fc39830 # v4',
    '    - uses: ./nested/helper',
    '    - uses: docker://alpine:3.20',
    '    - shell: bash',
    '      run: |',
    '        echo "uses: actions/cache@v4"',
  ].join('\n');

  const { checkedRemoteCount, violations } = scanWorkflowActionPins(
    validCompositeManifest,
    '.github/actions/valid/action.yaml'
  );

  assert.equal(checkedRemoteCount, 1);
  assert.deepEqual(violations, []);
});

test('findCompositeActionFiles recursively discovers nested action.yml and action.yaml files and ignores unrelated files', () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'va-dunu-composite-actions-'));
  try {
    mkdirSync(join(tempRoot, 'setup-playwright'), { recursive: true });
    mkdirSync(join(tempRoot, 'nested', 'deep', 'cache-helper'), { recursive: true });
    mkdirSync(join(tempRoot, 'empty-dir'), { recursive: true });

    writeFileSync(join(tempRoot, 'action.yml'), 'name: Root Action\n');
    writeFileSync(join(tempRoot, 'README.md'), '# Actions\n');
    writeFileSync(join(tempRoot, 'setup-playwright', 'action.yml'), 'name: Setup Playwright\n');
    writeFileSync(join(tempRoot, 'setup-playwright', 'helper.yml'), 'key: value\n');
    writeFileSync(join(tempRoot, 'nested', 'action.yaml'), 'name: Nested Action\n');
    writeFileSync(join(tempRoot, 'nested', 'deep', 'cache-helper', 'action.yaml'), 'name: Deep Action\n');
    writeFileSync(join(tempRoot, 'nested', 'deep', 'cache-helper', 'notes.yaml'), 'note: ignored\n');

    assert.deepEqual(findCompositeActionFiles(tempRoot), [
      '.github/actions/action.yml',
      '.github/actions/nested/action.yaml',
      '.github/actions/nested/deep/cache-helper/action.yaml',
      '.github/actions/setup-playwright/action.yml',
    ]);
    assert.deepEqual(findCompositeActionFiles(join(tempRoot, 'does-not-exist')), []);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});
