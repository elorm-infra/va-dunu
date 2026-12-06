import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createServer } from 'vite';
import {
  clipNeedsGeneration,
  evaluateVoiceCoverage,
  hashVoiceText,
  pruneStaleClips,
} from './voice-catalog.mjs';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false }, logLevel: 'error' });
const core = await vite.ssrLoadModule('/packages/core/src/index.ts');
const { GHANA_TABLE_ISSUES } = await vite.ssrLoadModule('/src/data/ghanaTableIssues.ts');
await vite.close();

const {
  DINNER_SERVE_READY_CUE,
  GHANA_REGIONS,
  NO_PRESET_TIMER_CUE,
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
});

test('voice catalog drift detection flags new and edited clips without blocking content PRs', () => {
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

  const report = evaluateVoiceCoverage(catalog, fakeManifest, 'public/audio');
  assert.equal(report.present.length, 1);
  assert.equal(report.outdated.length, 1);
  assert.equal(report.outdated[0].clipId, 'step-VD-009-scratch-1');
  assert.equal(report.missing.length, 1);
  assert.equal(report.missing[0].clipId, 'step-VD-999-scratch-0');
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
  assert.match(normalizeForSpeech('Dasuba, Fante Fante, Aprapransa, and Akyɛkɛ'), /dah-soo-bah.*fahn-teh fahn-teh.*ah-prah-prahn-sah.*ah-cheh-keh/i);
  assert.match(normalizeForSpeech('Tubaani, Kpokpoi, Atadwe, and Kolizɔkpui'), /too-bah-nee.*kpoh-kpoy.*ah-tah-dweh.*koh-lee-zaw-kpwee/i);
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
