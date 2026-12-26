import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const repoRoot = resolve(import.meta.dirname, '..');

const SCAN_ROOTS = [
  'src',
  'apps/mobile/app',
  'apps/mobile/src',
  'packages/core/src',
];

const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs']);

const EXCLUDED_FILES = new Set([
  // External partner contract requires `link_type: 'shopping_list'` and partner payload fields.
  'packages/core/src/services/instacartShoppingList.ts',
]);

const BANNED_TERM_RULES = [
  { label: 'Store Bag', pattern: /\bStore Bag\b/i, replacement: 'Preview bag' },
  { label: 'Va Dunu Bag', pattern: /\bVa Dunu Bag\b/i, replacement: 'Preview bag' },
  { label: 'Added to Bag', pattern: /\bAdded to Bag\b/i, replacement: 'Saved to preview bag' },
  { label: 'Fresh market list', pattern: /\bFresh market list\b/i, replacement: 'Fresh list' },
  { label: 'Supermarket shopping list', pattern: /\bSupermarket shopping list\b/i, replacement: 'Estimated store packs / Store pack estimator' },
  { label: 'Grocery shopping list', pattern: /\bGrocery shopping list\b/i, replacement: 'Store pack estimator' },
  { label: 'Build grocery list', pattern: /\bBuild grocery list\b/i, replacement: 'Plan store packs' },
  { label: 'Copy grocery list', pattern: /\bCopy grocery list\b/i, replacement: 'Copy store pack list' },
  { label: 'saved shopping list', pattern: /\bsaved shopping list\b/i, replacement: 'saved Fresh list' },
  { label: 'Bag & Fresh List', pattern: /(?<!Preview\s)\bBag & Fresh List\b/i, replacement: 'Preview bag & Fresh list' },
  { label: 'Fresh List (title-cased)', pattern: /\bFresh List\b/, replacement: 'Fresh list' },
];

function collectSourceFiles(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist' || entry.startsWith('.')) continue;
    const fullPath = join(dir, entry);
    const stats = statSync(fullPath);
    if (stats.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (SOURCE_EXTENSIONS.has(extname(entry))) {
      const rel = relative(repoRoot, fullPath).replace(/\\/g, '/');
      if (!EXCLUDED_FILES.has(rel)) {
        files.push({ fullPath, rel });
      }
    }
  }
  return files;
}

function scanSourceForBannedTerms(source, filePath) {
  const violations = [];
  const lines = source.split(/\r?\n/);
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    for (const rule of BANNED_TERM_RULES) {
      if (rule.pattern.test(line)) {
        violations.push(
          `${filePath}:${index + 1} contains banned term "${rule.label}" (use "${rule.replacement}"): ${line.trim()}`,
        );
      }
    }
  }
  return violations;
}

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());
const { SHOPPING_GLOSSARY } = await vite.ssrLoadModule('/packages/core/src/index.ts');

test('packages/core exports canonical SHOPPING_GLOSSARY for web and mobile', () => {
  assert.equal(SHOPPING_GLOSSARY.previewBag.name, 'Preview bag');
  assert.equal(SHOPPING_GLOSSARY.previewBag.saveAction, 'Save to preview bag');
  assert.equal(SHOPPING_GLOSSARY.previewBag.savedAction, 'Saved to preview bag');
  assert.equal(SHOPPING_GLOSSARY.previewBag.tabLabel(2), 'Preview bag (2)');
  assert.equal(SHOPPING_GLOSSARY.freshList.name, 'Fresh list');
  assert.equal(SHOPPING_GLOSSARY.freshList.shareTitle, 'Va Dunu Fresh list');
  assert.equal(SHOPPING_GLOSSARY.freshList.tabLabel(6), 'Fresh list (6)');
  assert.equal(SHOPPING_GLOSSARY.freshList.exportHeader('United States'), 'VA DUNU FRESH LIST (United States)');
  assert.equal(SHOPPING_GLOSSARY.freshList.previewSummary, 'Fresh list · preview');
  assert.match(SHOPPING_GLOSSARY.freshList.previewSeparateNote, /saved Fresh list/);
  assert.equal(SHOPPING_GLOSSARY.storePackEstimator.name, 'Store pack estimator');
  assert.equal(SHOPPING_GLOSSARY.storePackEstimator.planAction, 'Plan store packs');
});

test('web, mobile, and core UI source files contain zero legacy bag or list terms', () => {
  const files = SCAN_ROOTS.flatMap((root) => collectSourceFiles(join(repoRoot, root)));
  assert(files.length > 0, 'Expected UI source files to scan');

  const violations = [];
  for (const { fullPath, rel } of files) {
    const content = readFileSync(fullPath, 'utf8');
    violations.push(...scanSourceForBannedTerms(content, rel));
  }

  assert.deepEqual(
    violations,
    [],
    `Found legacy bag/list terminology in UI source files:\n${violations.join('\n')}`,
  );
});

test('terminology guard rejects reintroduced legacy labels', () => {
  const legacySamples = [
    'label: `Store Bag (${count})`',
    'label="Add to Va Dunu Bag"',
    'label={added ? "Added to Bag" : "Save"}',
    'title: "Va Dunu Fresh Market List"',
    '<h3>Supermarket shopping list</h3>',
    'aria-label="Grocery shopping list"',
    '<button>Build grocery list</button>',
    '<button>Copy grocery list</button>',
    '<p>Your saved shopping list is separate.</p>',
    'title: "Bag & Fresh List"',
    '<summary>Fresh List · preview</summary>',
  ];

  for (const sample of legacySamples) {
    const found = scanSourceForBannedTerms(sample, 'synthetic.tsx');
    assert(found.length > 0, `Expected terminology guard to flag legacy sample: ${sample}`);
  }
});

test('external Instacart shopping list contract payload remains unchanged', () => {
  const instacartPath = join(repoRoot, 'packages/core/src/services/instacartShoppingList.ts');
  const source = readFileSync(instacartPath, 'utf8');
  assert.match(source, /link_type:\s*'shopping_list'/);
});
