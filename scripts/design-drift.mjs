import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parse } from '@babel/parser';

const hex = /#[\da-f]{8}\b|#[\da-f]{6}\b|#[\da-f]{4}\b|#[\da-f]{3}\b/gi;
const cssProperty = /^(?:color|background(?:-color|-image)?|(?:border|outline)(?:-[a-z]+)*|(?:box|text)-shadow|fill|stroke|font-size)$/i;
const tsProperty = /^(?:color|[a-z]+Color|fill|stroke|fontSize)$/;
const isCss = file => file.endsWith('.css');
export const inScope = file => /^(?:src\/.*\.(?:css|tsx)|apps\/mobile\/(?:app|src)\/.*\.tsx)$/.test(file)
  && file !== 'src/styles/tokens.css';

export function readLiterals(file, text) {
  const matches = [];
  const add = (key, value, line) => {
    const size = key === 'fontSize' || key === 'font-size';
    if (size) {
      if (/^(?:\d*\.)?\d+(?:px|rem|em|pt|vw)?$/i.test(value)) {
        matches.push({ rule: 'type', key, value: value.toLowerCase(), line });
      }
      return;
    }
    for (const found of value.matchAll(hex)) {
      matches.push({ rule: 'color', key, value: found[0].toLowerCase(), line });
    }
  };
  if (isCss(file)) {
    // Static declarations only. Shield comments, quoted content and URL fragments.
    const clean = text.replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|url\([^)]*\)/gi,
      value => value.replace(/[^\n]/g, ' '));
    for (const m of clean.matchAll(/(?:^|[;{])\s*([\w-]+)\s*:\s*([^;{}]+)/g)) {
      if (cssProperty.test(m[1])) {
        const line = clean.slice(0, m.index + m[0].indexOf(m[1])).split('\n').length;
        add(m[1].toLowerCase(), m[2].replace(/\s*!important\s*$/i, '').trim(), line);
      }
    }
    return matches;
  }
  const source = parse(text, { sourceType: 'unambiguous', plugins: ['typescript', 'jsx'] });
  const visit = node => {
    if (node.type === 'ObjectProperty' || node.type === 'JSXAttribute') {
      const name = node.key ?? node.name;
      const key = !node.computed && ['Identifier', 'StringLiteral', 'JSXIdentifier'].includes(name.type)
        ? name.name ?? name.value : '';
      let value = node.value;
      if (value?.type === 'JSXExpressionContainer') value = value.expression;
      if (value && tsProperty.test(key) && ['StringLiteral', 'NumericLiteral'].includes(value.type)) {
        add(key, String(value.value).trim(), node.loc.start.line);
      }
    }
    for (const child of Object.values(node)) {
      if (Array.isArray(child)) {
        for (const item of child) if (item?.type) visit(item);
      } else if (child?.type) visit(child);
    }
  };
  visit(source.program);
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

function main() {
  const requested = process.argv[2];
  if (!requested) throw new Error('Usage: node scripts/design-drift.mjs <base-commit>');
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
      const suggestion = issue.rule === 'type' ? 'use a shared typography role' : 'use a semantic color token';
      console.error(`${file}:${issue.line}: new ${issue.key} literal ${issue.value}; ${suggestion}.`);
    }
  }
  if (found) process.exitCode = 1;
  else console.log(`No new Accra Atelier literals in ${files.length} changed UI files.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
