#!/usr/bin/env node
/**
 * Va Dunu — Gemini 3.8 Flash TTS Static Voice Pack Generator
 *
 * Pre-generates studio-grade audio ONCE for every recipe step, dish name, regional greeting,
 * and culinary glossary term into public/audio/ + public/audio/manifest.json.
 * Result: $0/month ongoing voice costs on GitHub Pages, Vercel, and offline PWA!
 *
 * Examples:
 *   # Inspect catalog volume & cost estimate without an API key:
 *   npm run voices:dry-run
 *
 *   # Design a custom reusable Ghanaian chef Voice ID (saves preview WAV):
 *   GEMINI_API_KEY=... npm run voices:design
 *
 *   # Generate all dish & glossary pronunciations first (fast, fits AI Studio free tier):
 *   GEMINI_API_KEY=... node scripts/generate-gemini-voices.mjs --scope pronunciations --resume
 *
 *   # Test on one iconic recipe (Party Jollof) first:
 *   GEMINI_API_KEY=... node scripts/generate-gemini-voices.mjs --recipe VD-009 --resume
 *
 *   # Generate the entire cookbook voice pack (resumable across sessions):
 *   GEMINI_API_KEY=... node scripts/generate-gemini-voices.mjs --scope all --resume
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createServer } from 'vite';
import {
  DEFAULT_TTS_MODEL,
  DEFAULT_VOICE_NAME,
  designGeminiVoice,
  synthesizeGeminiSpeech,
} from '../server/geminiTts.mjs';

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const audioRoot = join(rootDir, 'public', 'audio');
const manifestPath = join(audioRoot, 'manifest.json');

function parseArgs(argv) {
  const args = {
    scope: 'all', // 'pronunciations' | 'steps' | 'all'
    recipe: '',
    limit: 0,
    resume: true,
    dryRun: false,
    coverage: false,
    designVoice: false,
    delayMs: 120,
    concurrency: 4,
    model: process.env.GEMINI_TTS_MODEL || DEFAULT_TTS_MODEL,
    voiceName: process.env.GEMINI_VOICE_NAME || DEFAULT_VOICE_NAME,
    voiceId: process.env.GEMINI_VOICE_ID || '',
    voiceLabel: process.env.GEMINI_VOICE_LABEL || 'Va Dunu Accra Studio Voice',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--dry-run') args.dryRun = true;
    else if (flag === '--coverage') args.coverage = true;
    else if (flag === '--design-voice') args.designVoice = true;
    else if (flag === '--no-resume') args.resume = false;
    else if (flag === '--resume') args.resume = true;
    else if (flag === '--scope' && argv[i + 1]) args.scope = argv[++i];
    else if (flag === '--recipe' && argv[i + 1]) args.recipe = argv[++i].toUpperCase();
    else if (flag === '--limit' && argv[i + 1]) args.limit = Number(argv[++i]) || 0;
    else if (flag === '--delay-ms' && argv[i + 1]) args.delayMs = Number(argv[++i]) || 120;
    else if (flag === '--concurrency' && argv[i + 1]) args.concurrency = Math.max(1, Math.min(8, Number(argv[++i]) || 4));
    else if (flag === '--model' && argv[i + 1]) args.model = argv[++i];
    else if (flag === '--voice' && argv[i + 1]) args.voiceName = argv[++i];
    else if (flag === '--voice-id' && argv[i + 1]) args.voiceId = argv[++i];
    else if (flag === '--voice-label' && argv[i + 1]) args.voiceLabel = argv[++i];
  }
  return args;
}

function hasFfmpeg() {
  const check = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
  return check.status === 0;
}

/**
 * Expands culinary shorthand for natural studio speech while preserving authentic
 * Ghanaian dish spellings (except edge cases like Gob3 -> Gobe and Waakye -> Wah-chay).
 */
