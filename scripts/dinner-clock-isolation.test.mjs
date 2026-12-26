import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { parse } from '@babel/parser';
import { createServer } from 'vite';
import { DinnerClock } from '../packages/core/src/utils/dinnerClock.ts';
import { getDinnerClockControlState } from '../src/utils/useDinnerClock.ts';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());

const { subscribeDinnerClockControls } = await vite.ssrLoadModule('/packages/core/src/utils/dinnerClock.ts');
const { createDinnerClockSessionController } = await vite.ssrLoadModule('/packages/core/src/utils/dinnerClockSession.ts');
const { DINNER_PRESETS } = await vite.ssrLoadModule('/packages/core/src/utils/orchestrator.ts');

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

function collectCallExpressions(node, results = []) {
  if (!node || typeof node !== 'object') return results;
  if (node.type === 'CallExpression') {
    results.push(node);
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const item of value) collectCallExpressions(item, results);
    } else if (value && typeof value === 'object' && 'type' in value) {
      collectCallExpressions(value, results);
    }
  }
  return results;
}

function collectJsxElements(node, tagName, results = []) {
  if (!node || typeof node !== 'object') return results;
  if (
    node.type === 'JSXOpeningElement' &&
    node.name?.type === 'JSXIdentifier' &&
    node.name.name === tagName
  ) {
    results.push(node);
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const item of value) collectJsxElements(item, tagName, results);
    } else if (value && typeof value === 'object' && 'type' in value) {
      collectJsxElements(value, tagName, results);
    }
  }
  return results;
}

function callName(callExpr) {
  if (callExpr.callee.type === 'Identifier') return callExpr.callee.name;
  if (
    callExpr.callee.type === 'MemberExpression' &&
    callExpr.callee.property.type === 'Identifier'
  ) {
    return callExpr.callee.property.name;
  }
  return null;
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
  const mobileSummary = findFunctionNode(mobileAst, 'MobileLiveSummary');
  const mobileDeck = findFunctionNode(mobileAst, 'MobileLiveClockDeck');
  assert.ok(mobileRoot, 'DinnerClockTabScreen function exists');
  assert.ok(mobileSummary, 'MobileLiveSummary function exists');
  assert.ok(mobileDeck, 'MobileLiveClockDeck function exists');

  const mobileRootCalls = collectCallNames(mobileRoot);
  assert.equal(mobileRootCalls.has('useSyncExternalStore'), false, 'DinnerClockTabScreen root must not call useSyncExternalStore');
  assert.equal(mobileRootCalls.has('useDinnerClockSnapshot'), false, 'DinnerClockTabScreen root must not subscribe to per-tick snapshots');
  assert.equal(mobileRootCalls.has('useDinnerClockControls'), true, 'DinnerClockTabScreen root must subscribe only to low-frequency controls');
  assert.equal(mobileRootCalls.has('useIsFocused'), true, 'DinnerClockTabScreen must read navigation focus state via useIsFocused');
  assert.equal(mobileRootCalls.has('setActive'), true, 'DinnerClockTabScreen must forward focus state to controller.setActive');
  assert.equal(mobileRootCalls.has('sync'), true, 'DinnerClockTabScreen must call clock.sync() on refocus');

  const rootCallExprs = collectCallExpressions(mobileRoot);
  const controlsCalls = rootCallExprs.filter((c) => callName(c) === 'useDinnerClockControls');
  assert.equal(controlsCalls.length, 1, 'DinnerClockTabScreen should call useDinnerClockControls once');
  assert.ok(
    controlsCalls[0].arguments.length >= 2,
    'DinnerClockTabScreen must pass an active argument to useDinnerClockControls(clock, isFocused)'
  );

  const summaryJsx = collectJsxElements(mobileRoot, 'MobileLiveSummary');
  assert.equal(summaryJsx.length, 1, 'DinnerClockTabScreen should render MobileLiveSummary');
  assert.ok(
    summaryJsx[0].attributes.some((attr) => attr.type === 'JSXAttribute' && attr.name?.name === 'isActive'),
    'DinnerClockTabScreen must pass isActive to MobileLiveSummary'
  );

  const deckJsx = collectJsxElements(mobileRoot, 'MobileLiveClockDeck');
  assert.equal(deckJsx.length, 1, 'DinnerClockTabScreen should render MobileLiveClockDeck');
  assert.ok(
    deckJsx[0].attributes.some((attr) => attr.type === 'JSXAttribute' && attr.name?.name === 'isActive'),
    'DinnerClockTabScreen must pass isActive to MobileLiveClockDeck'
  );

  const summarySnapshotCalls = collectCallExpressions(mobileSummary).filter(
    (c) => callName(c) === 'useDinnerClockSnapshot'
  );
  assert.equal(summarySnapshotCalls.length, 1, 'MobileLiveSummary must own per-tick subscription');
  assert.ok(
    summarySnapshotCalls[0].arguments.length >= 2,
    'MobileLiveSummary must pass active flag to useDinnerClockSnapshot(clock, isActive)'
  );

  const deckSnapshotCalls = collectCallExpressions(mobileDeck).filter(
    (c) => callName(c) === 'useDinnerClockSnapshot'
  );
  assert.equal(deckSnapshotCalls.length, 1, 'MobileLiveClockDeck must own per-tick subscription');
  assert.ok(
    deckSnapshotCalls[0].arguments.length >= 2,
    'MobileLiveClockDeck must pass active flag to useDinnerClockSnapshot(clock, isActive)'
  );
});

