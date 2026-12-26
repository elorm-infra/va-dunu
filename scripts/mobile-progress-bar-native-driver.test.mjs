import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { URL, fileURLToPath } from 'node:url';
import { parse } from '@babel/parser';

const NATIVE_PRIMITIVES_URL = new URL('../apps/mobile/src/components/NativePrimitives.tsx', import.meta.url);
const MOBILE_ROOT_DIR = fileURLToPath(new URL('../apps/mobile', import.meta.url));

function parseTsxSource(source) {
  return parse(source, {
    sourceType: 'module',
    plugins: ['typescript', 'jsx'],
  });
}

function walk(node, visitor) {
  if (!node || typeof node !== 'object') return;
  visitor(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item && typeof item === 'object' && 'type' in item) walk(item, visitor);
      }
    } else if (value && typeof value === 'object' && 'type' in value) {
      walk(value, visitor);
    }
  }
}

function findFunctionNode(ast, name) {
  for (const node of ast.program.body) {
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) return node;
    const decl =
      node.type === 'ExportNamedDeclaration' || node.type === 'ExportDefaultDeclaration'
        ? node.declaration
        : node;
    if (decl?.type === 'FunctionDeclaration' && decl.id?.name === name) return decl;
  }
  return null;
}

function getPropertyKeyName(prop) {
  if (prop.type !== 'ObjectProperty') return null;
  if (prop.key.type === 'Identifier') return prop.key.name;
  if (prop.key.type === 'StringLiteral') return prop.key.value;
  return null;
}

function isAnimatedViewOpening(node) {
  return (
    node.type === 'JSXOpeningElement' &&
    node.name?.type === 'JSXMemberExpression' &&
    node.name.object?.type === 'JSXIdentifier' &&
    node.name.object.name === 'Animated' &&
    node.name.property?.type === 'JSXIdentifier' &&
    node.name.property.name === 'View'
  );
}

function collectAnimatedVarNames(fnNode) {
  const animatedVars = new Set();
  walk(fnNode, (node) => {
    if (node.type !== 'VariableDeclarator' || node.id?.type !== 'Identifier' || !node.init) return;
    let isAnimatedInit = false;
    walk(node.init, (cur) => {
      if (
        cur.type === 'NewExpression' &&
        cur.callee?.type === 'MemberExpression' &&
        cur.callee.object?.type === 'Identifier' &&
        cur.callee.object.name === 'Animated' &&
        cur.callee.property?.type === 'Identifier' &&
        cur.callee.property.name === 'Value'
      ) {
        isAnimatedInit = true;
      }
      if (
        cur.type === 'CallExpression' &&
        cur.callee?.type === 'MemberExpression' &&
        cur.callee.property?.type === 'Identifier' &&
        cur.callee.property.name === 'interpolate'
      ) {
        isAnimatedInit = true;
      }
    });
    if (isAnimatedInit) animatedVars.add(node.id.name);
  });
  return animatedVars;
}

function exprUsesAnimatedValue(expr, animatedVars) {
  let found = false;
  walk(expr, (cur) => {
    if (found) return;
    if (cur.type === 'Identifier' && animatedVars.has(cur.name)) {
      found = true;
      return;
    }
    if (
      cur.type === 'CallExpression' &&
      cur.callee?.type === 'MemberExpression' &&
      cur.callee.object?.type === 'Identifier' &&
      cur.callee.object.name === 'Animated'
    ) {
      found = true;
      return;
    }
    if (
      cur.type === 'CallExpression' &&
      cur.callee?.type === 'MemberExpression' &&
      cur.callee.property?.type === 'Identifier' &&
      cur.callee.property.name === 'interpolate'
    ) {
      found = true;
    }
  });
  return found;
}

