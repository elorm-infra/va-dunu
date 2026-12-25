import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import {
  buildBatchStylePrompt,
  buildVoiceCatalog,
  cleanStepTextForGemini,
  clipNeedsGeneration,
  evaluateVoiceCoverage,
  extractPhoneticHintsFromMap,
  formatPronunciationForBatch,
  hashVoiceText,
  pruneStaleClips,
  stripLanguageParentheticals,
  validateBatchSegments,
} from './voice-catalog.mjs';
import { parseArgs } from './generate-gemini-batch-pack.mjs';

const vite = await createServer({
  configFile: false,
  resolve: {
    alias: {
      '@va-dunu/core': fileURLToPath(new URL('../packages/core/src/index.ts', import.meta.url)),
    },
  },
  server: { middlewareMode: true, hmr: false },
  logLevel: 'error',
});
const core = await vite.ssrLoadModule('/packages/core/src/index.ts');
const { GHANA_TABLE_ISSUES } = await vite.ssrLoadModule('/src/data/ghanaTableIssues.ts');
await vite.close();

const {
  DINNER_SERVE_READY_CUE,
  GHANAIAN_PHONETIC_MAP,
  GHANA_REGIONS,
  NO_PRESET_TIMER_CUE,
  PANTRY_INGREDIENTS,
  clearLiveBlobCache,
  configureVoiceEngine,
  getPantryPhraseFallbackIds,
  getVoiceEngineStatus,
  hasStudioClip,
  loadVoiceManifest,
  makePantryClipId,
  makePhraseClipId,
  makeStepClipId,
  normalizeForSpeech,
  slugifyClipKey,
  speakPronunciation,
} = core;

const manifest = JSON.parse(readFileSync('public/audio/manifest.json', 'utf8'));

test('every entry in public/audio/manifest.json exists on disk as a non-empty MP3', () => {
  const entries = Object.entries(manifest.clips);
  assert.ok(entries.length >= 200, `Expected packaged studio clips, found ${entries.length}`);
  for (const [clipId, relPath] of entries) {
    const filePath = join('public/audio', relPath);
    assert.equal(existsSync(filePath), true, `Missing audio file for ${clipId}: ${relPath}`);
    assert.ok(statSync(filePath).size >= 1000, `Audio file for ${clipId} is unexpectedly small: ${relPath}`);
  }
});

test('all five Ghana Table issues and static UI cues resolve to packaged studio clips', () => {
  assert.equal(GHANA_TABLE_ISSUES.length, 5);
  for (const issue of GHANA_TABLE_ISSUES) {
    const region = GHANA_REGIONS.find((r) => r.id === issue.region);
    assert.ok(region?.greeting, `Missing regional greeting for issue ${issue.number}`);
    const clipId = makePhraseClipId(region.greeting.phrase);
    assert.match(clipId, /^phrase-[a-z0-9-]+$/, `Invalid clip ID for issue ${issue.number}`);
    assert.ok(manifest.clips[clipId], `Missing manifest entry ${clipId} for issue ${issue.number}`);
  }

  for (const cue of [DINNER_SERVE_READY_CUE, NO_PRESET_TIMER_CUE]) {
    const clipId = makePhraseClipId(cue);
    assert.ok(manifest.clips[clipId], `Missing packaged UI cue clip ${clipId}`);
  }

  for (const componentPath of ['src/components/VoltaMagazine.tsx', 'src/components/AtlasVoltaLead.tsx']) {
    const src = readFileSync(componentPath, 'utf8');
    const referenced = [...src.matchAll(/audio\/(pronunciations\/[a-z0-9-]+\.mp3)/gi)];
    assert.ok(referenced.length > 0, `Expected packaged audio references in ${componentPath}`);
    for (const match of referenced) {
      const relPath = match[1];
      assert.equal(
        existsSync(join('public/audio', relPath)),
        true,
        `Stale audio path in ${componentPath}: ${relPath}`
      );
      assert.ok(
        Object.values(manifest.clips).includes(relPath),
        `Unregistered audio path in ${componentPath}: ${relPath}`
      );
    }
  }
});

test('voice catalog drift detection flags new, edited text, and edited pronunciation hints without blocking content PRs', () => {
  const unchangedText = 'Step 1: Brown the onions. Cook gently until sweet.';
  const editedText = 'Step 1: Brown the onions. Cook gently until deep golden and fragrant.';
  const fakeManifest = {
    clips: {
      'step-VD-009-scratch-0': manifest.clips['step-VD-009-scratch-0'],
      'step-VD-009-scratch-1': manifest.clips['step-VD-009-scratch-1'],
    },
    hashes: {
      'step-VD-009-scratch-0': hashVoiceText(unchangedText),
      'step-VD-009-scratch-1': hashVoiceText(unchangedText),
    },
  };

  const catalog = [
    { clipId: 'step-VD-009-scratch-0', category: 'step', textHash: hashVoiceText(unchangedText) },
    { clipId: 'step-VD-009-scratch-1', category: 'step', textHash: hashVoiceText(editedText) },
    { clipId: 'step-VD-999-scratch-0', category: 'step', textHash: hashVoiceText('Brand new dish step.') },
  ];

  assert.equal(clipNeedsGeneration(catalog[0], fakeManifest, 'public/audio', true), false);
  assert.equal(clipNeedsGeneration(catalog[1], fakeManifest, 'public/audio', true), true);
  assert.equal(clipNeedsGeneration(catalog[2], fakeManifest, 'public/audio', true), true);

  // Pronunciation hint changes must invalidate hashes while 1-arg calls stay backward-compatible
  assert.equal(hashVoiceText('Atadwe.', ''), hashVoiceText('Atadwe.'));
  assert.notEqual(
    hashVoiceText('Atadwe.', 'ah-TAH-dweh'),
    hashVoiceText('Atadwe.', 'ah-TAH-jweh'),
    'Editing a pronunciation hint must invalidate textHash'
  );

  const report = evaluateVoiceCoverage(catalog, fakeManifest, 'public/audio');
  const scoped = evaluateVoiceCoverage(catalog.slice(0, 1), fakeManifest, 'public/audio', catalog);
  assert.equal(scoped.total, 1);
  assert.deepEqual(scoped.staleKeys, []);
  assert.equal(report.present.length, 1);
  assert.equal(report.outdated.length, 1);
  assert.equal(report.outdated[0].clipId, 'step-VD-009-scratch-1');
  assert.equal(report.missing.length, 1);
  assert.equal(report.missing[0].clipId, 'step-VD-999-scratch-0');
});