test('unfocused mobile Dinner Clock tab performs 0 visual renders, preserves background alerts, and syncs wall-clock on refocus', () => {
  let now = 3_000_000;
  let savedPayloads = [];
  let phaseCrossedCount = 0;
  let finishCount = 0;

  const controller = createDinnerClockSessionController({
    initialSelections: DINNER_PRESETS[0].dishes,
    initialGuests: DINNER_PRESETS[0].defaultGuests,
    initialServeTime: '19:00',
    unitSystem: 'us',
    isActive: true,
    now: () => now,
    getPath: () => 'mobile:clock',
    persistence: {
      load: () => null,
      save: (payload) => {
        if (payload !== null) savedPayloads.push(payload);
      },
    },
    alerts: {
      onPhaseCrossed: () => {
        phaseCrossedCount += 1;
      },
      onFinish: () => {
        finishCount += 1;
      },
    },
  });

  controller.connect();
  const { clock, plan } = controller.getSnapshot();
  const totalSeconds = clock.getSnapshot().remainingSeconds;

  // Simulate the three visual React subscriptions from DinnerClockTabScreen
  let controlsRenders = 0;
  let summaryRenders = 0;
  let deckRenders = 0;
  let unsubControls = () => {};
  let unsubSummary = () => {};
  let unsubDeck = () => {};

  function setTabFocus(focused) {
    unsubControls();
    unsubSummary();
    unsubDeck();
    unsubControls = subscribeDinnerClockControls(clock, () => {
      controlsRenders += 1;
    }, focused);
    unsubSummary = focused
      ? clock.subscribe(() => {
          summaryRenders += 1;
        })
      : () => {};
    unsubDeck = focused
      ? clock.subscribe(() => {
          deckRenders += 1;
        })
      : () => {};
    if (focused) {
      clock.sync();
    }
    controller.setActive(focused);
  }

  try {
    // Start focused and start the dinner clock at 1x live speed
    setTabFocus(true);
    controller.toggleRun();
    assert.equal(clock.getSnapshot().running, true);

    // Switch away from the Dinner Clock tab (unfocused)
    setTabFocus(false);
    const controlsBeforeBlur = controlsRenders;
    const summaryBeforeBlur = summaryRenders;
    const deckBeforeBlur = deckRenders;
    const alertsBeforeBlur = phaseCrossedCount;
    const savesBeforeBlur = savedPayloads.length;

    // Advance wall-clock past the next scheduled phase boundary while unfocused
    const nextPhaseStart = plan.phases
      .map((p) => p.startBeforeServe)
      .filter((m) => m < totalSeconds / 60)
      .sort((a, b) => b - a)[0];
    assert.ok(nextPhaseStart !== undefined, 'preset plan has a subsequent phase boundary');
    const minutesToAdvance = Math.ceil(totalSeconds / 60 - nextPhaseStart) + 1;

    for (let step = 1; step <= minutesToAdvance; step += 1) {
      now += 60_000;
      clock.sync();
    }

    assert.equal(controlsRenders, controlsBeforeBlur, 'unfocused tab performs 0 control subscription renders');
    assert.equal(summaryRenders, summaryBeforeBlur, 'unfocused tab performs 0 MobileLiveSummary renders');
    assert.equal(deckRenders, deckBeforeBlur, 'unfocused tab performs 0 MobileLiveClockDeck renders');
    assert.ok(
      phaseCrossedCount > alertsBeforeBlur,
      'background phase alerts continue firing while the mobile tab is unfocused'
    );

    // Advance wall-clock by another 30 seconds without ticking (simulating OS timer throttling)
    now += 30_000;

    // Refocus the Dinner Clock tab: immediate wall-clock sync and live recovery persistence
    setTabFocus(true);
    const expectedRemaining = totalSeconds - minutesToAdvance * 60 - 30;
    assert.equal(
      clock.getSnapshot().remainingSeconds,
      expectedRemaining,
      'refocusing calls clock.sync() and immediately reflects exact elapsed wall-clock time'
    );
    assert.ok(
      savedPayloads.length > savesBeforeBlur,
      'refocusing calls controller.setActive(true) and persists live recovery state'
    );
    assert.equal(
      savedPayloads.at(-1).remainingSeconds,
      expectedRemaining,
      'persisted recovery snapshot reflects the freshly synced wall-clock time'
    );

    // Blur again and let the dinner reach T-0:00 while unfocused
    setTabFocus(false);
    const deckBeforeFinish = deckRenders;
    const summaryBeforeFinish = summaryRenders;
    now += (expectedRemaining + 5) * 1000;
    clock.sync();

    assert.equal(finishCount, 1, 'finish alert fires while unfocused');
    assert.equal(summaryRenders, summaryBeforeFinish, 'still 0 summary renders while unfocused');
    assert.equal(deckRenders, deckBeforeFinish, 'still 0 deck renders while unfocused');
  } finally {
    unsubControls();
    unsubSummary();
    unsubDeck();
    controller.dispose();
  }
});

