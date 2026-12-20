import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { transformSync } from 'rolldown/experimental';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const MOBILE_ROOT = path.join(REPO_ROOT, 'apps/mobile');
const CORE_ENTRY = path.join(REPO_ROOT, 'packages/core/src/index.ts');

const VIRTUAL_PREFIX = pathToFileURL(path.join(REPO_ROOT, '__virtual_mobile_test__')).href + '/';

// Shared mutable metrics/hooks accessed by virtual stub modules
const harnessState = {
  hapticCalls: [],
  cookTabRenders: 0,
  recipeRowRenders: 0,
  bannerCardRenders: 0,
  resetCounts() {
    this.hapticCalls = [];
    this.cookTabRenders = 0;
    this.recipeRowRenders = 0;
    this.bannerCardRenders = 0;
  },
};
globalThis.__VA_DUNU_TIMER_HARNESS__ = harnessState;

function createMinimalDom() {
  class MiniNode {
    constructor(nodeType, nodeName) {
      this.nodeType = nodeType;
      this.nodeName = nodeName;
      this.parentNode = null;
      this.childNodes = [];
      this.ownerDocument = null;
    }
    get firstChild() {
      return this.childNodes[0] ?? null;
    }
    get lastChild() {
      return this.childNodes[this.childNodes.length - 1] ?? null;
    }
    get nextSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.childNodes.indexOf(this);
      return idx >= 0 ? (this.parentNode.childNodes[idx + 1] ?? null) : null;
    }
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.childNodes.push(child);
      return child;
    }
    insertBefore(child, before) {
      if (!before) return this.appendChild(child);
      if (child.parentNode) child.parentNode.removeChild(child);
      const idx = this.childNodes.indexOf(before);
      child.parentNode = this;
      if (idx < 0) {
        this.childNodes.push(child);
      } else {
        this.childNodes.splice(idx, 0, child);
      }
      return child;
    }
    removeChild(child) {
      const idx = this.childNodes.indexOf(child);
      if (idx >= 0) {
        this.childNodes.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }
    get textContent() {
      return this.childNodes.map((c) => c.textContent).join('');
    }
    set textContent(val) {
      for (const child of this.childNodes) child.parentNode = null;
      this.childNodes = [];
      if (val !== '' && val != null) {
        this.appendChild(this.ownerDocument.createTextNode(String(val)));
      }
    }
  }

  class MiniText extends MiniNode {
    constructor(data, doc) {
      super(3, '#text');
      this._data = String(data);
      this.ownerDocument = doc;
    }
    get nodeValue() {
      return this._data;
    }
    set nodeValue(val) {
      this._data = String(val);
    }
    get data() {
      return this._data;
    }
    set data(val) {
      this._data = String(val);
    }
    get textContent() {
      return this._data;
    }
    set textContent(val) {
      this._data = String(val);
    }
  }

  class MiniComment extends MiniNode {
    constructor(data, doc) {
      super(8, '#comment');
      this.data = String(data);
      this.ownerDocument = doc;
    }
    get textContent() {
      return '';
    }
  }

  class MiniElement extends MiniNode {
    constructor(tagName, doc) {
      super(1, tagName.toUpperCase());
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = doc;
      this.namespaceURI = 'http://www.w3.org/1999/xhtml';
      this.attributes = new Map();
      this.style = {};
      this._listeners = new Map();
    }
    setAttribute(k, v) {
      this.attributes.set(k, String(v));
    }
    getAttribute(k) {
      return this.attributes.get(k) ?? null;
    }
    removeAttribute(k) {
      this.attributes.delete(k);
    }
    addEventListener(type, fn) {
      if (!this._listeners.has(type)) this._listeners.set(type, new Set());
      this._listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) {
      this._listeners.get(type)?.delete(fn);
    }
    focus() {}
    blur() {}
  }

  const doc = new MiniNode(9, '#document');
  doc.ownerDocument = doc;
  doc.documentElement = new MiniElement('html', doc);
  doc.head = new MiniElement('head', doc);
  doc.body = new MiniElement('body', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);
  doc.createElement = (tag) => new MiniElement(tag, doc);
  doc.createElementNS = (_ns, tag) => new MiniElement(tag, doc);
  doc.createTextNode = (text) => new MiniText(text, doc);
  doc.createComment = (text) => new MiniComment(text, doc);
  doc.addEventListener = () => {};
  doc.removeEventListener = () => {};

  const win = {
    document: doc,
    location: { hostname: 'localhost', pathname: '/' },
    navigator: { userAgent: 'node-test' },
    Node: MiniNode,
    Element: MiniElement,
    HTMLElement: MiniElement,
    HTMLIFrameElement: class MiniIFrameElement extends MiniElement {},
    Text: MiniText,
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
    setInterval: (...args) => globalThis.setInterval(...args),
    clearInterval: (...args) => globalThis.clearInterval(...args),
    queueMicrotask: globalThis.queueMicrotask.bind(globalThis),
    requestAnimationFrame: (cb) => setTimeout(() => cb(Date.now()), 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
  };
  doc.defaultView = win;

  return { window: win, document: doc, MiniNode, MiniElement, MiniText };
}

