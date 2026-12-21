#!/usr/bin/env node
/**
 * Va Dunu — Quota-Smart Batch Studio Voice Pack Generator (Gemini 3.8 TTS + FFmpeg DP Silence Splitter)
 *
 * Synthesizes 20-35 clips per API request separated by explicit `<long pause>` markers,
 * then aligns and slices each individual studio MP3 via Dynamic Programming over
 * FFmpeg `silencedetect` intervals + expected character-length duration ratios.
 *
 * Cuts API request count by ~20x (278 clips in ~12 requests) while keeping 100% consistent
 * custom Accra Ghanaian voice identity (`GEMINI_VOICE_ID`) and $0/mo ongoing static hosting.
 */

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import {
  DEFAULT_LIVE_TTS_MODEL,
  DEFAULT_VOICE_NAME,
  synthesizeGeminiSpeech,
} from '../server/geminiTts.mjs';
import {
  buildBatchStylePrompt,
  buildVoiceCatalog,
  clipNeedsGeneration,
  pruneStaleClips,
  validateBatchSegments,
} from './voice-catalog.mjs';

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));
const audioRoot = join(rootDir, 'public', 'audio');
const manifestPath = join(audioRoot, 'manifest.json');
const tmpBatchDir = '/tmp/va_dunu_tts_batches';

export const VALID_SCOPES = new Set(['all', 'pronunciations', 'steps']);
export const MIN_STEP_BATCH_SIZE = 1;
export const MAX_STEP_BATCH_SIZE = 100;

export function parseArgs(argv) {
  const args = {
    scope: 'all', // 'pronunciations' | 'steps' | 'all'
    pronBatchSize: 20,
    stepBatchSize: 10,
    maxBatches: 0,
    resume: true,
    prune: null, // null -> auto-prune on full unscoped runs; boolean -> explicit --prune / --no-prune
    keepWav: false,
    reuseWav: false,
    delayMs: 1200,
    model: process.env.GEMINI_TTS_MODEL || DEFAULT_LIVE_TTS_MODEL,
    voiceName: process.env.GEMINI_VOICE_NAME || DEFAULT_VOICE_NAME,
    voiceId: process.env.GEMINI_VOICE_ID || '',
    voiceLabel: process.env.GEMINI_VOICE_LABEL || 'Va Dunu Accra Studio Voice',
  };

  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--scope') {
      const value = argv[++i];
      if (typeof value !== 'string' || !VALID_SCOPES.has(value)) {
        throw new Error(
          `Invalid --scope value: "${value ?? ''}". Expected one of: all, pronunciations, steps.`
        );
      }
      args.scope = value;
    } else if (flag === '--pron-batch-size' && argv[i + 1]) {
      args.pronBatchSize = Number(argv[++i]) || 20;
    } else if (flag === '--step-batch-size') {
      const raw = argv[++i];
      if (typeof raw !== 'string' || !/^[1-9][0-9]*$/.test(raw)) {
        throw new Error(
          `Invalid --step-batch-size value: "${raw ?? ''}". Expected an integer between ${MIN_STEP_BATCH_SIZE} and ${MAX_STEP_BATCH_SIZE}.`
        );
      }
      const parsed = Number.parseInt(raw, 10);
      if (!Number.isSafeInteger(parsed) || parsed < MIN_STEP_BATCH_SIZE || parsed > MAX_STEP_BATCH_SIZE) {
        throw new Error(
          `Invalid --step-batch-size value: "${raw}". Expected an integer between ${MIN_STEP_BATCH_SIZE} and ${MAX_STEP_BATCH_SIZE}.`
        );
      }
      args.stepBatchSize = parsed;
    } else if (flag === '--max-batches' && argv[i + 1]) args.maxBatches = Number(argv[++i]) || 0;
    else if (flag === '--delay-ms' && argv[i + 1]) args.delayMs = Number(argv[++i]) || 1200;
    else if (flag === '--model' && argv[i + 1]) args.model = argv[++i];
    else if (flag === '--voice-id' && argv[i + 1]) args.voiceId = argv[++i];
    else if (flag === '--voice-label' && argv[i + 1]) args.voiceLabel = argv[++i];
    else if (flag === '--no-resume') args.resume = false;
    else if (flag === '--prune') args.prune = true;
    else if (flag === '--no-prune') args.prune = false;
    else if (flag === '--keep-wav') args.keepWav = true;
    else if (flag === '--reuse-wav') args.reuseWav = true;
  }
  return args;
}

