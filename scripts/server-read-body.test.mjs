import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import http from 'node:http';
import { PassThrough, Readable } from 'node:stream';
import { test } from 'node:test';
import { handleApiRequest } from '../server/handler.mjs';

const TTS_ENV = {
  VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true',
  GEMINI_API_KEY: 'test-gemini-key',
  GEMINI_VOICE_NAME: 'Aoede',
};

function createMockResponse() {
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
  return {
    res,
    result() {
      const buffer = Buffer.concat(chunks);
      let json = null;
      try {
        json = JSON.parse(buffer.toString('utf8'));
      } catch {
        json = null;
      }
      return { statusCode, headers, buffer, json };
    },
  };
}

function createMockTtsFetch(captured) {
  const fakePcm = Buffer.alloc(64, 0).toString('base64');
  return async (_url, init) => {
    const payload = JSON.parse(init.body);
    captured.push(payload.contents[0].parts[0].text);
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
  };
}

test('chunked POST /api/tts exceeding 1,000,000 bytes returns 413, closes connection, and stops buffering immediately', async () => {
  const req = new PassThrough();
  req.method = 'POST';
  req.url = '/api/tts';
  req.headers = { 'content-type': 'application/json', 'transfer-encoding': 'chunked' };

  const mock = createMockResponse();
  const handlePromise = handleApiRequest(req, mock.res, { env: TTS_ENV });

  // Stream 1.1 MB in 50 KB chunks to exceed the 1,000,000-byte limit.
  for (let i = 0; i < 22; i++) {
    if (req.destroyed) break;
    req.write(Buffer.alloc(50_000, 0x61));
  }

  await handlePromise;
  const { statusCode, headers, json } = mock.result();

  assert.equal(statusCode, 413);
  assert.equal(headers.Connection, 'close');
  assert.deepEqual(json, { error: 'Payload too large' });
  assert.equal(req.destroyed, true);
  assert.equal(req.listenerCount('data'), 0);

  // Simulate a client continuing to send 500 KB after 413: must not buffer or emit an unhandled error.
  let post413Events = 0;
  req.on('data', () => {
    post413Events += 1;
  });
  for (let i = 0; i < 10; i++) {
    req.write(Buffer.alloc(50_000, 0x62));
  }
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(post413Events, 0);
});