function getJsxAttr(openingEl, attrName) {
  return openingEl.attributes.find(
    (attr) => attr.type === 'JSXAttribute' && attr.name?.type === 'JSXIdentifier' && attr.name.name === attrName
  );
}

function getJsxNumericAttr(openingEl, attrName) {
  const attr = getJsxAttr(openingEl, attrName);
  if (attr?.value?.type === 'JSXExpressionContainer' && attr.value.expression?.type === 'NumericLiteral') {
    return attr.value.expression.value;
  }
  return null;
}

function getJsxStringAttr(openingEl, attrName) {
  const attr = getJsxAttr(openingEl, attrName);
  if (attr?.value?.type === 'StringLiteral') return attr.value.value;
  return null;
}

function hasEarlyReturnGuard(fnNode, identifierName) {
  if (!fnNode || fnNode.body?.type !== 'BlockStatement') return false;
  const firstStmt = fnNode.body.body[0];
  return (
    firstStmt?.type === 'IfStatement' &&
    firstStmt.test?.type === 'Identifier' &&
    firstStmt.test.name === identifierName &&
    (firstStmt.consequent?.type === 'ReturnStatement' ||
      (firstStmt.consequent?.type === 'BlockStatement' &&
        firstStmt.consequent.body[0]?.type === 'ReturnStatement'))
  );
}

function collectJsxElementNodes(node, tagName, results = []) {
  if (!node || typeof node !== 'object') return results;
  if (
    node.type === 'JSXElement' &&
    node.openingElement?.name?.type === 'JSXIdentifier' &&
    node.openingElement.name.name === tagName
  ) {
    results.push(node);
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const item of value) collectJsxElementNodes(item, tagName, results);
    } else if (value && typeof value === 'object' && 'type' in value) {
      collectJsxElementNodes(value, tagName, results);
    }
  }
  return results;
}

function findObjectProperty(node, keyName) {
  if (!node || typeof node !== 'object') return null;
  if (
    node.type === 'ObjectProperty' &&
    !node.computed &&
    ((node.key?.type === 'Identifier' && node.key.name === keyName) ||
      (node.key?.type === 'StringLiteral' && node.key.value === keyName))
  ) {
    return node;
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const item of value) {
        const found = findObjectProperty(item, keyName);
        if (found) return found;
      }
    } else if (value && typeof value === 'object' && 'type' in value) {
      const found = findObjectProperty(value, keyName);
      if (found) return found;
    }
  }
  return null;
}