let hooksRegistered = false;
let domInstalled = false;

function ensureDom() {
  if (domInstalled) return;
  const dom = createMinimalDom();
  globalThis.window = dom.window;
  globalThis.document = dom.document;
  globalThis.Node = dom.MiniNode;
  globalThis.Element = dom.MiniElement;
  globalThis.HTMLElement = dom.MiniElement;
  globalThis.Text = dom.MiniText;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  domInstalled = true;
}

const VIRTUAL_MODULES = {
  'async-storage': `
    const store = new Map();
    export default {
      getItem: async (k) => store.get(k) ?? null,
      setItem: async (k, v) => { store.set(k, String(v)); },
      removeItem: async (k) => { store.delete(k); },
    };
  `,
  'react-native': `
    import React from 'react';
    export const Platform = { OS: 'ios', select: (obj) => obj.ios ?? obj.default };
    export const StyleSheet = {
      absoluteFill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
      create: (styles) => styles,
    };
    export function View({ children }) {
      return React.createElement('div', null, children);
    }
    export function ScrollView({ children }) {
      return React.createElement('div', { 'data-scroll': '1' }, children);
    }
    export function Pressable({ children }) {
      return React.createElement('div', { 'data-pressable': '1' }, children);
    }
    export function TextInput({ value }) {
      return React.createElement('input', { defaultValue: value ?? '' });
    }
    export function Image({ style }) {
      if (style && style.width === 64 && style.height === 64) {
        globalThis.__VA_DUNU_TIMER_HARNESS__.recipeRowRenders += 1;
      }
      return React.createElement('img', null);
    }
  `,
  'expo-router': `
    export function useRouter() {
      return { push: () => {}, replace: () => {}, back: () => {} };
    }
  `,
  'vector-icons': `
    import React from 'react';
    export function Ionicons({ name }) {
      return React.createElement('span', { 'data-icon': name });
    }
  `,
  'native-primitives': `
    import React from 'react';
    export function triggerHaptic(kind) {
      globalThis.__VA_DUNU_TIMER_HARNESS__.hapticCalls.push(kind);
    }
    export function AdaptiveCard({ children, forest, style }) {
      if (forest && style && style.flexDirection === 'row') {
        globalThis.__VA_DUNU_TIMER_HARNESS__.bannerCardRenders += 1;
        return React.createElement('div', { 'data-timer-banner': '1' }, children);
      }
      return React.createElement('div', null, children);
    }
    export function AdaptiveButton({ label }) {
      return React.createElement('button', null, label);
    }
    export function AdaptiveSegmentedControl() {
      return React.createElement('div', null);
    }
    export function AdaptiveStepper() {
      return React.createElement('div', null);
    }
    export function AsankaGroovePattern() {
      return null;
    }
    export function VaDunuDivider() {
      return React.createElement('hr', null);
    }
    export function VaGradientScrim() {
      return null;
    }
    export function VaText({ children }) {
      return React.createElement('span', null, children);
    }
  `,
  'dish-images': `
    export function resolveDishImage(img) {
      return { uri: String(img ?? '') };
    }
  `,
  'theme-tokens': `
    export const BRAND_FONTS = {
      bodyRegular: 'PlusJakartaSans_400Regular',
      bodyMedium: 'PlusJakartaSans_500Medium',
      bodySemiBold: 'PlusJakartaSans_600SemiBold',
      displaySemiBold: 'BricolageGrotesque_600SemiBold',
    };
    export const IS_ANDROID = false;
    export const designFoundations = {
      space: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, section: 40 },
    };
    export function getElevationStyle() {
      return {};
    }
    export function useVaDunuTheme() {
      globalThis.__VA_DUNU_TIMER_HARNESS__.cookTabRenders += 1;
      return {
        mode: 'light',
        bgPage: '#fbf7ef',
        bgPaper: '#ffffff',
        bgForest: '#0c3024',
        bgForestElevated: '#123e2f',
        surfaceTinted: '#f3eee4',
        textPrimary: '#1a1a1a',
        textMuted: '#666666',
        accent: '#d99b26',
        accentOnForest: '#f2c14e',
        borderSubtle: '#e5dfd5',
        borderHairline: '#ece6dc',
        borderOnForest: '#245241',
        ripple: '#00000010',
        separatorWidth: 1,
        minTapHeight: 44,
      };
    }
  `,
};

