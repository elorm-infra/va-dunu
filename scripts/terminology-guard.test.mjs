import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { test } from 'node:test';
import { parse } from '@babel/parser';
import { createServer as createViteServer } from 'vite';

const repoRoot = resolve(import.meta.dirname, '..');

const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx']);

const BANNED_UI_COPY_RULES = [
  {
    id: 'box-kit',
    pattern: /\bbox[\s-]+kits?\b/i,
    replacement: 'Meal kit / Meal kits (from DOMAIN_COPY)',
  },
  {
    id: 'cook-log',
    pattern: /\bcook\s+logs?\b/i,
    replacement: 'Kitchen journal (from DOMAIN_COPY)',
  },
  {
    id: 'region-and-units',
    pattern: /\bregion\s*&\s*units\b/i,
    replacement: 'Market & units (DOMAIN_COPY.marketAndUnits)',
  },
  {
    id: 'switch-region-and-currency',
    pattern: /\bswitch\s+region\s*&\s*currency\b/i,
    replacement: 'Switch market & currency (DOMAIN_COPY.switchMarketAndCurrency)',
  },
];

function collectSourceFiles(dirPath) {
  const results = [];
  for (const entry of readdirSync(dirPath)) {
    const fullPath = join(dirPath, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      results.push(...collectSourceFiles(fullPath));
    } else if (SOURCE_EXTENSIONS.has(extname(entry))) {
      results.push(fullPath);
    }
  }
  return results;
}

function collectUiCopyViolations(source, fileLabel) {
  const ast = parse(source, {
    sourceType: 'module',
    plugins: ['typescript', 'jsx'],
    errorRecovery: false,
  });

  const violations = [];

  function checkText(text, line) {
    if (!text || !text.trim()) return;
    for (const rule of BANNED_UI_COPY_RULES) {
      const match = rule.pattern.exec(text);
      if (match) {
        violations.push({
          file: fileLabel,
          line,
          ruleId: rule.id,
          matched: match[0],
          snippet: text.trim().slice(0, 120),
          replacement: rule.replacement,
        });
      }
    }
  }

  function walk(node, parent) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item, parent);
      return;
    }

    if (node.type === 'JSXText') {
      checkText(node.value, node.loc?.start?.line ?? 0);
      return;
    }

    if (node.type === 'StringLiteral') {
      const isModuleSpecifier =
        parent &&
        (parent.type === 'ImportDeclaration' ||
          parent.type === 'ExportNamedDeclaration' ||
          parent.type === 'ExportAllDeclaration') &&
        parent.source === node;
      const isTypeLiteral = parent && parent.type === 'TSLiteralType';
      if (!isModuleSpecifier && !isTypeLiteral) {
        checkText(node.value, node.loc?.start?.line ?? 0);
      }
      return;
    }

    if (node.type === 'TemplateElement') {
      checkText(node.value?.cooked ?? node.value?.raw ?? '', node.loc?.start?.line ?? 0);
      return;
    }

    for (const [key, value] of Object.entries(node)) {
      if (key === 'loc' || key === 'start' || key === 'end' || key === 'extra' || key === 'comments') {
        continue;
      }
      if (value && typeof value === 'object') {
        walk(value, node);
      }
    }
  }

  walk(ast.program, null);
  return violations;
}

test('UI source files and cookLogSyncController contain zero banned terminology regressions', () => {
  const targetFiles = [
    ...collectSourceFiles(join(repoRoot, 'src')),
    ...collectSourceFiles(join(repoRoot, 'apps', 'mobile', 'app')),
    ...collectSourceFiles(join(repoRoot, 'apps', 'mobile', 'src')),
    join(repoRoot, 'packages', 'core', 'src', 'utils', 'cookLogSyncController.ts'),
    join(repoRoot, 'packages', 'core', 'src', 'data', 'domainCopy.ts'),
  ];

  const violations = [];
  for (const filePath of targetFiles) {
    const relPath = relative(repoRoot, filePath).replace(/\\/g, '/');
    const source = readFileSync(filePath, 'utf8');
    violations.push(...collectUiCopyViolations(source, relPath));
  }

  // Also check Expo app.json user-facing permission copy
  const appJsonPath = join(repoRoot, 'apps', 'mobile', 'app.json');
  const appJsonText = readFileSync(appJsonPath, 'utf8');
  for (const rule of BANNED_UI_COPY_RULES) {
    const match = rule.pattern.exec(appJsonText);
    if (match) {
      violations.push({
        file: 'apps/mobile/app.json',
        line: 0,
        ruleId: rule.id,
        matched: match[0],
        snippet: match[0],
        replacement: rule.replacement,
      });
    }
  }

  assert.equal(
    violations.length,
    0,
    `Found banned UI terminology:\n${violations
      .map((v) => `  - ${v.file}:${v.line} [${v.ruleId}] matched "${v.matched}" in "${v.snippet}" -> use ${v.replacement}`)
      .join('\n')}`
  );
});

