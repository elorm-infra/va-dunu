import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_TTS_TIMEOUT_MS,
  pcmToWavBuffer,
  synthesizeGeminiSpeech,
} from '../server/geminiTts.mjs';
import {
  TTS_CACHE_LIMIT,
  TTS_CACHE_MAX_BYTES,
  MAX_TTS_TIMEOUT_MS,
  clearTtsCache,
  getTtsCacheStats,
  handleApiRequest,
  resolveTtsTimeoutMs,
} from '../server/handler.mjs';

function makeGeminiAudioResponse(pcmBuffer, mimeType = 'audio/L16;codec=pcm;rate=24000') {
  const base64 = pcmBuffer.toString('base64');
  return {
    ok: true,
    status: 200,
    json: async () => ({
      candidates: [
        {
          content: {
            parts: [{ inlineData: { data: base64, mimeType } }],
          },
        },
      ],
    }),
  };
}

async function callTts(env, body, fetchImpl) {
  let statusCode = 0;
  let headers = {};
  const chunks = [];
  const req = { method: 'POST', url: '/api/tts', body };
  const res = {
    writeHead(code, hdrs = {}) {
      statusCode = code;
      headers = hdrs;
    },
    end(chunk) {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    },
  };
  await handleApiRequest(req, res, { env, fetchImpl });
  const buffer = Buffer.concat(chunks);
  return { statusCode, headers, buffer };
}

