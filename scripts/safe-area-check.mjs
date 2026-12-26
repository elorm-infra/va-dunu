import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from '@babel/parser';

const REQUIRED_SAFE_TOKENS = [
  ['--safe-top', 'safe-area-inset-top'],
  ['--safe-right', 'safe-area-inset-right'],
  ['--safe-bottom', 'safe-area-inset-bottom'],
  ['--safe-left', 'safe-area-inset-left'],
];

const REQUIRED_OVERLAY_SELECTORS = [
  { file: 'src/styles/global.css', selector: '.site-header' },
  { file: 'src/styles/global.css', selector: '.skip-link:focus' },
  { file: 'src/styles/global.css', selector: '.timer-dock' },
  { file: 'src/styles/global.css', selector: '.drawer-head' },
  { file: 'src/styles/global.css', selector: '.drawer-footer' },
  { file: 'src/styles/global.css', selector: '.mobile-nav-panel' },
  { file: 'src/styles/global.css', selector: '.modal-backdrop' },
  { file: 'src/components/ShoppingDialogs.css', selector: '.va-dunu-shopping-dialog.modal-backdrop' },
  { file: 'src/components/ShoppingDialogs.css', selector: '.va-dunu-shopping-dialog .drawer-head' },
];

const EXEMPT_MOBILE_SCREENS = new Set([
  'apps/mobile/app/+html.tsx',
  'apps/mobile/app/+not-found.tsx',
  'apps/mobile/app/_layout.tsx',
  'apps/mobile/app/design-reference.tsx',
  'apps/mobile/app/hosting-qualification.tsx',
]);

function lineNumberAt(text, index) {
  return text.slice(0, index).split('\n').length;
}

function stripCssComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, (match) => match.replace(/[^\n]/g, ' '));
}

