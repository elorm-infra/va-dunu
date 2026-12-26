import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from '@babel/parser';
import {
  computeDockClearance,
  computeNonTabDockBottomOffset,
  resolveBottomBarHeight,
  updateBottomBarInsetMap,
} from '../apps/mobile/src/state/bottomOverlayInsetsLogic.ts';

function readSource(relPath) {
  return readFileSync(new URL(relPath, import.meta.url), 'utf8');
}

function parseTsx(relPath) {
  return parse(readSource(relPath), {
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

function collectCallNames(node) {
  const names = new Set();
  walk(node, (cur) => {
    if (cur.type === 'CallExpression') {
      if (cur.callee.type === 'Identifier') names.add(cur.callee.name);
      else if (cur.callee.type === 'MemberExpression' && cur.callee.property.type === 'Identifier') {
        names.add(cur.callee.property.name);
      }
    }
  });
  return names;
}

function getJsxAttr(openingElement, name) {
  return openingElement.attributes.find(
    (attr) => attr.type === 'JSXAttribute' && attr.name?.type === 'JSXIdentifier' && attr.name.name === name
  );
}

function getPropertyKeyName(prop) {
  if (prop.type !== 'ObjectProperty') return null;
  if (prop.key.type === 'Identifier') return prop.key.name;
  if (prop.key.type === 'StringLiteral') return prop.key.value;
  return null;
}

test('bottomOverlayInsetsLogic registers, resolves, and clears keyed bottom bars without redundant churn', () => {
  const empty = {};
  assert.equal(resolveBottomBarHeight(empty), 0);

  // Clearing a missing key returns the exact same object reference
  assert.equal(updateBottomBarInsetMap(empty, 'kit-detail-footer', 0), empty);

  const withKit = updateBottomBarInsetMap(empty, 'kit-detail-footer', 86.4);
  assert.deepEqual(withKit, { 'kit-detail-footer': 86 });
  assert.equal(resolveBottomBarHeight(withKit), 86);

  // Re-registering the same rounded height is a reference no-op
  assert.equal(updateBottomBarInsetMap(withKit, 'kit-detail-footer', 86.1), withKit);

  // Registering a second overlay key tracks the tallest active bar
  const withBoth = updateBottomBarInsetMap(withKit, 'bag-undo-bar', 92);
  assert.equal(resolveBottomBarHeight(withBoth), 92);

  // Clearing one bar preserves the other
  const afterBagDismiss = updateBottomBarInsetMap(withBoth, 'bag-undo-bar', 0);
  assert.deepEqual(afterBagDismiss, { 'kit-detail-footer': 86 });
  assert.equal(resolveBottomBarHeight(afterBagDismiss), 86);

  // Clearing the last bar returns to 0
  const cleared = updateBottomBarInsetMap(afterBagDismiss, 'kit-detail-footer', 0);
  assert.deepEqual(cleared, {});
  assert.equal(resolveBottomBarHeight(cleared), 0);
});

test('bottomOverlayInsetsLogic shifts non-tab MobileTimerDock cleanly above registered bottom bars', () => {
  // Without any bottom bar: preserves baseline Math.max(bottomInset, baseMargin) + gap
  assert.equal(
    computeNonTabDockBottomOffset({ bottomInset: 34, bottomBarHeight: 0, baseMargin: 12, gap: 8 }),
    42
  );
  assert.equal(
    computeNonTabDockBottomOffset({ bottomInset: 0, bottomBarHeight: 0, baseMargin: 12, gap: 8 }),
    20
  );

  // With kit detail sticky footer (already includes bottom safe area): floats gap (8px) above footer
  assert.equal(
    computeNonTabDockBottomOffset({ bottomInset: 34, bottomBarHeight: 94, baseMargin: 12, gap: 8 }),
    102
  );

  // With wrapped kit detail footer on narrow 320px viewport: shifts further up cleanly
  assert.equal(
    computeNonTabDockBottomOffset({ bottomInset: 0, bottomBarHeight: 142, baseMargin: 12, gap: 8 }),
    150
  );

  // With bag Undo snackbar: floats gap (8px) above snackbar
  assert.equal(
    computeNonTabDockBottomOffset({ bottomInset: 34, bottomBarHeight: 78, baseMargin: 12, gap: 8 }),
    86
  );
});

test('bottomOverlayInsetsLogic computes dock clearance only from visibility and measured height', () => {
  assert.equal(
    computeDockClearance({ visible: false, measuredHeight: 62, fallbackHeight: 58, gap: 8 }),
    0
  );
  assert.equal(
    computeDockClearance({ visible: true, measuredHeight: 0, fallbackHeight: 58, gap: 8 }),
    66
  );
  assert.equal(
    computeDockClearance({ visible: true, measuredHeight: 64.2, fallbackHeight: 58, gap: 8 }),
    72
  );
});

test('Root layout mounts BottomOverlayInsetsProvider separately from KitchenTimerContext', () => {
  const layoutSource = readSource('../apps/mobile/app/_layout.tsx');
  const contextSource = readSource('../apps/mobile/src/state/bottomOverlayInsets.ts');
  const providerSource = readSource('../apps/mobile/src/state/BottomOverlayInsetsProvider.tsx');

  assert.match(layoutSource, /<BottomOverlayInsetsProvider>/);
  assert.match(layoutSource, /<\/BottomOverlayInsetsProvider>/);
  assert.equal(/KitchenTimerContext|useKitchenTimers/.test(contextSource), false);
  assert.equal(/KitchenTimerContext|useKitchenTimers/.test(providerSource), false);
});

test('MobileTimerDock coordinates non-tab offset and publishes dock clearance without per-second churn', () => {
  const ast = parseTsx('../apps/mobile/src/components/MobileTimerDock.tsx');
  const fn = findFunctionNode(ast, 'MobileTimerDock');
  assert.ok(fn, 'Expected MobileTimerDock function');

  const calls = collectCallNames(fn);
  assert.equal(calls.has('useBottomOverlayInsets'), true, 'MobileTimerDock must consume BottomOverlayInsetsContext');
  assert.equal(calls.has('computeNonTabDockBottomOffset'), true, 'MobileTimerDock must compute non-tab offset from registered bottom bars');
  assert.equal(calls.has('computeDockClearance'), true, 'MobileTimerDock must compute dock clearance');

  // Verify floating container measures height with onLayout
  let hasDockOnLayout = false;
  walk(fn, (node) => {
    if (
      node.type === 'JSXOpeningElement' &&
      node.name?.type === 'JSXIdentifier' &&
      node.name.name === 'View' &&
      getJsxAttr(node, 'onLayout')
    ) {
      hasDockOnLayout = true;
    }
  });
  assert.equal(hasDockOnLayout, true, 'MobileTimerDock must measure its rendered height via onLayout');

  // Verify the useEffect calling setDockClearance does not depend on timers or remainingSeconds
  let foundClearanceEffect = false;
  walk(fn, (node) => {
    if (
      node.type === 'CallExpression' &&
      node.callee?.type === 'Identifier' &&
      node.callee.name === 'useEffect'
    ) {
      const effectCalls = collectCallNames(node.arguments[0]);
      if (!effectCalls.has('setDockClearance')) return;
      const deps = node.arguments[1];
      if (deps?.type === 'ArrayExpression') {
        const depNames = deps.elements
          .filter((el) => el?.type === 'Identifier')
          .map((el) => el.name);
        if (depNames.includes('nextDockClearance')) {
          foundClearanceEffect = true;
          assert.equal(depNames.includes('timers'), false, 'dockClearance effect must not depend on timers array');
          assert.equal(depNames.includes('primaryTimer'), false, 'dockClearance effect must not depend on ticking primaryTimer');
        }
      }
    }
  });
  assert.equal(foundClearanceEffect, true, 'MobileTimerDock must publish dockClearance via a presence/height-keyed useEffect');
});

test('AdaptiveSheet wraps sheet content with native KeyboardAvoidingView and keyboardShouldPersistTaps="handled"', () => {
  const source = readSource('../apps/mobile/src/components/NativePrimitives.tsx');
  const ast = parseTsx('../apps/mobile/src/components/NativePrimitives.tsx');
  const sheetFn = findFunctionNode(ast, 'AdaptiveSheet');
  assert.ok(sheetFn, 'Expected AdaptiveSheet function');

  let kavOpening = null;
  let scrollOpening = null;
  walk(sheetFn, (node) => {
    if (node.type === 'JSXOpeningElement' && node.name?.type === 'JSXIdentifier') {
      if (node.name.name === 'KeyboardAvoidingView') kavOpening = node;
      if (node.name.name === 'ScrollView') scrollOpening = node;
    }
  });

  assert.ok(kavOpening, 'AdaptiveSheet must render KeyboardAvoidingView');
  const behaviorAttr = getJsxAttr(kavOpening, 'behavior');
  assert.ok(behaviorAttr, 'KeyboardAvoidingView must specify behavior');
  const behaviorText = source.slice(behaviorAttr.start, behaviorAttr.end);
  assert.match(behaviorText, /IS_IOS\s*\?\s*['"]padding['"]\s*:\s*['"]height['"]/);

  const enabledAttr = getJsxAttr(kavOpening, 'enabled');
  assert.ok(enabledAttr, 'KeyboardAvoidingView must specify enabled');
  const enabledText = source.slice(enabledAttr.start, enabledAttr.end);
  assert.match(enabledText, /Platform\.OS\s*!==\s*['"]web['"]/);

  assert.ok(scrollOpening, 'AdaptiveSheet must render inner ScrollView');
  const persistAttr = getJsxAttr(scrollOpening, 'keyboardShouldPersistTaps');
  assert.ok(persistAttr, 'AdaptiveSheet ScrollView must specify keyboardShouldPersistTaps');
  assert.equal(
    persistAttr.value?.type === 'StringLiteral' && persistAttr.value.value === 'handled',
    true,
    'AdaptiveSheet ScrollView must set keyboardShouldPersistTaps="handled"'
  );
});

test('AdaptiveSafeScrollView includes active dockClearance in paddingBottom alongside insets.bottom', () => {
  const source = readSource('../apps/mobile/src/components/NativePrimitives.tsx');
  const ast = parseTsx('../apps/mobile/src/components/NativePrimitives.tsx');
  const scrollFn = findFunctionNode(ast, 'AdaptiveSafeScrollView');
  assert.ok(scrollFn, 'Expected AdaptiveSafeScrollView function');

  const calls = collectCallNames(scrollFn);
  assert.equal(calls.has('useBottomOverlayInsets'), true, 'AdaptiveSafeScrollView must read useBottomOverlayInsets()');

  let hasDockClearancePadding = false;
  walk(scrollFn, (node) => {
    if (getPropertyKeyName(node) === 'paddingBottom') {
      const valueText = source.slice(node.value.start, node.value.end);
      if (valueText.includes('insets.bottom') && valueText.includes('dockClearance')) {
        hasDockClearancePadding = true;
      }
    }
  });
  assert.equal(
    hasDockClearancePadding,
    true,
    'AdaptiveSafeScrollView must combine insets.bottom and dockClearance in paddingBottom'
  );
});

test('bag.tsx uses AdaptiveSafeScrollView, registers Undo snackbar height, and avoids useKitchenTimers', () => {
  const ast = parseTsx('../apps/mobile/app/bag.tsx');
  const fn = findFunctionNode(ast, 'BagAndFreshListScreen');
  assert.ok(fn, 'Expected BagAndFreshListScreen function');

  const calls = collectCallNames(fn);
  assert.equal(calls.has('useKitchenTimers'), false, 'BagAndFreshListScreen must not subscribe to KitchenTimerContext');
  assert.equal(calls.has('useRegisterBottomBarInset'), true, 'BagAndFreshListScreen must register Undo bar height');

  let usesAdaptiveSafeScrollView = false;
  let hasRawScrollView = false;
  let hasUndoOnLayout = false;
  walk(fn, (node) => {
    if (node.type === 'JSXOpeningElement' && node.name?.type === 'JSXIdentifier') {
      if (node.name.name === 'AdaptiveSafeScrollView') usesAdaptiveSafeScrollView = true;
      if (node.name.name === 'ScrollView') hasRawScrollView = true;
      if (node.name.name === 'View' && getJsxAttr(node, 'onLayout')) hasUndoOnLayout = true;
    }
  });

  assert.equal(usesAdaptiveSafeScrollView, true, 'bag.tsx must render AdaptiveSafeScrollView');
  assert.equal(hasRawScrollView, false, 'bag.tsx must not render a raw ScrollView');
  assert.equal(hasUndoOnLayout, true, 'bag.tsx must measure Undo snackbar height via onLayout');
});

test('kit/[id].tsx wraps sticky footer, registers footer height, and computes scroll padding from footerHeight', () => {
  const source = readSource('../apps/mobile/app/kit/[id].tsx');
  const ast = parseTsx('../apps/mobile/app/kit/[id].tsx');
  const screenFn = findFunctionNode(ast, 'KitDetailScreen');
  const detailFn = findFunctionNode(ast, 'KitDetail');
  assert.ok(screenFn && detailFn, 'Expected KitDetailScreen and KitDetail functions');

  const screenCalls = collectCallNames(screenFn);
  const detailCalls = collectCallNames(detailFn);
  assert.equal(screenCalls.has('useKitchenTimers'), false, 'KitDetailScreen must not call useKitchenTimers');
  assert.equal(detailCalls.has('useKitchenTimers'), false, 'KitDetail must not call useKitchenTimers');
  assert.equal(detailCalls.has('useRegisterBottomBarInset'), true, 'KitDetail must register footerHeight');
  assert.equal(detailCalls.has('useBottomOverlayInsets'), true, 'KitDetail must read dockClearance');

  // Verify no hardcoded 118 paddingBottom remains
  assert.equal(/\bpaddingBottom:\s*118\b/.test(source), false, 'kit/[id].tsx must not hardcode 118 scroll bottom padding');
  assert.match(source, /footerHeight\s*\+\s*dockClearance/);

  // Verify sticky footer sets flexWrap: 'wrap' and shrinkable price column
  let hasWrappingFooter = false;
  let hasShrinkablePriceColumn = false;
  walk(detailFn, (node) => {
    if (
      node.type === 'JSXOpeningElement' &&
      node.name?.type === 'JSXIdentifier' &&
      node.name.name === 'View' &&
      getJsxAttr(node, 'onLayout')
    ) {
      const styleAttr = getJsxAttr(node, 'style');
      if (styleAttr) {
        const styleText = source.slice(styleAttr.start, styleAttr.end);
        if (/flexWrap:\s*['"]wrap['"]/.test(styleText)) {
          hasWrappingFooter = true;
        }
      }
    }
    if (getPropertyKeyName(node) === 'flexShrink') {
      const parentText = source.slice(Math.max(0, node.start - 40), Math.min(source.length, node.end + 40));
      if (parentText.includes('minWidth: 0')) {
        hasShrinkablePriceColumn = true;
      }
    }
  });

  assert.equal(hasWrappingFooter, true, 'kit/[id].tsx sticky footer must set flexWrap: "wrap"');
  assert.equal(hasShrinkablePriceColumn, true, 'kit/[id].tsx price column must allow shrinking with flexShrink and minWidth: 0');
});
