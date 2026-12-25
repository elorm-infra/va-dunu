import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from '@babel/parser';

const TOGGLE_GROUP_FILE = 'src/components/ToggleGroup.tsx';

export const inScope = (file) => /^src\/.*\.tsx$/.test(file.replaceAll('\\', '/'));

const isToggleGroupFile = (file) => file.replaceAll('\\', '/') === TOGGLE_GROUP_FILE;

function attrName(attr) {
  if (attr.type !== 'JSXAttribute') return '';
  if (attr.name.type === 'JSXIdentifier') return attr.name.name;
  return '';
}

function getStringAttr(opening, name) {
  for (const attr of opening.attributes) {
    if (attrName(attr) !== name) continue;
    if (attr.value?.type === 'StringLiteral') return attr.value.value;
    if (
      attr.value?.type === 'JSXExpressionContainer' &&
      attr.value.expression?.type === 'StringLiteral'
    ) {
      return attr.value.expression.value;
    }
  }
  return null;
}

function isAriaPressedButton(node) {
  if (!node || node.type !== 'JSXElement') return false;
  const opening = node.openingElement;
  const tag = opening.name?.type === 'JSXIdentifier' ? opening.name.name : '';
  if (tag !== 'button') return false;
  return opening.attributes.some((attr) => attrName(attr) === 'aria-pressed');
}

function unwrapParens(node) {
  let cur = node;
  while (cur && (cur.type === 'ParenthesizedExpression' || cur.type === 'TSAsExpression' || cur.type === 'TSSatisfiesExpression')) {
    cur = cur.expression;
  }
  return cur;
}

function callbackAlwaysReturnsAriaPressedButton(fn) {
  if (!fn || (fn.type !== 'ArrowFunctionExpression' && fn.type !== 'FunctionExpression')) {
    return false;
  }
  if (fn.body.type !== 'BlockStatement') {
    return isAriaPressedButton(unwrapParens(fn.body));
  }
  const returnArgs = [];
  const collectReturns = (node) => {
    if (!node || typeof node !== 'object') return;
    if (
      node.type === 'ArrowFunctionExpression' ||
      node.type === 'FunctionExpression' ||
      node.type === 'FunctionDeclaration'
    ) {
      return;
    }
    if (node.type === 'ReturnStatement') {
      returnArgs.push(unwrapParens(node.argument));
      return;
    }
    for (const child of Object.values(node)) {
      if (Array.isArray(child)) {
        for (const item of child) if (item?.type) collectReturns(item);
      } else if (child?.type) {
        collectReturns(child);
      }
    }
  };
  for (const stmt of fn.body.body) collectReturns(stmt);
  return returnArgs.length > 0 && returnArgs.every((arg) => isAriaPressedButton(arg));
}

function analyzeRoleGroup(groupNode) {
  let directPressedButtons = 0;
  let mappedPressedButtons = false;

  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node !== groupNode && node.type === 'JSXElement') {
      if (getStringAttr(node.openingElement, 'role') === 'group') {
        // Nested role="group" is inspected independently by the outer traversal.
        return;
      }
      if (isAriaPressedButton(node)) {
        directPressedButtons++;
      }
    }

    if (
      node.type === 'CallExpression' &&
      node.callee.type === 'MemberExpression' &&
      !node.callee.computed &&
      node.callee.property.type === 'Identifier' &&
      node.callee.property.name === 'map' &&
      node.arguments.length > 0 &&
      callbackAlwaysReturnsAriaPressedButton(node.arguments[0])
    ) {
      mappedPressedButtons = true;
      return;
    }

    for (const child of Object.values(node)) {
      if (Array.isArray(child)) {
        for (const item of child) if (item?.type) walk(item);
      } else if (child?.type) {
        walk(child);
      }
    }
  };

  for (const child of groupNode.children) walk(child);
  return { directPressedButtons, mappedPressedButtons };
}

export function checkWebToggleGroups(file, text) {
  if (isToggleGroupFile(file)) return [];
  const issues = [];
  const ast = parse(text, { sourceType: 'unambiguous', plugins: ['typescript', 'jsx'] });

  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'JSXElement') {
      if (getStringAttr(node.openingElement, 'role') === 'group') {
        const { directPressedButtons, mappedPressedButtons } = analyzeRoleGroup(node);
        if (directPressedButtons >= 2 || mappedPressedButtons) {
          issues.push({
            file,
            line: node.openingElement.loc.start.line,
            rule: 'no-hand-rolled-toggle-group',
            message:
              'Hand-rolled multi-button aria-pressed group inside role="group"; use ToggleGroup from src/components/ToggleGroup.tsx.',
          });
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
  return issues;
}

export function collectWebFiles(rootDir = process.cwd()) {
  const files = [];
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith('.tsx')) {
        const rel = relative(rootDir, full).replaceAll('\\', '/');
        if (inScope(rel)) files.push({ full, rel });
      }
    }
  };
  walk(join(rootDir, 'src'));
  return files.sort((a, b) => a.rel.localeCompare(b.rel));
}

function main() {
  const rootDir = process.argv[2] ?? process.cwd();
  const files = collectWebFiles(rootDir);
  let found = 0;
  for (const { full, rel } of files) {
    for (const issue of checkWebToggleGroups(rel, readFileSync(full, 'utf8'))) {
      found++;
      console.error(`${issue.file}:${issue.line}: [${issue.rule}] ${issue.message}`);
    }
  }
  if (found) {
    process.exitCode = 1;
  } else {
    console.log(`Web ToggleGroup guard passed across ${files.length} TSX files.`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
