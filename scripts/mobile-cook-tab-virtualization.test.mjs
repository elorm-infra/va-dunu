import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from '@babel/parser';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  resolve: {
    alias: {
      '@va-dunu/core': fileURLToPath(new URL('../packages/core/src/index.ts', import.meta.url)),
    },
  },
  server: { middlewareMode: true, hmr: false },
});
after(() => vite.close());

const {
  ALL_RECIPES,
  buildRecipeSearchIndex,
  filterIndexedRecipes,
  filterRecipes,
} = await vite.ssrLoadModule('/packages/core/src/index.ts');

function parseTsx(relPath) {
  return parse(readFileSync(new URL(relPath, import.meta.url), 'utf8'), {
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

function findMemoWrappedComponent(ast, name) {
  for (const node of ast.program.body) {
    const decl =
      node.type === 'ExportNamedDeclaration' ? node.declaration : node;
    if (decl?.type !== 'VariableDeclaration') continue;
    for (const item of decl.declarations) {
      if (item.id?.type === 'Identifier' && item.id.name === name && item.init?.type === 'CallExpression') {
        const callee = item.init.callee;
        const isMemo =
          (callee.type === 'Identifier' && callee.name === 'memo') ||
          (callee.type === 'MemberExpression' &&
            callee.object.type === 'Identifier' &&
            callee.object.name === 'React' &&
            callee.property.type === 'Identifier' &&
            callee.property.name === 'memo');
        if (isMemo) return item.init.arguments[0] ?? null;
      }
    }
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

function collectStateVarNames(node) {
  const names = new Set();
  walk(node, (cur) => {
    if (
      cur.type === 'VariableDeclarator' &&
      cur.id?.type === 'ArrayPattern' &&
      cur.id.elements[0]?.type === 'Identifier' &&
      cur.init?.type === 'CallExpression' &&
      cur.init.callee.type === 'Identifier' &&
      cur.init.callee.name === 'useState'
    ) {
      names.add(cur.id.elements[0].name);
    }
  });
  return names;
}

function findJsxOpeningElements(node, tagName) {
  const matches = [];
  walk(node, (cur) => {
    if (
      cur.type === 'JSXOpeningElement' &&
      cur.name?.type === 'JSXIdentifier' &&
      cur.name.name === tagName
    ) {
      matches.push(cur);
    }
  });
  return matches;
}

function getJsxAttr(openingElement, attrName) {
  return openingElement.attributes.find(
    (attr) =>
      attr.type === 'JSXAttribute' &&
      attr.name?.type === 'JSXIdentifier' &&
      attr.name.name === attrName
  );
}

test('CookTabScreen virtualizes the recipe catalog with FlatList and deferred search', () => {
  const ast = parseTsx('../apps/mobile/app/(tabs)/index.tsx');
  const cookTabFn = findFunctionNode(ast, 'CookTabScreen');
  assert.ok(cookTabFn, 'Expected export default function CookTabScreen');

  const flatLists = findJsxOpeningElements(cookTabFn, 'FlatList');
  assert.equal(flatLists.length, 1, 'CookTabScreen must render a single FlatList');

  const scrollViews = findJsxOpeningElements(cookTabFn, 'ScrollView');
  assert.equal(scrollViews.length, 0, 'CookTabScreen must not wrap the catalog in an outer ScrollView');

  // Verify no filteredRecipes.map(...) inside CookTabScreen
  let mapsFilteredRecipes = false;
  walk(cookTabFn, (cur) => {
    if (
      cur.type === 'CallExpression' &&
      cur.callee.type === 'MemberExpression' &&
      cur.callee.object.type === 'Identifier' &&
      cur.callee.object.name === 'filteredRecipes' &&
      cur.callee.property.type === 'Identifier' &&
      cur.callee.property.name === 'map'
    ) {
      mapsFilteredRecipes = true;
    }
  });
  assert.equal(mapsFilteredRecipes, false, 'CookTabScreen must not eagerly map filteredRecipes');

  const flatList = flatLists[0];
  for (const requiredProp of [
    'data',
    'keyExtractor',
    'renderItem',
    'ListHeaderComponent',
    'ListEmptyComponent',
    'initialNumToRender',
    'maxToRenderPerBatch',
    'windowSize',
    'keyboardShouldPersistTaps',
  ]) {
    assert.ok(getJsxAttr(flatList, requiredProp), `FlatList must configure ${requiredProp}`);
  }

  // Keep TextInput focus stable: ListHeaderComponent must not be an inline function
  const headerAttr = getJsxAttr(flatList, 'ListHeaderComponent');
  const headerExpr = headerAttr?.value?.type === 'JSXExpressionContainer' ? headerAttr.value.expression : null;
  assert.ok(headerExpr, 'ListHeaderComponent must be a JSX expression');
  assert.notEqual(
    headerExpr.type,
    'ArrowFunctionExpression',
    'ListHeaderComponent must pass a memoized React element, not an inline arrow function'
  );
  assert.notEqual(
    headerExpr.type,
    'FunctionExpression',
    'ListHeaderComponent must pass a memoized React element, not an inline function expression'
  );

  // keyboardShouldPersistTaps must be "handled"
  const keyboardAttr = getJsxAttr(flatList, 'keyboardShouldPersistTaps');
  assert.equal(
    keyboardAttr?.value?.type === 'StringLiteral' ? keyboardAttr.value.value : null,
    'handled',
    'FlatList must set keyboardShouldPersistTaps="handled"'
  );

  const calls = collectCallNames(cookTabFn);
  assert.equal(calls.has('useDeferredValue'), true, 'CookTabScreen must defer search filtering with useDeferredValue');
  assert.equal(calls.has('useCallback'), true, 'CookTabScreen must memoize callbacks with useCallback');
  assert.equal(calls.has('buildRecipeSearchIndex'), false, 'Search index must be pre-built at module load, not inside CookTabScreen');

  // Verify module-level pre-indexing
  const topLevelCalls = collectCallNames({ type: 'Program', body: ast.program.body.filter((n) => n !== cookTabFn) });
  assert.equal(topLevelCalls.has('buildRecipeSearchIndex'), true, 'Expected module-level buildRecipeSearchIndex(ALL_RECIPES)');
});

test('CookTabScreen isolates hero launcher and fridge matcher state into memoized header subcomponents', () => {
  const ast = parseTsx('../apps/mobile/app/(tabs)/index.tsx');
  const cookTabFn = findFunctionNode(ast, 'CookTabScreen');
  assert.ok(cookTabFn, 'Expected CookTabScreen');

  const rootStateVars = collectStateVarNames(cookTabFn);
  assert.equal(rootStateVars.has('query'), true, 'CookTabScreen should own query state');
  for (const isolatedState of ['launcherId', 'guests', 'track', 'pantryIds', 'matcherOpen']) {
    assert.equal(
      rootStateVars.has(isolatedState),
      false,
      `CookTabScreen must not own ${isolatedState}; isolate it in header subcomponents`
    );
  }

  const heroLauncher = findMemoWrappedComponent(ast, 'CookHeroLauncher');
  assert.ok(heroLauncher, 'CookHeroLauncher must be wrapped in React.memo');
  const heroState = collectStateVarNames(heroLauncher);
  for (const stateName of ['launcherId', 'guests', 'track']) {
    assert.equal(heroState.has(stateName), true, `CookHeroLauncher should own ${stateName} state`);
  }

  const fridgeMatcher = findMemoWrappedComponent(ast, 'FridgeMatcher');
  assert.ok(fridgeMatcher, 'FridgeMatcher must be wrapped in React.memo');
  const matcherState = collectStateVarNames(fridgeMatcher);
  for (const stateName of ['pantryIds', 'matcherOpen']) {
    assert.equal(matcherState.has(stateName), true, `FridgeMatcher should own ${stateName} state`);
  }

  const catalogHeader = findMemoWrappedComponent(ast, 'CookCatalogHeader');
  assert.ok(catalogHeader, 'CookCatalogHeader must be wrapped in React.memo');
});

test('RecipeCatalogRow is memoized with React.memo and hoists styles via StyleSheet.create', () => {
  const ast = parseTsx('../apps/mobile/src/components/RecipeCatalogRow.tsx');
  const rowComponent = findMemoWrappedComponent(ast, 'RecipeCatalogRow');
  assert.ok(rowComponent, 'RecipeCatalogRow must be wrapped in React.memo');

  const allCalls = collectCallNames(ast.program);
  assert.equal(allCalls.has('create'), true, 'RecipeCatalogRow must hoist styles with StyleSheet.create');
  assert.equal(allCalls.has('useCallback'), true, 'RecipeCatalogRow should memoize its press handler with useCallback');

  const pressables = findJsxOpeningElements(rowComponent, 'AdaptivePressable');
  assert.equal(pressables.length, 1, 'RecipeCatalogRow should render a single AdaptivePressable row');
  assert.ok(getJsxAttr(pressables[0], 'accessibilityRole'), 'RecipeCatalogRow must preserve accessibilityRole');
  assert.ok(getJsxAttr(pressables[0], 'accessibilityLabel'), 'RecipeCatalogRow must preserve accessibilityLabel');
});

test('pre-indexed recipe search matches canonical filterRecipes identically for title, localName, descriptor, part, and ingredients', () => {
  const index = buildRecipeSearchIndex(ALL_RECIPES);
  assert.equal(index.length, ALL_RECIPES.length);

  assert.equal(filterIndexedRecipes(index, '', ALL_RECIPES), ALL_RECIPES);
  assert.equal(filterIndexedRecipes(index, '   ', ALL_RECIPES), ALL_RECIPES);

  const sampleLocalName = ALL_RECIPES.find((r) => r.localName)?.localName ?? 'nkatenkwan';
  const sampleWithDescriptorOnly = ALL_RECIPES.find((r) => {
    const words = r.descriptor.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 6);
    return words.some(
      (w) =>
        !r.title.toLowerCase().includes(w) &&
        !(r.localName && r.localName.toLowerCase().includes(w)) &&
        !r.part.toLowerCase().includes(w) &&
        !r.ingredients.some((i) => i.name.toLowerCase().includes(w))
    );
  });
  assert.ok(sampleWithDescriptorOnly, 'expected a recipe with a descriptor-only keyword');
  const uniqueDescriptorWord = sampleWithDescriptorOnly.descriptor
    .toLowerCase()
    .split(/[^a-z]+/)
    .find(
      (w) =>
        w.length >= 6 &&
        !sampleWithDescriptorOnly.title.toLowerCase().includes(w) &&
        !(sampleWithDescriptorOnly.localName && sampleWithDescriptorOnly.localName.toLowerCase().includes(w)) &&
        !sampleWithDescriptorOnly.part.toLowerCase().includes(w) &&
        !sampleWithDescriptorOnly.ingredients.some((i) => i.name.toLowerCase().includes(w))
    );

  const queries = [
    'jollof',
    '  JOLLOF  ',
    sampleLocalName.slice(0, 5).toUpperCase(),
    uniqueDescriptorWord,
    'Soups & Stews',
    'fire table',
    'ginger',
    'plantain',
    'palm oil',
    'zzznomatch999',
  ];

  for (const q of queries) {
    const expectedIds = filterRecipes(ALL_RECIPES, { query: q }).map((r) => r.id);
    const actualIds = filterIndexedRecipes(index, q, ALL_RECIPES).map((r) => r.id);
    assert.deepEqual(actualIds, expectedIds, `Indexed search mismatch for query "${q}"`);
  }

  const descriptorMatches = filterIndexedRecipes(index, uniqueDescriptorWord, ALL_RECIPES);
  assert.ok(
    descriptorMatches.some((r) => r.id === sampleWithDescriptorOnly.id),
    `Expected descriptor query "${uniqueDescriptorWord}" to match ${sampleWithDescriptorOnly.id}`
  );
});
