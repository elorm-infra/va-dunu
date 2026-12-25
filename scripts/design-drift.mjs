import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from '@babel/parser';

const colorLiteral = /#[\da-f]{8}\b|#[\da-f]{6}\b|#[\da-f]{4}\b|#[\da-f]{3}\b|\brgba?\(\s*[^)]+\)/gi;
const cssProperty = /^(?:color|background(?:-color|-image)?|(?:border|outline)(?:-[a-z]+)*|(?:box|text)-shadow|fill|stroke|font(?:-(?:size|family))?)$/i;
const tsProperty = /^(?:color|[a-z]+Color|background|border(?:[A-Z][a-zA-Z]*)?|fill|stroke|font(?:Size|Family)?|lineHeight)$/;
const cssKeyword = /^(?:inherit|initial|unset|revert|revert-layer)$/i;
const cssVar = /^var\(--[\w-]+\)$/i;
const fontTokenShorthand = /\bvar\(--[\w-]+\)\s*$/i;
const RAW_TEXT_EXEMPT = new Set(['apps/mobile/src/components/NativePrimitives.tsx']);
const normalizePath = file => file.replaceAll('\\', '/');
const isCss = file => file.endsWith('.css');
const isMobile = file => /^apps\/mobile\/(?:app|src)\/.*\.tsx$/.test(normalizePath(file));
export const inScope = file => /^(?:src\/.*\.(?:css|tsx)|apps\/mobile\/(?:app|src)\/.*\.tsx)$/.test(normalizePath(file))
  && normalizePath(file) !== 'src/styles/tokens.css';

