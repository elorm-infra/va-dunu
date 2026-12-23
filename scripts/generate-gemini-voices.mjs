#!/usr/bin/env node
/**
 * Va Dunu — Gemini 3.8 Flash TTS Static Voice Pack Generator & Coverage CLI
 *
 * Pre-generates studio-grade audio ONCE for every recipe step, dish name, regional greeting,
 * pantry ingredient, UI cue, and culinary glossary term into public/audio/ + public/audio/manifest.json.
 * Result: $0/month ongoing voice costs on GitHub Pages, Vercel, and offline PWA!
 *
 * Examples:
 *   # Audit active studio voice pack coverage & text-hash drift (no API key needed):
 *   npm run voices:coverage
 *   npm run voices:coverage -- --strict
 *
 *   # Inspect catalog volume & cost estimate without an API key:
 *   npm run voices:dry-run
 *
 *   # Design a custom reusable Ghanaian chef Voice ID (saves preview WAV):
 *   GEMINI_API_KEY=... npm run voices:design
 *
 *   # Generate only missing or text-changed clips (resumable across sessions):
 *   GEMINI_API_KEY=... npm run voices:generate
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
  DEFAULT_TTS_MODEL,
  DEFAULT_VOICE_NAME,
  designGeminiVoice,
  synthesizeGeminiSpeech,
} from '../server/geminiTts.mjs';
import {
  buildVoiceCatalog,
  clipNeedsGeneration,
  evaluateVoiceCoverage,
  pruneStaleClips,
} from './voice-catalog.mjs';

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
    strict: false,
    stampHashes: false,
    pruneStale: false,
    prune: null, // null -> auto-prune on clean unscoped runs; boolean -> explicit --prune / --no-prune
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
    else if (flag === '--strict') args.strict = true;
    else if (flag === '--stamp-hashes') args.stampHashes = true;
    else if (flag === '--prune-stale') args.pruneStale = true;
    else if (flag === '--prune') args.prune = true;
    else if (flag === '--no-prune') args.prune = false;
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
  const fallbackWav = `${baseFilePath}.wav`;
  writeFileSync(fallbackWav, wavBuffer);
  spawnSync('rm', ['-f', tmpWav]);
  return `${baseFilePath.split('/public/audio/')[1]}.wav`;
}

async function synthesizeWithRetry(params, maxAttempts = 4) {
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await synthesizeGeminiSpeech(params);
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const retryable = /429|500|502|503|504|fetch failed|ECONNRESET|ETIMEDOUT|TimeoutError|aborted due to timeout|inline audio/i.test(msg);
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

  const queue = await buildVoiceCatalog({ scope: args.scope, recipe: args.recipe });
  const existingManifest = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, 'utf8'))
    : { version: 1, provider: 'gemini-3.8-flash-tts', clips: {}, hashes: {} };

  if (args.resume && !args.voiceId && existingManifest.voiceId) {
    args.voiceId = existingManifest.voiceId;
  }

  if (args.stampHashes) {
    const manifestClips = existingManifest.clips || {};
    const hashes = { ...(existingManifest.hashes || {}) };
    let stamped = 0;
    for (const item of queue) {
      const rel = manifestClips[item.clipId];
      if (rel && existsSync(join(audioRoot, rel))) {
        hashes[item.clipId] = item.textHash;
        stamped += 1;
      }
    }
    const updated = {
      ...existingManifest,
      hashes,
    };
    writeFileSync(manifestPath, `${JSON.stringify(updated, null, 2)}\n`, 'utf8');
    console.log(`Stamped ${stamped} clip text hashes into public/audio/manifest.json.`);
    return;
  }

  if (args.pruneStale) {
    const fullCatalog =
      args.scope === 'all' && !args.recipe ? queue : await buildVoiceCatalog({ scope: 'all' });
    const manifest = {
      ...existingManifest,
      clips: { ...(existingManifest.clips || {}) },
      hashes: { ...(existingManifest.hashes || {}) },
    };
    const pruned = pruneStaleClips(fullCatalog, manifest, audioRoot, { dryRun: args.dryRun });
    if (!args.dryRun && (pruned.prunedKeys.length > 0 || pruned.prunedFiles.length > 0)) {
      manifest.generatedAt = new Date().toISOString();
      writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    }
    console.log(
      `${args.dryRun ? '[dry-run] Would prune' : 'Pruned'} ${pruned.prunedKeys.length} stale manifest keys and ${pruned.prunedFiles.length} orphaned audio files.`
    );
    return;
  }

  const totalChars = queue.reduce((sum, item) => sum + item.text.length, 0);
  const estMinutes = Math.max(1, Math.round(totalChars / 900));
  const estPaidUsd2026 = ((estMinutes * 60 * 25) / 1_000_000) * 9.0;

  if (args.coverage) {
    const fullCatalog = args.scope === 'all' && !args.recipe ? queue : await buildVoiceCatalog({ scope: 'all' });
    const report = evaluateVoiceCoverage(queue, existingManifest, audioRoot, fullCatalog);
    const presentIds = new Set(report.present.map((item) => item.clipId));
    const buckets = ['dish', 'greeting', 'glossary', 'pantry', 'cue', 'step'];

    console.log('=== Va Dunu Studio Voice Pack Coverage ===');
    console.log(`Voice:          ${args.voiceId ? `Custom (${args.voiceId})` : `Prebuilt (${args.voiceName})`}`);
    console.log(`Active pack:    ${report.present.length}/${report.total} (${((report.present.length / Math.max(1, report.total)) * 100).toFixed(1)}%)`);
    for (const bucket of buckets) {
      const allInBucket = queue.filter((q) => q.category === bucket);
      const readyInBucket = allInBucket.filter((q) => presentIds.has(q.clipId));
      console.log(`  - ${bucket.padEnd(10)} ${readyInBucket.length}/${allInBucket.length}`);
    }
    console.log(`Missing total:  ${report.missing.length} (including ${report.missingSafety.length} versioned safety step clips)`);
    console.log(`Outdated total: ${report.outdated.length} (text changed since audio generation)`);
    console.log(`Stale keys:     ${report.staleKeys.length}`);
    if (report.outdated.length > 0) {
      console.log(`Outdated clips: ${report.outdated.map((i) => i.clipId).join(', ')}`);
    }
    if (args.strict && (report.missing.length > 0 || report.outdated.length > 0 || report.staleKeys.length > 0)) {
      process.exitCode = 1;
    }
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
    hashes: { ...(existingManifest.hashes || {}) },
  };

  const pending = [];
  let skipped = 0;
  for (const item of queue) {
    if (!clipNeedsGeneration(item, manifest, audioRoot, args.resume)) {
      skipped += 1;
      continue;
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
        manifest.hashes[item.clipId] = item.textHash;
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

  const shouldPrune =
    args.prune === true ||
    (args.prune === null && args.scope === 'all' && !args.recipe && args.limit === 0 && failed === 0);
  if (shouldPrune) {
    const fullCatalog =
      args.scope === 'all' && !args.recipe ? queue : await buildVoiceCatalog({ scope: 'all' });
    const pruned = pruneStaleClips(fullCatalog, manifest, audioRoot);
    if (pruned.prunedKeys.length > 0 || pruned.prunedFiles.length > 0) {
      console.log(
        `Pruned ${pruned.prunedKeys.length} stale manifest keys and ${pruned.prunedFiles.length} orphaned audio files.`
      );
    }
  }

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
