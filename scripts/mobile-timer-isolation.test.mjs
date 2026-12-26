import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from '@babel/parser';
import {
  makeWebTimer,
  nextWebTimerBoundaryMs,
  nextWebTimerDeadlineMs,
  shouldPersistWebTimers,
  tickWebTimer,
  toggleWebTimer,
} from '../packages/core/src/utils/cookTimers.ts';

function parseTsx(relPath) {
  return parse(readFileSync(new URL(relPath, import.meta.url), 'utf8'), {
    sourceType: 'module',
    plugins: ['typescript', 'jsx'],
  });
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

function collectCallNames(node, names = new Set()) {
  if (!node || typeof node !== 'object') return names;
  if (node.type === 'CallExpression') {
    if (node.callee.type === 'Identifier') names.add(node.callee.name);
    else if (node.callee.type === 'MemberExpression' && node.callee.property.type === 'Identifier') {
      names.add(node.callee.property.name);
    }
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const item of value) collectCallNames(item, names);
    } else if (value && typeof value === 'object' && 'type' in value) {
      collectCallNames(value, names);
    }
  }
  return names;
}

test('AppStateContext splits KitchenTimerContext and memoizes AppStateValue without timers', () => {
  const providerSource = readFileSync(new URL('../apps/mobile/src/state/AppStateContext.tsx', import.meta.url), 'utf8');
  const stateSource = readFileSync(new URL('../apps/mobile/src/state/appState.ts', import.meta.url), 'utf8');
  assert.match(stateSource, /export const KitchenTimerContext = createContext<KitchenTimerValue \| null>\(null\)/);
  assert.match(stateSource, /export function useKitchenTimers\(\): KitchenTimerValue/);
  assert.match(providerSource, /const appStateValue = useMemo<AppStateValue>/);
  assert.match(providerSource, /const kitchenTimerValue = useMemo<KitchenTimerValue>/);
  assert.match(providerSource, /<AppStateContext\.Provider value=\{appStateValue\}>/);
  assert.match(providerSource, /<KitchenTimerContext\.Provider value=\{kitchenTimerValue\}>/);
  assert.match(providerSource, /const hasRunningTimers = timers\.some\(/);
  assert.match(providerSource, /if \(!hasRunningTimers\) return;/);

  // Verify appStateValue dependency array does not include ticking timer state
  const appStateBlock = providerSource.slice(
    providerSource.indexOf('const appStateValue = useMemo<AppStateValue>'),
    providerSource.indexOf('const kitchenTimerValue = useMemo<KitchenTimerValue>')
  );
  assert.equal(/\btimers\b/.test(appStateBlock), false, 'appStateValue must not depend on timers');
  assert.equal(/\btimerSheetOpen\b/.test(appStateBlock), false, 'appStateValue must not depend on timerSheetOpen');
  assert.equal(/\btimerVoiceCues\b/.test(appStateBlock), false, 'appStateValue must not depend on timerVoiceCues');
});

test('mobile screen roots do not subscribe to KitchenTimerContext ticks; timer UI subcomponents own it', () => {
  const nonTickingScreens = [
    ['../apps/mobile/app/(tabs)/index.tsx', 'CookTabScreen'],
    ['../apps/mobile/app/(tabs)/clock.tsx', 'DinnerClockTabScreen'],
    ['../apps/mobile/app/(tabs)/clock.tsx', 'MobileLiveClockDeck'],
    ['../apps/mobile/app/recipe/[id].tsx', 'RecipeDetail'],
    ['../apps/mobile/app/cook/[id].tsx', 'FullScreenCookOS'],
    ['../apps/mobile/app/(tabs)/_layout.tsx', 'TabsLayout'],
    ['../apps/mobile/app/bag.tsx', 'BagAndFreshListScreen'],
    ['../apps/mobile/app/kit/[id].tsx', 'KitDetailScreen'],
    ['../apps/mobile/app/grocery.tsx', 'GroceryOrderSheetScreen'],
  ];

  for (const [path, fnName] of nonTickingScreens) {
    const ast = parseTsx(path);
    const fn = findFunctionNode(ast, fnName);
    assert.ok(fn, `Expected function ${fnName} in ${path}`);
    const calls = collectCallNames(fn);
    assert.equal(
      calls.has('useKitchenTimers'),
      false,
      `${fnName} in ${path} must not call useKitchenTimers() at screen root`
    );
  }

  const isolatedTimerConsumers = [
    ['../apps/mobile/src/components/MobileTimerDock.tsx', 'MobileTimerDock'],
    ['../apps/mobile/src/components/MobileStepTimerChip.tsx', 'MobileStepTimerChip'],
    ['../apps/mobile/src/components/MobileTimerDock.tsx', 'CookModeTimerPill'],
    ['../apps/mobile/app/cook/[id].tsx', 'StepTimerCard'],
  ];

  for (const [path, fnName] of isolatedTimerConsumers) {
    const ast = parseTsx(path);
    const fn = findFunctionNode(ast, fnName);
    assert.ok(fn, `Expected timer consumer ${fnName} in ${path}`);
    const calls = collectCallNames(fn);
    assert.equal(
      calls.has('useKitchenTimers'),
      true,
      `${fnName} in ${path} should own its per-tick useKitchenTimers() subscription`
    );
  }
});

test('running mobile timers avoid redundant storage writes on ordinary ticks and persist on state transitions', () => {
  const start = 1_700_000_000_000;
  const initial = [makeWebTimer('t-1', 'Simmer Jollof', 'Party Jollof', 600, start)];
  assert.equal(shouldPersistWebTimers(null, initial), true);

  const after1s = [tickWebTimer(initial[0], start + 1000)];
  assert.equal(after1s[0].remainingSeconds, 599);
  assert.equal(shouldPersistWebTimers(initial, after1s), false, 'ordinary tick must not thrash AsyncStorage');

  const paused = [toggleWebTimer(after1s[0], start + 1000)];
  assert.equal(shouldPersistWebTimers(after1s, paused), true, 'pause transition must persist');

  const resumed = [toggleWebTimer(paused[0], start + 5000)];
  assert.equal(shouldPersistWebTimers(paused, resumed), true, 'resume transition must persist');

  const done = [tickWebTimer(resumed[0], start + 700_000)];
  assert.equal(done[0].completed, true);
  assert.equal(shouldPersistWebTimers(resumed, done), true, 'completion transition must persist');
});

test('AppStateContext schedules mobile timer ticks on whole-second boundaries without setInterval polling', () => {
  const providerSource = readFileSync(
    new URL('../apps/mobile/src/state/AppStateContext.tsx', import.meta.url),
    'utf8'
  );
  const ast = parseTsx('../apps/mobile/src/state/AppStateContext.tsx');
  const allCalls = collectCallNames(ast.program);

  assert.equal(
    allCalls.has('nextWebTimerBoundaryMs'),
    true,
    'AppStateContext must schedule ticks with nextWebTimerBoundaryMs'
  );
  assert.equal(
    allCalls.has('nextWebTimerDeadlineMs'),
    true,
    'AppStateContext must schedule completion deadlines with nextWebTimerDeadlineMs'
  );
  assert.equal(
    allCalls.has('setTimeout'),
    true,
    'AppStateContext must schedule timer wakeups with setTimeout'
  );
  assert.equal(
    allCalls.has('setInterval'),
    false,
    'AppStateContext must not poll timers with setInterval'
  );
  assert.match(providerSource, /clearTimeout\(timeout\)/);
  assert.match(providerSource, /\},\s*\[timers,\s*syncTimers\]\);/);
  assert.match(providerSource, /\},\s*\[hasRunningTimers,\s*syncTimers\]\);/);
});