function resolveMobileFile(relPath) {
  const base = path.join(MOBILE_ROOT, relPath);
  for (const candidate of [base, `${base}.tsx`, `${base}.ts`, `${base}.js`, path.join(base, 'index.tsx'), path.join(base, 'index.ts')]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

function ensureHooks() {
  if (hooksRegistered) return;
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === 'react' || specifier === 'react/jsx-runtime' || specifier === 'react/jsx-dev-runtime') {
        return nextResolve(specifier, { ...context, parentURL: pathToFileURL(path.join(REPO_ROOT, 'package.json')).href });
      }
      if (specifier === '@react-native-async-storage/async-storage') {
        return { url: `${VIRTUAL_PREFIX}async-storage`, shortCircuit: true };
      }
      if (specifier === 'react-native') {
        return { url: `${VIRTUAL_PREFIX}react-native`, shortCircuit: true };
      }
      if (specifier === 'expo-router') {
        return { url: `${VIRTUAL_PREFIX}expo-router`, shortCircuit: true };
      }
      if (specifier === '@expo/vector-icons') {
        return { url: `${VIRTUAL_PREFIX}vector-icons`, shortCircuit: true };
      }
      if (specifier === '@va-dunu/core') {
        return { url: pathToFileURL(CORE_ENTRY).href, shortCircuit: true };
      }
      if (specifier === '../components/NativePrimitives' || specifier === '@/src/components/NativePrimitives') {
        return { url: `${VIRTUAL_PREFIX}native-primitives`, shortCircuit: true };
      }
      if (specifier === '@/src/assets/dishImages') {
        return { url: `${VIRTUAL_PREFIX}dish-images`, shortCircuit: true };
      }
      if (specifier === '@/src/theme/tokens') {
        return { url: `${VIRTUAL_PREFIX}theme-tokens`, shortCircuit: true };
      }
      if (specifier.startsWith('@/')) {
        const resolved = resolveMobileFile(specifier.slice(2));
        if (resolved) return { url: resolved, shortCircuit: true };
      }
      if (
        (specifier.startsWith('./') || specifier.startsWith('../')) &&
        context.parentURL &&
        (context.parentURL.includes('/packages/core/') || context.parentURL.includes('/apps/mobile/'))
      ) {
        const parentDir = path.dirname(fileURLToPath(context.parentURL));
        const base = path.resolve(parentDir, specifier);
        for (const candidate of [base, `${base}.tsx`, `${base}.ts`, `${base}.js`, path.join(base, 'index.ts')]) {
          if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
            return { url: pathToFileURL(candidate).href, shortCircuit: true };
          }
        }
      }
      return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
      if (url.startsWith(VIRTUAL_PREFIX)) {
        const key = url.slice(VIRTUAL_PREFIX.length);
        return {
          format: 'module',
          source: VIRTUAL_MODULES[key],
          shortCircuit: true,
        };
      }
      if (url.endsWith('.tsx')) {
        const filePath = fileURLToPath(url);
        const sourceText = fs.readFileSync(filePath, 'utf8');
        const transpiled = transformSync(filePath, sourceText, {
          lang: 'tsx',
          jsx: { runtime: 'automatic' },
          tsconfig: false,
        });
        if (transpiled.errors?.length) {
          const messages = transpiled.errors.map((err) => err?.message ?? String(err)).join('\n');
          throw new Error(`Failed to transpile ${filePath}:\n${messages}`);
        }
        return {
          format: 'module',
          source: transpiled.code,
          shortCircuit: true,
        };
      }
      return nextLoad(url, context);
    },
  });
  hooksRegistered = true;
}

export function installFakeIntervals() {
  const realSetInterval = globalThis.setInterval;
  const realClearInterval = globalThis.clearInterval;
  let nextId = 1;
  const active = new Map();
  let setIntervalCalls = 0;
  let clearIntervalCalls = 0;

  globalThis.setInterval = (fn, ms) => {
    setIntervalCalls += 1;
    const id = nextId++;
    active.set(id, { fn, ms });
    return id;
  };
  globalThis.clearInterval = (id) => {
    clearIntervalCalls += 1;
    active.delete(id);
  };

  return {
    get setIntervalCalls() {
      return setIntervalCalls;
    },
    get clearIntervalCalls() {
      return clearIntervalCalls;
    },
    get activeCount() {
      return active.size;
    },
    resetCounts() {
      setIntervalCalls = 0;
      clearIntervalCalls = 0;
    },
    tickOnce() {
      for (const entry of Array.from(active.values())) {
        entry.fn();
      }
    },
    restore() {
      globalThis.setInterval = realSetInterval;
      globalThis.clearInterval = realClearInterval;
    },
  };
}

function findBannerNode(node) {
  if (!node) return null;
  if (node.nodeType === 1 && node.getAttribute?.('data-timer-banner') === '1') {
    return node;
  }
  for (const child of node.childNodes ?? []) {
    const found = findBannerNode(child);
    if (found) return found;
  }
  return null;
}