function cleanStepTextForGemini(text) {
  return String(text || '')
    .replace(/(\d+)\s*°\s*F\b/gi, '$1 degrees Fahrenheit')
    .replace(/(\d+)\s*°\s*C\b/gi, '$1 degrees Celsius')
    .replace(/\b(\d+)\s*[–-]\s*(\d+)\s*(min|mins|minutes)\b/gi, '$1 to $2 minutes')
    .replace(/\b(\d+)\s*[–-]\s*(\d+)\s*(hrs?|hours?)\b/gi, '$1 to $2 hours')
    .replace(/\b(\d+(?:\.\d+)?)\s*tbsp\.?\b/gi, '$1 tablespoons')
    .replace(/\b(\d+(?:\.\d+)?)\s*tsp\.?\b/gi, '$1 teaspoons')
    .replace(/\b(\d+(?:\.\d+)?)\s*qt\.?\b/gi, '$1 quarts')
    .replace(/\b(\d+(?:\.\d+)?)\s*oz\.?\b/gi, '$1 ounces')
    .replace(/\b(\d+(?:\.\d+)?)\s*lbs?\.?\b/gi, '$1 pounds')
    .replace(/\b(\d+(?:\.\d+)?)\s*mins?\b/gi, '$1 minutes')
    .replace(/\b1\/2\b/g, 'half')
    .replace(/\b1\/4\b/g, 'quarter')
    .replace(/\b3\/4\b/g, 'three quarters')
    .replace(/\b1\/3\b/g, 'one third')
    .replace(/\b2\/3\b/g, 'two thirds')
    .replace(/½/g, ' half ')
    .replace(/¼/g, ' quarter ')
    .replace(/¾/g, ' three quarters ')
    .replace(/⅓/g, ' one third ')
    .replace(/⅔/g, ' two thirds ')
    .replace(/\bgob3\b/gi, 'Gobɛ')
    .replace(/\bwaakye\b/gi, 'Wah-chay')
    .replace(/\bkyinkyinga\b/gi, 'Chichinga')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s*·\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Formats isolated Ghanaian dish/glossary terms cleanly so slashes, dots, or digits
 * like "Gob3" or "Kom / Dokono" are spoken warmly and authentically.
 */
function formatPronunciationForGemini(rawPhrase) {
  let out = String(rawPhrase || '')
    .replace(/\bGob3\s*\(([^)]+)\)/gi, 'Gobɛ, <short pause> $1')
    .replace(/\bgob3\b/gi, 'Gobɛ')
    .replace(/\bTuo Zaafi\s*\(TZ\)/gi, 'Tuo Zaafi')
    .replace(/\bKyinkyinga\s*\/\s*Chichinga\b/gi, 'Chichinga')
    .replace(/\bSuya\s*\/\s*Kyinkyinga Spice\b/gi, 'Suya, <short pause> Chichinga Spice')
    .replace(/\bWaakye\b/gi, 'Wah-chay')
    .replace(/\s*\/\s*/g, ', <short pause> ')
    .replace(/\s*·\s*/g, ', <short pause> ')
    .replace(/\s+/g, ' ')
    .trim();

  if (out && !/[.!?]$/.test(out)) {
    out = `${out}.`;
  }
  return out;
}

function writeCompressedOrWav(wavBuffer, baseFilePath, useMp3) {
  if (!useMp3) {
    const outPath = `${baseFilePath}.wav`;
    writeFileSync(outPath, wavBuffer);
    return `${baseFilePath.split('/public/audio/')[1]}.wav`;
  }

  const tmpWav = `${baseFilePath}.tmp.${process.pid}.${Math.random().toString(36).slice(2, 7)}.wav`;
  const outMp3 = `${baseFilePath}.mp3`;
  writeFileSync(tmpWav, wavBuffer);
  const res = spawnSync(
    'ffmpeg',
    ['-y', '-loglevel', 'error', '-i', tmpWav, '-ac', '1', '-ar', '24000', '-b:a', '48k', outMp3],
    { stdio: 'pipe' }
  );
  if (res.status === 0 && existsSync(outMp3)) {
    spawnSync('rm', ['-f', tmpWav]);
    return `${baseFilePath.split('/public/audio/')[1]}.mp3`;
  }
  // Fallback to WAV if ffmpeg conversion fails
  const fallbackWav = `${baseFilePath}.wav`;
  writeFileSync(fallbackWav, wavBuffer);
  spawnSync('rm', ['-f', tmpWav]);
  return `${baseFilePath.split('/public/audio/')[1]}.wav`;
}

