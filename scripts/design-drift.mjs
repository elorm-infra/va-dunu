import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from '@babel/parser';

export const DEFAULT_BASELINE_PATH = 'scripts/design-drift-baseline.json';
export const MIN_FONT_SIZE_PX = 13;

const colorLiteral =
  /#[\da-f]{8}\b|#[\da-f]{6}\b|#[\da-f]{4}\b|#[\da-f]{3}\b|\b(?:rgba?|hsla?)\(\s*[\d.]+[^()]*\)/gi;

const cssColorProperty =
  /^(?:color|background(?:-color|-image)?|(?:border|outline)(?:-[a-z]+)*|text-shadow|fill|stroke|caret-color|accent-color)$/i;
const cssShadowProperty = /^box-shadow$/i;
const cssRadiusProperty = /^border(?:-(?:top|bottom)-(?:left|right))?-radius$/i;
const cssSpacingProperty =
  /^(?:(?:padding|margin)(?:-(?:top|right|bottom|left|inline|block))?|(?:row-|column-)?gap)$/i;
const cssZIndexProperty = /^z-index$/i;
const cssFontSizeProperty = /^font-size$/i;

const tsColorProperty =
  /^(?:color|[a-z]+Color|background(?:Image)?|border(?:Top|Right|Bottom|Left)?|outline|textShadow|fill|stroke)$/;
const tsShadowProperty = /^boxShadow$/;
const tsRadiusProperty = /^border(?:(?:Top|Bottom)(?:Left|Right))?Radius$/;
const tsSpacingProperty =
  /^(?:(?:padding|margin)(?:Top|Right|Bottom|Left|Horizontal|Vertical)?|(?:row|column)Gap|gap)$/;
const tsZIndexProperty = /^zIndex$/;
const tsFontSizeProperty = /^fontSize$/;

const anyCssProperty = (key) =>
  cssFontSizeProperty.test(key) ||
  cssColorProperty.test(key) ||
  cssShadowProperty.test(key) ||
  cssRadiusProperty.test(key) ||
  cssSpacingProperty.test(key) ||
  cssZIndexProperty.test(key);

const anyTsProperty = (key) =>
  tsFontSizeProperty.test(key) ||
  tsColorProperty.test(key) ||
  tsShadowProperty.test(key) ||
  tsRadiusProperty.test(key) ||
  tsSpacingProperty.test(key) ||
  tsZIndexProperty.test(key);

const isCss = (file) => file.endsWith('.css');

export const inScope = (file) =>
  /^(?:src\/(?!data\/).*\.(?:css|tsx|ts)|apps\/mobile\/(?:app|src)\/.*\.(?:tsx|ts))$/.test(file) &&
  file !== 'src/styles/tokens.css' &&
  file !== 'apps/mobile/src/theme/tokens.ts' &&
  !file.endsWith('.d.ts') &&
  !file.endsWith('.test.ts') &&
  !file.endsWith('.test.tsx');

const normalizeValue = (value) =>
  String(value)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')');

const IGNORE_KEYWORDS = new Set(['none', 'auto', 'inherit', 'initial', 'unset', 'transparent', 'currentcolor']);
const ZERO_LENGTH = /^-?0+(?:\.0+)?(?:px|rem|em|pt|vw|vh|%)?$/i;
const NUMERIC_LENGTH = /^-?(?:\d*\.)?\d+(?:px|rem|em|pt|vw|vh|vmin|vmax|ch|%)?$/i;
const PILL_RADIUS = /^(?:999|9999)(?:px)?$|^50%$|^100%$/i;

export function parseFontSizePx(value) {
  const normalized = normalizeValue(value);
  const clampMatch = normalized.match(/^clamp\(\s*([^,]+),/);
  if (clampMatch) {
    return parseFontSizePx(clampMatch[1]);
  }
  const numMatch = normalized.match(/^((?:\d*\.)?\d+)(px|rem|em|pt)?$/i);
  if (!numMatch) return null;
  const amount = Number(numMatch[1]);
  const unit = (numMatch[2] || 'px').toLowerCase();
  if (unit === 'px') return amount;
  if (unit === 'rem' || unit === 'em') return amount * 16;
  if (unit === 'pt') return amount * (4 / 3);
  return null;
}

function hasHardcodedLength(value, { allowPill = false, allowPercent100 = false } = {}) {
  const normalized = normalizeValue(value);
  if (!normalized || IGNORE_KEYWORDS.has(normalized)) return false;
  if (/^var\(--[^)]+\)$/i.test(normalized)) return false;
  const tokens = normalized.split(/[\s/]+/).filter(Boolean);
  for (const token of tokens) {
    if (IGNORE_KEYWORDS.has(token)) continue;
    if (ZERO_LENGTH.test(token)) continue;
    if (token.includes('var(--') || token.startsWith('env(') || token.startsWith('calc(')) continue;
    if (allowPill && PILL_RADIUS.test(token)) continue;
    if (allowPercent100 && token === '100%') continue;
    if (NUMERIC_LENGTH.test(token)) return true;
  }
  return false;
}