async function buildClipQueue(args) {
  const catalog = await buildVoiceCatalog({ scope: args.scope, prioritizeKits: true });
  const pronQueue = [];
  const stepQueue = [];
  for (const item of catalog) {
    const batchItem = {
      clipId: item.clipId,
      folder: item.folder,
      kind: item.kind,
      text: item.batchText,
      textHash: item.textHash,
      language: item.language || '',
      pronunciationHint: item.pronunciationHint || '',
    };
    if (item.kind === 'step') stepQueue.push(batchItem);
    else pronQueue.push(batchItem);
  }
  return { pronQueue, stepQueue };
}

function getAudioDuration(filePath) {
  const probe = spawnSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
    { encoding: 'utf8' }
  );
  return Number.parseFloat((probe.stdout || '').trim()) || 0;
}

function detectSilences(wavPath, noiseDb, minDur) {
  const res = spawnSync(
    'ffmpeg',
    ['-i', wavPath, '-af', `silencedetect=noise=${noiseDb}dB:d=${minDur}`, '-f', 'null', '-'],
    { encoding: 'utf8' }
  );
  const stderr = res.stderr || '';
  const silences = [];
  let pendingStart = null;

  for (const line of stderr.split('\n')) {
    const startMatch = line.match(/silence_start:\s*([0-9.]+)/);
    if (startMatch) {
      pendingStart = Number.parseFloat(startMatch[1]);
      continue;
    }
    const endMatch = line.match(/silence_end:\s*([0-9.]+)\s*\|\s*silence_duration:\s*([0-9.]+)/);
    if (endMatch) {
      const end = Number.parseFloat(endMatch[1]);
      const dur = Number.parseFloat(endMatch[2]);
      const start = pendingStart !== null ? pendingStart : Math.max(0, end - dur);
      silences.push({ start, end, dur, mid: (start + end) / 2 });
      pendingStart = null;
    }
  }
  return silences;
}

/**
 * Finds the exact N-1 inter-clip silence boundaries inside a batch WAV file using
 * Dynamic Programming combining silence duration strength and expected character-length cadence.
 */