async function buildClipQueue(args) {
  const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
  try {
    const core = await vite.ssrLoadModule('/packages/core/src/index.ts');
    const {
      ALL_RECIPES,
      GHANA_REGIONS,
      CULINARY_GLOSSARY,
      PANTRY_INGREDIENTS,
      DINNER_SERVE_READY_CUE,
      NO_PRESET_TIMER_CUE,
      getPantryPhraseFallbackIds,
      makeDishClipId,
      makePantryClipId,
      makePhraseClipId,
      makeStepClipId,
    } = core;

    const queue = [];
    const seen = new Set();

    const enqueue = (item) => {
      if (seen.has(item.clipId)) return;
      seen.add(item.clipId);
      queue.push(item);
    };

    const recipes = args.recipe
      ? ALL_RECIPES.filter((r) => r.id.toUpperCase() === args.recipe)
      : ALL_RECIPES;

    if (args.scope === 'all' || args.scope === 'pronunciations') {
      // 1. Recipe local dish pronunciations
      for (const r of recipes) {
        if (!r.localName && !r.pronunciation) continue;
        const phrase = r.localName || r.title;
        enqueue({
          clipId: makeDishClipId(r.id),
          category: 'dish',
          folder: 'pronunciations',
          text: formatPronunciationForGemini(phrase),
          style: `Warm Ghanaian chef clearly pronouncing this ${r.language || 'Ghanaian'} dish once, unhurried${r.pronunciation ? `. Phonetic guide: ${r.pronunciation}` : ''}`,
        });
      }

      if (!args.recipe) {
        // 2. Regional greetings
        for (const region of GHANA_REGIONS) {
          if (!region.greeting) continue;
          enqueue({
            clipId: makePhraseClipId(region.greeting.phrase),
            category: 'greeting',
            folder: 'pronunciations',
            text: formatPronunciationForGemini(region.greeting.phrase),
            style: `Warm, welcoming Ghanaian host speaking ${region.greeting.language} naturally once, unhurried. Phonetic guide: ${region.greeting.pronunciation}`,
          });
        }

        // 3. Culinary glossary terms
        for (const term of CULINARY_GLOSSARY) {
          enqueue({
            clipId: makePhraseClipId(term.term),
            category: 'glossary',
            folder: 'pronunciations',
            text: formatPronunciationForGemini(term.term),
            style: `Warm Ghanaian chef clearly pronouncing this ${term.language} term naturally once, unhurried. Phonetic guide: ${term.pronunciation}`,
          });
        }

        // 4. Pantry ingredients not already covered by glossary clips
        for (const item of PANTRY_INGREDIENTS) {
          const fallbackIds = getPantryPhraseFallbackIds(item.name, item.localNames);
          if (fallbackIds.some((id) => seen.has(id))) continue;
          const localLead = item.localNames
            .split(',')[0]
            ?.replace(/\([^)]*\)/g, '')
            .split('/')[0]
            ?.trim();
          const phrase = localLead && !item.name.toLowerCase().includes(localLead.toLowerCase())
            ? `${item.name}, ${localLead}`
            : item.name;
          enqueue({
            clipId: makePantryClipId(item.id),
            category: 'pantry',
            folder: 'pronunciations',
            text: formatPronunciationForGemini(phrase),
            style: `Warm Ghanaian chef clearly pronouncing this pantry ingredient once, unhurried. Local names: ${item.localNames}`,
          });
        }

        // 5. Key Dinner Clock & Cook Mode static cues
        enqueue({
          clipId: makePhraseClipId('Dinner is ready to serve.'),
          category: 'cue',
          folder: 'pronunciations',
          text: 'Dinner is ready to serve. <short pause> Va ɖu nu!',
          style: 'Warm, joyful Ghanaian host announcing dinner is ready at the table',
        });
        enqueue({
          clipId: makePhraseClipId(DINNER_SERVE_READY_CUE),
          category: 'cue',
          folder: 'pronunciations',
          text: DINNER_SERVE_READY_CUE,
          style: 'Warm, grounded Ghanaian host letting the cook know serve time has arrived',
        });
        enqueue({
          clipId: makePhraseClipId(NO_PRESET_TIMER_CUE),
          category: 'cue',
          folder: 'pronunciations',
          text: NO_PRESET_TIMER_CUE,
          style: 'Calm, helpful Ghanaian home cook guiding beside the stove',
        });
      }
    }

    if (args.scope === 'all' || args.scope === 'steps') {
      for (const r of recipes) {
        r.method.forEach((step, idx) => {
          enqueue({
            clipId: makeStepClipId(r.id, 'scratch', idx),
            category: 'step',
            folder: 'steps',
            text: `Step ${idx + 1}: ${cleanStepTextForGemini(step.title)}. <short pause> ${cleanStepTextForGemini(step.instruction)}`,
            style: 'Warm, calm, encouraging Ghanaian home cook guiding a friend beside the stove, unhurried natural pacing',
          });
        });

        if (r.kitMode && Array.isArray(r.kitMode.expressSteps)) {
          r.kitMode.expressSteps.forEach((step, idx) => {
            enqueue({
              clipId: makeStepClipId(r.id, 'kit', idx),
              category: 'step',
              folder: 'steps',
              text: `Step ${idx + 1}: ${cleanStepTextForGemini(step.title)}. <short pause> ${cleanStepTextForGemini(step.instruction)}`,
              style: 'Warm, calm, encouraging Ghanaian home cook guiding a friend cooking a Va Dunu meal kit, natural unhurried cadence',
            });
          });
        }
      }
    }

    return queue;
  } finally {
    await vite.close();
  }
}

