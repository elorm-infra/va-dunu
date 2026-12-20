import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parse } from '@babel/parser';

const hex = /#[\da-f]{8}\b|#[\da-f]{6}\b|#[\da-f]{4}\b|#[\da-f]{3}\b/gi;
const cssProperty = /^(?:color|background(?:-color|-image)?|(?:border|outline)(?:-[a-z]+)*|(?:box|text)-shadow|fill|stroke|font-size|font-weight)$/i;
const tsProperty = /^(?:color|[a-z]+Color|fill|stroke|fontSize|fontWeight)$/;
const LOADED_FONT_WEIGHTS = new Set([400, 500, 600, 700]);
const DEBT_METRICS = ['hex', 'sub13', 'unloadedWeight'];
export const DEFAULT_CEILINGS_PATH = 'scripts/design-drift-ceilings.json';

const isCss = file => file.endsWith('.css');
export const inScope = file => /^(?:src\/.*\.(?:css|tsx)|apps\/mobile\/(?:app|src)\/.*\.tsx)$/.test(file)
  && file !== 'src/styles/tokens.css';

export function isSub13FontSize(value) {
  const match = String(value).trim().toLowerCase().match(/^((?:\d*\.)?\d+)(px|rem|em|pt|vw)?$/);
  if (!match) return false;
  const amount = Number.parseFloat(match[1]);
  const unit = match[2] || 'px';
  if (unit === 'px') return amount < 13;
  if (unit === 'rem' || unit === 'em') return amount * 16 < 13;
  if (unit === 'pt') return amount * (4 / 3) < 13;
  return false;
}