test('real Node HTTP server returns HTTP 413 with Connection: close for oversized chunked upload', async () => {
  const server = http.createServer((req, res) => {
    void handleApiRequest(req, res, { env: TTS_ENV });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const response = await new Promise((resolve, reject) => {
      const clientReq = http.request(
        {
          host: '127.0.0.1',
          port,
          method: 'POST',
          path: '/api/tts',
          headers: {
            'Content-Type': 'application/json',
            'Transfer-Encoding': 'chunked',
          },
        },
        (res) => {
          const chunks = [];
          res.on('data', (chunk) => chunks.push(chunk));
          res.on('end', () => {
            resolve({
              statusCode: res.statusCode,
              connection: res.headers.connection,
              body: JSON.parse(Buffer.concat(chunks).toString('utf8')),
            });
          });
        }
      );
      clientReq.on('error', (err) => {
        // Ignore EPIPE/ECONNRESET if the server closes the socket after sending 413.
        if (err.code !== 'EPIPE' && err.code !== 'ECONNRESET') reject(err);
      });
      for (let i = 0; i < 22; i++) {
        clientReq.write(Buffer.alloc(50_000, 0x61));
      }
      clientReq.end();
    });

    assert.equal(response.statusCode, 413);
    assert.equal(response.connection, 'close');
    assert.deepEqual(response.body, { error: 'Payload too large' });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('oversized Content-Length header is rejected upfront before reading the request stream', async () => {
  let reads = 0;
  const req = new Readable({
    read() {
      reads += 1;
      this.push(Buffer.from('{"text":"never read"}'));
      this.push(null);
    },
  });
  req.method = 'POST';
  req.url = '/api/tts';
  req.headers = { 'content-type': 'application/json', 'content-length': '1000001' };

  const mock = createMockResponse();
  await handleApiRequest(req, mock.res, { env: TTS_ENV });
  const { statusCode, headers, json } = mock.result();

  assert.equal(statusCode, 413);
  assert.equal(headers.Connection, 'close');
  assert.deepEqual(json, { error: 'Payload too large' });
  assert.equal(reads, 0);
});

test('pre-populated req.body enforces the 1,000,000-byte limit for Buffer, string, and object payloads', async () => {
  // Multi-byte UTF-8 string: 350,000 * 3 bytes = 1,050,000 bytes (> 1,000,000 bytes) even though .length is 350,012.
  const multiByteUtf8String = JSON.stringify({ text: 'ɛ'.repeat(550_000) });
  assert.ok(multiByteUtf8String.length < 1_000_000);
  assert.ok(Buffer.byteLength(multiByteUtf8String, 'utf8') > 1_000_000);

  const oversizedBodies = [
    Buffer.alloc(1_000_001, 0x61),
    multiByteUtf8String,
    { text: 'x'.repeat(1_000_001) },
  ];

  for (const body of oversizedBodies) {
    const mock = createMockResponse();
    await handleApiRequest({ method: 'POST', url: '/api/tts', body }, mock.res, { env: TTS_ENV });
    const { statusCode, headers, json } = mock.result();
    assert.equal(statusCode, 413);
    assert.equal(headers.Connection, 'close');
    assert.deepEqual(json, { error: 'Payload too large' });
  }

  // Empty pre-populated string and Buffer bodies resolve to {} and reach normal route validation (400 empty text).
  for (const body of ['', Buffer.alloc(0)]) {
    const mock = createMockResponse();
    await handleApiRequest({ method: 'POST', url: '/api/tts', body }, mock.res, { env: TTS_ENV });
    assert.equal(mock.result().statusCode, 400);
  }
});

test('valid multi-byte UTF-8 JSON split across Buffer chunks decodes cleanly', async () => {
  const text = 'Va ɖu nu — ɛyɛ dɛ! 🍲';
  const payload = Buffer.from(JSON.stringify({ text }), 'utf8');

  // Split directly inside the 2-byte 'ɖ' (0xc9 0x96) and 4-byte '🍲' (0xf0 0x9f 0x8d 0xb2) sequences.
  const splitAtD = payload.indexOf(Buffer.from('ɖ', 'utf8')) + 1;
  const splitAtEmoji = payload.indexOf(Buffer.from('🍲', 'utf8')) + 2;
  assert.ok(splitAtD > 0 && splitAtEmoji > splitAtD);

  const req = Readable.from([
    payload.subarray(0, splitAtD),
    payload.subarray(splitAtD, splitAtEmoji),
    payload.subarray(splitAtEmoji),
  ]);
  req.method = 'POST';
  req.url = '/api/tts';
  req.headers = { 'content-type': 'application/json' };

  const captured = [];
  const mock = createMockResponse();
  await handleApiRequest(req, mock.res, {
    env: TTS_ENV,
    fetchImpl: createMockTtsFetch(captured),
  });

  const { statusCode, headers } = mock.result();
  assert.equal(statusCode, 200);
  assert.equal(headers['Content-Type'], 'audio/wav');
  assert.deepEqual(captured, [text]);
});

test('streaming byte limit measures UTF-8 bytes rather than UTF-16 code units and allows exact 1,000,000-byte bodies', async () => {
  // Multi-byte UTF-8 stream: ~600,000 chars, ~1,200,000 bytes -> must return 413.
  const multiBytePayload = Buffer.from(JSON.stringify({ text: 'ɖ'.repeat(600_000) }), 'utf8');
  assert.ok(multiBytePayload.byteLength > 1_000_000);
  const oversizedReq = Readable.from([
    multiBytePayload.subarray(0, 600_000),
    multiBytePayload.subarray(600_000),
  ]);
  oversizedReq.method = 'POST';
  oversizedReq.url = '/api/tts';
  oversizedReq.headers = { 'content-type': 'application/json' };

  const oversizedMock = createMockResponse();
  await handleApiRequest(oversizedReq, oversizedMock.res, { env: TTS_ENV });
  assert.equal(oversizedMock.result().statusCode, 413);

  // Exact 1,000,000-byte valid JSON payload -> must not return 413 (reaches route validation 400).
  const prefix = '{"text":"ok","pad":"';
  const suffix = '"}';
  const exactPayload = Buffer.from(
    prefix + 'a'.repeat(1_000_000 - prefix.length - suffix.length) + suffix,
    'utf8'
  );
  assert.equal(exactPayload.byteLength, 1_000_000);
  const exactReq = Readable.from([exactPayload.subarray(0, 500_000), exactPayload.subarray(500_000)]);
  exactReq.method = 'POST';
  exactReq.url = '/api/tts';
  exactReq.headers = { 'content-type': 'application/json' };

  const captured = [];
  const exactMock = createMockResponse();
  await handleApiRequest(exactReq, exactMock.res, {
    env: TTS_ENV,
    fetchImpl: createMockTtsFetch(captured),
  });
  assert.equal(exactMock.result().statusCode, 200);
  assert.deepEqual(captured, ['ok']);
});

test('EventEmitter-only request mock detaches data listener and returns 413 on overflow', async () => {
  const req = new EventEmitter();
  req.method = 'POST';
  req.url = '/api/tts';
  req.headers = { 'content-type': 'application/json' };

  const mock = createMockResponse();
  const handlePromise = handleApiRequest(req, mock.res, { env: TTS_ENV });

  // Wait a microtask for readBody to attach listeners.
  await Promise.resolve();
  req.emit('data', Buffer.alloc(600_000, 0x61));
  req.emit('data', Buffer.alloc(500_000, 0x62));

  await handlePromise;
  const { statusCode, headers } = mock.result();

  assert.equal(statusCode, 413);
  assert.equal(headers.Connection, 'close');
  assert.equal(req.listenerCount('data'), 0);
});