function extractExprValues(node) {
  if (!node) return [];
  switch (node.type) {
    case 'StringLiteral':
      return [node.value];
    case 'NumericLiteral':
      return [String(node.value)];
    case 'UnaryExpression':
      if (node.operator === '-' && node.argument?.type === 'NumericLiteral') {
        return [`-${node.argument.value}`];
      }
      return [];
    case 'TemplateLiteral': {
      if (node.expressions.length === 0) {
        return [node.quasis.map((q) => q.value.cooked ?? q.value.raw).join('')];
      }
      const results = [];
      for (const quasi of node.quasis) {
        const text = quasi.value.cooked ?? quasi.value.raw;
        if (text) results.push(text);
      }
      for (const expr of node.expressions) {
        results.push(...extractExprValues(expr));
      }
      return results;
    }
    case 'ConditionalExpression':
      return [...extractExprValues(node.consequent), ...extractExprValues(node.alternate)];
    case 'LogicalExpression':
      return [...extractExprValues(node.left), ...extractExprValues(node.right)];
    case 'AssignmentPattern':
      return extractExprValues(node.right);
    case 'TSAsExpression':
    case 'TSTypeAssertion':
    case 'TSSatisfiesExpression':
    case 'TSNonNullExpression':
    case 'ParenthesizedExpression':
      return extractExprValues(node.expression);
    default:
      return [];
  }
}

export function readLiterals(file, text) {
  const matches = [];
  const add = (key, rawValue, line) => {
    const value = String(rawValue).trim();
    if (!value) return;
    const normalized = normalizeValue(value);

    if (cssFontSizeProperty.test(key) || tsFontSizeProperty.test(key)) {
      if (ZERO_LENGTH.test(normalized) || IGNORE_KEYWORDS.has(normalized)) return;
      if (
        /^(?:\d*\.)?\d+(?:px|rem|em|pt|vw|vh|vmin|vmax|ch)?$/i.test(normalized) ||
        /^clamp\([^)]+\)$/i.test(normalized)
      ) {
        const px = parseFontSizePx(normalized);
        const subFloor = px !== null && px > 0 && px < MIN_FONT_SIZE_PX;
        matches.push({ rule: 'type', key, value: normalized, line, ...(subFloor ? { subFloor: true, px } : {}) });
      }
      return;
    }

    if (cssZIndexProperty.test(key) || tsZIndexProperty.test(key)) {
      if (/^-?[1-9]\d*$/.test(normalized)) {
        matches.push({ rule: 'zIndex', key, value: normalized, line });
      }
      return;
    }

    if (cssShadowProperty.test(key) || tsShadowProperty.test(key)) {
      if (IGNORE_KEYWORDS.has(normalized) || ZERO_LENGTH.test(normalized)) return;
      if (/^var\(--[^)]+\)$/i.test(normalized)) return;
      matches.push({ rule: 'shadow', key, value: normalized, line });
      return;
    }

    if (cssRadiusProperty.test(key) || tsRadiusProperty.test(key)) {
      if (hasHardcodedLength(normalized, { allowPill: true })) {
        matches.push({ rule: 'radius', key, value: normalized, line });
      }
      return;
    }

    if (cssSpacingProperty.test(key) || tsSpacingProperty.test(key)) {
      if (hasHardcodedLength(normalized, { allowPercent100: true })) {
        matches.push({ rule: 'spacing', key, value: normalized, line });
      }
      return;
    }

    if (cssColorProperty.test(key) || tsColorProperty.test(key)) {
      for (const found of value.matchAll(colorLiteral)) {
        if (/\bvar\(/i.test(found[0])) continue;
        matches.push({ rule: 'color', key, value: normalizeValue(found[0]), line });
      }
    }
  };

  if (isCss(file)) {
    // Static declarations only. Shield comments, quoted content and URL fragments.
    const clean = text.replace(
      /\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|url\([^)]*\)/gi,
      (value) => value.replace(/[^\n]/g, ' ')
    );
    for (const m of clean.matchAll(/(?:^|[;{])\s*([\w-]+)\s*:\s*([^;{}]+)/g)) {
      const prop = m[1].toLowerCase();
      if (anyCssProperty(prop)) {
        const line = clean.slice(0, m.index + m[0].indexOf(m[1])).split('\n').length;
        add(prop, m[2].replace(/\s*!important\s*$/i, '').trim(), line);
      }
    }
    return matches;
  }

  const source = parse(text, { sourceType: 'unambiguous', plugins: ['typescript', 'jsx'] });
  const visit = (node, parent = null) => {
    if (node.type === 'ObjectProperty' || node.type === 'JSXAttribute') {
      const name = node.key ?? node.name;
      const key =
        !node.computed && name && ['Identifier', 'StringLiteral', 'JSXIdentifier'].includes(name.type)
          ? (name.name ?? name.value)
          : '';
      if (anyTsProperty(key)) {
        let value = node.value;
        if (value?.type === 'JSXExpressionContainer') value = value.expression;
        for (const extracted of extractExprValues(value)) {
          add(key, extracted, node.loc.start.line);
        }
      }
    } else if (
      node.type === 'AssignmentPattern' &&
      parent?.type !== 'ObjectProperty' &&
      node.left?.type === 'Identifier' &&
      anyTsProperty(node.left.name)
    ) {
      for (const extracted of extractExprValues(node.right)) {
        add(node.left.name, extracted, node.loc.start.line);
      }
    } else if (
      node.type === 'AssignmentExpression' &&
      node.left?.type === 'MemberExpression' &&
      !node.left.computed &&
      node.left.property?.type === 'Identifier' &&
      anyTsProperty(node.left.property.name)
    ) {
      const obj = node.left.object;
      const isStyleTarget =
        (obj?.type === 'Identifier' && obj.name === 'style') ||
        (obj?.type === 'MemberExpression' &&
          !obj.computed &&
          obj.property?.type === 'Identifier' &&
          obj.property.name === 'style');
      if (isStyleTarget) {
        for (const extracted of extractExprValues(node.right)) {
          add(node.left.property.name, extracted, node.loc.start.line);
        }
      }
    }

    for (const [propKey, child] of Object.entries(node)) {
      if (propKey === 'loc' || propKey === 'start' || propKey === 'end') continue;
      if (Array.isArray(child)) {
        for (const item of child) if (item?.type) visit(item, node);
      } else if (child?.type) {
        visit(child, node);
      }
    }
  };
  visit(source.program);
  return matches;
}