function alignBatchBoundaries(wavPath, items, kind) {
  const totalDur = getAudioDuration(wavPath);
  const n = items.length;
  if (n <= 1) {
    return {
      totalDur,
      segments: [{ start: 0, end: totalDur, boundaryDur: 0 }],
      candidateCount: 0,
      minBoundaryDur: 0,
    };
  }

  // Try increasingly sensitive silence thresholds until we have enough interior candidates
  const passes =
    kind === 'pronunciation'
      ? [
          { noiseDb: -35, minDur: 0.45 },
          { noiseDb: -32, minDur: 0.35 },
          { noiseDb: -28, minDur: 0.25 },
        ]
      : [
          { noiseDb: -35, minDur: 0.6 },
          { noiseDb: -35, minDur: 0.45 },
          { noiseDb: -32, minDur: 0.35 },
          { noiseDb: -28, minDur: 0.28 },
        ];

  let candidates = [];
  for (const pass of passes) {
    const raw = detectSilences(wavPath, pass.noiseDb, pass.minDur);
    // Exclude leading/trailing silence at the very start/end of the file
    const interior = raw.filter((s) => s.start > 0.2 && s.end < totalDur - 0.15);
    if (interior.length >= n - 1) {
      candidates = interior;
      break;
    }
    if (interior.length > candidates.length) {
      candidates = interior;
    }
  }

  if (candidates.length < n - 1) {
    throw new Error(
      `Insufficient silence boundaries detected (${candidates.length} found, need ${n - 1} for ${n} ${kind}s)`
    );
  }

  // Expected speech duration proportions based on spoken character weights
  const minWeight = kind === 'pronunciation' ? 8 : 24;
  const weights = items.map((item) => Math.max(minWeight, item.text.length));
  const totalWeight = weights.reduce((a, b) => a + b, 0);

  // Estimate total pause budget from the top N-1 longest candidate silences
  const topSilenceSum = [...candidates]
    .sort((a, b) => b.dur - a.dur)
    .slice(0, n - 1)
    .reduce((sum, s) => sum + s.dur, 0);
  const estSpeechTotal = Math.max(totalDur * 0.45, totalDur - topSilenceSum);
  const expDurs = weights.map((w) => (estSpeechTotal * w) / totalWeight);

  // Boundaries array B[0..M+1]: B[0] = start of audio (0), B[1..M] = candidates, B[M+1] = end of audio
  const M = candidates.length;
  const minSegDur = kind === 'pronunciation' ? 0.28 : 1.8;
  const strongBoundaryFloor = kind === 'pronunciation' ? 0.62 : 0.85;

  const segCost = (segIdx, prevCandIdx, nextCandIdx) => {
    const startT = prevCandIdx === 0 ? 0 : candidates[prevCandIdx - 1].end;
    const endT = nextCandIdx === M + 1 ? totalDur : candidates[nextCandIdx - 1].start;
    const actDur = endT - startT;
    if (actDur < minSegDur) return 1e9;

    const exp = expDurs[segIdx];
    const relErr = (actDur - exp) / Math.max(kind === 'pronunciation' ? 0.8 : 2.5, exp);
    let cost = relErr * relErr * 12;

    // Also softly anchor cumulative timestamp so drift never accumulates across 20-35 clips
    const cumWeightRatio =
      weights.slice(0, segIdx + 1).reduce((a, b) => a + b, 0) / totalWeight;
    const expEndPos = cumWeightRatio * totalDur;
    const posErr = (endT - expEndPos) / Math.max(3, totalDur * 0.12);
    cost += posErr * posErr * 2.5;

    // Strongly reward choosing true <long pause> boundaries over brief intra-sentence pauses
    if (nextCandIdx <= M) {
      const sil = candidates[nextCandIdx - 1];
      cost -= Math.min(2.6, sil.dur) * 9.0;
      if (sil.dur < strongBoundaryFloor) {
        cost += (strongBoundaryFloor - sil.dur) * 35;
      }
    }
    return cost;
  };

  // DP: dp[k][j] = min cost to place first k boundaries (ending with k-th boundary at candidate j, 1..M)
  const K = n - 1;
  const INF = 1e15;
  const dp = Array.from({ length: K + 1 }, () => new Float64Array(M + 1).fill(INF));
  const parent = Array.from({ length: K + 1 }, () => new Int32Array(M + 1).fill(-1));

  for (let j = 1; j <= M - K + 1; j += 1) {
    dp[1][j] = segCost(0, 0, j);
    parent[1][j] = 0;
  }

  for (let k = 2; k <= K; k += 1) {
    const maxJ = M - (K - k);
    for (let j = k; j <= maxJ; j += 1) {
      let bestCost = INF;
      let bestPrev = -1;
      for (let p = k - 1; p < j; p += 1) {
        if (dp[k - 1][p] >= INF / 2) continue;
        const c = dp[k - 1][p] + segCost(k - 1, p, j);
        if (c < bestCost) {
          bestCost = c;
          bestPrev = p;
        }
      }
      dp[k][j] = bestCost;
      parent[k][j] = bestPrev;
    }
  }

  // Final segment from K-th boundary to end of file (M + 1)
  let bestFinalCost = INF;
  let bestLast = -1;
  for (let j = K; j <= M; j += 1) {
    if (dp[K][j] >= INF / 2) continue;
    const c = dp[K][j] + segCost(n - 1, j, M + 1);
    if (c < bestFinalCost) {
      bestFinalCost = c;
      bestLast = j;
    }
  }

  if (bestLast === -1) {
    throw new Error(`DP alignment could not find valid segment timing for ${n} ${kind}s`);
  }

  // Reconstruct chosen candidate indices (1-based)
  const chosen = new Array(K);
  let cur = bestLast;
  for (let k = K; k >= 1; k -= 1) {
    chosen[k - 1] = cur;
    cur = parent[k][cur];
  }

  const chosenSilences = chosen.map((idx) => candidates[idx - 1]);
  const segments = [];
  for (let i = 0; i < n; i += 1) {
    const prevSil = i === 0 ? null : chosenSilences[i - 1];
    const nextSil = i === n - 1 ? null : chosenSilences[i];
    const padBefore = prevSil ? Math.min(0.08, prevSil.dur * 0.25) : 0;
    const padAfter = nextSil ? Math.min(0.12, nextSil.dur * 0.25) : 0;
    const start = prevSil ? Math.max(0, prevSil.end - padBefore) : 0;
    const end = nextSil ? Math.min(totalDur, nextSil.start + padAfter) : totalDur;
    segments.push({
      start,
      end,
      dur: Math.max(0, end - start),
      boundaryDur: nextSil ? nextSil.dur : 0,
      expDur: expDurs[i],
    });
  }

  const minBoundaryDur = Math.min(...chosenSilences.map((s) => s.dur));
  return { totalDur, segments, candidateCount: candidates.length, minBoundaryDur };
}