test('mobile Dinner Clock locks live-run controls and uses compact pressable sizing without Gantt clipping', () => {
  const mobileAst = parseTsx(new URL('../apps/mobile/app/(tabs)/clock.tsx', import.meta.url));
  const mobileRoot = findFunctionNode(mobileAst, 'DinnerClockTabScreen');
  const mobileDeck = findFunctionNode(mobileAst, 'MobileLiveClockDeck');
  assert.ok(mobileRoot, 'DinnerClockTabScreen function exists');
  assert.ok(mobileDeck, 'MobileLiveClockDeck function exists');

  // 1. Guest count AdaptiveStepper: disabled={runStarted} + guarded onChange
  const steppers = collectJsxElements(mobileRoot, 'AdaptiveStepper');
  const guestStepper = steppers.find((el) => getJsxStringAttr(el, 'unitLabel') === 'guest count');
  assert.ok(guestStepper, 'guest count AdaptiveStepper exists');
  const stepperDisabled = getJsxAttr(guestStepper, 'disabled');
  assert.equal(
    stepperDisabled?.value?.expression?.type === 'Identifier' && stepperDisabled.value.expression.name,
    'runStarted',
    'guest AdaptiveStepper must bind disabled={runStarted}'
  );
  const stepperOnChange = getJsxAttr(guestStepper, 'onChange')?.value?.expression;
  assert.equal(
    hasEarlyReturnGuard(stepperOnChange, 'runStarted'),
    true,
    'guest AdaptiveStepper onChange must return early when runStarted is true'
  );

  // 2. Serve hot AdaptiveField: editable={!runStarted} + guarded onChangeText
  const fields = collectJsxElements(mobileRoot, 'AdaptiveField');
  const serveField = fields.find((el) => getJsxStringAttr(el, 'label') === 'Serve hot');
  assert.ok(serveField, 'Serve hot AdaptiveField exists');
  const fieldEditable = getJsxAttr(serveField, 'editable')?.value?.expression;
  assert.equal(
    fieldEditable?.type === 'UnaryExpression' &&
      fieldEditable.operator === '!' &&
      fieldEditable.argument?.type === 'Identifier' &&
      fieldEditable.argument.name,
    'runStarted',
    'Serve hot AdaptiveField must bind editable={!runStarted}'
  );
  const fieldOnChangeText = getJsxAttr(serveField, 'onChangeText')?.value?.expression;
  assert.equal(
    hasEarlyReturnGuard(fieldOnChangeText, 'runStarted'),
    true,
    'Serve hot AdaptiveField onChangeText must return early when runStarted is true'
  );

  // 3. Dish remove AdaptivePressable: disabled={runStarted}, compactHeight={28}, compactWidth={28}
  const rootPressables = collectJsxElements(mobileRoot, 'AdaptivePressable');
  const removeBtn = rootPressables.find((el) => {
    const onPressExpr = getJsxAttr(el, 'onPress')?.value?.expression;
    return collectCallNames(onPressExpr).has('handleRemoveDish');
  });
  assert.ok(removeBtn, 'dish remove AdaptivePressable exists');
  const removeDisabled = getJsxAttr(removeBtn, 'disabled')?.value?.expression;
  assert.equal(
    removeDisabled?.type === 'Identifier' && removeDisabled.name,
    'runStarted',
    'dish remove AdaptivePressable must bind disabled={runStarted}'
  );
  assert.equal(getJsxNumericAttr(removeBtn, 'compactHeight'), 28, 'dish remove button must pass compactHeight={28}');
  assert.equal(getJsxNumericAttr(removeBtn, 'compactWidth'), 28, 'dish remove button must pass compactWidth={28}');

  // 4. Speed AdaptiveSegmentedControl: disabled={runStarted}
  const segmentedControls = collectJsxElements(mobileDeck, 'AdaptiveSegmentedControl');
  assert.equal(segmentedControls.length, 1, 'MobileLiveClockDeck renders one AdaptiveSegmentedControl');
  const speedDisabled = getJsxAttr(segmentedControls[0], 'disabled')?.value?.expression;
  assert.equal(
    speedDisabled?.type === 'Identifier' && speedDisabled.name,
    'runStarted',
    'speed AdaptiveSegmentedControl must bind disabled={runStarted}'
  );

  // 5. Gantt phase block AdaptivePressable: compactHeight={30} inside 36px lane without overflow: hidden
  const laneViews = collectJsxElementNodes(mobileDeck, 'View').filter((viewEl) => {
    const styleAttr = getJsxAttr(viewEl.openingElement, 'style');
    const heightProp = findObjectProperty(styleAttr, 'height');
    return heightProp?.value?.type === 'NumericLiteral' && heightProp.value.value === 36;
  });
  assert.equal(laneViews.length, 1, 'MobileLiveClockDeck renders a 36px Gantt lane View');
  const laneStyleAttr = getJsxAttr(laneViews[0].openingElement, 'style');
  const laneOverflowProp = findObjectProperty(laneStyleAttr, 'overflow');
  assert.equal(laneOverflowProp, null, '36px Gantt lane wrapper must not set overflow: hidden');

  const phasePressables = collectJsxElements(laneViews[0], 'AdaptivePressable');
  assert.equal(phasePressables.length, 1, '36px Gantt lane renders phase block AdaptivePressable');
  assert.equal(
    getJsxNumericAttr(phasePressables[0], 'compactHeight'),
    30,
    'Gantt phase block AdaptivePressable must pass compactHeight={30}'
  );
});

