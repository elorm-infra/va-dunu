import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { afterEach, beforeEach, test } from 'node:test';

const mockState = {
  platformOS: 'ios',
  isReduceMotionEnabledCalls: 0,
  isReduceMotionEnabledValue: false,
  isReduceMotionEnabledError: null,
  isReduceMotionEnabledDeferred: null,
  addEventListenerCalls: 0,
  removeListenerCalls: 0,
  nativeListeners: new Set(),
};

function emitNativeReduceMotionChanged(enabled) {
  for (const listener of [...mockState.nativeListeners]) {
    listener(enabled);
  }
}

// Minimal deterministic React useSyncExternalStore test runtime that tracks renders per consumer.
let activeRenderContext = null;

function mountConsumer(hookFn) {
  let currentValue;
  let renderCount = 0;
  let subscribed = false;
  let unsubscribe = null;
  let currentSubscribe = null;
  let currentGetSnapshot = null;

  function onStoreChange() {
    if (!subscribed || !currentGetSnapshot) return;
    const nextValue = currentGetSnapshot();
    if (!Object.is(nextValue, currentValue)) {
      render();
    }
  }

  function render() {
    renderCount += 1;
    let capturedStore = null;
    activeRenderContext = {
      isServer: false,
      registerStore(subscribe, getSnapshot) {
        capturedStore = { subscribe, getSnapshot };
      },
    };
    try {
      currentValue = hookFn();
    } finally {
      activeRenderContext = null;
    }

    if (capturedStore) {
      currentGetSnapshot = capturedStore.getSnapshot;
      if (!subscribed || currentSubscribe !== capturedStore.subscribe) {
        if (typeof unsubscribe === 'function') {
          unsubscribe();
        }
        currentSubscribe = capturedStore.subscribe;
        subscribed = true;
        unsubscribe = currentSubscribe(onStoreChange);
      }
    }
    return currentValue;
  }

  function unmount() {
    subscribed = false;
    if (typeof unsubscribe === 'function') {
      unsubscribe();
      unsubscribe = null;
    }
  }

  render();
  return {
    get current() {
      return currentValue;
    },
    get renderCount() {
      return renderCount;
    },
    rerender: render,
    unmount,
  };
}

function renderServerConsumer(hookFn) {
  activeRenderContext = {
    isServer: true,
    registerStore() {},
  };
  try {
    return hookFn();
  } finally {
    activeRenderContext = null;
  }
}

globalThis.__vaDunuReducedMotionTestMocks = {
  react: {
    useState(initial) {
      const value = typeof initial === 'function' ? initial() : initial;
      return [value, () => {}];
    },
    useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot) {
      if (activeRenderContext?.isServer) {
        assert.equal(typeof getServerSnapshot, 'function', 'getServerSnapshot must be provided for SSR');
        return getServerSnapshot();
      }
      activeRenderContext?.registerStore(subscribe, getSnapshot);
      return getSnapshot();
    },
  },
  reactNative: {
    Platform: {
      get OS() {
        return mockState.platformOS;
      },
    },
    Animated: {
      Value: class AnimatedValue {
        constructor(v) {
          this.value = v;
        }
        setValue(v) {
          this.value = v;
        }
      },
      spring() {
        return { start() {} };
      },
    },
    AccessibilityInfo: {
      isReduceMotionEnabled() {
        mockState.isReduceMotionEnabledCalls += 1;
        if (mockState.isReduceMotionEnabledDeferred) {
          return mockState.isReduceMotionEnabledDeferred.promise;
        }
        if (mockState.isReduceMotionEnabledError) {
          return Promise.reject(mockState.isReduceMotionEnabledError);
        }
        return Promise.resolve(mockState.isReduceMotionEnabledValue);
      },
      addEventListener(eventName, handler) {
        assert.equal(eventName, 'reduceMotionChanged');
        mockState.addEventListenerCalls += 1;
        mockState.nativeListeners.add(handler);
        let removed = false;
        return {
          remove() {
            if (removed) return;
            removed = true;
            mockState.removeListenerCalls += 1;
            mockState.nativeListeners.delete(handler);
          },
        };
      },
    },
  },
  tokens: {
    designFoundations: {
      motion: {
        pressScale: 0.97,
        springTension: 320,
        springFriction: 24,
      },
    },
  },
};

