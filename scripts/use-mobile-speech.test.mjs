import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { beforeEach, test } from 'node:test';

const mockState = {
  platformOS: 'ios',
  availableVoices: [],
  availableVoicesError: null,
  availableVoicesDeferred: null,
  getAvailableVoicesCalls: 0,
  speechSpeakCalls: [],
  speechStopCalls: 0,
  speechStopError: null,
  webSpeakPronunciationCalls: [],
  webSpeakRecipeStepCalls: [],
  webStopSpeechCalls: 0,
  pickBestWebVoiceCalls: [],
  pickBestWebVoiceImpl: null,
  normalizeCalls: [],
};

// Minimal deterministic React hook runtime for testing useCallback & useEffect lifecycle.
let activeComponent = null;

function createHookRunner() {
  return {
    hooks: [],
    hookIndex: 0,
    cleanups: [],
  };
}

function depsEqual(prev, next) {
  if (!prev || !next || prev.length !== next.length) return false;
  for (let i = 0; i < prev.length; i += 1) {
    if (!Object.is(prev[i], next[i])) return false;
  }
  return true;
}

function mountHook(hookFn) {
  const runner = createHookRunner();
  let result;

  function render() {
    runner.hookIndex = 0;
    const pendingEffects = [];
    activeComponent = { runner, pendingEffects };
    try {
      result = hookFn();
    } finally {
      activeComponent = null;
    }
    for (const effect of pendingEffects) {
      if (typeof effect.prevCleanup === 'function') {
        effect.prevCleanup();
      }
      const cleanup = effect.setup();
      effect.slot.cleanup = typeof cleanup === 'function' ? cleanup : null;
    }
    return result;
  }

  function unmount() {
    for (const slot of runner.hooks) {
      if (slot && slot.kind === 'effect' && typeof slot.cleanup === 'function') {
        slot.cleanup();
        slot.cleanup = null;
      }
    }
  }

  render();
  return {
    get current() {
      return result;
    },
    rerender: render,
    unmount,
  };
}

globalThis.__vaDunuMobileSpeechTestMocks = {
  react: {
    useCallback(fn, deps) {
      const { runner } = activeComponent;
      const idx = runner.hookIndex++;
      const existing = runner.hooks[idx];
      if (existing && existing.kind === 'callback' && depsEqual(existing.deps, deps)) {
        return existing.value;
      }
      runner.hooks[idx] = { kind: 'callback', deps, value: fn };
      return fn;
    },
    useEffect(setup, deps) {
      const { runner, pendingEffects } = activeComponent;
      const idx = runner.hookIndex++;
      const existing = runner.hooks[idx];
      const shouldRun = !existing || !deps || !depsEqual(existing.deps, deps);
      const slot = existing || { kind: 'effect', deps, cleanup: null };
      slot.deps = deps;
      runner.hooks[idx] = slot;
      if (shouldRun) {
        pendingEffects.push({ setup, slot, prevCleanup: slot.cleanup });
      }
    },
  },
  reactNative: {
    Platform: {
      get OS() {
        return mockState.platformOS;
      },
    },
  },
  expoSpeech: {
    VoiceQuality: {
      Default: 'Default',
      Enhanced: 'Enhanced',
    },
    getAvailableVoicesAsync() {
      mockState.getAvailableVoicesCalls += 1;
      if (mockState.availableVoicesDeferred) {
        return mockState.availableVoicesDeferred.promise;
      }
      if (mockState.availableVoicesError) {
        return Promise.reject(mockState.availableVoicesError);
      }
      return Promise.resolve(mockState.availableVoices);
    },
    speak(text, options) {
      mockState.speechSpeakCalls.push({ text, options });
    },
    stop() {
      mockState.speechStopCalls += 1;
      if (mockState.speechStopError) {
        throw mockState.speechStopError;
      }
      return Promise.resolve();
    },
  },
  core: {
    normalizeForSpeech(text, hint) {
      mockState.normalizeCalls.push({ text, hint });
      return hint ? `${text} [${hint}]` : text;
    },
    pickBestWebVoice(voices) {
      mockState.pickBestWebVoiceCalls.push(voices);
      if (mockState.pickBestWebVoiceImpl) {
        return mockState.pickBestWebVoiceImpl(voices);
      }
      // Prefer Enhanced voices, otherwise first voice
      return voices.find((v) => v.name.includes('Enhanced')) || voices[0] || null;
    },
    speakPronunciation(text, options) {
      mockState.webSpeakPronunciationCalls.push({ text, options });
    },
    speakRecipeStep(recipeId, mode, stepIndex, stepTitle, stepInstruction, options) {
      mockState.webSpeakRecipeStepCalls.push({
        recipeId,
        mode,
        stepIndex,
        stepTitle,
        stepInstruction,
        options,
      });
    },
    stopSpeech() {
      mockState.webStopSpeechCalls += 1;
    },
  },
};