export function newLiterals(file, before, after) {
  // Count each property/value per file. Formatting and moving existing declarations
  // within a file do not make old debt fail the check; a repeat or replacement does.
  const key = (m) => [m.rule, m.key, m.value].join(':');
  const baseline = new Map();
  for (const m of readLiterals(file, before)) baseline.set(key(m), (baseline.get(key(m)) ?? 0) + 1);
  return readLiterals(file, after).filter((m) => {
    const n = baseline.get(key(m)) ?? 0;
    if (!n) return true;
    baseline.set(key(m), n - 1);
    return false;
  });
}

export function summarizeLiterals(literals) {
  let sub13 = 0;
  for (const item of literals) {
    if (item.subFloor) sub13++;
  }
  return { total: literals.length, sub13 };
}

export function collectInScopeFiles(cwd = process.cwd()) {
  const results = [];
  const roots = ['src', 'apps/mobile'];
  const skipDirs = new Set(['node_modules', 'dist', '.expo', '.git']);

  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!skipDirs.has(entry.name)) walk(join(dir, entry.name));
        continue;
      }
      const abs = join(dir, entry.name);
      const rel = relative(cwd, abs).replace(/\\/g, '/');
      if (inScope(rel)) results.push(rel);
    }
  };

  for (const root of roots) walk(join(cwd, root));
  return results.sort();
}

export function scanWorkspace(cwd = process.cwd()) {
  const files = collectInScopeFiles(cwd);
  const stats = {};
  for (const file of files) {
    const literals = readLiterals(file, readFileSync(join(cwd, file), 'utf8'));
    const summary = summarizeLiterals(literals);
    if (summary.total > 0) {
      stats[file] = summary;
    }
  }
  return { files, stats };
}

