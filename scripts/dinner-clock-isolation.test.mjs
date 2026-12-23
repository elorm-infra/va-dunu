import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from '@babel/parser';
import { DinnerClock } from '../packages/core/src/utils/dinnerClock.ts';
import { getDinnerClockControlState } from '../src/utils/useDinnerClock.ts';

function parseTsx(path) {
  return parse(readFileSync(path, 'utf8'), {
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
    if (decl?.type === 'FunctionDeclaration' && decl.id?.name === name) {
      return decl;
    }
    if (decl?.type === 'VariableDeclaration') {
      for (const declarator of decl.declarations) {
        if (declarator.id?.type === 'Identifier' && declarator.id.name === name) {
          const init = declarator.init;
          if (init?.type === 'CallExpression' && init.arguments[0]) {
            return init.arguments[0];
          }
          return init;
        }
      }
    }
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

test('low-frequency control state ignores ordinary countdown ticks and updates only on control transitions', () => {
  let now = 1_000_000;
  const clock = new DinnerClock(120, () => now);
  const initialControl = getDinnerClockControlState(clock);
  assert.deepEqual(initialControl, { running: false, speed: 1, finished: false });

  let rootCommits = 0;
  let liveDeckCommits = 0;
  let lastControl = initialControl;

  const unsubRoot = clock.subscribe(() => {
    const next = getDinnerClockControlState(clock);
    if (next !== lastControl) {
      lastControl = next;
      rootCommits += 1;
    }
  });
  const unsubDeck = clock.subscribe(() => {
    liveDeckCommits += 1;
  });

  // Switch speed -> 1 root transition
  clock.setSpeed(120);
  assert.equal(rootCommits, 1);
  assert.equal(getDinnerClockControlState(clock).speed, 120);

  // Start clock -> 1 root transition
  clock.toggle();
  assert.equal(rootCommits, 2);
  assert.equal(getDinnerClockControlState(clock).running, true);

  // Advance through ordinary ticks (119s -> 60s) via seek/time steps without hitting 0
  const rootBeforeTicks = rootCommits;
  const deckBeforeTicks = liveDeckCommits;
  for (let i = 1; i <= 20; i += 1) {
    now += 250;
    clock.seek(120 - i * 3);
  }
  assert.equal(rootCommits, rootBeforeTicks, 'ordinary countdown ticks must not trigger root control commits');
  assert.equal(liveDeckCommits, deckBeforeTicks + 20, 'live deck receives each tick');

  // Reach 0 -> 1 root transition (running: false, finished: true)
  clock.seek(0);
  assert.equal(rootCommits, rootBeforeTicks + 1);
  assert.deepEqual(getDinnerClockControlState(clock), { running: false, speed: 120, finished: true });

  unsubRoot();
  unsubDeck();
});

test('hidden web tab suspends visual tick listeners while background chimes fire and resume reads exact time', () => {
  let now = 2_000_000;
  const phases = [
    { id: 'chichinga-1', startBeforeServe: 120, endBeforeServe: 60 },
    { id: 'jollof-1', startBeforeServe: 105, endBeforeServe: 90 },
    { id: 'jollof-2', startBeforeServe: 90, endBeforeServe: 70 },
    { id: 'kelewele-1', startBeforeServe: 45, endBeforeServe: 0 },
  ];
  const totalSeconds = 120 * 60;
  const clock = new DinnerClock(totalSeconds, () => now);

  // Imperative audio/chime listener stays active even while web tab is hidden
  const announced = new Set();
  let chimeCount = 0;
  let finishedFired = false;
  const unsubChimes = clock.subscribe(() => {
    const { remainingSeconds, running } = clock.getSnapshot();
    if (remainingSeconds === 0 && !finishedFired) {
      finishedFired = true;
      chimeCount += 1;
    }
    if (!running) return;
    const minsBeforeServe = remainingSeconds / 60;
    const newlyActive = phases.filter(
      (phase) =>
        minsBeforeServe <= phase.startBeforeServe &&
        minsBeforeServe > phase.endBeforeServe &&
        !announced.has(phase.id)
    );
    if (newlyActive.length > 0) {
      newlyActive.forEach((p) => announced.add(p.id));
      chimeCount += 1;
    }
  });

  // Visual live-deck listener subscribed while active=true, unsubscribed while active=false
  let visualRenders = 0;
  let unsubVisual = clock.subscribe(() => {
    visualRenders += 1;
  });

  clock.setSpeed(120);
  clock.toggle();
  assert.ok(chimeCount >= 1, 'initial active phase fires chime');

  // Hide tab (isActive = false): suspend visual subscription
  unsubVisual();
  unsubVisual = null;
  const rendersWhenHidden = visualRenders;
  const chimesWhenHidden = chimeCount;

  // Advance through several phase boundaries while hidden
  for (let step = 1; step <= 20; step += 1) {
    now += 250;
    const nextSeconds = Math.max(1, totalSeconds - step * 300);
    clock.seek(nextSeconds);
  }

  assert.equal(visualRenders, rendersWhenHidden, 'hidden web tab performs 0 visual tick renders');
  assert.ok(chimeCount > chimesWhenHidden, 'background phase chimes still fire while hidden');

  // Return to Dinner Clock tab (isActive = true): immediately reads exact snapshot
  const expectedRemaining = clock.getSnapshot().remainingSeconds;
  assert.ok(expectedRemaining < totalSeconds, 'snapshot kept advancing while hidden');
  unsubVisual = clock.subscribe(() => {
    visualRenders += 1;
  });
  assert.equal(clock.getSnapshot().remainingSeconds, expectedRemaining);

  // Finish while hidden again
  unsubVisual();
  clock.seek(0);
  assert.equal(finishedFired, true, 'finish cue fires even when hidden');
  assert.equal(visualRenders, rendersWhenHidden, 'still 0 visual renders while hidden');

  unsubChimes();
});

test('DinnerClockView and DinnerClockTabScreen do not subscribe to per-tick snapshots at screen root', () => {
  const webAst = parseTsx(new URL('../src/components/DinnerClockView.tsx', import.meta.url));
  const webRoot = findFunctionNode(webAst, 'DinnerClockView');
  const webDeck = findFunctionNode(webAst, 'DinnerLiveClockDeck');
  const webSummary = findFunctionNode(webAst, 'DinnerLiveSummary');
  assert.ok(webRoot, 'DinnerClockView function exists');
  assert.ok(webDeck, 'DinnerLiveClockDeck function exists');
  assert.ok(webSummary, 'DinnerLiveSummary function exists');

  const webRootCalls = collectCallNames(webRoot);
  assert.equal(webRootCalls.has('useSyncExternalStore'), false, 'DinnerClockView root must not call useSyncExternalStore');
  assert.equal(webRootCalls.has('useDinnerClockSnapshot'), false, 'DinnerClockView root must not subscribe to per-tick snapshots');
  assert.equal(webRootCalls.has('useDinnerClockControls'), true, 'DinnerClockView root must subscribe only to low-frequency controls');

  const webDeckCalls = collectCallNames(webDeck);
  const webSummaryCalls = collectCallNames(webSummary);
  assert.equal(webDeckCalls.has('useDinnerClockSnapshot'), true, 'DinnerLiveClockDeck must own per-tick subscription');
  assert.equal(webSummaryCalls.has('useDinnerClockSnapshot'), true, 'DinnerLiveSummary must own per-tick subscription');

  const mobileAst = parseTsx(new URL('../apps/mobile/app/(tabs)/clock.tsx', import.meta.url));
  const mobileRoot = findFunctionNode(mobileAst, 'DinnerClockTabScreen');
  const mobileDeck = findFunctionNode(mobileAst, 'MobileLiveClockDeck');
  assert.ok(mobileRoot, 'DinnerClockTabScreen function exists');
  assert.ok(mobileDeck, 'MobileLiveClockDeck function exists');

  const mobileRootCalls = collectCallNames(mobileRoot);
  assert.equal(mobileRootCalls.has('useSyncExternalStore'), false, 'DinnerClockTabScreen root must not call useSyncExternalStore');
  assert.equal(mobileRootCalls.has('useDinnerClockSnapshot'), false, 'DinnerClockTabScreen root must not subscribe to per-tick snapshots');
  assert.equal(mobileRootCalls.has('useDinnerClockControls'), true, 'DinnerClockTabScreen root must subscribe only to low-frequency controls');

  const mobileDeckCalls = collectCallNames(mobileDeck);
  assert.equal(mobileDeckCalls.has('useDinnerClockSnapshot'), true, 'MobileLiveClockDeck must own per-tick subscription');
});