test('Pantry helpers avoid Scotch bonnet/Shito collision and apply authentic Ghanaian phonetics', () => {
  const zomi = PANTRY_INGREDIENTS.find((item) => item.id === 'VD-I001');
  const prekese = PANTRY_INGREDIENTS.find((item) => item.id === 'VD-I005');
  const scotchBonnet = PANTRY_INGREDIENTS.find((item) => item.id === 'VD-I007');
  const kpakpo = PANTRY_INGREDIENTS.find((item) => item.id === 'VD-I008');
  assert.ok(zomi && prekese && scotchBonnet && kpakpo);
  assert.equal(makePantryClipId(zomi.id), 'pantry-VD-I001');

  const zomiFallbacks = getPantryPhraseFallbackIds(zomi.name, zomi.localNames);
  assert.ok(zomiFallbacks.includes('phrase-zomi'), 'Zomi should match existing studio clip phrase-zomi');
  assert.ok(manifest.clips['phrase-zomi']);

  const prekeseFallbacks = getPantryPhraseFallbackIds(prekese.name, prekese.localNames);
  assert.ok(prekeseFallbacks.includes('phrase-prekese'));
  assert.ok(manifest.clips['phrase-prekese']);

  const kpakpoFallbacks = getPantryPhraseFallbackIds(kpakpo.name, kpakpo.localNames);
  assert.ok(kpakpoFallbacks.includes('phrase-kpakpo-shito'));

  const scotchBonnetFallbacks = getPantryPhraseFallbackIds(scotchBonnet.name, scotchBonnet.localNames);
  assert.equal(
    scotchBonnetFallbacks.includes('phrase-shito'),
    false,
    'VD-I007 Scotch bonnet pepper must not hijack phrase-shito via secondary Ga synonym'
  );

  // Verified Ghanaian phonology: Ga ts=/tʃ/, Akan dw=/dʑʷ/ & hw=/ɕʷ/ & gy=/dʑ/, open-o ɔ=aw, unbroken kp/gb
  assert.match(normalizeForSpeech('Agushie and Koobi with Dawadawa'), /ah-goo-shee.*koh-bee.*dah-wah-dah-wah/i);
  assert.match(normalizeForSpeech('Kanwe and Kwahu Nsusuaa'), /kahn-weh.*kwah-hoo un-soo-soo-ah/i);
  assert.match(normalizeForSpeech('Komi and Dokono'), /kaw-mee.*daw-koh-noh/i);
  assert.match(normalizeForSpeech('Dasuba, Fante Fante, Aprapransa, and Akyɛkɛ'), /dah-soo-bah.*fahn-teh fahn-teh.*ah-prah-prahn-sah.*ah-cheh-keh/i);
  assert.match(normalizeForSpeech('Tubaani, Kpokpoi, Atadwe, and Kolizɔkpui'), /too-bah-nee.*kpoh-kpoy.*ah-tah-jweh.*koh-lee-zaw-kpwee/i);
  assert.match(normalizeForSpeech('Waakye with Shito and Gari Foto'), /wah-cheh.*shee-taw.*gah-ree faw-taw/i);
  assert.match(normalizeForSpeech('Tsile, Hwentia, Gyeene, and Gero'), /chee-leh.*shwen-tee-ah.*jee-neh.*geh-roh/i);
  assert.match(normalizeForSpeech('Ojekoo, Agoo, and Homowo'), /oh-jeh-koh.*ah-goh.*haw-maw-waw/i);

  // Unicode-aware boundaries, question-mark preservation, and syllabic nasal cleanup
  assert.equal(normalizeForSpeech('Eɖunu a?'), 'Eh-doo-noo ah?');
  assert.equal(normalizeForSpeech('Nuɖuɖu bi!'), 'Noo-doo-doo bee!');
  assert.equal(normalizeForSpeech('Woezɔ · Va ɖu nu!'), 'Way-zaw, Vah doo noo!');
  assert.equal(normalizeForSpeech('Woezor · Va ɖu nu!'), 'Way-zaw, Vah doo noo!');
  assert.equal(normalizeForSpeech('eɖunu always'), 'eɖunu always');
  assert.equal(normalizeForSpeech('Mpotompoto', 'mm-paw-tawm-PAW-taw'), 'um-paw-tawm-paw-taw');
  assert.equal(normalizeForSpeech('Nkatenkwan', 'n-KAH-tehn-kwahn'), 'un-kah-tehn-kwahn');
  assert.equal(normalizeForSpeech('Come & Eat, Anywhere', 'Va ɖu nu · Akwaaba'), 'vah doo noo, ah-kwah-bah');

  // slugifyClipKey handles Ghanaian extended-Latin ɔ, ŋ, and ƒ cleanly
  assert.equal(slugifyClipKey('Woezɔ'), 'woezo');
  assert.equal(slugifyClipKey('Mankani Aŋgba'), 'mankani-anggba');
  assert.equal(slugifyClipKey('Ŋmɛ'), 'ngme');
  assert.equal(slugifyClipKey('Ƒome'), 'fome');
});

