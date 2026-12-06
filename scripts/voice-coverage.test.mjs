import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false }, logLevel: 'error' });
const core = await vite.ssrLoadModule('/packages/core/src/index.ts');
const { GHANA_TABLE_ISSUES } = await vite.ssrLoadModule('/src/data/ghanaTableIssues.ts');
await vite.close();

const {
  ALL_RECIPES,
  DINNER_SERVE_READY_CUE,
  GHANA_REGIONS,
  NO_PRESET_TIMER_CUE,
  PANTRY_INGREDIENTS,
  getPantryPhraseFallbackIds,
  getVoiceEngineStatus,
  hasStudioClip,
  loadVoiceManifest,
  makeDishClipId,
  makePantryClipId,
  makePhraseClipId,
  makeStepClipId,
  normalizeForSpeech,
  speakPronunciation,
} = core;

const manifest = JSON.parse(readFileSync('public/audio/manifest.json', 'utf8'));

test('every entry in public/audio/manifest.json exists on disk as a non-empty MP3', () => {
  const entries = Object.entries(manifest.clips);
  assert.ok(entries.length >= 300, `Expected >= 300 packaged clips, found ${entries.length}`);
  for (const [clipId, relPath] of entries) {
    const filePath = join('public/audio', relPath);
    assert.equal(existsSync(filePath), true, `Missing audio file for ${clipId}: ${relPath}`);
    assert.ok(statSync(filePath).size >= 1000, `Audio file for ${clipId} is unexpectedly small: ${relPath}`);
  }
});

test('all five Ghana Table issues, Pantry ingredients, live cues, and authored recipe steps resolve to packaged clips', () => {
  assert.equal(GHANA_TABLE_ISSUES.length, 5);
  for (const issue of GHANA_TABLE_ISSUES) {
    const region = GHANA_REGIONS.find((r) => r.id === issue.region);
    assert.ok(region?.greeting, `Missing regional greeting for issue ${issue.number}`);
    const clipId = makePhraseClipId(region.greeting.phrase);
    assert.ok(manifest.clips[clipId], `Missing manifest entry ${clipId} for issue ${issue.number}`);
  }

  for (const cue of [DINNER_SERVE_READY_CUE, NO_PRESET_TIMER_CUE]) {
    const clipId = makePhraseClipId(cue);
    assert.ok(manifest.clips[clipId], `Missing packaged UI cue clip ${clipId}`);
  }

  for (const item of PANTRY_INGREDIENTS) {
    const primary = makePantryClipId(item.id);
    const fallbacks = getPantryPhraseFallbackIds(item.name, item.localNames);
    const hasPack = Boolean(manifest.clips[primary]) || fallbacks.some((id) => Boolean(manifest.clips[id]));
    assert.equal(hasPack, true, `Missing studio clip for Pantry ingredient ${item.id} (${item.name})`);
  }

  for (const r of ALL_RECIPES) {
    if (r.localName || r.pronunciation) {
      assert.ok(manifest.clips[makeDishClipId(r.id)], `Missing dish pronunciation clip for ${r.id}`);
    }
    r.method.forEach((_, idx) => {
      const id = makeStepClipId(r.id, 'scratch', idx);
      assert.ok(manifest.clips[id], `Missing scratch step clip ${id}`);
    });
    r.kitMode?.expressSteps?.forEach((_, idx) => {
      const id = makeStepClipId(r.id, 'kit', idx);
      assert.ok(manifest.clips[id], `Missing kit step clip ${id}`);
    });
  }
});

test('Pantry helpers resolve existing studio phrase fallbacks and enriched Ghanaian phonetics', () => {
  const zomi = PANTRY_INGREDIENTS.find((item) => item.id === 'VD-I001');
  const prekese = PANTRY_INGREDIENTS.find((item) => item.id === 'VD-I005');
  assert.ok(zomi && prekese);
  assert.equal(makePantryClipId(zomi.id), 'pantry-VD-I001');

  const zomiFallbacks = getPantryPhraseFallbackIds(zomi.name, zomi.localNames);
  assert.ok(zomiFallbacks.includes('phrase-zomi'), 'Zomi should match existing studio clip phrase-zomi');
  assert.ok(manifest.clips['phrase-zomi']);

  const prekeseFallbacks = getPantryPhraseFallbackIds(prekese.name, prekese.localNames);
  assert.ok(prekeseFallbacks.includes('phrase-prekese'));
  assert.ok(manifest.clips['phrase-prekese']);

  assert.match(normalizeForSpeech('Agushie and Koobi with Dawadawa'), /ah-goo-shee.*koh-bee.*dah-wah-dah-wah/i);
  assert.match(normalizeForSpeech('Kanwe and Kwahu Nsusuaa'), /kahn-weh.*kwah-hoo en-soo-soo-ah/i);
  assert.match(normalizeForSpeech('Komi and Dokono'), /koh-mee.*doh-koh-noh/i);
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