export async function loadMobileTimerModules() {
  ensureDom();
  ensureHooks();
  const React = (await import('react')).default;
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const appStateMod = await import(pathToFileURL(path.join(MOBILE_ROOT, 'src/state/AppStateContext.tsx')).href);
  const cookTabMod = await import(pathToFileURL(path.join(MOBILE_ROOT, 'app/(tabs)/index.tsx')).href);
  return {
    React,
    act,
    createRoot,
    AppStateProvider: appStateMod.AppStateProvider,
    useAppState: appStateMod.useAppState,
    useKitchenTimers: appStateMod.useKitchenTimers,
    CookTabScreen: cookTabMod.default,
    harnessState,
  };
}

export async function runTimerIsolationMeasurement({ ticks = 5 } = {}) {
  const {
    React,
    act,
    createRoot,
    AppStateProvider,
    useAppState,
    CookTabScreen,
  } = await loadMobileTimerModules();

  const intervals = installFakeIntervals();
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  let nonTimerConsumerRenders = 0;
  let controllerRenders = 0;
  let latestAppState = null;

  function NonTimerConsumer() {
    const state = useAppState();
    latestAppState = state;
    nonTimerConsumerRenders += 1;
    return React.createElement('div', { 'data-bag': state.totalBagCount }, state.hub.name);
  }

  function TimerController() {
    const { startTimer, toggleTimer, removeTimer } = useAppState();
    controllerRenders += 1;
    TimerController.api = { startTimer, toggleTimer, removeTimer };
    return null;
  }

  try {
    harnessState.resetCounts();
    await act(async () => {
      root.render(
        React.createElement(
          AppStateProvider,
          null,
          React.createElement(NonTimerConsumer),
          React.createElement(TimerController),
          React.createElement(CookTabScreen)
        )
      );
    });

    const mountMetrics = {
      nonTimerConsumerRenders,
      controllerRenders,
      cookTabRenders: harnessState.cookTabRenders,
      recipeRowRenders: harnessState.recipeRowRenders,
      setIntervalCalls: intervals.setIntervalCalls,
      clearIntervalCalls: intervals.clearIntervalCalls,
    };

    // Start a 1-minute timer
    harnessState.resetCounts();
    nonTimerConsumerRenders = 0;
    controllerRenders = 0;
    intervals.resetCounts();

    await act(async () => {
      TimerController.api.startTimer('Simmer Jollof', 'Party Jollof Rice', 1);
    });

    const startMetrics = {
      setIntervalCallsOnStart: intervals.setIntervalCalls,
      clearIntervalCallsOnStart: intervals.clearIntervalCalls,
      nonTimerConsumerRendersOnStart: nonTimerConsumerRenders,
      controllerRendersOnStart: controllerRenders,
      cookTabRendersOnStart: harnessState.cookTabRenders,
      recipeRowRendersOnStart: harnessState.recipeRowRenders,
      bannerTextAfterStart: findBannerNode(container)?.textContent ?? null,
    };

    // Reset counters before running ticks so we measure mid-session tick churn cleanly
    harnessState.resetCounts();
    nonTimerConsumerRenders = 0;
    controllerRenders = 0;
    const setIntervalBeforeTicks = intervals.setIntervalCalls;
    const clearIntervalBeforeTicks = intervals.clearIntervalCalls;

    for (let i = 0; i < ticks; i += 1) {
      await act(async () => {
        intervals.tickOnce();
      });
    }

    const tickMetrics = {
      ticks,
      totalSetIntervalCallsDuringSession: intervals.setIntervalCalls,
      setIntervalCallsDuringTicks: intervals.setIntervalCalls - setIntervalBeforeTicks,
      clearIntervalCallsDuringTicks: intervals.clearIntervalCalls - clearIntervalBeforeTicks,
      activeIntervalsAfterTicks: intervals.activeCount,
      nonTimerConsumerRendersDuringTicks: nonTimerConsumerRenders,
      controllerRendersDuringTicks: controllerRenders,
      cookTabRendersDuringTicks: harnessState.cookTabRenders,
      recipeRowRendersDuringTicks: harnessState.recipeRowRenders,
      bannerCardRendersDuringTicks: harnessState.bannerCardRenders,
      bannerTextAfterTicks: findBannerNode(container)?.textContent ?? null,
      appStateHasTimersProperty: Object.prototype.hasOwnProperty.call(latestAppState ?? {}, 'timers'),
    };

    return { mountMetrics, startMetrics, tickMetrics };
  } finally {
    await act(async () => {
      root.unmount();
    });
    container.parentNode?.removeChild(container);
    intervals.restore();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const result = await runTimerIsolationMeasurement({ ticks: 5 });
  console.log(JSON.stringify(result, null, 2));
}