function scanCssText(text, add, baseLine = 1, colorOnly = false) {
  // Static declarations only. Shield comments, quoted content and URL fragments.
  const clean = text.replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|url\([^)]*\)/gi,
    value => value.replace(/[^\n]/g, ' '));
  for (const m of clean.matchAll(/(?:^|[;{])\s*([\w-]+)\s*:\s*([^;{}]+)/g)) {
    if (cssProperty.test(m[1])) {
      const key = m[1].toLowerCase();
      if (colorOnly && /^(?:font(?:-(?:size|family))?)$/i.test(key)) continue;
      const lineOffset = clean.slice(0, m.index + m[0].indexOf(m[1])).split('\n').length - 1;
      const line = baseLine + lineOffset;
      const valStart = m.index + m[0].indexOf(':') + 1;
      const valEnd = m.index + m[0].length;
      const raw = (key === 'font' || key === 'font-family')
        ? text.slice(valStart, valEnd).replace(/\/\*[\s\S]*?\*\//g, ' ')
        : m[2];
      add(key, raw.replace(/\s*!important\s*$/i, '').trim(), line);
    }
  }
}

function collectStyleValues(expr, out = []) {
  if (!expr) return out;
  if (expr.type === 'JSXExpressionContainer') {
    return collectStyleValues(expr.expression, out);
  }
  if (expr.type === 'TSAsExpression' || expr.type === 'TSSatisfiesExpression' || expr.type === 'ParenthesizedExpression') {
    return collectStyleValues(expr.expression, out);
  }
  if (expr.type === 'ConditionalExpression') {
    collectStyleValues(expr.consequent, out);
    collectStyleValues(expr.alternate, out);
    return out;
  }
  if (expr.type === 'StringLiteral' || expr.type === 'NumericLiteral') {
    out.push({ value: String(expr.value).trim(), line: expr.loc?.start.line });
  } else if (expr.type === 'TemplateLiteral' && expr.expressions.length === 0) {
    const raw = expr.quasis.map(q => q.value.cooked ?? q.value.raw).join('').trim();
    out.push({ value: raw, line: expr.loc?.start.line });
  }
  return out;
}

export function readLiterals(file, text) {
  const normalizedFile = normalizePath(file);
  const matches = [];
  const add = (key, value, line) => {
    const size = key === 'fontSize' || key === 'font-size' || key === 'lineHeight' || key === 'line-height';
    if (size) {
      if (/^(?:\d*\.)?\d+(?:px|rem|em|pt|vw)?$/i.test(value)) {
        matches.push({ rule: 'type', key, value: value.toLowerCase(), line });
      }
      return;
    }
    const fontFamily = key === 'font-family' || key === 'fontFamily';
    if (fontFamily || key === 'font') {
      const normalized = value.replace(/\s+/g, ' ').trim();
      if (!normalized || cssKeyword.test(normalized) || cssVar.test(normalized)) return;
      if (key === 'font' && fontTokenShorthand.test(normalized)) return;
      matches.push({ rule: 'type', key, value: normalized.toLowerCase(), line });
      return;
    }
    for (const found of value.matchAll(colorLiteral)) {
      if (/\bvar\s*\(/i.test(found[0])) continue;
      const normalized = found[0]
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .replace(/\(\s+/g, '(')
        .replace(/\s+\)/g, ')')
        .replace(/\s*,\s*/g, ',');
      matches.push({ rule: 'color', key, value: normalized, line });
    }
  };
  if (isCss(normalizedFile)) {
    scanCssText(text, add);
    return matches;
  }
  const source = parse(text, { sourceType: 'unambiguous', plugins: ['typescript', 'jsx'] });
  const mobile = isMobile(normalizedFile);
  const designFoundationIds = new Set(['designFoundations']);
  if (mobile) {
    for (const stmt of source.program.body) {
      if (stmt.type !== 'ImportDeclaration') continue;
      for (const spec of stmt.specifiers) {
        if (spec.type === 'ImportSpecifier' && spec.imported.type === 'Identifier' && spec.imported.name === 'designFoundations') {
          designFoundationIds.add(spec.local.name);
        }
      }
    }
  }
  const visit = (node, parent) => {
    if (node.type === 'ObjectProperty' || node.type === 'JSXAttribute') {
      const name = node.key ?? node.name;
      const key = !node.computed && ['Identifier', 'StringLiteral', 'JSXIdentifier'].includes(name.type)
        ? name.name ?? name.value : '';
      if (node.value && tsProperty.test(key)) {
        for (const leaf of collectStyleValues(node.value)) {
          add(key, leaf.value, leaf.line ?? node.loc.start.line);
        }
      }
    }
    if (node.type === 'TemplateLiteral') {
      const cssCandidate = node.quasis
        .map((q, idx) => q.value.raw + (idx < node.expressions.length ? 'var(--template-expr)' : ''))
        .join('');
      if (cssCandidate.includes(':') && colorLiteral.test(cssCandidate)) {
        colorLiteral.lastIndex = 0;
        scanCssText(cssCandidate, add, node.loc.start.line, true);
      }
      colorLiteral.lastIndex = 0;
    }
    if (node.type === 'JSXOpeningElement') {
      if (node.name.type === 'JSXIdentifier' && node.name.name === 'meta') {
        let isThemeColor = false;
        let contentAttr = null;
        for (const attr of node.attributes) {
          if (attr.type !== 'JSXAttribute' || attr.name.type !== 'JSXIdentifier') continue;
          if (attr.name.name === 'name' && attr.value?.type === 'StringLiteral' && attr.value.value === 'theme-color') {
            isThemeColor = true;
          } else if (attr.name.name === 'content') {
            contentAttr = attr;
          }
        }
        if (isThemeColor && contentAttr?.value) {
          for (const leaf of collectStyleValues(contentAttr.value)) {
            add('theme-color', leaf.value, leaf.line ?? contentAttr.loc.start.line);
          }
        }
      }
      if (mobile && !RAW_TEXT_EXEMPT.has(normalizedFile)) {
        const rawText =
          (node.name.type === 'JSXIdentifier' && node.name.name === 'Text') ||
          (node.name.type === 'JSXMemberExpression' && node.name.property.type === 'JSXIdentifier' && node.name.property.name === 'Text');
        if (rawText) {
          matches.push({ rule: 'raw-text', key: 'JSXElement', value: 'Text', line: node.loc.start.line });
        }
      }
    }
    if (mobile && node.type === 'MemberExpression' && !node.computed) {
      const isLegacyTypeProp =
        node.object.type === 'MemberExpression' &&
        !node.object.computed &&
        node.object.object.type === 'Identifier' &&
        designFoundationIds.has(node.object.object.name) &&
        node.object.property.type === 'Identifier' &&
        node.object.property.name === 'type' &&
        node.property.type === 'Identifier';
      if (isLegacyTypeProp) {
        matches.push({ rule: 'legacy-type', key: 'designFoundations.type', value: node.property.name, line: node.loc.start.line });
      } else if (
        node.object.type === 'Identifier' &&
        designFoundationIds.has(node.object.name) &&
        node.property.type === 'Identifier' &&
        node.property.name === 'type' &&
        !(parent?.type === 'MemberExpression' && !parent.computed && parent.object === node)
      ) {
        matches.push({ rule: 'legacy-type', key: 'designFoundations.type', value: 'type', line: node.loc.start.line });
      }
    }
    for (const child of Object.values(node)) {
      if (Array.isArray(child)) {
        for (const item of child) if (item?.type) visit(item, node);
      } else if (child?.type) visit(child, node);
    }
  };
  visit(source.program, null);
  return matches;
}

export function newLiterals(file, before, after) {
  // Count each property/value per file. Formatting and moving existing declarations
  // within a file do not make old debt fail the check; a repeat or replacement does.
  const key = m => [m.rule, m.key, m.value].join(':');
  const baseline = new Map();
  for (const m of readLiterals(file, before)) baseline.set(key(m), (baseline.get(key(m)) ?? 0) + 1);
  return readLiterals(file, after).filter(m => {
    const n = baseline.get(key(m)) ?? 0;
    if (!n) return true;
    baseline.set(key(m), n - 1);
    return false;
  });
}

export function collectMobileFiles(rootDir = process.cwd()) {
  const files = [];
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith('.tsx')) {
        const rel = normalizePath(relative(rootDir, full));
        if (isMobile(rel)) files.push({ full, rel });
      }
    }
  };
  walk(join(rootDir, 'apps/mobile/app'));
  walk(join(rootDir, 'apps/mobile/src'));
  return files.sort((a, b) => a.rel.localeCompare(b.rel));
}