export function isUnloadedFontWeight(value) {
  const normalized = String(value).trim();
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return false;
  return !LOADED_FONT_WEIGHTS.has(Number.parseFloat(normalized));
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
    const weight = key === 'fontWeight' || key === 'font-weight';
    if (weight) {
      if (isUnloadedFontWeight(value)) {
        matches.push({ rule: 'weight', key, value: value.trim(), line });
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

export function countDebt(file, text) {
  const counts = { hex: 0, sub13: 0, unloadedWeight: 0 };
  for (const m of readLiterals(file, text)) {
    if (m.rule === 'color') counts.hex++;
    else if (m.rule === 'type' && isSub13FontSize(m.value)) counts.sub13++;
    else if (m.rule === 'weight') counts.unloadedWeight++;
  }
  return counts;
}

export function collectDebt(files, readFile = file => readFileSync(file, 'utf8')) {
  const debt = {};
  for (const file of [...files].sort()) {
    const counts = countDebt(file, readFile(file));
    if (counts.hex || counts.sub13 || counts.unloadedWeight) {
      debt[file] = counts;
    }
  }
  return debt;
}

export function checkCeilings(actualByFile, manifest) {
  const expectedFiles = manifest?.files ?? {};
  const allFiles = new Set([...Object.keys(actualByFile), ...Object.keys(expectedFiles)]);
  const violations = [];
  for (const file of [...allFiles].sort()) {
    const actual = actualByFile[file] ?? { hex: 0, sub13: 0, unloadedWeight: 0 };
    const ceiling = expectedFiles[file] ?? { hex: 0, sub13: 0, unloadedWeight: 0 };
    const actualTotal = actual.hex + actual.sub13 + actual.unloadedWeight;
    const ceilingTotal = (ceiling.hex ?? 0) + (ceiling.sub13 ?? 0) + (ceiling.unloadedWeight ?? 0);
    if (file in expectedFiles && actualTotal === 0) {
      violations.push({
        type: 'ratchet',
        file,
        metric: 'entry',
        actual: 0,
        ceiling: ceilingTotal,
        message: `${file}: debt is now 0; ratchet down by removing this entry from ${DEFAULT_CEILINGS_PATH} (run \`node scripts/design-drift.mjs --write-ceilings\`).`,
      });
      continue;
    }
    for (const metric of DEBT_METRICS) {
      const a = actual[metric] ?? 0;
      const c = ceiling[metric] ?? 0;
      if (a > c) {
        violations.push({
          type: 'exceeded',
          file,
          metric,
          actual: a,
          ceiling: c,
          message: `${file}: ${metric} count ${a} exceeds ceiling ${c}.`,
        });
      } else if (a < c) {
        violations.push({
          type: 'ratchet',
          file,
          metric,
          actual: a,
          ceiling: c,
          message: `${file}: ${metric} count dropped from ${c} to ${a}; ratchet ${DEFAULT_CEILINGS_PATH} down (run \`node scripts/design-drift.mjs --write-ceilings\`).`,
        });
      }
    }
  }
  return violations;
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

function listInScopeFiles(git) {
  const tracked = git('ls-files', '-z', '--', 'src', 'apps/mobile').split('\0');
  const untracked = git('ls-files', '-z', '--others', '--exclude-standard', '--', 'src', 'apps/mobile').split('\0');
  return [...new Set([...tracked, ...untracked])].filter(file => file && inScope(file) && existsSync(file)).sort();
}

function runCeilingCheck(git, manifestPath = DEFAULT_CEILINGS_PATH) {
  if (!existsSync(manifestPath)) {
    console.error(`Missing drift ceiling manifest at ${manifestPath}. Run \`node scripts/design-drift.mjs --write-ceilings\`.`);
    return 1;
  }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const files = listInScopeFiles(git);
  const actual = collectDebt(files);
  const violations = checkCeilings(actual, manifest);
  for (const v of violations) console.error(v.message);
  if (!violations.length) {
    console.log(`Accra Atelier drift ceilings verified across ${files.length} UI files (${Object.keys(actual).length} grandfathered).`);
  }
  return violations.length;
}

function main() {
  const requested = process.argv[2];
  if (!requested) {
    throw new Error('Usage: node scripts/design-drift.mjs <base-commit> | --check-ceilings | --write-ceilings');
  }
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });

  if (requested === '--write-ceilings') {
    const files = listInScopeFiles(git);
    const actual = collectDebt(files);
    const payload = {
      loadedFontWeights: [...LOADED_FONT_WEIGHTS],
      minFontSizePx: 13,
      files: actual,
    };
    writeFileSync(DEFAULT_CEILINGS_PATH, JSON.stringify(payload, null, 2) + '\n');
    console.log(`Wrote ${DEFAULT_CEILINGS_PATH} (${Object.keys(actual).length} files with remaining debt).`);
    return;
  }

  if (requested === '--check-ceilings') {
    if (runCeilingCheck(git)) process.exitCode = 1;
    return;
  }

  const base = git('rev-parse', '--verify', '--end-of-options', requested + '^{commit}').trim();
  const files = git('diff', '--name-only', '--no-renames', '-z', base, '--', 'src', 'apps/mobile')
    .split('\0').filter(file => inScope(file) && existsSync(file));
  const paths = new Set(git('ls-tree', '-rz', '--name-only', base, '--', 'src', 'apps/mobile').split('\0'));
  let found = 0;
  for (const file of files) {
    const before = paths.has(file) ? git('show', base + ':' + file) : '';
    for (const issue of newLiterals(file, before, readFileSync(file, 'utf8'))) {
      found++;
      const suggestion = issue.rule === 'type'
        ? 'use a shared typography role'
        : issue.rule === 'weight'
          ? 'use a loaded font weight (400, 500, 600, or 700)'
          : 'use a semantic color token';
      console.error(`${file}:${issue.line}: new ${issue.key} literal ${issue.value}; ${suggestion}.`);
    }
  }
  if (existsSync(DEFAULT_CEILINGS_PATH)) {
    found += runCeilingCheck(git);
  }
  if (found) process.exitCode = 1;
  else console.log(`No new Accra Atelier literals in ${files.length} changed UI files.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