export function checkViewportMeta(htmlText, file = 'index.html') {
  const issues = [];
  const metaMatch = htmlText.match(/<meta\b[^>]*\bname=["']viewport["'][^>]*>/i);
  if (!metaMatch) {
    issues.push({
      file,
      line: 1,
      rule: 'viewport-fit-cover',
      message: 'Missing <meta name="viewport"> tag.',
    });
    return issues;
  }

  const contentMatch = metaMatch[0].match(/\bcontent=["']([^"']*)["']/i);
  const content = contentMatch ? contentMatch[1] : '';
  const line = lineNumberAt(htmlText, metaMatch.index ?? 0);

  if (!/\bviewport-fit\s*=\s*cover\b/i.test(content)) {
    issues.push({
      file,
      line,
      rule: 'viewport-fit-cover',
      message: 'Viewport meta tag must include viewport-fit=cover so env(safe-area-inset-*) activates on notched iOS devices.',
    });
  }

  return issues;
}

function extractRuleBodiesForSelector(cssText, targetSelector) {
  const clean = stripCssComments(cssText);
  const bodies = [];
  let idx = 0;

  while (idx < clean.length) {
    const open = clean.indexOf('{', idx);
    if (open === -1) break;
    const headerStart =
      Math.max(
        clean.lastIndexOf('}', open - 1),
        clean.lastIndexOf(';', open - 1),
        clean.lastIndexOf('{', open - 1)
      ) + 1;
    const header = clean.slice(headerStart, open).trim();

    if (header.startsWith('@')) {
      idx = open + 1;
      continue;
    }

    let depth = 1;
    let cursor = open + 1;
    while (cursor < clean.length && depth > 0) {
      if (clean[cursor] === '{') depth += 1;
      else if (clean[cursor] === '}') depth -= 1;
      cursor += 1;
    }

    const body = clean.slice(open + 1, cursor - 1);
    const selectors = header.split(',').map((s) => s.replace(/\s+/g, ' ').trim());
    if (selectors.includes(targetSelector)) {
      bodies.push({ body, line: lineNumberAt(clean, headerStart) });
    }
    idx = cursor;
  }

  return bodies;
}

export function checkWebSafeAreaCss(cssFilesByRelPath) {
  const issues = [];
  const globalCssPath = 'src/styles/global.css';
  const globalCss = cssFilesByRelPath.get(globalCssPath);

  if (!globalCss) {
    issues.push({
      file: globalCssPath,
      line: 1,
      rule: 'safe-area-tokens',
      message: 'Missing src/styles/global.css.',
    });
  } else {
    const cleanGlobal = stripCssComments(globalCss);
    for (const [token, envName] of REQUIRED_SAFE_TOKENS) {
      const tokenRe = new RegExp(`${token}\\s*:\\s*env\\(\\s*${envName}\\s*,\\s*0px\\s*\\)`);
      if (!tokenRe.test(cleanGlobal)) {
        issues.push({
          file: globalCssPath,
          line: 1,
          rule: 'safe-area-tokens',
          message: `Define ${token}: env(${envName}, 0px) in :root inside ${globalCssPath}.`,
        });
      }
    }
  }

  for (const [file, text] of cssFilesByRelPath.entries()) {
    const clean = stripCssComments(text);
    const envRe = /\benv\(\s*safe-area-inset-(?:top|right|bottom|left)\b[^)]*\)/gi;
    for (const match of clean.matchAll(envRe)) {
      const line = lineNumberAt(clean, match.index ?? 0);
      const lineText = clean.split('\n')[line - 1] ?? '';
      const isRootTokenDef =
        file === globalCssPath &&
        /^\s*--safe-(?:top|right|bottom|left)\s*:/i.test(lineText);
      if (!isRootTokenDef) {
        issues.push({
          file,
          line,
          rule: 'use-safe-area-tokens',
          message: `Use shared --safe-* custom properties instead of raw ${match[0]}.`,
        });
      }
    }
  }

  for (const { file, selector } of REQUIRED_OVERLAY_SELECTORS) {
    const cssText = cssFilesByRelPath.get(file);
    if (!cssText) {
      issues.push({
        file,
        line: 1,
        rule: 'overlay-safe-area',
        message: `Missing stylesheet ${file} for required overlay ${selector}.`,
      });
      continue;
    }
    const bodies = extractRuleBodiesForSelector(cssText, selector);
    const hasSafeVar = bodies.some(({ body }) => /\bvar\(\s*--safe-(?:top|right|bottom|left)\b/.test(body));
    if (!hasSafeVar) {
      issues.push({
        file,
        line: bodies[0]?.line ?? 1,
        rule: 'overlay-safe-area',
        message: `Fixed overlay "${selector}" must consume shared --safe-* safe-area tokens.`,
      });
    }
  }

  return issues;
}

export function isMobileScreenInScope(relPath) {
  const normalized = relPath.replaceAll('\\', '/');
  if (!/^apps\/mobile\/app\/.*\.tsx$/.test(normalized)) return false;
  if (normalized.startsWith('apps/mobile/app/(tabs)/')) return false;
  if (EXEMPT_MOBILE_SCREENS.has(normalized)) return false;
  return true;
}

function attrName(attr) {
  if (attr.type !== 'JSXAttribute') return '';
  return attr.name.type === 'JSXIdentifier' ? attr.name.name : '';
}

function isTruthyBooleanAttr(attr) {
  if (!attr) return false;
  if (attr.value === null) return true;
  if (attr.value?.type === 'JSXExpressionContainer' && attr.value.expression?.type === 'BooleanLiteral') {
    return attr.value.expression.value;
  }
  return false;
}

function hasStringAttrValue(attr, expected) {
  if (!attr?.value) return false;
  if (attr.value.type === 'StringLiteral') return attr.value.value === expected;
  if (attr.value.type === 'JSXExpressionContainer' && attr.value.expression?.type === 'StringLiteral') {
    return attr.value.expression.value === expected;
  }
  return false;
}

export function checkMobileSafeArea(file, text) {
  const normalized = file.replaceAll('\\', '/');
  if (!isMobileScreenInScope(normalized)) return [];

  const ast = parse(text, { sourceType: 'unambiguous', plugins: ['typescript', 'jsx'] });
  let usesSafeAreaHookOrWrapper = false;
  const unprotectedScrollViews = [];

  const visit = (node) => {
    if (!node || typeof node !== 'object') return;

    if (node.type === 'CallExpression' && node.callee?.type === 'Identifier' && node.callee.name === 'useSafeAreaInsets') {
      usesSafeAreaHookOrWrapper = true;
    }

    if (node.type === 'JSXElement') {
      const opening = node.openingElement;
      const tag = opening.name?.type === 'JSXIdentifier' ? opening.name.name : '';

      if (tag === 'SafeAreaView' || tag === 'AdaptiveSafeScrollView') {
        usesSafeAreaHookOrWrapper = true;
      }

      if (tag === 'ScrollView') {
        const attrs = new Map();
        for (const attr of opening.attributes) {
          const name = attrName(attr);
          if (name) attrs.set(name, attr);
        }
        const isHorizontal = isTruthyBooleanAttr(attrs.get('horizontal'));
        const hasAutoInset = hasStringAttrValue(attrs.get('contentInsetAdjustmentBehavior'), 'automatic');
        if (!isHorizontal && !hasAutoInset) {
          unprotectedScrollViews.push(opening.loc?.start.line ?? 1);
        }
      }
    }

    for (const child of Object.values(node)) {
      if (Array.isArray(child)) {
        for (const item of child) if (item?.type) visit(item);
      } else if (child?.type) {
        visit(child);
      }
    }
  };

  visit(ast.program);

  if (usesSafeAreaHookOrWrapper || unprotectedScrollViews.length === 0) {
    return [];
  }

  return unprotectedScrollViews.map((line) => ({
    file: normalized,
    line,
    rule: 'mobile-safe-area-scroll',
    message: 'Secondary mobile screen renders a vertical <ScrollView> without AdaptiveSafeScrollView, SafeAreaView, or useSafeAreaInsets().',
  }));
}

export function collectWebCssFiles(rootDir = process.cwd()) {
  const files = new Map();
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith('.css')) {
        const rel = relative(rootDir, full).replaceAll('\\', '/');
        files.set(rel, readFileSync(full, 'utf8'));
      }
    }
  };
  walk(join(rootDir, 'src'));
  return files;
}