test('whole-second boundary scheduling produces 10 state updates over a 10-second timer run instead of 40', () => {
  const MAX_TIMEOUT_MS = 2_147_483_647;
  const nextDelayMs = (timers, now) => {
    const boundaryDelay = nextWebTimerBoundaryMs(timers, now);
    const rawDeadlineDelay = nextWebTimerDeadlineMs(timers, now);
    const deadlineDelay =
      rawDeadlineDelay === null
        ? null
        : rawDeadlineDelay > 0
          ? Math.min(rawDeadlineDelay + 1, MAX_TIMEOUT_MS)
          : 0;
    if (boundaryDelay === null) return deadlineDelay;
    if (deadlineDelay === null) return boundaryDelay;
    return Math.min(boundaryDelay, deadlineDelay);
  };

  const start = 1_700_000_000_000;
  let now = start;
  let timers = [makeWebTimer('t-10s', 'Toast spices', 'Party Jollof', 10, start)];
  let stateUpdates = 0;
  const observedSeconds = [];

  while (true) {
    const delay = nextDelayMs(timers, now);
    if (delay === null) break;
    now += delay;
    const next = timers.map((timer) => tickWebTimer(timer, now));
    if (!next.every((timer, index) => timer === timers[index])) {
      stateUpdates += 1;
      timers = next;
      observedSeconds.push(timers[0].remainingSeconds);
    }
    assert.ok(stateUpdates <= 20, 'boundary scheduler must terminate without spinning');
  }

  assert.equal(stateUpdates, 10, '10-second timer should trigger exactly 10 state updates (1 Hz)');
  assert.deepEqual(observedSeconds, [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  assert.equal(timers[0].completed, true);
  assert.equal(timers[0].running, false);
  assert.equal(timers[0].remainingSeconds, 0);

  // Already-expired timer wakes immediately (0 ms delay) even though boundary helper returns null.
  const expiredUnprocessed = [makeWebTimer('t-expired', 'Boil water', 'Banku', 5, start)];
  assert.equal(nextWebTimerBoundaryMs(expiredUnprocessed, start + 6_000), null);
  assert.equal(nextDelayMs(expiredUnprocessed, start + 6_000), 0);
  const completed = tickWebTimer(expiredUnprocessed[0], start + 6_000);
  assert.equal(completed.completed, true);
  assert.equal(nextDelayMs([completed], start + 6_000), null);
});