export function checkBaseline(baseline, currentStats) {
  const baselineFiles = baseline?.files ?? {};
  const allFiles = new Set([...Object.keys(baselineFiles), ...Object.keys(currentStats)]);
  const issues = [];

  for (const file of [...allFiles].sort()) {
    const expected = baselineFiles[file] ?? { total: 0, sub13: 0 };
    const actual = currentStats[file] ?? { total: 0, sub13: 0 };

    if (actual.sub13 > expected.sub13) {
      issues.push({
        type: 'sub13',
        file,
        expected,
        actual,
        message: `${file}: introduces sub-13px font size (${actual.sub13} > baseline ${expected.sub13}); enforce >= ${MIN_FONT_SIZE_PX}px caption floor.`,
      });
    }
    if (actual.total > expected.total) {
      issues.push({
        type: 'exceeded',
        file,
        expected,
        actual,
        message: `${file}: literal count increased (${actual.total} > baseline ${expected.total}); use Accra Atelier semantic tokens instead of new literals.`,
      });
    } else if (actual.total < expected.total || actual.sub13 < expected.sub13) {
      issues.push({
        type: 'ratchet',
        file,
        expected,
        actual,
        message: `${file}: legacy literal count decreased (${actual.total}/${actual.sub13} sub-13px < baseline ${expected.total}/${expected.sub13} sub-13px); run \`node scripts/design-drift.mjs --update-baseline\` to ratchet the baseline down.`,
      });
    }
  }
  return issues;
}

function suggestionFor(issue) {
  if (issue.subFloor) return `font size ${issue.value} is below the ${MIN_FONT_SIZE_PX}px minimum floor; use a shared typography role`;
  switch (issue.rule) {
    case 'type':
      return 'use a shared typography role';
    case 'zIndex':
      return 'use a --z-* / designFoundations.zIndex token';
    case 'shadow':
      return 'use a --shadow-* / getElevationStyle token';
    case 'radius':
      return 'use a --radius-* / designFoundations.radius token';
    case 'spacing':
      return 'use a --space-* / designFoundations.space token';
    default:
      return 'use a semantic color token';
  }
}

function parseArgs(argv) {
  let baseCommit = null;
  let baselinePath = DEFAULT_BASELINE_PATH;
  let updateBaseline = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--update-baseline') {
      updateBaseline = true;
    } else if (arg === '--baseline') {
      baselinePath = argv[++i];
      if (!baselinePath) throw new Error('--baseline requires a file path');
    } else if (!arg.startsWith('--') && !baseCommit) {
      baseCommit = arg;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return { baseCommit, baselinePath, updateBaseline };
}

function main() {
  const { baseCommit, baselinePath, updateBaseline } = parseArgs(process.argv.slice(2));
  const cwd = process.cwd();
  const absBaseline = join(cwd, baselinePath);

  if (updateBaseline) {
    const { files, stats } = scanWorkspace(cwd);
    const payload = { version: 1, files: stats };
    writeFileSync(absBaseline, `${JSON.stringify(payload, null, 2)}\n`);
    const totalLiterals = Object.values(stats).reduce((sum, s) => sum + s.total, 0);
    const totalSub13 = Object.values(stats).reduce((sum, s) => sum + s.sub13, 0);
    console.log(
      `Updated ${baselinePath}: ${Object.keys(stats).length}/${files.length} files with ${totalLiterals} literals (${totalSub13} sub-13px).`
    );
    return;
  }

  let found = 0;

  if (baseCommit) {
    const git = (...args) =>
      execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
    const base = git('rev-parse', '--verify', '--end-of-options', `${baseCommit}^{commit}`).trim();
    const files = git('diff', '--name-only', '--no-renames', '-z', base, '--', 'src', 'apps/mobile')
      .split('\0')
      .filter((file) => inScope(file) && existsSync(join(cwd, file)));
    const paths = new Set(
      git('ls-tree', '-rz', '--name-only', base, '--', 'src', 'apps/mobile').split('\0')
    );

    for (const file of files) {
      const before = paths.has(file) ? git('show', `${base}:${file}`) : '';
      for (const issue of newLiterals(file, before, readFileSync(join(cwd, file), 'utf8'))) {
        found++;
        console.error(`${file}:${issue.line}: new ${issue.key} literal ${issue.value}; ${suggestionFor(issue)}.`);
      }
    }

    if (existsSync(absBaseline)) {
      const baseline = JSON.parse(readFileSync(absBaseline, 'utf8'));
      const { stats } = scanWorkspace(cwd);
      for (const issue of checkBaseline(baseline, stats)) {
        found++;
        console.error(issue.message);
      }
    }

    if (found) process.exitCode = 1;
    else console.log(`No new Accra Atelier literals in ${files.length} changed UI files.`);
    return;
  }

  if (!existsSync(absBaseline)) {
    throw new Error(`Baseline file not found: ${baselinePath}. Run with --update-baseline to create it.`);
  }
  const baseline = JSON.parse(readFileSync(absBaseline, 'utf8'));
  const { files, stats } = scanWorkspace(cwd);
  const issues = checkBaseline(baseline, stats);
  for (const issue of issues) {
    found++;
    console.error(issue.message);
  }
  if (found) process.exitCode = 1;
  else console.log(`Accra Atelier baseline verified across ${files.length} UI files.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