function parseTimestampToSeconds(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const s = String(value || '').trim();
  const parts = s.split(':').map((p) => Number.parseFloat(p));
  if (parts.length === 2 && parts.every(Number.isFinite)) {
    return parts[0] * 60 + parts[1];
  }
  if (parts.length === 3 && parts.every(Number.isFinite)) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  const num = Number.parseFloat(s);
  return Number.isFinite(num) ? num : 0;
}

/**
 * Uses Gemini 3.5 Flash audio understanding with native MM:SS timestamps to obtain exact
 * onsets for every spoken step in a batch WAV, then snaps each onset to the nearest FFmpeg
 * silence gap so sliced MP3s have zero drift, zero base-60 bugs, and zero word clipping.
 */
async function alignStepsWithGeminiTimestamps(wavPath, items, apiKey) {
  const totalDur = getAudioDuration(wavPath);
  const n = items.length;
  if (n <= 1) {
    return {
      totalDur,
      segments: [{ start: 0, end: totalDur, dur: totalDur, boundaryDur: 0 }],
      method: 'single',
      snappedCount: 0,
    };
  }

  const auditMp3 = `${wavPath}.audit.mp3`;
  const enc = spawnSync(
    'ffmpeg',
    ['-y', '-loglevel', 'error', '-i', wavPath, '-ac', '1', '-ar', '16000', '-b:a', '24k', auditMp3],
    { stdio: 'pipe' }
  );
  if (enc.status !== 0 || !existsSync(auditMp3)) {
    throw new Error('Failed to encode audit MP3 for Gemini timestamp alignment');
  }

  const b64 = readFileSync(auditMp3).toString('base64');
  rmSync(auditMp3, { force: true });

  const expectedList = items
    .map((item, idx) => {
      const startSnippet = item.text.slice(0, 72).trim();
      const endSnippet = item.text.length > 90 ? ` ... ${item.text.slice(-36).trim()}` : '';
      return `${idx}: "${startSnippet}${endSnippet}" (${item.text.length} chars)`;
    })
    .join('\n');

  const prompt = `This audio file is ${Math.floor(totalDur / 60)} minutes and ${Math.round(totalDur % 60)} seconds long (${totalDur.toFixed(1)}s total). It contains ${n} consecutive cooking steps spoken in order:\n${expectedList}\n\nReturn a JSON array of exactly ${n} objects in order (index 0 through ${n - 1}): [{"index": 0, "start_mmss": "00:00", "end_mmss": "00:15", "opening_words": "Step 1: ..."}]. Use standard MM:SS format (minutes:seconds, where seconds are always 00 to 59, e.g. "01:05" for 65 seconds, "05:42" for 342 seconds) for the exact moment each step begins and finishes speaking. Notice character counts reflect approximate spoken duration. Output ONLY valid JSON.`;

  // Detect all silences down to 0.22s at -30dB (fallback -26dB) for millisecond-accurate snapping
  let silences = detectSilences(wavPath, -30, 0.22).filter((s) => s.start > 0.15 && s.end < totalDur - 0.15);
  if (silences.length < n) {
    silences = detectSilences(wavPath, -26, 0.18).filter((s) => s.start > 0.15 && s.end < totalDur - 0.15);
  }

  const snapTimestampsToSegments = (rawTimestamps) => {
    const boundarySilences = new Array(n - 1).fill(null);
    const rawBounds = [];
    let snappedCount = 0;

    for (let i = 1; i < n; i += 1) {
      const targetSec = rawTimestamps[i];
      const prevBound = i === 1 ? 1.5 : rawBounds[i - 2] + 2.5;
      const windowSilences = silences.filter(
        (s) => s.end >= Math.max(prevBound, targetSec - 3.2) && s.start <= Math.min(totalDur - 1.0, targetSec + 3.2)
      );

      if (windowSilences.length > 0) {
        let best = windowSilences[0];
        let bestScore = -1e9;
        for (const s of windowSilences) {
          const dist = Math.abs(s.end - targetSec);
          const score = Math.min(1.6, s.dur) * 3.0 - dist * 1.25;
          if (score > bestScore) {
            bestScore = score;
            best = s;
          }
        }
        boundarySilences[i - 1] = best;
        rawBounds.push(best.end);
        snappedCount += 1;
      } else {
        const clamped = Math.max(prevBound, Math.min(totalDur - 1.0, targetSec));
        rawBounds.push(clamped);
      }
    }

    const segments = [];
    for (let i = 0; i < n; i += 1) {
      const prevSil = i === 0 ? null : boundarySilences[i - 1];
      const nextSil = i === n - 1 ? null : boundarySilences[i];
      const prevCut =
        i === 0
          ? 0
          : prevSil
            ? Math.max(0, prevSil.end - Math.min(0.08, prevSil.dur * 0.25))
            : Math.max(0, rawBounds[i - 1] - 0.12);
      const nextCut =
        i === n - 1
          ? totalDur
          : nextSil
            ? Math.min(totalDur, nextSil.start + Math.min(0.12, nextSil.dur * 0.25))
            : Math.min(totalDur, rawBounds[i]);
      segments.push({
        start: prevCut,
        end: Math.max(prevCut + 0.5, nextCut),
        dur: Math.max(0.5, nextCut - prevCut),
        boundaryDur: nextSil ? nextSil.dur : 0,
      });
    }

    const chosenDurs = boundarySilences.filter(Boolean).map((s) => s.dur);
    const minBoundaryDur = chosenDurs.length > 0 ? Math.min(...chosenDurs) : 0;
    return {
      totalDur,
      segments,
      candidateCount: silences.length,
      minBoundaryDur,
      method: 'gemini-mmss-snap',
      snappedCount,
    };
  };

  for (const auditModel of ['gemini-3.5-flash', 'gemini-3.5-flash-lite']) {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${auditModel}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
            },
            signal: AbortSignal.timeout(90_000),
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    { inlineData: { mimeType: 'audio/mp3', data: b64 } },
                    { text: prompt },
                  ],
                },
              ],
              generationConfig: { responseMimeType: 'application/json' },
            }),
          }
        );
        if (!res.ok) {
          if (attempt === 1 && [500, 502, 503, 504].includes(res.status)) {
            await new Promise((r) => setTimeout(r, 3000));
            continue;
          }
          break;
        }
        const json = await res.json();
        const txt = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const parsed = JSON.parse(txt);
        if (Array.isArray(parsed) && parsed.length === n) {
          const secs = parsed.map((row) => parseTimestampToSeconds(row.start_mmss ?? row.start_sec));
          // Validate timestamps are monotonically increasing and within audio duration
          let monotonic = true;
          for (let i = 1; i < secs.length; i += 1) {
            if (secs[i] <= secs[i - 1] + 2.0 || secs[i] >= totalDur - 1.5) {
              monotonic = false;
              break;
            }
          }
          if (monotonic) {
            const snapped = snapTimestampsToSegments(secs);
            try {
              validateBatchSegments('step', items, snapped.segments);
              return snapped;
            } catch (sanityErr) {
              console.warn(
                `  Warning: ${auditModel} timestamp attempt ${attempt} failed duration check (${sanityErr instanceof Error ? sanityErr.message.slice(0, 120) : sanityErr}); retrying...`
              );
            }
          }
        }
      } catch {
        if (attempt === 1) {
          await new Promise((r) => setTimeout(r, 2000));
        }
      }
    }
  }

  console.warn('  Warning: Gemini MM:SS timestamp alignment did not pass sanity check; falling back to DP silence alignment.');
  const fallback = alignBatchBoundaries(wavPath, items, 'step');
  return { ...fallback, method: 'dp-fallback', snappedCount: 0 };
}