test('GHANAIAN_PHONETIC_MAP has zero inter-rule replacement cascades', () => {
  for (let i = 0; i < GHANAIAN_PHONETIC_MAP.length; i += 1) {
    const [, replacement] = GHANAIAN_PHONETIC_MAP[i];
    for (let j = i + 1; j < GHANAIAN_PHONETIC_MAP.length; j += 1) {
      const [laterPattern] = GHANAIAN_PHONETIC_MAP[j];
      laterPattern.lastIndex = 0;
      assert.equal(
        laterPattern.test(replacement),
        false,
        `Rule #${j} (${laterPattern}) unexpectedly cascaded on rule #${i} output "${replacement}"`
      );
    }
  }
});

test('TTS catalog strips language parentheticals and preserves phonetic guides in batch style prompts', () => {
  assert.equal(stripLanguageParentheticals('Komi (Ga) / Dokono (Fante)'), 'Komi / Dokono');
  assert.equal(stripLanguageParentheticals('Apatram (Twi) / Akpa (Ga & Ewe)'), 'Apatram / Akpa');
  assert.equal(stripLanguageParentheticals('Atadwe Milk / Fio (Ewe)'), 'Atadwe Milk / Fio');
  assert.equal(formatPronunciationForBatch('Komi (Ga) / Dokono (Fante)'), 'Komi, Dokono.');
  assert.equal(formatPronunciationForBatch('Atadwe Milk / Fio (Ewe)'), 'Ah-tah-jweh Milk, Fee-yoh.');
  assert.equal(formatPronunciationForBatch('Gob3 (Yoo ke Gari)'), 'Gobɛ, Yoo ke Gari.');
  assert.equal(formatPronunciationForBatch('Waakye'), 'Wah-cheh.');
  assert.equal(formatPronunciationForBatch('Woezɔ · Va ɖu nu!'), 'Wezɔ, Va du nu!');
  assert.equal(formatPronunciationForBatch('Woezor · Va ɖu nu!'), 'Wezɔ, Va du nu!');
  assert.equal(formatPronunciationForBatch('Tsile / Whole Red Fish'), 'Chee-leh, Whole Red Fish.');
  assert.equal(formatPronunciationForBatch('Hwentia'), 'Shwen-tee-ah.');
  assert.equal(formatPronunciationForBatch('Ɛta / Banku ta'), 'Eh-tah, Banku ta.');
  assert.equal(formatPronunciationForBatch('Kpokpoi / Kpekple'), 'Kpoh-kpoy, Kpeh-kpleh.');

  const stepHint = extractPhoneticHintsFromMap(
    'Simmer Fetri Detsi alongside Tsile and bruised Hwentia pods.',
    GHANAIAN_PHONETIC_MAP
  );
  assert.match(stepHint, /Fetri Detsi = feh-tree deh-tsee/i);
  assert.match(stepHint, /Tsile = chee-leh/i);
  assert.match(stepHint, /Hwentia = shwen-tee-ah/i);
  assert.doesNotMatch(stepHint, /(?:^|;\s*)Fetri = /i, 'Compound Fetri Detsi should not emit duplicate Fetri hint');

  const pronStyle = buildBatchStylePrompt('pronunciation', [
    { text: 'Tsile, Whole Red Fish.', language: 'Ga', pronunciationHint: 'CHEE-leh' },
    { text: 'Atadwe.', language: 'Twi (Akan)', pronunciationHint: 'ah-TAH-jweh' },
  ]);
  assert.match(pronStyle, /CHEE-leh/);
  assert.match(pronStyle, /ah-TAH-jweh/);
  assert.match(pronStyle, /silent/i);

  const stepStyle = buildBatchStylePrompt('step', [
    { text: 'Step 1: Blend.', pronunciationHint: stepHint },
  ]);
  assert.match(stepStyle, /Tsile = chee-leh/i);
  assert.match(stepStyle, /Hwentia = shwen-tee-ah/i);

  // Batch segment sanity guardrail blocks truncated (<3.2s) or merged (>48s) step slices
  assert.doesNotThrow(() =>
    validateBatchSegments(
      'step',
      [
        { clipId: 'step-a', text: 'Step 1: Toast the aromatics gently in palm oil until deeply fragrant.' },
        { clipId: 'step-b', text: 'Step 2: Fold in the cooked rice and steam covered for twenty minutes.' },
      ],
      [
        { start: 0, end: 14.5, dur: 14.5 },
        { start: 16.0, end: 31.0, dur: 15.0 },
      ]
    )
  );
  assert.throws(
    () =>
      validateBatchSegments(
        'step',
        [
          { clipId: 'step-bad-short', text: 'Step 1: Simmer the soup until the palm oil rises cleanly.' },
          { clipId: 'step-bad-merged', text: 'Step 2: Season to taste and serve hot beside akple.' },
        ],
        [
          { start: 0, end: 1.1, dur: 1.1 },
          { start: 2.0, end: 64.0, dur: 62.0 },
        ]
      ),
    /Refusing to write mis-aligned step batch/
  );
});

