import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer as createViteServer } from 'vite';
import { handleApiRequest, hashTtsCacheKey } from '../server/handler.mjs';

const SUPABASE_ENV = {
  NODE_ENV: 'production',
  VERCEL: '1',
  VERCEL_URL: 'vadunu-preview.vercel.app',
  GEMINI_API_KEY: 'dummy-local-test-key',
  VA_DUNU_ENABLE_LIVE_TTS: 'true',
  SUPABASE_URL: 'https://vadunuproject.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key_123',
};

const VALID_JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMTExMTExMS0xMTExLTExMTEtMTExMS0xMTExMTExMTExMTEifQ.signature123';

function invokeHandler(req, options = {}) {
  let statusCode = 0;
  let headers = {};
  const chunks = [];
  const res = {
    writeHead(code, hdrs = {}) {
      statusCode = code;
      headers = hdrs;
    },
    end(chunk) {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    },
  };
  return handleApiRequest(req, res, options).then(() => {
    const buffer = Buffer.concat(chunks);
    const contentType = String(headers['Content-Type'] || '');
    const json = contentType.includes('application/json') ? JSON.parse(buffer.toString('utf8')) : null;
    return { statusCode, headers, buffer, json };
  });
}

function makeSupabaseUserResponse(status = 200) {
  return {
    ok: status === 200,
    status,
    json: async () =>
      status === 200
        ? {
            id: '11111111-1111-1111-1111-111111111111',
            aud: 'authenticated',
            role: 'authenticated',
            is_anonymous: false,
            email_confirmed_at: '2026-01-01T00:00:00Z',
          }
        : { error: 'invalid_token' },
  };
}

function makeGeminiAudioResponse() {
  const fakePcm = Buffer.alloc(160, 0).toString('base64');
  return {
    ok: true,
    status: 200,
    json: async () => ({
      candidates: [
        {
          content: {
            parts: [{ inlineData: { data: fakePcm, mimeType: 'audio/L16;codec=pcm;rate=24000' } }],
          },
        },
      ],
    }),
  };
}

test('POST /api/tts returns 503 with zero upstream calls when VA_DUNU_ENABLE_LIVE_TTS is not enabled in production', async () => {
  let upstreamCalls = 0;
  const fetchImpl = async () => {
    upstreamCalls += 1;
    return makeGeminiAudioResponse();
  };

  const res = await invokeHandler(
    {
      method: 'POST',
      url: '/api/tts',
      headers: { Origin: 'https://untrusted.example' },
      body: { text: 'hello', style: 'a'.repeat(50000) },
    },
    {
      env: {
        NODE_ENV: 'production',
        VERCEL: '1',
        GEMINI_API_KEY: 'dummy-local-test-key',
      },
      fetchImpl,
    }
  );

  assert.equal(res.statusCode, 503);
  assert.equal(res.headers['Access-Control-Allow-Origin'], undefined);
  assert.equal(upstreamCalls, 0);

  const health = await invokeHandler(
    { method: 'GET', url: '/api/health', headers: { Origin: 'https://untrusted.example' } },
    {
      env: {
        NODE_ENV: 'production',
        VERCEL: '1',
        GEMINI_API_KEY: 'dummy-local-test-key',
      },
    }
  );
  assert.equal(health.statusCode, 200);
  assert.equal(health.json.geminiTtsEnabled, false);
  assert.equal(health.json.geminiTtsAuthRequired, true);
  assert.equal(health.headers['Access-Control-Allow-Origin'], undefined);
});