test('AdaptiveSegmentedControl implements disabled state across Android and iOS/web branches', () => {
  const primitivesAst = parseTsx(new URL('../apps/mobile/src/components/NativePrimitives.tsx', import.meta.url));
  const segmentedFn = findFunctionNode(primitivesAst, 'AdaptiveSegmentedControl');
  assert.ok(segmentedFn, 'AdaptiveSegmentedControl function exists');

  // Check disabled prop in destructured parameter
  const param = segmentedFn.params[0];
  assert.equal(param?.type, 'ObjectPattern');
  const hasDisabledParam = param.properties.some(
    (prop) => prop.type === 'ObjectProperty' && prop.key?.type === 'Identifier' && prop.key.name === 'disabled'
  );
  assert.equal(hasDisabledParam, true, 'AdaptiveSegmentedControl must accept a disabled prop');

  // Check both Android and iOS/web container Views apply t.disabledOpacity
  const views = collectJsxElements(segmentedFn, 'View');
  const opacityViews = views.filter((v) => {
    const opacityProp = findObjectProperty(getJsxAttr(v, 'style'), 'opacity');
    return (
      opacityProp?.value?.type === 'ConditionalExpression' &&
      opacityProp.value.test?.type === 'Identifier' &&
      opacityProp.value.test.name === 'disabled' &&
      opacityProp.value.consequent?.type === 'MemberExpression' &&
      opacityProp.value.consequent.property?.name === 'disabledOpacity'
    );
  });
  assert.equal(
    opacityViews.length,
    2,
    'AdaptiveSegmentedControl must apply t.disabledOpacity on both Android and iOS/web tracks'
  );

  // Check every Pressable in AdaptiveSegmentedControl
  const pressables = collectJsxElements(segmentedFn, 'Pressable');
  assert.equal(pressables.length, 2, 'AdaptiveSegmentedControl renders Android and iOS/web segment Pressables');

  let foundAndroidRipple = false;
  for (const pressable of pressables) {
    const disabledAttr = getJsxAttr(pressable, 'disabled')?.value?.expression;
    assert.equal(
      disabledAttr?.type === 'Identifier' && disabledAttr.name,
      'disabled',
      'every segment Pressable must pass disabled={disabled}'
    );

    const a11yStateAttr = getJsxAttr(pressable, 'accessibilityState')?.value?.expression;
    const disabledStateProp = findObjectProperty(a11yStateAttr, 'disabled');
    assert.ok(disabledStateProp, 'every segment Pressable must expose accessibilityState.disabled');

    const onPressExpr = getJsxAttr(pressable, 'onPress')?.value?.expression;
    assert.equal(
      hasEarlyReturnGuard(onPressExpr, 'disabled'),
      true,
      'every segment Pressable onPress must return early when disabled is true'
    );

    const rippleAttr = getJsxAttr(pressable, 'android_ripple')?.value?.expression;
    if (rippleAttr) {
      foundAndroidRipple = true;
      assert.equal(
        rippleAttr.type === 'ConditionalExpression' &&
          rippleAttr.test?.type === 'Identifier' &&
          rippleAttr.test.name === 'disabled' &&
          rippleAttr.consequent?.type === 'Identifier' &&
          rippleAttr.consequent.name === 'undefined',
        true,
        'Android segment Pressable must omit android_ripple when disabled is true'
      );
    }
  }
  assert.equal(foundAndroidRipple, true, 'Android segment Pressable configures conditional android_ripple');
});