test('voiceEngine reports per-clip studio status honestly and plays fallbackClipIds when primary is absent', async (t) => {
  const playedUrls = [];
  const uttered = [];

  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => ({
      version: 1,
      provider: 'gemini-3.8-flash-tts',
      voiceLabel: 'Va Dunu Accra Studio Voice',
      clips: {
        'step-VD-009-scratch-0': 'steps/step-VD-009-scratch-0.mp3',
        'phrase-zomi': 'pronunciations/phrase-zomi.mp3',
      },
    }),
  }));

  const prevWindow = globalThis.window;
  const prevAudio = globalThis.Audio;
  const prevUtterance = globalThis.SpeechSynthesisUtterance;

  globalThis.window = {
    setTimeout: (fn) => queueMicrotask(fn),
    speechSynthesis: {
      cancel() {},
      getVoices() {
        return [{ name: 'Google UK English Female', lang: 'en-GB', voiceURI: 'google-uk' }];
      },
      speak(u) {
        uttered.push(u.text);
        queueMicrotask(() => u.onend?.());
      },
    },
  };
  globalThis.Audio = class {
    constructor(url) {
      playedUrls.push(url);
    }
    play() {
      queueMicrotask(() => this.onended?.());
      return Promise.resolve();
    }
    pause() {}
  };
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text;
    }
  };

  try {
    await loadVoiceManifest();
    assert.equal(hasStudioClip('step-VD-009-scratch-0'), true);
    assert.equal(hasStudioClip(makeStepClipId('VD-023', 'scratch', 0)), false);

    assert.equal(getVoiceEngineStatus('step-VD-009-scratch-0').mode, 'gemini-pack');
    assert.equal(getVoiceEngineStatus(makeStepClipId('VD-023', 'scratch', 0)).mode, 'neural-device');

    await new Promise((resolve) => {
      speakPronunciation('Red palm oil (Zomi)', {
        clipId: 'pantry-VD-I001',
        fallbackClipIds: ['phrase-zomi'],
        isShortPhrase: true,
        onEnd: resolve,
      });
    });

    assert.equal(playedUrls.length, 1);
    assert.match(playedUrls[0], /pronunciations\/phrase-zomi\.mp3$/);
    assert.equal(uttered.length, 0);
  } finally {
    globalThis.window = prevWindow;
    globalThis.Audio = prevAudio;
    globalThis.SpeechSynthesisUtterance = prevUtterance;
  }
});

test('voiceEngine delays onStart until audio.play() resolves and calls onEnd when all tiers fail with no speechSynthesis', async (t) => {
  const events = [];
  let rejectPlay = true;

  t.mock.method(globalThis, 'fetch', async () => ({
    ok: false,
    status: 503,
    headers: new Headers(),
  }));

  const prevWindow = globalThis.window;
  const prevAudio = globalThis.Audio;

  // Window intentionally lacks speechSynthesis to exercise Tier 3 early return
  globalThis.window = {
    setTimeout: (fn, ms) => setTimeout(fn, ms),
  };
  globalThis.Audio = class {
    play() {
      if (rejectPlay) {
        return Promise.reject(new Error('Autoplay blocked'));
      }
      return new Promise((resolve) => {
        setTimeout(() => {
          events.push('play-resolved');
          resolve();
          setTimeout(() => this.onended?.(), 5);
        }, 10);
      });
    }
    pause() {}
  };

  try {
    configureVoiceEngine({ liveTtsEnabled: false });

    // Case 1: Tier 1 play() rejects, Tier 2 disabled, Tier 3 has no speechSynthesis -> onStart never fires, onEnd fires
    await new Promise((resolve) => {
      speakPronunciation('Zomi', {
        clipId: 'phrase-zomi',
        onStart: (mode) => events.push(`start:${mode}`),
        onEnd: () => {
          events.push('end');
          resolve();
        },
      });
    });
    assert.deepEqual(events, ['end']);

    // Case 2: Tier 1 play() resolves asynchronously -> onStart fires only after play() resolves
    events.length = 0;
    rejectPlay = false;
    await new Promise((resolve) => {
      speakPronunciation('Zomi', {
        clipId: 'phrase-zomi',
        onStart: (mode) => events.push(`start:${mode}`),
        onEnd: () => {
          events.push('end');
          resolve();
        },
      });
    });
    assert.deepEqual(events, ['play-resolved', 'start:gemini-pack', 'end']);
  } finally {
    globalThis.window = prevWindow;
    globalThis.Audio = prevAudio;
  }
});

test('voiceEngine aborts stalled Tier 2 /api/tts requests and falls back to Tier 3 web speech', async (t) => {
  const uttered = [];
  let aborted = false;

  t.mock.method(globalThis, 'fetch', (_url, init) => {
    return new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        aborted = true;
        reject(new DOMException('Aborted', 'AbortError'));
      });
    });
  });

  const prevWindow = globalThis.window;
  const prevAudio = globalThis.Audio;
  const prevUtterance = globalThis.SpeechSynthesisUtterance;

  globalThis.window = {
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    speechSynthesis: {
      cancel() {},
      getVoices() {
        return [{ name: 'Google UK English Female', lang: 'en-GB', voiceURI: 'google-uk' }];
      },
      speak(u) {
        uttered.push(u.text);
        queueMicrotask(() => u.onend?.());
      },
    },
  };
  globalThis.Audio = class {
    play() {
      return Promise.reject(new Error('Not used'));
    }
    pause() {}
  };
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text;
    }
  };

  try {
    clearLiveBlobCache();
    configureVoiceEngine({ liveTtsEnabled: true, authToken: 'test-token', liveTtsTimeoutMs: 40 });

    const startedModes = [];
    await new Promise((resolve) => {
      speakPronunciation('Simmer gently until sweet.', {
        onStart: (mode) => startedModes.push(mode),
        onEnd: resolve,
      });
    });

    assert.equal(aborted, true, 'stalled /api/tts fetch must be aborted after timeout');
    assert.deepEqual(startedModes, ['neural-device']);
    assert.equal(uttered.length, 1);
    assert.match(uttered[0], /Simmer gently until sweet/);
  } finally {
    configureVoiceEngine({ liveTtsEnabled: false, authToken: null, liveTtsTimeoutMs: 8000 });
    clearLiveBlobCache();
    globalThis.window = prevWindow;
    globalThis.Audio = prevAudio;
    globalThis.SpeechSynthesisUtterance = prevUtterance;
  }
});