test('POST /api/tts requires verified Supabase Bearer token when enabled in production and enforces origin and style limits', async () => {
  let geminiCalls = 0;
  let authCalls = 0;

  const fetchImpl = async (url) => {
    const target = String(url);
    if (target.includes('/auth/v1/user')) {
      authCalls += 1;
      return makeSupabaseUserResponse(200);
    }
    geminiCalls += 1;
    return makeGeminiAudioResponse();
  };

  // 1. Missing Authorization header on trusted origin -> 401, 0 upstream Gemini calls
  const noAuth = await invokeHandler(
    {
      method: 'POST',
      url: '/api/tts',
      headers: { Origin: 'https://vadunu-preview.vercel.app' },
      body: { text: 'hello', style: 'a'.repeat(50000) },
    },
    { env: SUPABASE_ENV, fetchImpl }
  );
  assert.equal(noAuth.statusCode, 401);
  assert.equal(noAuth.headers['Access-Control-Allow-Origin'], 'https://vadunu-preview.vercel.app');
  assert.equal(geminiCalls, 0);
  assert.equal(authCalls, 0);

  // 2. Invalid Bearer token -> 401, 0 upstream Gemini calls
  const invalidAuth = await invokeHandler(
    {
      method: 'POST',
      url: '/api/tts',
      headers: {
        Origin: 'https://vadunu-preview.vercel.app',
        Authorization: `Bearer ${VALID_JWT}`,
      },
      body: { text: 'hello' },
    },
    {
      env: SUPABASE_ENV,
      fetchImpl: async (url) => {
        if (String(url).includes('/auth/v1/user')) return makeSupabaseUserResponse(401);
        geminiCalls += 1;
        return makeGeminiAudioResponse();
      },
    }
  );
  assert.equal(invalidAuth.statusCode, 401);
  assert.equal(geminiCalls, 0);

  // 3. Valid Bearer token from untrusted Origin -> 403, no wildcard CORS, 0 auth calls, 0 Gemini calls
  const untrustedOrigin = await invokeHandler(
    {
      method: 'POST',
      url: '/api/tts',
      headers: {
        Origin: 'https://untrusted.example',
        Authorization: `Bearer ${VALID_JWT}`,
      },
      body: { text: 'hello' },
    },
    { env: SUPABASE_ENV, fetchImpl }
  );
  assert.equal(untrustedOrigin.statusCode, 403);
  assert.equal(untrustedOrigin.headers['Access-Control-Allow-Origin'], undefined);
  assert.equal(authCalls, 0);
  assert.equal(geminiCalls, 0);

  // 4. Valid Bearer token + trusted Origin + oversized style -> 400, 0 Gemini calls
  const oversizedStyle = await invokeHandler(
    {
      method: 'POST',
      url: '/api/tts',
      headers: {
        Origin: 'https://vadunu-preview.vercel.app',
        Authorization: `Bearer ${VALID_JWT}`,
      },
      body: { text: 'hello', style: 'a'.repeat(50000) },
    },
    { env: SUPABASE_ENV, fetchImpl }
  );
  assert.equal(oversizedStyle.statusCode, 400);
  assert.equal(oversizedStyle.headers['Access-Control-Allow-Origin'], 'https://vadunu-preview.vercel.app');
  assert.equal(oversizedStyle.headers.Vary, 'Origin');
  assert.equal(geminiCalls, 0);

  // 5. Valid Bearer token + trusted Origin + valid style -> 200, private cache, allowlisted CORS
  const validRes = await invokeHandler(
    {
      method: 'POST',
      url: '/api/tts',
      headers: {
        Origin: 'https://vadunu-preview.vercel.app',
        Authorization: `Bearer ${VALID_JWT}`,
      },
      body: { text: 'Akwaaba to Va Dunu', style: 'warm home cook guidance' },
    },
    { env: SUPABASE_ENV, fetchImpl }
  );
  assert.equal(validRes.statusCode, 200);
  assert.equal(validRes.headers['Content-Type'], 'audio/wav');
  assert.equal(validRes.headers['Cache-Control'], 'private, max-age=86400');
  assert.equal(validRes.headers['Access-Control-Allow-Origin'], 'https://vadunu-preview.vercel.app');
  assert.equal(validRes.headers.Vary, 'Origin');
  assert.equal(geminiCalls, 1);

  // 5b. VERCEL_BRANCH_URL origin is allowed and normalized
  const branchEnv = {
    ...SUPABASE_ENV,
    VERCEL_BRANCH_URL: 'vadunu-git-feature.vercel.app',
  };
  const branchPreflight = await invokeHandler(
    {
      method: 'OPTIONS',
      url: '/api/tts',
      headers: { Origin: 'https://vadunu-git-feature.vercel.app' },
    },
    { env: branchEnv }
  );
  assert.equal(branchPreflight.statusCode, 204);
  assert.equal(branchPreflight.headers['Access-Control-Allow-Origin'], 'https://vadunu-git-feature.vercel.app');

  // 5c. VA_DUNU_STAGING_* env vars must NOT activate public /api/tts auth
  const stagingOnlyEnv = {
    VERCEL_ENV: 'preview',
    VERCEL_URL: 'vadunu-preview.vercel.app',
    VA_DUNU_ENABLE_LIVE_TTS: 'true',
    GEMINI_API_KEY: 'test-gemini-key',
    VA_DUNU_STAGING_AUTH_URL: 'https://example-staging.supabase.co',
    VA_DUNU_STAGING_PUBLISHABLE_KEY: 'sb_publishable_staging_only',
  };
  const stagingRes = await invokeHandler(
    {
      method: 'POST',
      url: '/api/tts',
      headers: {
        Origin: 'https://vadunu-preview.vercel.app',
        Authorization: `Bearer ${VALID_JWT}`,
      },
      body: { text: 'hello' },
    },
    { env: stagingOnlyEnv, fetchImpl }
  );
  assert.equal(stagingRes.statusCode, 503);
  const stagingHealth = await invokeHandler(
    { method: 'GET', url: '/api/health' },
    { env: stagingOnlyEnv, fetchImpl }
  );
  assert.equal(stagingHealth.json.geminiTtsEnabled, false);

  // 5d. Malformed SUPABASE_URL must synchronously disable live TTS (503 + health false)
  const badUrlRes = await invokeHandler(
    { method: 'POST', url: '/api/tts', headers: { Origin: 'https://vadunu-preview.vercel.app' }, body: { text: 'hello' } },
    { env: { ...SUPABASE_ENV, SUPABASE_URL: 'http://insecure.example' }, fetchImpl }
  );
  assert.equal(badUrlRes.statusCode, 503);
  const badUrlHealth = await invokeHandler(
    { method: 'GET', url: '/api/health' },
    { env: { ...SUPABASE_ENV, SUPABASE_URL: 'http://insecure.example' }, fetchImpl }
  );
  assert.equal(badUrlHealth.json.geminiTtsEnabled, false);

  // 6. Health reports live TTS enabled + auth required
  const health = await invokeHandler(
    { method: 'GET', url: '/api/health', headers: { Origin: 'https://vadunu-preview.vercel.app' } },
    { env: SUPABASE_ENV, fetchImpl }
  );
  assert.equal(health.statusCode, 200);
  assert.equal(health.json.geminiTtsEnabled, true);
  assert.equal(health.json.geminiTtsAuthRequired, true);
});

