import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import {
  currentUrl,
  scheduleViewportClampedFocus,
  writeHistoryStateKey,
} from '../src/utils/historyState.ts';

const originalWindow = globalThis.window;
const originalRAF = globalThis.requestAnimationFrame;
const originalCancelRAF = globalThis.cancelAnimationFrame;

afterEach(() => {
  if (originalWindow === undefined) delete globalThis.window;
  else globalThis.window = originalWindow;

  if (originalRAF === undefined) delete globalThis.requestAnimationFrame;
  else globalThis.requestAnimationFrame = originalRAF;

  if (originalCancelRAF === undefined) delete globalThis.cancelAnimationFrame;
  else globalThis.cancelAnimationFrame = originalCancelRAF;
});

function installMockWindow({
  pathname = '/va-dunu/',
  search = '',
  hash = '#/pantry',
  innerHeight = 1000,
  initialState = null,
  replaceStateImpl,
} = {}) {
  let state = initialState;
  const replaceCalls = [];
  const history = {
    get state() {
      return state;
    },
    replaceState(nextState, unused) {
      replaceCalls.push({ state: nextState, unused });
      if (replaceStateImpl) replaceStateImpl(nextState, unused);
      state = nextState;
    },
  };
  globalThis.window = {
    location: { pathname, search, hash },
    innerHeight,
    history,
  };
  return {
    replaceCalls,
    getState: () => state,
  };
}

function installMockRAF() {
  let nextId = 1;
  const scheduled = new Map();
  const cancelled = [];
  globalThis.requestAnimationFrame = (cb) => {
    const id = nextId++;
    scheduled.set(id, cb);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => {
    cancelled.push(id);
    scheduled.delete(id);
  };
  return {
    cancelled,
    pendingCount: () => scheduled.size,
    flush() {
      const callbacks = [...scheduled.values()];
      scheduled.clear();
      for (const cb of callbacks) cb(0);
    },
  };
}

function makeFakeElement(rect) {
  const focusCalls = [];
  const scrollCalls = [];
  return {
    focusCalls,
    scrollCalls,
    focus(options) {
      focusCalls.push(options);
    },
    getBoundingClientRect() {
      return rect;
    },
    scrollIntoView(options) {
      scrollCalls.push(options);
    },
  };
}

test('currentUrl concatenates pathname, search, and hash', () => {
  installMockWindow({
    pathname: '/va-dunu/',
    search: '?mode=test',
    hash: '#/atlas',
  });
  assert.equal(currentUrl(), '/va-dunu/?mode=test#/atlas');
});

test('writeHistoryStateKey writes, deletes, and preserves sibling keys', () => {
  const mock = installMockWindow({
    initialState: { sibling: 'keep-me' },
  });

  assert.equal(writeHistoryStateKey('vaDunuPantryReturnV1', { query: 'Afeti' }), true);
  assert.equal(mock.replaceCalls.length, 1);
  assert.deepEqual(mock.getState(), {
    sibling: 'keep-me',
    vaDunuPantryReturnV1: { query: 'Afeti' },
  });
  assert.equal(mock.replaceCalls[0].unused, '');

  assert.equal(writeHistoryStateKey('vaDunuPantryReturnV1', null), true);
  assert.equal(mock.replaceCalls.length, 2);
  assert.deepEqual(mock.getState(), { sibling: 'keep-me' });
  assert.equal(Object.hasOwn(mock.getState(), 'vaDunuPantryReturnV1'), false);

  assert.equal(writeHistoryStateKey('vaDunuAtlasReturnV1', { focus: 'atlas-return-volta-lead' }), true);
  assert.equal(writeHistoryStateKey('vaDunuAtlasReturnV1', undefined), true);
  assert.equal(Object.hasOwn(mock.getState(), 'vaDunuAtlasReturnV1'), false);
  assert.deepEqual(mock.getState(), { sibling: 'keep-me' });
});

test('writeHistoryStateKey short-circuits as a no-op when deleting an absent key', () => {
  const mock = installMockWindow({
    initialState: null,
  });

  assert.equal(writeHistoryStateKey('vaDunuLiveDinnerV1', null), true);
  assert.equal(writeHistoryStateKey('vaDunuLiveDinnerV1', undefined), true);
  assert.equal(mock.replaceCalls.length, 0);
});

test('writeHistoryStateKey catches SecurityError and returns false', () => {
  installMockWindow({
    initialState: { existing: true },
    replaceStateImpl() {
      throw new DOMException('Blocked', 'SecurityError');
    },
  });

  assert.equal(writeHistoryStateKey('vaDunuLiveDinnerV1', { running: true }), false);
  assert.equal(writeHistoryStateKey('existing', null), false);
});

test('scheduleViewportClampedFocus respects 20%-78% viewport bounds and cleans up safely', () => {
  installMockWindow({ innerHeight: 1000 });
  const raf = installMockRAF();

  // Exactly on the 20% and 78% boundaries: focus without scrolling.
  const inside = makeFakeElement({ top: 200, bottom: 780 });
  scheduleViewportClampedFocus(() => inside);
  raf.flush();
  assert.deepEqual(inside.focusCalls, [{ preventScroll: true }]);
  assert.deepEqual(inside.scrollCalls, []);

  // Above the 20% top threshold: focus and center-scroll.
  const tooHigh = makeFakeElement({ top: 199, bottom: 300 });
  scheduleViewportClampedFocus(() => tooHigh);
  raf.flush();
  assert.deepEqual(tooHigh.focusCalls, [{ preventScroll: true }]);
  assert.deepEqual(tooHigh.scrollCalls, [{ block: 'center' }]);

  // Below the 78% bottom threshold: focus and center-scroll.
  const tooLow = makeFakeElement({ top: 700, bottom: 781 });
  scheduleViewportClampedFocus(() => tooLow);
  raf.flush();
  assert.deepEqual(tooLow.focusCalls, [{ preventScroll: true }]);
  assert.deepEqual(tooLow.scrollCalls, [{ block: 'center' }]);

  // Null target does not throw.
  scheduleViewportClampedFocus(() => null);
  assert.doesNotThrow(() => raf.flush());

  // Cleanup cancels pending animation frame before callback executes.
  const unmounted = makeFakeElement({ top: 0, bottom: 50 });
  const cancel = scheduleViewportClampedFocus(() => unmounted);
  assert.equal(raf.pendingCount(), 1);
  cancel();
  assert.equal(raf.pendingCount(), 0);
  assert.equal(raf.cancelled.length, 1);
  raf.flush();
  assert.deepEqual(unmounted.focusCalls, []);
  assert.deepEqual(unmounted.scrollCalls, []);
});