const VIRTUAL_MODULES = {
  react: 'virtual:test-react',
  'react-native': 'virtual:test-react-native',
  'expo-speech': 'virtual:test-expo-speech',
  '@va-dunu/core': 'virtual:test-core',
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
          const m = globalThis.__vaDunuMobileSpeechTestMocks.react;
          export const useCallback = m.useCallback;
          export const useEffect = m.useEffect;
        `,
      };
    }
    if (url === VIRTUAL_MODULES['react-native']) {
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          export const Platform = globalThis.__vaDunuMobileSpeechTestMocks.reactNative.Platform;
        `,
      };
    }
    if (url === VIRTUAL_MODULES['expo-speech']) {
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          const m = globalThis.__vaDunuMobileSpeechTestMocks.expoSpeech;
          export const VoiceQuality = m.VoiceQuality;
          export const getAvailableVoicesAsync = m.getAvailableVoicesAsync;
          export const speak = m.speak;
          export const stop = m.stop;
        `,
      };
    }
    if (url === VIRTUAL_MODULES['@va-dunu/core']) {
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          const m = globalThis.__vaDunuMobileSpeechTestMocks.core;
          export const normalizeForSpeech = m.normalizeForSpeech;
          export const pickBestWebVoice = m.pickBestWebVoice;
          export const speakPronunciation = m.speakPronunciation;
          export const speakRecipeStep = m.speakRecipeStep;
          export const stopSpeech = m.stopSpeech;
        `,
      };
    }
    return nextLoad(url, context);
  },
});

const { useMobileSpeech, resetMobileSpeechVoiceCache } = await import(
  '../apps/mobile/src/hooks/useMobileSpeech.ts'
);

async function flushMicrotasks() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

beforeEach(() => {
  resetMobileSpeechVoiceCache();
  mockState.platformOS = 'ios';
  mockState.availableVoices = [];
  mockState.availableVoicesError = null;
  mockState.availableVoicesDeferred = null;
  mockState.getAvailableVoicesCalls = 0;
  mockState.speechSpeakCalls = [];
  mockState.speechStopCalls = 0;
  mockState.speechStopError = null;
  mockState.webSpeakPronunciationCalls = [];
  mockState.webSpeakRecipeStepCalls = [];
  mockState.webStopSpeechCalls = 0;
  mockState.pickBestWebVoiceCalls = [];
  mockState.pickBestWebVoiceImpl = null;
  mockState.normalizeCalls = [];
});

test('ranks native voices with Enhanced quality, caches result across mounts, and skips lookup on web', async () => {
  mockState.availableVoices = [
    { name: 'Samantha', language: 'en-US', identifier: 'voice-default', quality: 'Default' },
    { name: 'Daniel', language: 'en-GB', identifier: 'voice-enhanced', quality: 'Enhanced' },
    { name: '', language: '', identifier: 'voice-fallback', quality: 'Default' },
  ];

  const first = mountHook(() => useMobileSpeech());
  await flushMicrotasks();

  assert.equal(mockState.getAvailableVoicesCalls, 1);
  assert.equal(mockState.pickBestWebVoiceCalls.length, 1);
  assert.deepEqual(mockState.pickBestWebVoiceCalls[0], [
    { name: 'Samantha', lang: 'en-US', voiceURI: 'voice-default' },
    { name: 'Daniel Enhanced', lang: 'en-GB', voiceURI: 'voice-enhanced' },
    { name: '', lang: 'en-US', voiceURI: 'voice-fallback' },
  ]);

  // Second screen mount reuses cached voice without re-querying expo-speech
  const second = mountHook(() => useMobileSpeech());
  await flushMicrotasks();
  assert.equal(mockState.getAvailableVoicesCalls, 1);

  second.current.speak('Now starting Jollof', { rate: 0.96 });
  assert.equal(mockState.speechSpeakCalls.length, 1);
  assert.equal(mockState.speechSpeakCalls[0].options.voice, 'voice-enhanced');
  assert.equal(mockState.speechSpeakCalls[0].options.rate, 0.96);

  first.unmount();
  second.unmount();

  // On web, native voice discovery is skipped entirely
  resetMobileSpeechVoiceCache();
  mockState.platformOS = 'web';
  const webHook = mountHook(() => useMobileSpeech());
  await flushMicrotasks();
  assert.equal(mockState.getAvailableVoicesCalls, 1);
  webHook.unmount();
});