test('OPTIONS preflight and localDemo reject untrusted origins and oversized style, and hash ttsCache keys with SHA-256', async () => {
  const untrustedPreflight = await invokeHandler(
    { method: 'OPTIONS', url: '/api/tts', headers: { Origin: 'https://untrusted.example' } },
    { env: SUPABASE_ENV }
  );
  assert.equal(untrustedPreflight.statusCode, 403);
  assert.equal(untrustedPreflight.headers['Access-Control-Allow-Origin'], undefined);

  const trustedPreflight = await invokeHandler(
    { method: 'OPTIONS', url: '/api/tts', headers: { Origin: 'https://vadunu-preview.vercel.app' } },
    { env: SUPABASE_ENV }
  );
  assert.equal(trustedPreflight.statusCode, 204);
  assert.equal(trustedPreflight.headers['Access-Control-Allow-Origin'], 'https://vadunu-preview.vercel.app');
  assert.equal(trustedPreflight.headers.Vary, 'Origin');

  let localGeminiCalls = 0;
  const localOversized = await invokeHandler(
    {
      method: 'POST',
      url: '/api/tts',
      headers: { Origin: 'http://localhost:5173' },
      body: { text: 'hello', style: 's'.repeat(161) },
    },
    {
      env: { VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true', GEMINI_API_KEY: 'local-key' },
      fetchImpl: async () => {
        localGeminiCalls += 1;
        return makeGeminiAudioResponse();
      },
    }
  );
  assert.equal(localOversized.statusCode, 400);
  assert.equal(localOversized.headers['Access-Control-Allow-Origin'], 'http://localhost:5173');
  assert.equal(localGeminiCalls, 0);

  const key = hashTtsCacheKey({
    model: 'gemini-3.8-flash-lite-tts',
    voiceRef: 'Aoede',
    style: 'warm home cook guidance',
    text: 'hello',
  });
  assert.match(key, /^[0-9a-f]{64}$/);
});

test('voiceEngine skips Tier 2 /api/tts when unauthenticated and attaches Bearer token when authenticated', async () => {
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });
  const prevWindow = globalThis.window;
  const prevFetch = globalThis.fetch;
  const prevAudio = globalThis.Audio;
  const prevCreateObjectURL = globalThis.URL.createObjectURL;

  try {
    const voiceEngine = await vite.ssrLoadModule('/packages/core/src/utils/voiceEngine.ts');
    const spokenUtterances = [];
    const fetchCalls = [];

    globalThis.window = {
      speechSynthesis: {
        getVoices: () => [{ name: 'Microsoft Sonia Online (Natural)', lang: 'en-GB', voiceURI: 'sonia' }],
        speak: (u) => {
          spokenUtterances.push(u.text);
          u.onend?.();
        },
        cancel: () => {},
      },
    };
    globalThis.SpeechSynthesisUtterance = class {
      constructor(text) {
        this.text = text;
      }
    };
    globalThis.Audio = class {
      constructor(src) {
        this.src = src;
      }
      play() {
        queueMicrotask(() => this.onended?.());
        return Promise.resolve();
      }
      pause() {}
    };
    globalThis.URL.createObjectURL = () => 'blob:test-audio';
    globalThis.fetch = async (url, init) => {
      fetchCalls.push({ url: String(url), init });
      return new Response(new Uint8Array([82, 73, 70, 70]), {
        status: 200,
        headers: { 'content-type': 'audio/wav' },
      });
    };

    // Anonymous visitor: liveTtsEnabled=true, auth required, no token -> skips /api/tts, uses Tier 3
    voiceEngine.configureVoiceEngine({
      apiBaseUrl: '/api',
      liveTtsEnabled: true,
      liveTtsAuthRequired: true,
      authToken: null,
    });
    assert.equal(voiceEngine.getVoiceEngineStatus('missing-clip-id').mode, 'neural-device');

    await new Promise((resolve) => {
      voiceEngine.speakPronunciation('Stir the stew gently', {
        onEnd: resolve,
      });
    });
    assert.equal(fetchCalls.length, 0);
    assert.ok(spokenUtterances.length >= 1);

    // Authenticated user: attaches Authorization: Bearer <token> to /api/tts
    voiceEngine.configureVoiceEngine({
      apiBaseUrl: '/api',
      liveTtsEnabled: true,
      liveTtsAuthRequired: true,
      getAuthToken: async () => VALID_JWT,
    });
    assert.equal(voiceEngine.getVoiceEngineStatus('missing-clip-id').mode, 'gemini-live');

    let startedSource = null;
    await new Promise((resolve) => {
      voiceEngine.speakPronunciation('Akwaaba friend', {
        onStart: (source) => {
          startedSource = source;
        },
        onEnd: resolve,
      });
    });
    assert.equal(fetchCalls.length, 1);
    assert.equal(fetchCalls[0].url, '/api/tts');
    assert.equal(fetchCalls[0].init.headers.Authorization, `Bearer ${VALID_JWT}`);
    assert.equal(startedSource, 'gemini-live');
  } finally {
    globalThis.window = prevWindow;
    globalThis.fetch = prevFetch;
    globalThis.Audio = prevAudio;
    globalThis.URL.createObjectURL = prevCreateObjectURL;
    await vite.close();
  }
});