test('voiceEngine bounds liveBlobCache as LRU and revokes evicted and cleared object URLs', async (t) => {
  let blobSeq = 0;
  const revokedUrls = [];

  t.mock.method(URL, 'createObjectURL', () => `blob:test-${++blobSeq}`);
  t.mock.method(URL, 'revokeObjectURL', (url) => {
    revokedUrls.push(url);
  });
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    headers: new Headers({ 'content-type': 'audio/mpeg' }),
    blob: async () => new Blob(['fake-audio'], { type: 'audio/mpeg' }),
  }));

  const prevWindow = globalThis.window;
  const prevAudio = globalThis.Audio;

  globalThis.window = {
    setTimeout: (fn, ms) => setTimeout(fn, ms),
  };
  globalThis.Audio = class {
    play() {
      queueMicrotask(() => this.onended?.());
      return Promise.resolve();
    }
    pause() {}
  };

  try {
    clearLiveBlobCache();
    configureVoiceEngine({ liveTtsEnabled: true, authToken: 'test-token', maxLiveBlobCacheSize: 2, liveTtsTimeoutMs: 500 });

    const speakOnce = (phrase) =>
      new Promise((resolve) => {
        speakPronunciation(phrase, { onEnd: resolve });
      });

    await speakOnce('First unique phrase');
    await speakOnce('Second unique phrase');
    // Touch first phrase so second becomes least-recently-used
    await speakOnce('First unique phrase');
    assert.equal(blobSeq, 2, 'cached phrase reuses existing blob URL');
    assert.deepEqual(revokedUrls, []);

    await speakOnce('Third unique phrase');
    assert.deepEqual(revokedUrls, ['blob:test-2'], 'evicting LRU entry revokes its object URL');

    clearLiveBlobCache();
    assert.deepEqual(revokedUrls, ['blob:test-2', 'blob:test-1', 'blob:test-3'], 'clearing cache revokes remaining URLs');
  } finally {
    configureVoiceEngine({ liveTtsEnabled: false, authToken: null, maxLiveBlobCacheSize: 24, liveTtsTimeoutMs: 8000 });
    clearLiveBlobCache();
    globalThis.window = prevWindow;
    globalThis.Audio = prevAudio;
  }
});

