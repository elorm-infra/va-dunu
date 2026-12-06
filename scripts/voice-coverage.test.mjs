import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false }, logLevel: 'error' });
const core = await vite.ssrLoadModule('/packages/core/src/index.ts');
const { GHANA_TABLE_ISSUES } = await vite.ssrLoadModule('/src/data/ghanaTableIssues.ts');
await vite.close();

const {
  GHANA_REGIONS,
  PANTRY_INGREDIENTS,
  getPantryPhraseFallbackIds,
  getVoiceEngineStatus,
  hasStudioClip,
  loadVoiceManifest,
  makePantryClipId,
  makePhraseClipId,
  makeStepClipId,
  normalizeForSpeech,
  speakPronunciation,
} = core;

const manifest = JSON.parse(readFileSync('public/audio/manifest.json', 'utf8'));

test('all five Ghana Table issues map to an existing regional studio greeting MP3', () => {
  assert.equal(GHANA_TABLE_ISSUES.length, 5);
  for (const issue of GHANA_TABLE_ISSUES) {
    const region = GHANA_REGIONS.find((r) => r.id === issue.region);
    assert.ok(region?.greeting, `Missing regional greeting for issue ${issue.number}`);
    const clipId = makePhraseClipId(region.greeting.phrase);
    const relPath = manifest.clips[clipId];
    assert.ok(relPath, `Missing manifest entry ${clipId} for issue ${issue.number}`);
    assert.equal(
      existsSync(join('public/audio', relPath)),
      true,
      `Missing audio file on disk for ${clipId}: ${relPath}`
    );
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