export function collectMobileScreenFiles(rootDir = process.cwd()) {
  const files = [];
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith('.tsx')) {
        const rel = relative(rootDir, full).replaceAll('\\', '/');
        if (isMobileScreenInScope(rel)) files.push({ full, rel });
      }
    }
  };
  walk(join(rootDir, 'apps/mobile/app'));
  return files.sort((a, b) => a.rel.localeCompare(b.rel));
}

export function runSafeAreaCheck(rootDir = process.cwd()) {
  const issues = [];

  const indexPath = join(rootDir, 'index.html');
  if (existsSync(indexPath)) {
    issues.push(...checkViewportMeta(readFileSync(indexPath, 'utf8'), 'index.html'));
  } else {
    issues.push({
      file: 'index.html',
      line: 1,
      rule: 'viewport-fit-cover',
      message: 'Missing index.html.',
    });
  }

  const cssFiles = collectWebCssFiles(rootDir);
  issues.push(...checkWebSafeAreaCss(cssFiles));

  const mobileFiles = collectMobileScreenFiles(rootDir);
  for (const { full, rel } of mobileFiles) {
    issues.push(...checkMobileSafeArea(rel, readFileSync(full, 'utf8')));
  }

  return { issues, cssCount: cssFiles.size, mobileCount: mobileFiles.length };
}

function main() {
  const rootDir = process.argv[2] ?? process.cwd();
  const { issues, cssCount, mobileCount } = runSafeAreaCheck(rootDir);
  if (issues.length > 0) {
    for (const issue of issues) {
      console.error(`${issue.file}:${issue.line}: [${issue.rule}] ${issue.message}`);
    }
    process.exitCode = 1;
    return;
  }
  console.log(
    `Safe-area guard passed (index.html viewport-fit=cover, ${cssCount} web stylesheets, ${mobileCount} mobile screens).`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