test('deduplicates concurrent in-flight voice lookups and swallows lookup errors safely', async () => {
  let resolveVoices;
  mockState.availableVoicesDeferred = {
    promise: new Promise((resolve) => {
      resolveVoices = resolve;
    }),
  };

  const first = mountHook(() => useMobileSpeech());
  const second = mountHook(() => useMobileSpeech());
  await flushMicrotasks();
  assert.equal(mockState.getAvailableVoicesCalls, 1);

  resolveVoices([
    { name: 'Abena', language: 'en-GH', identifier: 'voice-gh', quality: 'Enhanced' },
  ]);
  await flushMicrotasks();

  first.current.speak('Serve ready');
  assert.equal(mockState.speechSpeakCalls[0].options.voice, 'voice-gh');
  first.unmount();
  second.unmount();

  // Rejection is swallowed safely without throwing
  resetMobileSpeechVoiceCache();
  mockState.availableVoicesDeferred = null;
  mockState.availableVoicesError = new Error('native speech unavailable');
  const failing = mountHook(() => useMobileSpeech());
  await flushMicrotasks();
  assert.equal(mockState.getAvailableVoicesCalls, 2);

  failing.current.speak('Fallback test');
  assert.equal(mockState.speechSpeakCalls.length, 2);
  assert.equal(mockState.speechSpeakCalls[1].options.voice, undefined);
  failing.unmount();
});

test('forwards native speak options, interrupt flag, and onEnd callbacks accurately', async () => {
  mockState.availableVoices = [
    { name: 'Abena', language: 'en-GH', identifier: 'voice-gh', quality: 'Enhanced' },
  ];
  const hook = mountHook(() => useMobileSpeech());
  await flushMicrotasks();

  // Dish pronunciation: interrupt defaults to true, rate 0.92, pitch 1.0, onEnd wired to all 3 native events
  let endCount = 0;
  const onEnd = () => {
    endCount += 1;
  };
  hook.current.speak('Waakye', {
    clipId: 'dish-waakye',
    pronunciationHint: 'wah-chay',
    isShortPhrase: true,
    rate: 0.92,
    pitch: 1.0,
    onEnd,
  });

  assert.equal(mockState.speechStopCalls, 1);
  assert.equal(mockState.speechSpeakCalls.length, 1);
  assert.equal(mockState.speechSpeakCalls[0].text, 'Waakye [wah-chay]');
  assert.equal(mockState.speechSpeakCalls[0].options.rate, 0.92);
  assert.equal(mockState.speechSpeakCalls[0].options.pitch, 1.0);
  assert.equal(mockState.speechSpeakCalls[0].options.voice, 'voice-gh');
  assert.equal(mockState.speechSpeakCalls[0].options.onDone, onEnd);
  assert.equal(mockState.speechSpeakCalls[0].options.onStopped, onEnd);
  assert.equal(mockState.speechSpeakCalls[0].options.onError, onEnd);
  mockState.speechSpeakCalls[0].options.onDone();
  mockState.speechSpeakCalls[0].options.onStopped();
  mockState.speechSpeakCalls[0].options.onError();
  assert.equal(endCount, 3);

  // Timer completion: interrupt: false skips Speech.stop() and omits rate/pitch
  hook.current.speak('Timer finished for step 2.', { interrupt: false });
  assert.equal(mockState.speechStopCalls, 1);
  assert.equal(mockState.speechSpeakCalls.length, 2);
  assert.equal('rate' in mockState.speechSpeakCalls[1].options, false);
  assert.equal('pitch' in mockState.speechSpeakCalls[1].options, false);
  assert.equal(mockState.speechSpeakCalls[1].options.voice, 'voice-gh');

  hook.unmount();
});

