import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const WORKFLOWS_DIR = join(REPO_ROOT, '.github', 'workflows');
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

test('every remote GitHub Actions uses: reference in .github/workflows/ is pinned to a 40-char lowercase SHA', () => {
  const workflowFiles = readdirSync(WORKFLOWS_DIR)
    .filter((entry) => entry.endsWith('.yml') || entry.endsWith('.yaml'))
    .sort();

  assert.ok(workflowFiles.length > 0, 'Expected at least one workflow file in .github/workflows/');

  let totalRemoteActions = 0;
  const allViolations = [];

  for (const fileName of workflowFiles) {
    const relativePath = `.github/workflows/${fileName}`;
    const content = readFileSync(join(WORKFLOWS_DIR, fileName), 'utf8');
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