test('pruneStaleClips removes stale manifest keys and orphaned MP3s without touching active clips', () => {
  const tempRoot = mkdtempSync(join(tmpdir(), 'va-dunu-voice-prune-'));
  try {
    mkdirSync(join(tempRoot, 'pronunciations'), { recursive: true });
    mkdirSync(join(tempRoot, 'steps'), { recursive: true });

    writeFileSync(join(tempRoot, 'pronunciations', 'phrase-active.mp3'), 'active-audio');
    writeFileSync(join(tempRoot, 'pronunciations', 'phrase-stale.mp3'), 'stale-audio');
    writeFileSync(join(tempRoot, 'steps', 'step-orphan.mp3'), 'orphan-audio');
    writeFileSync(join(tempRoot, 'manifest.json'), '{}');

    const testManifest = {
      clips: {
        'phrase-active': 'pronunciations/phrase-active.mp3',
        'phrase-stale': 'pronunciations/phrase-stale.mp3',
      },
      hashes: {
        'phrase-active': 'aaa111',
        'phrase-stale': 'bbb222',
        'dangling-hash-only': 'ccc333',
      },
    };
    const fullCatalog = [{ clipId: 'phrase-active' }];

    const dry = pruneStaleClips(fullCatalog, testManifest, tempRoot, { dryRun: true });
    assert.deepEqual(dry.prunedKeys, ['dangling-hash-only', 'phrase-stale']);
    assert.deepEqual(dry.prunedFiles, ['pronunciations/phrase-stale.mp3', 'steps/step-orphan.mp3']);
    assert.equal(existsSync(join(tempRoot, 'pronunciations', 'phrase-stale.mp3')), true);
    assert.equal(Boolean(testManifest.clips['phrase-stale']), true);

    const applied = pruneStaleClips(fullCatalog, testManifest, tempRoot);
    assert.deepEqual(applied.prunedKeys, ['dangling-hash-only', 'phrase-stale']);
    assert.deepEqual(applied.prunedFiles, ['pronunciations/phrase-stale.mp3', 'steps/step-orphan.mp3']);
    assert.equal(existsSync(join(tempRoot, 'pronunciations', 'phrase-active.mp3')), true);
    assert.equal(existsSync(join(tempRoot, 'pronunciations', 'phrase-stale.mp3')), false);
    assert.equal(existsSync(join(tempRoot, 'steps', 'step-orphan.mp3')), false);
    assert.equal(existsSync(join(tempRoot, 'manifest.json')), true);
    assert.deepEqual(Object.keys(testManifest.clips), ['phrase-active']);
    assert.deepEqual(Object.keys(testManifest.hashes), ['phrase-active']);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('generate-gemini-batch-pack parseArgs validates --scope and --step-batch-size strictly', () => {
  const defaults = parseArgs([]);
  assert.equal(defaults.scope, 'all');
  assert.equal(defaults.stepBatchSize, 10);
  assert.equal(defaults.prune, null);

  assert.equal(parseArgs(['--scope', 'all', '--step-batch-size', '1', '--prune']).stepBatchSize, 1);
  assert.equal(parseArgs(['--scope', 'pronunciations', '--step-batch-size', '10']).scope, 'pronunciations');
  assert.equal(parseArgs(['--scope', 'steps', '--step-batch-size', '100']).stepBatchSize, 100);

  for (const badScopeArgs of [
    ['--scope'],
    ['--scope', ''],
    ['--scope', 'unknown'],
    ['--scope', 'all; id'],
    ['--scope', '$(whoami)'],
  ]) {
    assert.throws(
      () => parseArgs(badScopeArgs),
      /Invalid --scope value/,
      `Expected parseArgs(${JSON.stringify(badScopeArgs)}) to reject invalid scope`
    );
  }

  for (const badBatchArgs of [
    ['--step-batch-size'],
    ['--step-batch-size', ''],
    ['--step-batch-size', '0'],
    ['--step-batch-size', '-1'],
    ['--step-batch-size', '101'],
    ['--step-batch-size', '999999999999999999999'],
    ['--step-batch-size', '1.5'],
    ['--step-batch-size', '01'],
    ['--step-batch-size', '10abc'],
    ['--step-batch-size', 'abc'],
    ['--step-batch-size', '10 $(id)'],
  ]) {
    assert.throws(
      () => parseArgs(badBatchArgs),
      /Invalid --step-batch-size value/,
      `Expected parseArgs(${JSON.stringify(badBatchArgs)}) to reject invalid step batch size`
    );
  }
});

test('voices-sync.yml never interpolates workflow inputs directly inside run blocks', () => {
  const workflow = readFileSync('.github/workflows/voices-sync.yml', 'utf8');
  const lines = workflow.split('\n');
  let inRunBlock = false;
  let runIndent = 0;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const runMatch = line.match(/^(\s*)run:\s*(.*)$/);
    if (runMatch) {
      const rest = runMatch[2].trim();
      assert.doesNotMatch(
        rest,
        /\$\{\{\s*inputs\./,
        `voices-sync.yml:${i + 1} must not interpolate inputs.* directly in run:`
      );
      inRunBlock = rest === '|' || rest === '>' || rest === '|-' || rest === '>-';
      runIndent = runMatch[1].length;
      continue;
    }

    if (inRunBlock) {
      if (line.trim() === '') continue;
      const indent = line.match(/^(\s*)/)[1].length;
      if (indent <= runIndent) {
        inRunBlock = false;
      } else {
        assert.doesNotMatch(
          line,
          /\$\{\{\s*inputs\./,
          `voices-sync.yml:${i + 1} must not interpolate inputs.* inside a run: block`
        );
      }
    }
  }

  assert.match(workflow, /VOICE_SCOPE:\s*\$\{\{\s*inputs\.scope\s*\}\}/);
  assert.match(workflow, /STEP_BATCH_SIZE:\s*\$\{\{\s*inputs\.step_batch_size\s*\}\}/);
});

test('voiceEngine compiles one combined phonetic RegExp lazily on first normalizeForSpeech call', async () => {
  const freshVite = await createServer({
    configFile: false,
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false },
    logLevel: 'error',
  });
  const OriginalRegExp = globalThis.RegExp;
  let lookbehindCompiled = 0;
  function SpyRegExp(pattern, flags) {
    if (typeof pattern === 'string' && pattern.includes('(?<![\\p{L}\\p{N}_])')) {
      lookbehindCompiled += 1;
    }
    return new OriginalRegExp(pattern, flags);
  }
  SpyRegExp.prototype = OriginalRegExp.prototype;
  Object.setPrototypeOf(SpyRegExp, OriginalRegExp);

  try {
    globalThis.RegExp = SpyRegExp;
    const mod = await freshVite.ssrLoadModule('/packages/core/src/utils/voiceEngine.ts');
    assert.equal(lookbehindCompiled, 0, 'Importing voiceEngine must not compile phonetic RegExp rules');

    const spoken = mod.normalizeForSpeech('Serve Waakye with Shito');
    assert.match(spoken, /wah-cheh/i);
    assert.equal(
      lookbehindCompiled,
      1,
      `Expected exactly 1 combined lookaround RegExp on first speech call, saw ${lookbehindCompiled}`
    );

    mod.normalizeForSpeech('Serve Kelewele and Banku');
    assert.equal(lookbehindCompiled, 1, 'Subsequent speech calls should reuse the cached combined RegExp');
  } finally {
    globalThis.RegExp = OriginalRegExp;
    await freshVite.close();
  }
});

test('speakPronunciation compiles zero lookaround RegExps when a Tier 1 studio clip plays or playback is cancelled', async (t) => {
  const freshVite = await createServer({
    configFile: false,
    optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false },
    logLevel: 'error',
  });
  const OriginalRegExp = globalThis.RegExp;
  let lookbehindCompiled = 0;
  function SpyRegExp(pattern, flags) {
    if (typeof pattern === 'string' && pattern.includes('(?<![\\p{L}\\p{N}_])')) {
      lookbehindCompiled += 1;
    }
    return new OriginalRegExp(pattern, flags);
  }
  SpyRegExp.prototype = OriginalRegExp.prototype;
  Object.setPrototypeOf(SpyRegExp, OriginalRegExp);

  const prevWindow = globalThis.window;
  const prevAudio = globalThis.Audio;
  const prevUtterance = globalThis.SpeechSynthesisUtterance;
  const playedUrls = [];
  const uttered = [];
  let pendingPlayResolve = null;

  t.mock.method(globalThis, 'fetch', async () => ({
    ok: true,
    json: async () => ({
      version: 1,
      provider: 'gemini-3.8-flash-tts',
      voiceLabel: 'Va Dunu Accra Studio Voice',
      clips: {
        'phrase-waakye': 'pronunciations/phrase-waakye.mp3',
      },
    }),
  }));

  globalThis.window = {
    setTimeout: (fn) => queueMicrotask(fn),
    speechSynthesis: {
      cancel() {},
      getVoices() {
        return [{ name: 'Google UK English Female', lang: 'en-GB', voiceURI: 'google-uk' }];
      },
      speak(u) {
        uttered.push(u.text);
        queueMicrotask(() => u.onend?.());
      },
    },
  };
  globalThis.Audio = class {
    constructor(url) {
      playedUrls.push(url);
    }
    play() {
      if (pendingPlayResolve) {
        const resolver = pendingPlayResolve;
        pendingPlayResolve = null;
        return new Promise((resolve) => {
          resolver.resolve = () => {
            resolve();
            queueMicrotask(() => this.onended?.());
          };
        });
      }
      queueMicrotask(() => this.onended?.());
      return Promise.resolve();
    }
    pause() {}
  };
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text;
    }
  };

  try {
    globalThis.RegExp = SpyRegExp;
    const mod = await freshVite.ssrLoadModule('/packages/core/src/utils/voiceEngine.ts');
    assert.equal(lookbehindCompiled, 0);

    // Case 1: Tier 1 studio clip plays -> 0 lookaround RegExps compiled
    await new Promise((resolve) => {
      mod.speakPronunciation('Waakye with Shito', {
        clipId: 'phrase-waakye',
        onEnd: resolve,
      });
    });
    assert.equal(playedUrls.length, 1);
    assert.equal(uttered.length, 0);
    assert.equal(
      lookbehindCompiled,
      0,
      'Playing a Tier 1 studio clip must not compile phonetic lookaround RegExps'
    );

    // Case 2: Cancelled while Tier 1 playAudioUrl is pending -> 0 lookaround RegExps compiled
    const deferred = {};
    pendingPlayResolve = deferred;
    mod.speakPronunciation('Waakye with Shito', { clipId: 'phrase-waakye' });
    await new Promise((resolve) => setTimeout(resolve, 10));
    mod.stopSpeech();
    deferred.resolve?.();
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(
      lookbehindCompiled,
      0,
      'Cancelling playback during Tier 1 must not compile phonetic lookaround RegExps'
    );

    // Case 3: Tier 1 miss falls back to Tier 3 Web Speech -> compiles exactly 1 combined RegExp
    await new Promise((resolve) => {
      mod.speakPronunciation('Serve Waakye with Shito', {
        clipId: 'phrase-not-in-manifest',
        onEnd: resolve,
      });
    });
    assert.equal(uttered.length, 1);
    assert.match(uttered[0], /wah-cheh/i);
    assert.equal(lookbehindCompiled, 1);
  } finally {
    globalThis.RegExp = OriginalRegExp;
    globalThis.window = prevWindow;
    globalThis.Audio = prevAudio;
    globalThis.SpeechSynthesisUtterance = prevUtterance;
    await freshVite.close();
  }
});

test('normalizeForSpeech combined RegExp matches sequential GHANAIAN_PHONETIC_MAP across all 186 rules and multi-word samples', () => {
  assert.equal(GHANAIAN_PHONETIC_MAP.length, 186, 'Expected 186 phonetic rules');

  const sequentialNormalize = (input) => {
    let out = input;
    for (const [pattern, spoken] of GHANAIAN_PHONETIC_MAP) {
      out = out.replace(pattern, spoken);
    }
    return out.replace(/\s+/g, ' ').trim();
  };

  // Synthesize concrete sample strings from every rule pattern in GHANAIAN_PHONETIC_MAP
  const synthesizeSample = (source) => {
    const inner = source
      .replace(/^\(\?<!\[\\p\{L\}\\p\{N\}_\]\)\(\?:/, '')
      .replace(/\)\(\?!\[\\p\{L\}\\p\{N\}_\]\)$/, '');
    const firstBranch = inner.split('|')[0];
    return firstBranch
      .replace(/\[([^\]]+)\]\??/g, (_, cls) => (cls.startsWith('\\s') ? ' ' : cls[0]))
      .replace(/\\s[*+]/g, ' ')
      .replace(/([a-zA-Z])\?/g, '$1');
  };

  for (let i = 0; i < GHANAIAN_PHONETIC_MAP.length; i += 1) {
    const [pattern] = GHANAIAN_PHONETIC_MAP[i];
    const sample = synthesizeSample(pattern.source);
    pattern.lastIndex = 0;
    assert.equal(
      pattern.test(sample),
      true,
      `Synthesized sample "${sample}" did not match rule #${i} (${pattern})`
    );

    const prose = `Try ${sample} today.`;
    assert.equal(
      normalizeForSpeech(prose),
      sequentialNormalize(prose),
      `Parity mismatch for rule #${i} prose sample "${prose}"`
    );

    const upperProse = `Try ${sample.toUpperCase()} today.`;
    assert.equal(
      normalizeForSpeech(upperProse),
      sequentialNormalize(upperProse),
      `Parity mismatch for rule #${i} uppercase sample "${upperProse}"`
    );
  }

  const edgeCaseSamples = [
    'Va ɖu nu',
    'VA   ƉU  NU',
    'Vaɖunu',
    'Va   dunu',
    'Eɖunu a?',
    'Èɖu   nu   a?',
    'ƉUNU  A?',
    'Nuɖuɖu bi!',
    'NUDUDU   BI!',
    'Woezɔ · Va ɖu nu!',
    'WOEZOR and Akwaaba',
    'Mpotompoto',
    'MPƆTƆ-MPƆTƆ',
    'mpoto mpɔtɔ',
    'Kpakpo   Shito with Fetri   Detsi and Gboma Detsi',
    'Gari   Fɔtɔ, Yoo   ke   Gari, and Yɔɔ   kɛ   Gari',
    'Mankani   Aŋgba, Ami   Dzĩ, Apɔnkye   Nam, and Kwahu   Nsusuaa',
    'Serve Gob3, Ɛtɔ, Ɔtɔ, Brɔdeɛ, Ɛŋmɔmi, and Ŋmɛ alongside Waakye and Shitɔ.',
    'eɖunu always',
  ];

  for (const sample of edgeCaseSamples) {
    const expanded = sample.replace(/\s*·\s*/g, ', ');
    assert.equal(
      normalizeForSpeech(sample),
      sequentialNormalize(expanded),
      `Parity mismatch for edge-case sample "${sample}"`
    );
  }

  // Pronunciation-hint path (lowercase replacements)
  assert.equal(normalizeForSpeech('Greeting', 'Va ɖu nu · Akwaaba'), 'vah doo noo, ah-kwah-bah');
  assert.equal(normalizeForSpeech('Dish', 'MPƆTƆ-MPƆTƆ'), 'um-paw-tawm-paw-taw');
  assert.equal(normalizeForSpeech('Question', 'Eɖunu a?'), 'eh-doo-noo ah?');
});

test('normalizeForSpeech and cleanStepTextForGemini share culinary shorthand expansion and preserve studio clip hashes', async () => {
  const parityCases = [
    ['Simmer for 1–2 hrs and rest 1-2 hours.', 'Simmer for 1 to 2 hours and rest 1 to 2 hours.'],
    ['Braise 2–3 hr or slow cook 3-4 hour.', 'Braise 2 to 3 hours or slow cook 3 to 4 hours.'],
    ['Boil 10–15 mins, then steep 5-8 min or 20–25 minutes.', 'Boil 10 to 15 minutes, then steep 5 to 8 minutes or 20 to 25 minutes.'],
    ['Roast at 375°F (190 °C) until golden.', 'Roast at 375 degrees Fahrenheit (190 degrees Celsius) until golden.'],
    [
      'Add 2 tbsp oil, 1.5 tsp salt, 4 qt stock, 12 oz tomatoes, 2 lbs beef, and cook 5 min.',
      'Add 2 tablespoons oil, 1.5 teaspoons salt, 4 quarts stock, 12 ounces tomatoes, 2 pounds beef, and cook 5 minutes.',
    ],
    [
      'Mix 1/2 cup water, 1/4 cup oil, 3/4 cup broth, 1/3 cup stock, and 2/3 cup milk.',
      'Mix half cup water, quarter cup oil, three quarters cup broth, one third cup stock, and two thirds cup milk.',
    ],
    [
      'Fold in ½ onion, ¼ pepper, ¾ lime, ⅓ ginger, and ⅔ garlic.',
      'Fold in half onion, quarter pepper, three quarters lime, one third ginger, and two thirds garlic.',
    ],
    ['Stir gently — keep warm · serve hot – immediately.', 'Stir gently, keep warm, serve hot, immediately.'],
  ];

  for (const [input, expected] of parityCases) {
    assert.equal(normalizeForSpeech(input), expected, `normalizeForSpeech mismatch for: ${input}`);
    assert.equal(cleanStepTextForGemini(input), expected, `cleanStepTextForGemini mismatch for: ${input}`);
  }

  // Gemini-only Ghanaian spelling overrides stay isolated to cleanStepTextForGemini
  assert.equal(
    cleanStepTextForGemini('Serve Gob3, Waakye, and Kyinkyinga — Woezɔ!'),
    'Serve Gobɛ, Wah-cheh, and Chichinga, Wezɔ!'
  );
  assert.equal(cleanStepTextForGemini(''), '');
  assert.equal(cleanStepTextForGemini(null), '');

  // Verify full studio voice catalog stays at 361 with 0 missing/stale clips and no raw {{...}} templates
  const catalog = await buildVoiceCatalog({ scope: 'all' });
  assert.equal(
    catalog.filter((item) => /\{\{[^}]+\}\}/.test(item.text) || /\{\{[^}]+\}\}/.test(item.batchText)).length,
    0,
    'voice catalog must interpolate all dynamic recipe step placeholders before TTS'
  );
  const report = evaluateVoiceCoverage(catalog, manifest, 'public/audio');
  assert.equal(report.total, 361);
  assert.equal(report.missing.length, 0);
  assert.equal(report.present.length + report.outdated.length, report.total);
  assert.deepEqual(report.staleKeys, []);
});