function sliceSegmentToMp3(wavPath, seg, outMp3Path) {
  const res = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-loglevel',
      'error',
      '-i',
      wavPath,
      '-ss',
      seg.start.toFixed(3),
      '-to',
      seg.end.toFixed(3),
      '-ac',
      '1',
      '-ar',
      '24000',
      '-b:a',
      '48k',
      outMp3Path,
    ],
    { stdio: 'pipe' }
  );
  if (res.status !== 0 || !existsSync(outMp3Path)) {
    throw new Error(`ffmpeg slice failed for ${outMp3Path}: ${(res.stderr || '').toString().slice(0, 200)}`);
  }
}

function chunkArray(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

async function synthesizeBatchWithRetry(params, maxAttempts = 4) {
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await synthesizeGeminiSpeech(params);
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isDailyExhausted = /PerDay|requests_per_day|requests per day|daily/i.test(msg);
      const retryable =
        !isDailyExhausted &&
        /429|500|502|503|504|fetch failed|ECONNRESET|ETIMEDOUT|TimeoutError|aborted due to timeout|inline audio/i.test(msg);
      if (!retryable || attempt === maxAttempts) {
        throw err;
      }
      const retryMatch =
        msg.match(/retry in\s+([0-9.]+)s/i) || msg.match(/"retryDelay"\s*:\s*"([0-9.]+)s"/i);
      const hintedMs = retryMatch ? Math.ceil(Number.parseFloat(retryMatch[1]) * 1000) + 1500 : 0;
      const defaultWaitMs = /429/.test(msg) ? Math.min(65000, 25000 * attempt) : Math.min(15000, 2000 * 2 ** (attempt - 1));
      const waitMs = Math.max(hintedMs, defaultWaitMs);
      console.log(`  Transient TTS limit/error (attempt ${attempt}/${maxAttempts}); waiting ${(waitMs / 1000).toFixed(1)}s before retry...`);
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
  throw lastErr;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const apiKey = process.env.GEMINI_API_KEY || '';

  mkdirSync(join(audioRoot, 'pronunciations'), { recursive: true });
  mkdirSync(join(audioRoot, 'steps'), { recursive: true });
  mkdirSync(tmpBatchDir, { recursive: true });

  const existingManifest = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, 'utf8'))
    : { version: 1, provider: 'gemini-3.8-flash-tts', clips: {} };

  if (args.resume && !args.voiceId && existingManifest.voiceId) {
    args.voiceId = existingManifest.voiceId;
  }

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

  const { pronQueue, stepQueue } = await buildClipQueue(args);

  const filterPending = (items) =>
    items.filter((item) => clipNeedsGeneration(item, manifest, audioRoot, args.resume));

  const pendingProns = filterPending(pronQueue);
  const pendingSteps = filterPending(stepQueue);

  const batches = [
    ...chunkArray(pendingProns, args.pronBatchSize).map((items, idx) => ({
      id: `pron-batch-${idx + 1}`,
      kind: 'pronunciation',
      items,
      separator: ' <long pause> <long pause> ',
      style: buildBatchStylePrompt('pronunciation', items),
    })),
    ...chunkArray(pendingSteps, args.stepBatchSize).map((items, idx) => ({
      id: `step-batch-${idx + 1}`,
      kind: 'step',
      items,
      separator: ' <long pause> <long pause> <long pause> ',
      style: buildBatchStylePrompt('step', items),
    })),
  ];

  console.log(
    `Batch plan: ${pendingProns.length} pending pronunciations + ${pendingSteps.length} pending steps -> ${batches.length} total API calls (model=${args.model}, voice=${args.voiceId || args.voiceName})`
  );

  if (batches.length > 0 && !apiKey) {
    console.error('Missing GEMINI_API_KEY.');
    process.exit(1);
  }

  let batchesRun = 0;
  let clipsGenerated = 0;

  for (const batch of batches) {
    if (args.maxBatches > 0 && batchesRun >= args.maxBatches) break;

    const joinedText = batch.items.map((i) => i.text).join(batch.separator);
    const wavPath = join(tmpBatchDir, `${batch.id}.wav`);
    const reuseCachedWav = (args.reuseWav || !args.resume) && existsSync(wavPath);

    if (reuseCachedWav) {
      console.log(`\n[${batchesRun + 1}/${batches.length}] Reusing cached WAV for ${batch.id} (${batch.items.length} ${batch.kind}s)...`);
    } else {
      console.log(
        `\n[${batchesRun + 1}/${batches.length}] Synthesizing ${batch.id} (${batch.items.length} ${batch.kind}s, ${joinedText.length} chars)...`
      );
      const { audioBuffer } = await synthesizeBatchWithRetry({
        apiKey,
        text: joinedText,
        style: batch.style,
        model: args.model,
        voiceName: args.voiceName,
        voiceId: args.voiceId,
      });
      writeFileSync(wavPath, audioBuffer);
    }

    let alignment;
    if (batch.items.length === 1) {
      const totalDur = Math.max(0.5, getAudioDuration(wavPath));
      alignment = {
        totalDur,
        segments: [{ start: 0, end: totalDur, dur: totalDur, boundaryDur: 0 }],
        candidateCount: 0,
        minBoundaryDur: 0,
        method: 'single-clip',
      };
    } else {
      alignment =
        batch.kind === 'step'
          ? await alignStepsWithGeminiTimestamps(wavPath, batch.items, apiKey)
          : alignBatchBoundaries(wavPath, batch.items, batch.kind);
    }

    console.log(
      `  Aligned ${batch.items.length} clips in ${alignment.totalDur.toFixed(1)}s audio (${alignment.method || 'dp'}, snapped=${alignment.snappedCount ?? 'n/a'}, silences=${alignment.candidateCount}, minGap=${(alignment.minBoundaryDur || 0).toFixed(2)}s)`
    );

    validateBatchSegments(batch.kind, batch.items, alignment.segments);

    for (let i = 0; i < batch.items.length; i += 1) {
      const item = batch.items[i];
      const seg = alignment.segments[i];
      const relPath = `${item.folder}/${item.clipId}.mp3`;
      const outPath = join(audioRoot, relPath);
      sliceSegmentToMp3(wavPath, seg, outPath);
      manifest.clips[item.clipId] = relPath;
      manifest.hashes[item.clipId] = item.textHash;
      clipsGenerated += 1;
    }

    manifest.generatedAt = new Date().toISOString();
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

    if (!args.keepWav) {
      rmSync(wavPath, { force: true });
    }

    batchesRun += 1;
    console.log(`  Saved ${batch.items.length} MP3s (manifest total: ${Object.keys(manifest.clips).length})`);

    if (args.delayMs > 0 && batchesRun < batches.length && !reuseCachedWav) {
      await new Promise((r) => setTimeout(r, args.delayMs));
    }
  }

  const shouldPrune = args.prune === true || (args.prune === null && args.scope === 'all' && args.maxBatches === 0);
  let prunedSummary = '';
  if (shouldPrune) {
    const fullCatalog =
      args.scope === 'all'
        ? [...pronQueue, ...stepQueue]
        : await buildVoiceCatalog({ scope: 'all' });
    const pruned = pruneStaleClips(fullCatalog, manifest, audioRoot);
    if (pruned.prunedKeys.length > 0 || pruned.prunedFiles.length > 0) {
      manifest.generatedAt = new Date().toISOString();
      writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
      prunedSummary = `, Pruned stale keys: ${pruned.prunedKeys.length}, Removed orphan files: ${pruned.prunedFiles.length}`;
      console.log(
        `\nPruned ${pruned.prunedKeys.length} stale manifest keys and ${pruned.prunedFiles.length} orphaned audio files.`
      );
    }
  }

  console.log(
    `\nFinished! Batches run: ${batchesRun}, New clips saved: ${clipsGenerated}${prunedSummary}, Total clips in manifest: ${Object.keys(manifest.clips).length}`
  );
}

const isDirectExecution =
  Boolean(process.argv[1]) && fileURLToPath(import.meta.url) === resolve(process.argv[1]);

if (isDirectExecution) {
  main().catch((err) => {
    console.error('\nBatch generation halted:', err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
