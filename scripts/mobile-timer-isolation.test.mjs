import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  installFakeIntervals,
  loadMobileTimerModules,
  runTimerIsolationMeasurement,
} from './mobile-timer-isolation-harness.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_STATE_PATH = path.resolve(__dirname, '../apps/mobile/src/state/AppStateContext.tsx');

test('5-second active timer run creates one setInterval and triggers zero non-timer or recipe row re-renders', async () => {
  const { mountMetrics, startMetrics, tickMetrics } = await runTimerIsolationMeasurement({ ticks: 5 });

  // Sanity check that CookTabScreen actually mounted all 54 recipe rows
  assert.equal(mountMetrics.recipeRowRenders, 54);
  assert.equal(mountMetrics.setIntervalCalls, 0);

  // Starting a timer creates one interval and does not re-render non-timer consumers or CookTabScreen
  assert.equal(startMetrics.setIntervalCallsOnStart, 1);
  assert.equal(startMetrics.clearIntervalCallsOnStart, 0);
  assert.equal(startMetrics.nonTimerConsumerRendersOnStart, 0);
  assert.equal(startMetrics.controllerRendersOnStart, 0);
  assert.equal(startMetrics.cookTabRendersOnStart, 0);
  assert.equal(startMetrics.recipeRowRendersOnStart, 0);
  assert.equal(startMetrics.bannerTextAfterStart, 'Simmer JollofParty Jollof Rice · 1 active timer1:00');

  // 5 seconds of ticks keep the single interval alive with zero mid-session clearInterval calls
  assert.equal(tickMetrics.totalSetIntervalCallsDuringSession, 1);
  assert.equal(tickMetrics.setIntervalCallsDuringTicks, 0);
  assert.equal(tickMetrics.clearIntervalCallsDuringTicks, 0);
  assert.equal(tickMetrics.activeIntervalsAfterTicks, 1);

  // Zero re-renders for non-timer useAppState consumers, CookTabScreen, and all 54 recipe rows
  assert.equal(tickMetrics.nonTimerConsumerRendersDuringTicks, 0);
  assert.equal(tickMetrics.controllerRendersDuringTicks, 0);
  assert.equal(tickMetrics.cookTabRendersDuringTicks, 0);
  assert.equal(tickMetrics.recipeRowRendersDuringTicks, 0);

  // ActiveTimersBanner updates every second with the countdown
  assert.equal(tickMetrics.bannerCardRendersDuringTicks, 5);
  assert.equal(tickMetrics.bannerTextAfterTicks, 'Simmer JollofParty Jollof Rice · 1 active timer0:55');

  // Regression guard: timers must not be exposed on AppStateContext
  assert.equal(tickMetrics.appStateHasTimersProperty, false);
});