const VIRTUAL_MODULES = {
  react: 'virtual:reduced-motion-test-react',
  'react-native': 'virtual:reduced-motion-test-react-native',
  '@va-dunu/core': 'virtual:reduced-motion-test-tokens',
  '../../../../packages/core/src/design/tokens': 'virtual:reduced-motion-test-tokens',
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (Object.hasOwn(VIRTUAL_MODULES, specifier)) {
      return { url: VIRTUAL_MODULES[specifier], shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === VIRTUAL_MODULES.react) {
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          const m = globalThis.__vaDunuReducedMotionTestMocks.react;
          export const useState = m.useState;
          export const useSyncExternalStore = m.useSyncExternalStore;
        `,
      };
    }
    if (url === VIRTUAL_MODULES['react-native']) {
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          const m = globalThis.__vaDunuReducedMotionTestMocks.reactNative;
          export const AccessibilityInfo = m.AccessibilityInfo;
          export const Animated = m.Animated;
          export const Platform = m.Platform;
        `,
      };
    }
    if (url === VIRTUAL_MODULES['../../../../packages/core/src/design/tokens']) {
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          export const designFoundations = globalThis.__vaDunuReducedMotionTestMocks.tokens.designFoundations;
        `,
      };
    }
    return nextLoad(url, context);
  },
});

const { useReducedMotion, resetReducedMotionStore } = await import(
  '../apps/mobile/src/theme/motion.ts'
);

async function flushMicrotasks() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

const originalWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');

function restoreWindow() {
  if (originalWindowDescriptor) {
    Object.defineProperty(globalThis, 'window', originalWindowDescriptor);
  } else {
    delete globalThis.window;
  }
}

function installWebMatchMedia(initialMatches) {
  let matches = initialMatches;
  const listeners = new Set();
  const stats = {
    matchMediaCalls: 0,
    addEventListenerCalls: 0,
    removeEventListenerCalls: 0,
  };

  const mediaQueryList = {
    media: '(prefers-reduced-motion: reduce)',
    get matches() {
      return matches;
    },
    addEventListener(eventName, handler) {
      assert.equal(eventName, 'change');
      stats.addEventListenerCalls += 1;
      listeners.add(handler);
    },
    removeEventListener(eventName, handler) {
      assert.equal(eventName, 'change');
      stats.removeEventListenerCalls += 1;
      listeners.delete(handler);
    },
  };

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    writable: true,
    value: {
      matchMedia(query) {
        assert.equal(query, '(prefers-reduced-motion: reduce)');
        stats.matchMediaCalls += 1;
        return mediaQueryList;
      },
    },
  });

  return {
    stats,
    get activeListenerCount() {
      return listeners.size;
    },
    emitChange(nextMatches) {
      matches = nextMatches;
      for (const listener of [...listeners]) {
        listener({ matches: nextMatches });
      }
    },
  };
}

beforeEach(() => {
  resetReducedMotionStore();
  restoreWindow();
  mockState.platformOS = 'ios';
  mockState.isReduceMotionEnabledCalls = 0;
  mockState.isReduceMotionEnabledValue = false;
  mockState.isReduceMotionEnabledError = null;
  mockState.isReduceMotionEnabledDeferred = null;
  mockState.addEventListenerCalls = 0;
  mockState.removeListenerCalls = 0;
  mockState.nativeListeners.clear();
});

afterEach(() => {
  resetReducedMotionStore();
  restoreWindow();
});

test('deduplicates AccessibilityInfo queries and listeners across 15 concurrent native consumers, broadcasts updates, cleans up on last unmount, and reuses cached snapshot', async () => {
  let resolveInitialQuery;
  mockState.isReduceMotionEnabledDeferred = {
    promise: new Promise((resolve) => {
      resolveInitialQuery = resolve;
    }),
  };

  const consumers = Array.from({ length: 15 }, () => mountConsumer(() => useReducedMotion()));

  assert.equal(mockState.isReduceMotionEnabledCalls, 1);
  assert.equal(mockState.addEventListenerCalls, 1);
  assert.equal(mockState.nativeListeners.size, 1);
  for (const consumer of consumers) {
    assert.equal(consumer.current, false);
    assert.equal(consumer.renderCount, 1);
  }

  // Hydrate to true — all 15 consumers update once
  resolveInitialQuery(true);
  await flushMicrotasks();

  for (const consumer of consumers) {
    assert.equal(consumer.current, true);
    assert.equal(consumer.renderCount, 2);
  }

  // Single live event updates all 15 active consumers
  emitNativeReduceMotionChanged(false);
  for (const consumer of consumers) {
    assert.equal(consumer.current, false);
    assert.equal(consumer.renderCount, 3);
  }

  // Duplicate event with same value triggers zero extra renders
  emitNativeReduceMotionChanged(false);
  for (const consumer of consumers) {
    assert.equal(consumer.renderCount, 3);
  }

  // Toggle back to true before unmounting
  emitNativeReduceMotionChanged(true);
  for (const consumer of consumers) {
    assert.equal(consumer.current, true);
    assert.equal(consumer.renderCount, 4);
  }

  // Unmount 14 consumers — listener must remain active
  for (let i = 0; i < 14; i += 1) {
    consumers[i].unmount();
  }
  assert.equal(mockState.removeListenerCalls, 0);
  assert.equal(mockState.nativeListeners.size, 1);

  // Unmount last consumer — native listener is removed once
  consumers[14].unmount();
  assert.equal(mockState.removeListenerCalls, 1);
  assert.equal(mockState.nativeListeners.size, 0);

  // Subsequent mount reads cached true snapshot immediately with zero extra renders or queries
  const remounted = mountConsumer(() => useReducedMotion());
  await flushMicrotasks();

  assert.equal(remounted.current, true);
  assert.equal(remounted.renderCount, 1);
  assert.equal(mockState.isReduceMotionEnabledCalls, 1);
  assert.equal(mockState.addEventListenerCalls, 2);
  assert.equal(mockState.nativeListeners.size, 1);

  remounted.unmount();
  assert.equal(mockState.removeListenerCalls, 2);
  assert.equal(mockState.nativeListeners.size, 0);
});

test('ignores stale native hydration promise after live event and swallows rejected queries safely', async () => {
  let resolveStaleQuery;
  mockState.isReduceMotionEnabledDeferred = {
    promise: new Promise((resolve) => {
      resolveStaleQuery = resolve;
    }),
  };

  const consumer = mountConsumer(() => useReducedMotion());
  assert.equal(consumer.current, false);
  assert.equal(mockState.isReduceMotionEnabledCalls, 1);

  // Live event arrives before initial query resolves
  emitNativeReduceMotionChanged(true);
  assert.equal(consumer.current, true);
  assert.equal(consumer.renderCount, 2);

  // Stale query resolves with false — must not overwrite live true state
  resolveStaleQuery(false);
  await flushMicrotasks();
  assert.equal(consumer.current, true);
  assert.equal(consumer.renderCount, 2);
  consumer.unmount();

  // Rejected query is swallowed safely and live events continue working
  resetReducedMotionStore();
  mockState.isReduceMotionEnabledDeferred = null;
  mockState.isReduceMotionEnabledError = new Error('bridge unavailable');

  const failingConsumer = mountConsumer(() => useReducedMotion());
  await flushMicrotasks();
  assert.equal(failingConsumer.current, false);
  assert.equal(failingConsumer.renderCount, 1);

  emitNativeReduceMotionChanged(true);
  assert.equal(failingConsumer.current, true);
  assert.equal(failingConsumer.renderCount, 2);
  failingConsumer.unmount();
});

test('supports Expo Web synchronous matchMedia initialization, single shared listener, cleanup, and SSR fallback', () => {
  mockState.platformOS = 'web';
  const webMock = installWebMatchMedia(true);

  const consumers = Array.from({ length: 15 }, () => mountConsumer(() => useReducedMotion()));

  // Synchronous true on first render with zero native bridge calls and one shared change listener
  assert.equal(mockState.isReduceMotionEnabledCalls, 0);
  assert.equal(mockState.addEventListenerCalls, 0);
  assert.equal(webMock.stats.addEventListenerCalls, 1);
  assert.equal(webMock.activeListenerCount, 1);
  for (const consumer of consumers) {
    assert.equal(consumer.current, true);
    assert.equal(consumer.renderCount, 1);
  }

  // Single matchMedia change event updates all 15 consumers
  webMock.emitChange(false);
  for (const consumer of consumers) {
    assert.equal(consumer.current, false);
    assert.equal(consumer.renderCount, 2);
  }

  // Unmount 14 — listener stays active; unmount 15th — listener is removed once
  for (let i = 0; i < 14; i += 1) {
    consumers[i].unmount();
  }
  assert.equal(webMock.stats.removeEventListenerCalls, 0);
  assert.equal(webMock.activeListenerCount, 1);

  consumers[14].unmount();
  assert.equal(webMock.stats.removeEventListenerCalls, 1);
  assert.equal(webMock.activeListenerCount, 0);

  // SSR getServerSnapshot returns false without accessing window or AccessibilityInfo
  resetReducedMotionStore();
  delete globalThis.window;
  const ssrValue = renderServerConsumer(() => useReducedMotion());
  assert.equal(ssrValue, false);
  assert.equal(mockState.isReduceMotionEnabledCalls, 0);
  assert.equal(mockState.addEventListenerCalls, 0);
});