test('terminology guard detects banned UI labels and permits physical packaging nouns and internal identifiers', () => {
  const failingFixture = `
    import { something } from './cook-logs';
    export function Demo() {
      const msg = \`Clear cook log\`;
      const alt = 'Box kit express';
      const hyphen = 'See the box-kit preview';
      const hub = 'Switch region & currency';
      return (
        <div>
          <span>Region & units</span>
          <span>Box kits powering this table</span>
        </div>
      );
    }
  `;
  const caught = collectUiCopyViolations(failingFixture, 'fixture.tsx');
  const caughtRuleIds = new Set(caught.map((v) => v.ruleId));
  assert.ok(caughtRuleIds.has('box-kit'), 'must catch Box kit / box-kit');
  assert.ok(caughtRuleIds.has('cook-log'), 'must catch Cook log');
  assert.ok(caughtRuleIds.has('region-and-units'), 'must catch Region & units');
  assert.ok(caughtRuleIds.has('switch-region-and-currency'), 'must catch Switch region & currency');
  assert.equal(caught.length, 6);

  const allowedFixture = `
    // Comment mentioning Box kit and Cook log is ignored
    export interface CookLogEntry { id: string; }
    export const apiPath = '/api/cook-logs';
    export const stripSku = (s: string) => s.replace(/ Box Kit$/, '');
    export function Allowed() {
      const boxes = \`1 box, 2 boxes, Table Box, Gathering Box\`;
      return (
        <section>
          <h2>Kitchen journal</h2>
          <span>Market & units</span>
          <span>Meal kit express</span>
          <p>{boxes}</p>
        </section>
      );
    }
  `;
  const allowedViolations = collectUiCopyViolations(allowedFixture, 'allowed.tsx');
  assert.deepEqual(allowedViolations, []);
});

test('DOMAIN_COPY is flat, exported from @va-dunu/core, and COOK_LOG_SYNC_ERRORS uses kitchen journal consistently', async () => {
  const vite = await createViteServer({
    root: repoRoot,
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const core = await vite.ssrLoadModule('/packages/core/src/index.ts');
    assert.ok(core.DOMAIN_COPY && typeof core.DOMAIN_COPY === 'object', 'DOMAIN_COPY must be exported from @va-dunu/core');

    for (const [key, value] of Object.entries(core.DOMAIN_COPY)) {
      assert.equal(typeof value, 'string', `DOMAIN_COPY.${key} must be a flat string`);
      assert.ok(value.trim().length > 0, `DOMAIN_COPY.${key} must be non-empty`);
    }

    assert.equal(core.DOMAIN_COPY.mealKit, 'Meal kit');
    assert.equal(core.DOMAIN_COPY.mealKits, 'Meal kits');
    assert.equal(core.DOMAIN_COPY.kitchenJournal, 'Kitchen journal');
    assert.equal(core.DOMAIN_COPY.market, 'Market');
    assert.equal(core.DOMAIN_COPY.marketAndUnits, 'Market & units');
    assert.equal(core.DOMAIN_COPY.marketAndCurrency, 'Market and currency');
    assert.equal(core.DOMAIN_COPY.switchMarketAndCurrency, 'Switch market & currency');
    assert.equal(core.DOMAIN_COPY.culinaryRegions, 'Regions');

    for (const key of ['saveFailed', 'deleteFailed', 'fallback']) {
      const msg = core.COOK_LOG_SYNC_ERRORS[key];
      assert.match(msg, /kitchen journal/i, `COOK_LOG_SYNC_ERRORS.${key} must reference kitchen journal`);
      assert.doesNotMatch(msg, /cook log/i, `COOK_LOG_SYNC_ERRORS.${key} must not reference cook log`);
    }
  } finally {
    await vite.close();
  }
});