test('timer lifecycle preserves 60s minimum, pause/resume, completion haptic, removal, and single interval for multiple timers', async () => {
  const {
    React,
    act,
    createRoot,
    AppStateProvider,
    useAppState,
    useKitchenTimers,
    harnessState,
  } = await loadMobileTimerModules();

  const intervals = installFakeIntervals();
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  let nonTimerRenders = 0;
  let actions = null;
  let latestTimers = [];

  function NonTimerObserver() {
    const state = useAppState();
    actions = state;
    nonTimerRenders += 1;
    return null;
  }

  function TimerObserver() {
    latestTimers = useKitchenTimers();
    return null;
  }

  try {
    harnessState.resetCounts();
    await act(async () => {
      root.render(
        React.createElement(
          AppStateProvider,
          null,
          React.createElement(NonTimerObserver),
          React.createElement(TimerObserver)
        )
      );
    });

    nonTimerRenders = 0;
    intervals.resetCounts();
    harnessState.resetCounts();

    // 60-second minimum duration floor when starting with < 1 minute
    await act(async () => {
      actions.startTimer('Toast spices', 'Waakye', 0.1);
    });
    assert.equal(latestTimers.length, 1);
    assert.equal(latestTimers[0].totalSeconds, 60);
    assert.equal(latestTimers[0].remainingSeconds, 60);
    assert.equal(latestTimers[0].running, true);
    assert.equal(latestTimers[0].completed, false);
    assert.deepEqual(harnessState.hapticCalls, ['medium']);
    assert.equal(intervals.setIntervalCalls, 1);
    assert.equal(intervals.activeCount, 1);
    assert.equal(nonTimerRenders, 0);

    // Adding a second timer while one is running reuses the single active interval
    await act(async () => {
      actions.startTimer('Boil plantain', 'Red-Red', 2);
    });
    assert.equal(latestTimers.length, 2);
    assert.equal(intervals.setIntervalCalls, 1);
    assert.equal(intervals.clearIntervalCalls, 0);
    assert.equal(intervals.activeCount, 1);
    assert.equal(nonTimerRenders, 0);

    // Removing the second timer keeps the interval active for the first timer
    const secondId = latestTimers[1].id;
    await act(async () => {
      actions.removeTimer(secondId);
    });
    assert.equal(latestTimers.length, 1);
    assert.equal(intervals.setIntervalCalls, 1);
    assert.equal(intervals.clearIntervalCalls, 0);
    assert.equal(intervals.activeCount, 1);
    assert.equal(nonTimerRenders, 0);

    // Pausing the only running timer clears the interval
    const firstId = latestTimers[0].id;
    await act(async () => {
      actions.toggleTimer(firstId);
    });
    assert.equal(latestTimers[0].running, false);
    assert.equal(intervals.clearIntervalCalls, 1);
    assert.equal(intervals.activeCount, 0);
    assert.equal(nonTimerRenders, 0);

    // Resuming creates one new interval and counts down to completion
    await act(async () => {
      actions.toggleTimer(firstId);
    });
    assert.equal(latestTimers[0].running, true);
    assert.equal(intervals.setIntervalCalls, 2);
    assert.equal(intervals.activeCount, 1);

    harnessState.resetCounts();
    for (let i = 0; i < 60; i += 1) {
      await act(async () => {
        intervals.tickOnce();
      });
    }

    assert.equal(latestTimers[0].remainingSeconds, 0);
    assert.equal(latestTimers[0].running, false);
    assert.equal(latestTimers[0].completed, true);
    assert.deepEqual(harnessState.hapticCalls, ['success']);
    assert.equal(intervals.activeCount, 0);
    assert.equal(intervals.clearIntervalCalls, 2);
    assert.equal(nonTimerRenders, 0);

    // Removing the completed timer leaves 0 timers
    await act(async () => {
      actions.removeTimer(firstId);
    });
    assert.equal(latestTimers.length, 0);
    assert.equal(nonTimerRenders, 0);
  } finally {
    await act(async () => {
      root.unmount();
    });
    container.parentNode?.removeChild(container);
    intervals.restore();
  }
});

test('useKitchenTimers throws when called outside AppStateProvider', async () => {
  const { React, act, createRoot, useKitchenTimers } = await loadMobileTimerModules();
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  let caught = null;
  class ErrorBoundary extends React.Component {
    constructor(props) {
      super(props);
      this.state = { hasError: false };
    }
    static getDerivedStateFromError(err) {
      caught = err;
      return { hasError: true };
    }
    render() {
      return this.state.hasError ? null : this.props.children;
    }
  }

  function BadConsumer() {
    useKitchenTimers();
    return null;
  }

  const origConsoleError = console.error;
  console.error = () => {};
  try {
    await act(async () => {
      root.render(React.createElement(ErrorBoundary, null, React.createElement(BadConsumer)));
    });
    assert.ok(caught instanceof Error);
    assert.match(caught.message, /useKitchenTimers must be used inside AppStateProvider/);
  } finally {
    console.error = origConsoleError;
    await act(async () => {
      root.unmount();
    });
    container.parentNode?.removeChild(container);
  }
});

test('AppStateContext.tsx does not depend on [timers] in its interval effect and nests KitchenTimerContext inside AppStateContext', () => {
  const source = fs.readFileSync(APP_STATE_PATH, 'utf8');
  assert.doesNotMatch(
    source,
    /setInterval[\s\S]*?clearInterval\(id\);\s*\},\s*\[\s*timers\s*\]\)/,
    'Interval useEffect must not depend on [timers]'
  );
  assert.match(
    source,
    /const\s+hasRunningTimer\s*=\s*timers\.some\(\(t\)\s*=>\s*t\.running\s*&&\s*!t\.completed\)/,
    'AppStateProvider should derive hasRunningTimer boolean'
  );
  assert.match(
    source,
    /<AppStateContext\.Provider\s+value=\{appStateValue\}>\s*<KitchenTimerContext\.Provider\s+value=\{timers\}>/,
    'KitchenTimerContext.Provider must be nested inside AppStateContext.Provider'
  );
});