test('POST /api/tts coalesces 5 concurrent identical cache misses into 1 upstream call with AbortSignal', async () => {
  clearTtsCache();
  const oneSecondPcm = Buffer.alloc(48_000, 0x11);
  const expectedWav = pcmToWavBuffer(oneSecondPcm, 24_000);
  let upstreamFetchCalls = 0;
  let abortSignalsPassed = 0;

  const fetchImpl = async (_url, init) => {
    upstreamFetchCalls += 1;
    if (init?.signal instanceof AbortSignal) {
      abortSignalsPassed += 1;
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
    return makeGeminiAudioResponse(oneSecondPcm);
  };

  const env = { VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true', GEMINI_API_KEY: 'test-key', GEMINI_VOICE_NAME: 'Aoede' };
  const payload = { text: 'Fold in the washed rice and seal tightly with foil.' };

  const responses = await Promise.all(
    Array.from({ length: 5 }, () => callTts(env, payload, fetchImpl))
  );

  assert.equal(upstreamFetchCalls, 1);
  assert.equal(abortSignalsPassed, 1);
  for (const res of responses) {
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['Content-Type'], 'audio/wav');
    assert.equal(res.headers['Content-Length'], String(expectedWav.length));
    assert.equal(res.headers['Cache-Control'], 'private, max-age=86400');
    assert.equal(res.headers['Access-Control-Allow-Origin'], undefined);
    assert.deepEqual(res.buffer, expectedWav);
  }
  assert.equal(getTtsCacheStats().inFlight, 0);
  assert.equal(getTtsCacheStats().entries, 1);
  assert.equal(getTtsCacheStats().bytes, expectedWav.length);
});

test('POST /api/tts returns HTTP 504 on stalled upstream timeout and cleans up inFlightTts for retries', async () => {
  clearTtsCache();
  let calls = 0;
  const recoveryPcm = Buffer.alloc(960, 0x22);

  const stalledThenHealthyFetch = async (_url, init) => {
    calls += 1;
    assert.ok(init?.signal instanceof AbortSignal, 'Expected AbortSignal on upstream fetch');
    if (calls === 1) {
      return await new Promise((_resolve, reject) => {
        if (init.signal.aborted) {
          reject(init.signal.reason);
          return;
        }
        // Simulate a stalled network socket keeping the event loop alive until aborted
        const stalledSocket = setTimeout(() => {}, 30_000);
        init.signal.addEventListener(
          'abort',
          () => {
            clearTimeout(stalledSocket);
            reject(init.signal.reason);
          },
          { once: true }
        );
      });
    }
    return makeGeminiAudioResponse(recoveryPcm);
  };

  const env = {
    VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true',
    GEMINI_API_KEY: 'test-key',
    GEMINI_TTS_TIMEOUT_MS: '60',
  };
  const payload = { text: 'Simmer the groundnut soup gently until oil rises.' };

  const startedAt = Date.now();
  const [first, second] = await Promise.all([
    callTts(env, payload, stalledThenHealthyFetch),
    callTts(env, payload, stalledThenHealthyFetch),
  ]);
  const elapsedMs = Date.now() - startedAt;

  assert.equal(calls, 1, 'Concurrent callers should share the timed-out in-flight request');
  assert.ok(elapsedMs < 2000, `Expected fast timeout well below 15s, got ${elapsedMs}ms`);

  for (const res of [first, second]) {
    assert.equal(res.statusCode, 504);
    assert.match(res.headers['Content-Type'], /application\/json/);
    const json = JSON.parse(res.buffer.toString('utf8'));
    assert.ok(json.error);
  }
  assert.equal(getTtsCacheStats().inFlight, 0, 'inFlightTts must be cleared after timeout');

  // Subsequent retry must not be blocked and should succeed
  const retry = await callTts(env, payload, stalledThenHealthyFetch);
  assert.equal(calls, 2);
  assert.equal(retry.statusCode, 200);
  assert.equal(retry.buffer.length, 44 + recoveryPcm.length);
});

test('POST /api/tts maps AbortError to HTTP 504 and clears inFlightTts on non-timeout errors', async () => {
  clearTtsCache();
  const env = { VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true', GEMINI_API_KEY: 'test-key' };

  const abortRes = await callTts(
    env,
    { text: 'Abort test phrase' },
    async () => {
      throw new DOMException('Request was aborted', 'AbortError');
    }
  );
  assert.equal(abortRes.statusCode, 504);
  assert.equal(getTtsCacheStats().inFlight, 0);

  let errorAttempts = 0;
  const flakyFetch = async () => {
    errorAttempts += 1;
    if (errorAttempts === 1) {
      return { ok: false, status: 502, text: async () => 'Bad Gateway' };
    }
    return makeGeminiAudioResponse(Buffer.alloc(480, 0x33));
  };

  const failedRes = await callTts(env, { text: 'Retry after upstream 502' }, flakyFetch);
  assert.equal(failedRes.statusCode, 500);
  assert.equal(getTtsCacheStats().inFlight, 0, 'inFlightTts must be cleared after error');

  const retriedRes = await callTts(env, { text: 'Retry after upstream 502' }, flakyFetch);
  assert.equal(errorAttempts, 2);
  assert.equal(retriedRes.statusCode, 200);
});

test('resolveTtsTimeoutMs clamps GEMINI_TTS_TIMEOUT_MS strictly below 15s and synthesizeGeminiSpeech defaults to 5000ms', async () => {
  assert.equal(DEFAULT_TTS_TIMEOUT_MS, 30_000);
  assert.ok(MAX_TTS_TIMEOUT_MS < 15_000);
  assert.equal(resolveTtsTimeoutMs({}), 5000);
  assert.equal(resolveTtsTimeoutMs({ GEMINI_TTS_TIMEOUT_MS: '' }), 5000);
  assert.equal(resolveTtsTimeoutMs({ GEMINI_TTS_TIMEOUT_MS: 'not-a-number' }), 5000);
  assert.equal(resolveTtsTimeoutMs({ GEMINI_TTS_TIMEOUT_MS: '-10' }), 5000);
  assert.equal(resolveTtsTimeoutMs({ GEMINI_TTS_TIMEOUT_MS: '0' }), 5000);
  assert.equal(resolveTtsTimeoutMs({ GEMINI_TTS_TIMEOUT_MS: '2500' }), 2500);
  assert.equal(resolveTtsTimeoutMs({ GEMINI_TTS_TIMEOUT_MS: '15000' }), MAX_TTS_TIMEOUT_MS);
  assert.equal(resolveTtsTimeoutMs({ GEMINI_TTS_TIMEOUT_MS: '999999' }), MAX_TTS_TIMEOUT_MS);

  let receivedSignal = null;
  await synthesizeGeminiSpeech({
    apiKey: 'test-key',
    text: 'Check default AbortSignal',
    fetchImpl: async (_url, init) => {
      receivedSignal = init?.signal;
      return makeGeminiAudioResponse(Buffer.alloc(480, 0x44));
    },
  });
  assert.ok(receivedSignal instanceof AbortSignal);
  assert.equal(receivedSignal.aborted, false);
});

test('ttsCache enforces 16 MiB byte budget across 120 1.44 MB WAV clips and preserves hot LRU keys', async () => {
  clearTtsCache();
  const env = { VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true', GEMINI_API_KEY: 'test-key' };

  // 30-second 24 kHz 16-bit mono PCM = 1,440,000 bytes -> 1,440,044-byte WAV
  const thirtySecondWav = pcmToWavBuffer(Buffer.alloc(1_440_000, 0x05), 24_000);
  const clipBase64 = thirtySecondWav.toString('base64');
  let fetchCalls = 0;

  const mockBigClipFetch = async () => {
    fetchCalls += 1;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [{ inlineData: { data: clipBase64, mimeType: 'audio/wav' } }],
            },
          },
        ],
      }),
    };
  };

  let peakBytes = 0;
  const hotStepText = 'Step 0: Sear the onions and ginger in palm oil.';

  for (let i = 0; i < 120; i += 1) {
    const text = i === 0 ? hotStepText : `Step ${i}: Cook slowly and stir the tomato stew base.`;
    const res = await callTts(env, { text }, mockBigClipFetch);
    assert.equal(res.statusCode, 200);
    assert.equal(res.buffer.length, thirtySecondWav.length);

    // Periodically touch the hot key so LRU recency refresh keeps it from being evicted
    if (i > 0 && i % 5 === 0) {
      const callsBeforeHit = fetchCalls;
      const hitRes = await callTts(env, { text: hotStepText }, mockBigClipFetch);
      assert.equal(hitRes.statusCode, 200);
      assert.equal(fetchCalls, callsBeforeHit, `Expected hot key to remain cached at step ${i}`);
    }

    const stats = getTtsCacheStats();
    peakBytes = Math.max(peakBytes, stats.bytes);
    assert.ok(
      stats.bytes <= TTS_CACHE_MAX_BYTES,
      `Cache bytes ${stats.bytes} exceeded 16 MiB (${TTS_CACHE_MAX_BYTES}) at step ${i}`
    );
    assert.ok(stats.entries <= TTS_CACHE_LIMIT);
  }

  assert.ok(peakBytes <= TTS_CACHE_MAX_BYTES);
  assert.ok(peakBytes > 14 * 1024 * 1024, `Expected cache to utilize near 16 MiB budget, peak was ${peakBytes}`);

  // Hot key must still be cached at the end; a cold early key (Step 1) must have been evicted
  const callsBeforeHotCheck = fetchCalls;
  await callTts(env, { text: hotStepText }, mockBigClipFetch);
  assert.equal(fetchCalls, callsBeforeHotCheck, 'Hot key should remain a cache hit after 120 inserts');

  const callsBeforeColdCheck = fetchCalls;
  await callTts(env, { text: 'Step 1: Cook slowly and stir the tomato stew base.' }, mockBigClipFetch);
  assert.equal(fetchCalls, callsBeforeColdCheck + 1, 'Cold key should have been evicted');
});

