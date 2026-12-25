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
const SETUP_PLAYWRIGHT_ACTION_PATH = join(REPO_ROOT, '.github', 'actions', 'setup-playwright', 'action.yml');
const SETUP_PLAYWRIGHT_REF = './.github/actions/setup-playwright';
const SHA_PIN_PATTERN = /^[0-9a-f]{40}$/;
const VERSIONED_UBUNTU_RUNNER_PATTERN = /^ubuntu-\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/;
const HARDCODED_UBUNTU_RELEASE_PATTERN = /ubuntu-\d+\.\d+/i;
const USES_LINE_PATTERN = /^(\s*)(?:-\s+)?uses:\s*(.+)$/;
const RUNS_ON_LINE_PATTERN = /^(\s*)runs-on:\s*(.+)$/;
const CACHE_KEY_LINE_PATTERN = /^(\s*)key:\s*(.+)$/;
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

export function scanPlaywrightRunnerPins(content, filePath = 'workflow.yml') {
  const violations = [];
  let checkedPlaywrightJobs = 0;
  let blockScalarIndent = null;
  let inJobs = false;
  let jobIndent = null;
  let currentJob = null;

  const finalizeJob = () => {
    if (!currentJob) {
      return;
    }
    if (currentJob.usesSetupPlaywright) {
      checkedPlaywrightJobs += 1;
      if (!currentJob.runsOn || !VERSIONED_UBUNTU_RUNNER_PATTERN.test(currentJob.runsOn)) {
        violations.push({
          filePath,
          job: currentJob.name,
          line: currentJob.runsOnLine ?? currentJob.line,
          runsOn: currentJob.runsOn || '<missing>',
        });
      }
    }
    currentJob = null;
  };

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

    const indent = line.length - line.trimStart().length;

    if (indent === 0) {
      finalizeJob();
      inJobs = /^jobs:\s*(?:#.*)?$/.test(line);
      jobIndent = null;
      continue;
    }

    if (!inJobs) {
      const blockMatch = line.match(BLOCK_SCALAR_PATTERN);
      if (blockMatch) {
        blockScalarIndent = blockMatch[1].length;
      }
      continue;
    }

    if (jobIndent === null || indent === jobIndent) {
      const jobHeaderMatch = line.match(/^(\s+)([A-Za-z0-9_-]+):\s*(?:#.*)?$/);
      if (jobHeaderMatch) {
        finalizeJob();
        jobIndent = jobHeaderMatch[1].length;
        currentJob = {
          name: jobHeaderMatch[2],
          line: index + 1,
          propIndent: null,
          runsOn: '',
          runsOnLine: null,
          usesSetupPlaywright: false,
        };
        continue;
      }
    }

    const blockMatch = line.match(BLOCK_SCALAR_PATTERN);
    if (blockMatch) {
      blockScalarIndent = blockMatch[1].length;
      continue;
    }

    if (!currentJob) {
      continue;
    }

    if (currentJob.propIndent === null && indent > jobIndent) {
      currentJob.propIndent = indent;
    }

    if (indent === currentJob.propIndent) {
      const runsOnMatch = line.match(RUNS_ON_LINE_PATTERN);
      if (runsOnMatch) {
        currentJob.runsOn = stripYamlValue(runsOnMatch[2]);
        currentJob.runsOnLine = index + 1;
        continue;
      }
    }

    const usesMatch = line.match(USES_LINE_PATTERN);
    if (usesMatch) {
      const reference = stripYamlValue(usesMatch[2]).replace(/\/+$/, '');
      if (reference === SETUP_PLAYWRIGHT_REF) {
        currentJob.usesSetupPlaywright = true;
      }
    }
  }

  finalizeJob();
  return { checkedPlaywrightJobs, violations };
}

export function scanActionCacheKeys(content, filePath = 'action.yml') {
  const keys = [];
  const violations = [];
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

    const keyMatch = line.match(CACHE_KEY_LINE_PATTERN);
    if (!keyMatch) {
      continue;
    }

    const value = stripYamlValue(keyMatch[2]);
    keys.push({ filePath, line: index + 1, value });
    if (HARDCODED_UBUNTU_RELEASE_PATTERN.test(value)) {
      violations.push({ filePath, line: index + 1, value });
    }
  }

  return { keys, violations };
}

test('every workflow job calling ./.github/actions/setup-playwright pins a versioned Ubuntu runner', () => {
  const workflowFiles = readdirSync(WORKFLOWS_DIR)
    .filter((entry) => entry.endsWith('.yml') || entry.endsWith('.yaml'))
    .sort();

  let totalPlaywrightJobs = 0;
  const allViolations = [];

  for (const fileName of workflowFiles) {
    const relativePath = `.github/workflows/${fileName}`;
    const content = readFileSync(join(WORKFLOWS_DIR, fileName), 'utf8');
    const { checkedPlaywrightJobs, violations } = scanPlaywrightRunnerPins(content, relativePath);
    totalPlaywrightJobs += checkedPlaywrightJobs;
    allViolations.push(...violations);
  }

  assert.ok(totalPlaywrightJobs > 0, 'Expected at least one workflow job calling setup-playwright');
  assert.deepEqual(
    allViolations,
    [],
    `Found setup-playwright jobs without a pinned versioned Ubuntu runner:\n${allViolations
      .map((item) => `  ${item.filePath}:${item.line} (${item.job}) -> runs-on: ${item.runsOn}`)
      .join('\n')}`
  );
});

test('Playwright runner pin scanner rejects ubuntu-latest on jobs calling setup-playwright', () => {
  const syntheticWorkflow = [
    'name: Synthetic Playwright Runners',
    'jobs:',
    '  build:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262',
    '      - name: Script mentioning setup-playwright',
    '        run: |',
    '          uses: ./.github/actions/setup-playwright',
    '  unpinned-browser:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: ./.github/actions/setup-playwright',
    '  pinned-browser:',
    '    runs-on: ubuntu-24.04',
    '    steps:',
    '      - uses: ./.github/actions/setup-playwright',
    '  future-pinned-browser:',
    '    steps:',
    '      - uses: ./.github/actions/setup-playwright',
    '    runs-on: ubuntu-26.04',
  ].join('\n');

  const { checkedPlaywrightJobs, violations } = scanPlaywrightRunnerPins(
    syntheticWorkflow,
    '.github/workflows/synthetic.yml'
  );

  assert.equal(checkedPlaywrightJobs, 3);
  assert.deepEqual(violations, [
    {
      filePath: '.github/workflows/synthetic.yml',
      job: 'unpinned-browser',
      line: 11,
      runsOn: 'ubuntu-latest',
    },
  ]);
});

test('setup-playwright composite action derives os-release from /etc/os-release and avoids hardcoded Ubuntu cache keys', () => {
  const content = readFileSync(SETUP_PLAYWRIGHT_ACTION_PATH, 'utf8');
  const { keys, violations } = scanActionCacheKeys(content, '.github/actions/setup-playwright/action.yml');

  assert.match(content, /\/etc\/os-release/, 'Expected setup-playwright action to read /etc/os-release');
  assert.ok(keys.length >= 2, `Expected at least 2 cache keys in setup-playwright/action.yml, found ${keys.length}`);
  assert.deepEqual(
    violations,
    [],
    `Found hardcoded Ubuntu release in setup-playwright cache keys:\n${violations
      .map((item) => `  ${item.filePath}:${item.line} -> ${item.value}`)
      .join('\n')}`
  );
  for (const key of keys) {
    assert.ok(
      key.value.includes('${{ steps.config.outputs.os-release }}'),
      `Expected cache key at ${key.filePath}:${key.line} to use \${{ steps.config.outputs.os-release }}, got: ${key.value}`
    );
  }
});

test('action cache key scanner rejects hardcoded ubuntu-24.04 and accepts os-release output', () => {
  const syntheticAction = [
    'runs:',
    '  using: composite',
    '  steps:',
    '    - uses: actions/cache@0057852bfaa89a56745cba8c7296529d2fc39830',
    '      with:',
    '        key: ${{ runner.os }}-ubuntu-24.04-node-22-playwright-1.56.1',
    '    - uses: actions/cache@0057852bfaa89a56745cba8c7296529d2fc39830',
    '      with:',
    '        key: ${{ runner.os }}-${{ steps.config.outputs.os-release }}-ms-playwright-1.56.1',
  ].join('\n');

  const { keys, violations } = scanActionCacheKeys(syntheticAction, '.github/actions/synthetic/action.yml');

  assert.equal(keys.length, 2);
  assert.deepEqual(violations, [
    {
      filePath: '.github/actions/synthetic/action.yml',
      line: 6,
      value: '${{ runner.os }}-ubuntu-24.04-node-22-playwright-1.56.1',
    },
  ]);
});