export function checkMobileTree(rootDir = process.cwd()) {
  const files = collectMobileFiles(rootDir);
  const issues = [];
  for (const { full, rel } of files) {
    for (const issue of readLiterals(rel, readFileSync(full, 'utf8'))) {
      issues.push({ file: rel, ...issue });
    }
  }
  return { files, issues };
}

function formatIssue(file, issue, prefix = '') {
  if (issue.rule === 'raw-text') {
    return `${file}:${issue.line}: ${prefix}raw <${issue.value}> element; use VaText from NativePrimitives.`;
  }
  if (issue.rule === 'legacy-type') {
    const ref = issue.value === 'type' ? issue.key : `${issue.key}.${issue.value}`;
    return `${file}:${issue.line}: ${prefix}deprecated ${ref} reference; use designFoundations.typography or VaText.`;
  }
  const suggestion = issue.rule === 'type' ? 'use a shared typography role' : 'use a semantic color token';
  return `${file}:${issue.line}: ${prefix}${issue.key} literal ${issue.value}; ${suggestion}.`;
}

function main() {
  const requested = process.argv[2];
  if (!requested) {
    throw new Error('Usage: node scripts/design-drift.mjs <base-commit> | --mobile-all [root-dir]');
  }
  if (requested === '--mobile-all') {
    const rootDir = process.argv[3] ?? process.cwd();
    const { files, issues } = checkMobileTree(rootDir);
    for (const issue of issues) {
      console.error(formatIssue(issue.file, issue));
    }
    if (issues.length) {
      process.exitCode = 1;
    } else {
      console.log(`Zero Accra Atelier token bypasses across ${files.length} mobile TSX files.`);
    }
    return;
  }
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  const base = git('rev-parse', '--verify', '--end-of-options', requested + '^{commit}').trim();
  const files = git('diff', '--name-only', '--no-renames', '-z', base, '--', 'src', 'apps/mobile')
    .split('\0').filter(file => inScope(file) && existsSync(file));
  const paths = new Set(git('ls-tree', '-rz', '--name-only', base, '--', 'src', 'apps/mobile').split('\0'));
  let found = 0;
  for (const file of files) {
    const before = paths.has(file) ? git('show', base + ':' + file) : '';
    for (const issue of newLiterals(file, before, readFileSync(file, 'utf8'))) {
      found++;
      console.error(formatIssue(file, issue, 'new '));
    }
  }
  if (found) process.exitCode = 1;
  else console.log(`No new Accra Atelier literals in ${files.length} changed UI files.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