async function synthesizeWithRetry(params, maxAttempts = 4) {
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await synthesizeGeminiSpeech(params);
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const retryable = /429|500|502|503|504|fetch failed|ECONNRESET|ETIMEDOUT|inline audio/i.test(msg);
      if (!retryable || attempt === maxAttempts) {
        throw err;
      }
      const backoffMs = Math.min(15000, 1200 * 2 ** (attempt - 1)) + Math.floor(Math.random() * 500);
      await new Promise((r) => setTimeout(r, backoffMs));
    }
  }
  throw lastErr;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const apiKey = process.env.GEMINI_API_KEY || '';

  if (args.designVoice) {
    if (!apiKey) {
      console.error('Set GEMINI_API_KEY to design a custom Va Dunu voice.');
      process.exit(1);
    }
    console.log('Designing custom Va Dunu Ghanaian chef voice via Gemini 3.8 Voice Design...');
    const result = await designGeminiVoice({ apiKey });
    console.log('\nCreated custom Voice ID:', result.voiceId);
    if (result.sampleAudioBuffer) {
      mkdirSync(audioRoot, { recursive: true });
      const previewPath = join(audioRoot, 'va-dunu-voice-preview.wav');
      writeFileSync(previewPath, result.sampleAudioBuffer);
      console.log('Saved preview sample to:', previewPath);
    }
    console.log(`\nExport this in your shell or Vercel env:\n  export GEMINI_VOICE_ID="${result.voiceId}"`);
    return;
  }

  const queue = await buildClipQueue(args);
  const existingManifest = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, 'utf8'))
    : { version: 1, provider: 'gemini-3.8-flash-tts', clips: {} };

  if (args.resume && !args.voiceId && existingManifest.voiceId) {
    args.voiceId = existingManifest.voiceId;
  }

  const totalChars = queue.reduce((sum, item) => sum + item.text.length, 0);
  const estMinutes = Math.max(1, Math.round(totalChars / 900));
  const estPaidUsd2026 = ((estMinutes * 60 * 25) / 1_000_000) * 9.0;

  if (args.coverage) {
    const manifestClips = existingManifest.clips || {};
    const expectedIds = new Set(queue.map((q) => q.clipId));
    const hasFile = (clipId) => Boolean(manifestClips[clipId] && existsSync(join(audioRoot, manifestClips[clipId])));
    const buckets = ['dish', 'greeting', 'glossary', 'pantry', 'cue', 'step'];
    const present = queue.filter((q) => hasFile(q.clipId));
    const missing = queue.filter((q) => !hasFile(q.clipId));
    const missingSafety = missing.filter((q) => q.clipId.endsWith('-safety-v2'));
    const staleKeys = Object.keys(manifestClips).filter((k) => !expectedIds.has(k));

    console.log('=== Va Dunu Studio Voice Pack Coverage ===');
    console.log(`Voice:          ${args.voiceId ? `Custom (${args.voiceId})` : `Prebuilt (${args.voiceName})`}`);
    console.log(`Active pack:    ${present.length}/${queue.length} (${((present.length / Math.max(1, queue.length)) * 100).toFixed(1)}%)`);
    for (const bucket of buckets) {
      const allInBucket = queue.filter((q) => q.category === bucket);
      const readyInBucket = allInBucket.filter((q) => hasFile(q.clipId));
      console.log(`  - ${bucket.padEnd(10)} ${readyInBucket.length}/${allInBucket.length}`);
    }
    console.log(`Missing total:  ${missing.length} (including ${missingSafety.length} safety-v2 step clips)`);
    console.log(`Stale keys:     ${staleKeys.length}`);
    return;
  }

  if (args.dryRun) {
    const pronCount = queue.filter((q) => q.folder === 'pronunciations').length;
    const stepCount = queue.filter((q) => q.folder === 'steps').length;
    console.log('=== Va Dunu Gemini 3.8 Voice Pack Dry Run ===');
    console.log(`Model:          ${args.model}`);
    console.log(`Voice:          ${args.voiceId ? `Custom (${args.voiceId})` : `Prebuilt (${args.voiceName})`}`);
    console.log(`Scope:          ${args.scope}${args.recipe ? ` (recipe ${args.recipe})` : ''}`);
    console.log(`Concurrency:    ${args.concurrency}`);
    console.log(`Total clips:    ${queue.length} (${pronCount} pronunciations, ${stepCount} recipe steps)`);
    console.log(`Total chars:    ${totalChars.toLocaleString()} (~${estMinutes} min audio)`);
    console.log(`Est. cost:      $0 on AI Studio Free Tier | ~$${estPaidUsd2026.toFixed(2)} one-time on paid tier (2026 promo)`);
    console.log(`ffmpeg MP3:     ${hasFfmpeg() ? 'Available (48 kbps mono MP3)' : 'Not installed (will output 24 kHz WAV)'}`);
    return;
  }

  if (!apiKey) {
    console.error('Missing GEMINI_API_KEY. Get a free key at https://aistudio.google.com/apikey or run with --dry-run.');
    process.exit(1);
  }

  mkdirSync(join(audioRoot, 'pronunciations'), { recursive: true });
  mkdirSync(join(audioRoot, 'steps'), { recursive: true });

  const manifest = {
    version: 1,
    provider: 'gemini-3.8-flash-tts',
    model: args.model,
    voiceLabel: args.voiceLabel,
    ...(args.voiceId ? { voiceId: args.voiceId } : { voiceName: args.voiceName }),
    generatedAt: new Date().toISOString(),
    clips: { ...(existingManifest.clips || {}) },
  };

  const pending = [];
  let skipped = 0;
  for (const item of queue) {
    if (args.resume && manifest.clips[item.clipId]) {
      const existingFile = join(audioRoot, manifest.clips[item.clipId]);
      if (existsSync(existingFile)) {
        skipped += 1;
        continue;
      }
    }
    pending.push(item);
    if (args.limit > 0 && pending.length >= args.limit) break;
  }

  const useMp3 = hasFfmpeg();
  let generated = 0;
  let failed = 0;
  let cursor = 0;

  console.log(
    `Starting Va Dunu voice pack generation: ${pending.length} pending, ${skipped} cached, concurrency=${args.concurrency}, format=${useMp3 ? 'MP3 48k' : 'WAV 24k'}`
  );

  const persistManifest = () => {
    manifest.generatedAt = new Date().toISOString();
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  };

  const worker = async () => {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= pending.length) return;
      const item = pending[idx];
      try {
        const { audioBuffer } = await synthesizeWithRetry({
          apiKey,
          text: item.text,
          style: item.style,
          model: args.model,
          voiceName: args.voiceName,
          voiceId: args.voiceId,
        });

        const baseFilePath = join(audioRoot, item.folder, item.clipId);
        const relPath = writeCompressedOrWav(audioBuffer, baseFilePath, useMp3);
        manifest.clips[item.clipId] = relPath;
        generated += 1;
        if (generated % 5 === 0 || generated === pending.length) {
          persistManifest();
        }
        console.log(`[${generated + skipped}/${queue.length}] OK ${item.clipId} -> ${relPath}`);
      } catch (err) {
        failed += 1;
        persistManifest();
        console.error(`[FAIL] ${item.clipId}: ${err instanceof Error ? err.message : String(err)}`);
      }

      if (args.delayMs > 0) {
        await new Promise((r) => setTimeout(r, args.delayMs));
      }
    }
  };

  const workerCount = Math.min(args.concurrency, Math.max(1, pending.length));
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  persistManifest();

  console.log(
    `\nDone! Generated: ${generated}, Skipped (cached): ${skipped}, Failed: ${failed}, Total in manifest: ${Object.keys(manifest.clips).length}`
  );
  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