function assertProgressBarUsesNativeTranslateX(source) {
  const ast = parseTsxSource(source);
  const progressBarFn = findFunctionNode(ast, 'VaCulinaryProgressBar');
  assert.ok(progressBarFn, 'Expected function VaCulinaryProgressBar');

  const animatedVars = collectAnimatedVarNames(progressBarFn);
  assert.ok(animatedVars.size > 0, 'VaCulinaryProgressBar must create a normalized Animated.Value');

  // 1. Every Animated.timing call in VaCulinaryProgressBar must use USE_NATIVE_DRIVER (never false)
  let timingCalls = 0;
  walk(progressBarFn, (node) => {
    if (
      node.type === 'CallExpression' &&
      node.callee?.type === 'MemberExpression' &&
      node.callee.object?.type === 'Identifier' &&
      node.callee.object.name === 'Animated' &&
      node.callee.property?.type === 'Identifier' &&
      node.callee.property.name === 'timing'
    ) {
      timingCalls += 1;
      const configArg = node.arguments[1];
      assert.equal(configArg?.type, 'ObjectExpression', 'Animated.timing must pass a config object');
      const nativeDriverProp = configArg.properties.find(
        (prop) => getPropertyKeyName(prop) === 'useNativeDriver'
      );
      assert.ok(nativeDriverProp, 'Animated.timing must specify useNativeDriver');
      assert.equal(
        nativeDriverProp.value.type === 'Identifier' && nativeDriverProp.value.name === 'USE_NATIVE_DRIVER',
        true,
        'VaCulinaryProgressBar must drive Animated.timing with useNativeDriver: USE_NATIVE_DRIVER'
      );
    }
  });
  assert.equal(timingCalls, 1, 'Expected exactly one Animated.timing call in VaCulinaryProgressBar');

  // 2. Preserve reducedMotion setValue and stop() cleanup in useEffect
  let hasSetValue = false;
  let hasStopCleanup = false;
  walk(progressBarFn, (node) => {
    if (
      node.type === 'CallExpression' &&
      node.callee?.type === 'MemberExpression' &&
      node.callee.property?.type === 'Identifier'
    ) {
      if (node.callee.property.name === 'setValue') hasSetValue = true;
      if (node.callee.property.name === 'stop') hasStopCleanup = true;
    }
  });
  assert.equal(hasSetValue, true, 'VaCulinaryProgressBar must preserve reducedMotion setValue');
  assert.equal(hasStopCleanup, true, 'VaCulinaryProgressBar must stop the active animation on effect cleanup');

  // 3. Every Animated.View must drive translateX without binding animated values to layout width/left
  const animatedViews = [];
  walk(progressBarFn, (node) => {
    if (isAnimatedViewOpening(node)) animatedViews.push(node);
  });
  assert.equal(animatedViews.length, 2, 'Expected fill and ember Animated.View elements');

  let translateXViews = 0;
  let staticLeftZeroEmber = false;

  for (const opening of animatedViews) {
    const styleAttr = opening.attributes.find(
      (attr) => attr.type === 'JSXAttribute' && attr.name?.name === 'style'
    );
    assert.ok(styleAttr, 'Animated.View must have a style prop');

    let hasTranslateX = false;
    let isAbsolute = false;
    let hasStaticLeftZero = false;

    walk(styleAttr.value, (node) => {
      const key = getPropertyKeyName(node);
      if (!key) return;

      if (key === 'width' || key === 'left') {
        assert.equal(
          exprUsesAnimatedValue(node.value, animatedVars),
          false,
          `VaCulinaryProgressBar must not bind an animated value to layout property "${key}"`
        );
      }
      if (key === 'position' && node.value.type === 'StringLiteral' && node.value.value === 'absolute') {
        isAbsolute = true;
      }
      if (key === 'left' && node.value.type === 'NumericLiteral' && node.value.value === 0) {
        hasStaticLeftZero = true;
      }
      if (key === 'translateX' && exprUsesAnimatedValue(node.value, animatedVars)) {
        hasTranslateX = true;
      }
    });

    assert.equal(hasTranslateX, true, 'Each Animated.View must animate transform translateX');
    translateXViews += 1;
    if (isAbsolute && hasStaticLeftZero) staticLeftZeroEmber = true;
  }

  assert.equal(translateXViews, 2, 'Both fill bar and ember dot must animate translateX');
  assert.equal(staticLeftZeroEmber, true, 'Ember Animated.View must stay anchored at static left: 0');
}

function listTsFiles(dir, results = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      listTsFiles(full, results);
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      results.push(full);
    }
  }
  return results;
}

test('VaCulinaryProgressBar uses USE_NATIVE_DRIVER and translateX without layout animations', () => {
  const source = readFileSync(NATIVE_PRIMITIVES_URL, 'utf8');
  assertProgressBarUsesNativeTranslateX(source);
});

function replaceInProgressBar(source, target, replacement) {
  const start = source.indexOf('export function VaCulinaryProgressBar');
  assert.notEqual(start, -1, 'Expected VaCulinaryProgressBar in source');
  const before = source.slice(0, start);
  const after = source.slice(start);
  assert.ok(after.includes(target), `Expected "${target}" inside VaCulinaryProgressBar`);
  return before + after.replace(target, replacement);
}

test('regression validator rejects useNativeDriver: false and animated width or left bindings', () => {
  const source = readFileSync(NATIVE_PRIMITIVES_URL, 'utf8');

  const revertedDriver = replaceInProgressBar(
    source,
    'useNativeDriver: USE_NATIVE_DRIVER,',
    'useNativeDriver: false,'
  );
  assert.throws(
    () => assertProgressBarUsesNativeTranslateX(revertedDriver),
    /useNativeDriver: USE_NATIVE_DRIVER/
  );

  const animatedWidth = replaceInProgressBar(
    source,
    'width: trackWidth,',
    'width: animProgress,'
  );
  assert.throws(
    () => assertProgressBarUsesNativeTranslateX(animatedWidth),
    /layout property "width"/
  );

  const animatedLeft = replaceInProgressBar(
    source,
    'left: 0,',
    'left: Animated.subtract(animProgress, emberSize / 2),'
  );
  assert.throws(
    () => assertProgressBarUsesNativeTranslateX(animatedLeft),
    /layout property "left"/
  );
});

test('no mobile animation in apps/mobile uses useNativeDriver: false', () => {
  const files = [
    ...listTsFiles(join(MOBILE_ROOT_DIR, 'src')),
    ...listTsFiles(join(MOBILE_ROOT_DIR, 'app')),
  ];
  const falseSites = [];

  for (const filePath of files) {
    const content = readFileSync(filePath, 'utf8');
    if (!content.includes('useNativeDriver')) continue;
    const ast = parseTsxSource(content);
    walk(ast, (node) => {
      if (
        getPropertyKeyName(node) === 'useNativeDriver' &&
        node.value?.type === 'BooleanLiteral' &&
        node.value.value === false
      ) {
        falseSites.push(`${filePath}:${node.loc?.start.line ?? '?'}`);
      }
    });
  }

  assert.deepEqual(
    falseSites,
    [],
    `Expected zero useNativeDriver: false sites in apps/mobile, found: ${falseSites.join(', ')}`
  );
});