test('branches web vs native for speak and speakStep', async () => {
  // Native speakStep
  mockState.availableVoices = [
    { name: 'Abena', language: 'en-GH', identifier: 'voice-gh', quality: 'Enhanced' },
  ];
  const nativeHook = mountHook(() => useMobileSpeech());
  await flushMicrotasks();

  nativeHook.current.speakStep('jollof', 'scratch', 0, 'Toast aromatics', 'Stir for 3 minutes.', {
    rate: 0.98,
    pitch: 1.0,
  });
  assert.equal(mockState.speechStopCalls, 1);
  assert.equal(mockState.speechSpeakCalls.length, 1);
  assert.equal(mockState.speechSpeakCalls[0].text, 'Step 1. Toast aromatics. Stir for 3 minutes.');
  assert.equal(mockState.speechSpeakCalls[0].options.rate, 0.98);
  assert.equal(mockState.speechSpeakCalls[0].options.pitch, 1.0);
  assert.equal(mockState.speechSpeakCalls[0].options.voice, 'voice-gh');
  assert.equal(mockState.webSpeakRecipeStepCalls.length, 0);
  nativeHook.unmount();

  // Web speak & speakStep
  mockState.platformOS = 'web';
  const webHook = mountHook(() => useMobileSpeech());
  const onEnd = () => {};

  webHook.current.speak('Waakye', {
    clipId: 'dish-waakye',
    pronunciationHint: 'wah-chay',
    isShortPhrase: true,
    rate: 0.92,
    pitch: 1.0,
    onEnd,
  });
  webHook.current.speak('Plain cue', { rate: 0.96 });
  webHook.current.speakStep('jollof', 'kit', 2, 'Simmer', 'Cover the pot.', { rate: 0.98, pitch: 1.0 });

  assert.equal(mockState.speechSpeakCalls.length, 1);
  assert.equal(mockState.webSpeakPronunciationCalls.length, 2);
  assert.deepEqual(mockState.webSpeakPronunciationCalls[0], {
    text: 'Waakye',
    options: {
      clipId: 'dish-waakye',
      pronunciationHint: 'wah-chay',
      isShortPhrase: true,
      onEnd,
    },
  });
  assert.deepEqual(mockState.webSpeakPronunciationCalls[1], {
    text: 'Plain cue',
    options: undefined,
  });
  assert.equal(mockState.webSpeakRecipeStepCalls.length, 1);
  assert.deepEqual(mockState.webSpeakRecipeStepCalls[0], {
    recipeId: 'jollof',
    mode: 'kit',
    stepIndex: 2,
    stepTitle: 'Simmer',
    stepInstruction: 'Cover the pot.',
    options: undefined,
  });

  webHook.unmount();
});

test('stops both web and native speech on stop(), on unmount, and maintains stable callback references', () => {
  const hook = mountHook(() => useMobileSpeech());
  const initial = hook.current;

  hook.rerender();
  assert.equal(hook.current.speak, initial.speak);
  assert.equal(hook.current.speakStep, initial.speakStep);
  assert.equal(hook.current.stop, initial.stop);

  hook.current.stop();
  assert.equal(mockState.webStopSpeechCalls, 1);
  assert.equal(mockState.speechStopCalls, 1);

  // Errors from Speech.stop() are swallowed safely
  mockState.speechStopError = new Error('stop failed');
  assert.doesNotThrow(() => hook.current.stop());
  assert.equal(mockState.webStopSpeechCalls, 2);
  assert.equal(mockState.speechStopCalls, 2);

  mockState.speechStopError = null;
  hook.unmount();
  assert.equal(mockState.webStopSpeechCalls, 3);
  assert.equal(mockState.speechStopCalls, 3);
});