test('registerExternalSpeechStopper invokes stoppers in stopSpeech, isolates errors, and unregisters cleanly', () => {
  const { registerExternalSpeechStopper, stopSpeech } = core;
  const events = [];
  const originalWindow = globalThis.window;
  let cancelCalls = 0;

  globalThis.window = {
    speechSynthesis: {
      cancel() {
        cancelCalls += 1;
        events.push('speechSynthesis.cancel');
      },
    },
  };

  const unregisterThrowing = registerExternalSpeechStopper(() => {
    events.push('throwing');
    throw new Error('simulated external audio failure');
  });
  const unregisterHealthy = registerExternalSpeechStopper(() => {
    events.push('healthy');
  });

  try {
    assert.doesNotThrow(() => stopSpeech());
    assert.deepEqual(events, ['throwing', 'healthy', 'speechSynthesis.cancel']);
    assert.equal(cancelCalls, 1);

    events.length = 0;
    unregisterThrowing();
    stopSpeech();
    assert.deepEqual(events, ['healthy', 'speechSynthesis.cancel']);

    events.length = 0;
    unregisterHealthy();
    stopSpeech();
    assert.deepEqual(events, ['speechSynthesis.cancel']);
  } finally {
    unregisterThrowing();
    unregisterHealthy();
    if (originalWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = originalWindow;
    }
  }
});