test('ttsCache skips caching buffers larger than 16 MiB and enforces 120-entry cap for small clips', async () => {
  clearTtsCache();
  const env = { VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true', GEMINI_API_KEY: 'test-key' };

  // Seed one normal clip
  const smallPcm = Buffer.alloc(480, 0x07);
  const smallFetch = async () => makeGeminiAudioResponse(smallPcm);
  const seedRes = await callTts(env, { text: 'Small seed clip' }, smallFetch);
  assert.equal(seedRes.statusCode, 200);
  const statsBeforeOversized = getTtsCacheStats();
  assert.equal(statsBeforeOversized.entries, 1);

  // Oversized clip (> 16 MiB) should be returned with 200 but not stored or evict existing entries
  const oversizedWav = pcmToWavBuffer(Buffer.alloc(TTS_CACHE_MAX_BYTES + 1024, 0x09), 24_000);
  const oversizedBase64 = oversizedWav.toString('base64');
  let oversizedCalls = 0;
  const oversizedFetch = async () => {
    oversizedCalls += 1;
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            content: {
              parts: [{ inlineData: { data: oversizedBase64, mimeType: 'audio/wav' } }],
            },
          },
        ],
      }),
    };
  };

  const overRes1 = await callTts(env, { text: 'Oversized audio clip' }, oversizedFetch);
  assert.equal(overRes1.statusCode, 200);
  assert.equal(overRes1.buffer.length, oversizedWav.length);
  assert.deepEqual(getTtsCacheStats(), statsBeforeOversized);

  // Second request for oversized clip hits upstream again because it was skipped from cache
  const overRes2 = await callTts(env, { text: 'Oversized audio clip' }, oversizedFetch);
  assert.equal(overRes2.statusCode, 200);
  assert.equal(oversizedCalls, 2);

  // Entry-count cap of 120 still applies for small clips
  clearTtsCache();
  for (let i = 0; i < TTS_CACHE_LIMIT + 15; i += 1) {
    const res = await callTts(env, { text: `Small clip ${i}` }, smallFetch);
    assert.equal(res.statusCode, 200);
  }
  const finalStats = getTtsCacheStats();
  assert.equal(finalStats.entries, TTS_CACHE_LIMIT);
  assert.equal(finalStats.bytes, TTS_CACHE_LIMIT * (44 + smallPcm.length));
});
