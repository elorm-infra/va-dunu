import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parse } from '@babel/parser';

const hex = /#[\da-f]{8}\b|#[\da-f]{6}\b|#[\da-f]{4}\b|#[\da-f]{3}\b/gi;
const cssProperty = /^(?:color|background(?:-color|-image)?|(?:border|outline)(?:-[a-z]+)*|(?:box|text)-shadow|fill|stroke|font-size)$/i;
const tsProperty = /^(?:color|[a-z]+Color|fill|stroke|fontSize)$/;
const isCss = file => file.endsWith('.css');
export const ALLOWED_BREAKPOINTS = new Set([480, 680, 960, 1120]);
export const ALLOWED_LAYERS = new Set(['tokens', 'base', 'components', 'features', 'overrides']);
export const inScope = file => /^(?:src\/.*\.(?:css|tsx)|apps\/mobile\/(?:app|src)\/.*\.tsx)$/.test(file)
  && file !== 'src/styles/tokens.css';

function stripCssComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, value => value.replace(/[^\n]/g, ' '));
}

export function readInvalidBreakpoints(file, text) {
  if (!isCss(file)) return [];
  const clean = stripCssComments(text);
  const issues = [];
  for (const media of clean.matchAll(/@media\b([^{]+)/gi)) {
    const query = media[1];
    for (const widthMatch of query.matchAll(/(?:(?:min|max)-width\s*:\s*|width\s*(?:<=|>=|<|>)\s*)(\d+(?:\.\d+)?)px\b|(\d+(?:\.\d+)?)px\s*(?:<=|>=|<|>)\s*width\b/gi)) {
      const px = Number(widthMatch[1] ?? widthMatch[2]);
      if (!ALLOWED_BREAKPOINTS.has(px)) {
        const offset = media.index + media[0].indexOf(widthMatch[0]);
        const line = clean.slice(0, offset).split('\n').length;
        issues.push({ px, raw: widthMatch[0].trim(), line });
      }
    }
  }
  return issues;
}

export function checkCssLayers(file, text) {
  if (!isCss(file)) return [];
  const clean = stripCssComments(text);
  const issues = [];
  let depth = 0;
  let buf = '';
  let bufStart = 0;
  let hasLayerBlock = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (ch === '{') {
      if (depth === 0) {
        const prelude = buf.trim().replace(/\s+/g, ' ');
        const line = clean.slice(0, bufStart).split('\n').length;
        const layerMatch = prelude.match(/^@layer\s+([a-z0-9_-]+)$/i);
        if (layerMatch) {
          hasLayerBlock = true;
          if (!ALLOWED_LAYERS.has(layerMatch[1])) {
            issues.push({ line, message: `unknown @layer "${layerMatch[1]}"` });
          }
        } else if (prelude) {
          issues.push({ line, message: `unlayered top-level CSS rule "${prelude.slice(0, 60)}"` });
        }
        buf = '';
      }
      depth += 1;
    } else if (ch === '}') {
      depth = Math.max(0, depth - 1);
      if (depth === 0) buf = '';
    } else if (ch === ';' && depth === 0) {
      const stmt = buf.trim().replace(/\s+/g, ' ');
      if (stmt && !/^@(?:layer|charset|import)\b/i.test(stmt)) {
        const line = clean.slice(0, bufStart).split('\n').length;
        issues.push({ line, message: `unlayered top-level statement "${stmt.slice(0, 60)}"` });
      }
      buf = '';
    } else if (depth === 0) {
      if (!buf.trim() && ch.trim()) bufStart = i;
      buf += ch;
    }
  }

  if (!hasLayerBlock && clean.trim().length > 0) {
    issues.push({ line: 1, message: 'CSS file must wrap rules inside an explicit @layer block' });
  }
  return issues;
}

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
    const after = readFileSync(file, 'utf8');
    for (const issue of newLiterals(file, before, after)) {
      found++;
      const suggestion = issue.rule === 'type' ? 'use a shared typography role' : 'use a semantic color token';
      console.error(`${file}:${issue.line}: new ${issue.key} literal ${issue.value}; ${suggestion}.`);
    }
    if (isCss(file)) {
      for (const issue of readInvalidBreakpoints(file, after)) {
        found++;
        console.error(
          `${file}:${issue.line}: non-canonical @media width ${issue.raw}; use one of ${[...ALLOWED_BREAKPOINTS].join('px, ')}px.`
        );
      }
      const enforceLayer = !before || checkCssLayers(file, before).length === 0;
      if (enforceLayer) {
        for (const issue of checkCssLayers(file, after)) {
          found++;
          console.error(`${file}:${issue.line}: ${issue.message}; wrap rules in @layer.`);
        }
      }
    }
  }
  if (found) process.exitCode = 1;
  else console.log(`No new Accra Atelier literals in ${files.length} changed UI files.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
