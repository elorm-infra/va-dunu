import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { createServer } from 'vite';
import { jsonResponse, readBoundedJson } from '../server/fetchJson.ts';
import { createProtectedTableHttp } from '../qualification/shared-table/protectedTableHttp.ts';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());
const { createServiceLifecycleFixture } = await vite.ssrLoadModule('/qualification/hosting/service-lifecycle-fixture.ts');
const { createServiceFollowupFixture } = await vite.ssrLoadModule('/qualification/hosting/service-followup-fixture.ts');
const { createAmendmentFixture } = await vite.ssrLoadModule('/qualification/hosting/profile-amendment-fixture.ts');

function chunkedRequest(chunks, headers = { 'content-type': 'application/json' }) {
  let index = 0;
  let canceled = false;
  const stream = new ReadableStream({
    pull(controller) {
      if (index >= chunks.length) {
        controller.close();
        return;
      }
      controller.enqueue(chunks[index++]);
    },
    cancel() {
      canceled = true;
    },
  });
  const request = new Request('https://example.invalid/test', {
    method: 'POST',
    headers,
    body: stream,
    duplex: 'half',
  });
  return { request, wasCanceled: () => canceled };
}

test('readBoundedJson enforces exact maxBytes boundary and cancels stream on overflow', async () => {
  const exactText = JSON.stringify({ pad: 'a'.repeat(18) });
  assert.equal(Buffer.byteLength(exactText, 'utf8'), 28);
  const okRes = await readBoundedJson(
    new Request('https://example.invalid/ok', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: exactText,
    }),
    { maxBytes: 28, contentTypeMode: 'normalized' },
  );
  assert.deepEqual(okRes, { ok: true, value: { pad: 'a'.repeat(18) } });

  const encoder = new TextEncoder();
  const { request, wasCanceled } = chunkedRequest([
    encoder.encode('{"pad":"' + 'a'.repeat(15)),
    encoder.encode('b'.repeat(20) + '"}'),
  ]);
  const overRes = await readBoundedJson(request, { maxBytes: 28, contentTypeMode: 'normalized' });
  assert.deepEqual(overRes, { ok: false, reason: 'too-large' });
  assert.equal(wasCanceled(), true);
  assert.equal(request.body.locked, false);
});

test('readBoundedJson decodes multi-byte UTF-8 split across chunks and measures bytes', async () => {
  const text = 'Va ɖu nu — ɛyɛ dɛ! 🍲';
  const payload = Buffer.from(JSON.stringify({ text }), 'utf8');
  const splitD = payload.indexOf(Buffer.from('ɖ', 'utf8')) + 1;
  const splitEmoji = payload.indexOf(Buffer.from('🍲', 'utf8')) + 2;
  assert.ok(splitD > 0 && splitEmoji > splitD);

  const { request } = chunkedRequest([
    payload.subarray(0, splitD),
    payload.subarray(splitD, splitEmoji),
    payload.subarray(splitEmoji),
  ]);
  const result = await readBoundedJson(request, {
    maxBytes: payload.byteLength,
    contentTypeMode: 'normalized',
  });
  assert.deepEqual(result, { ok: true, value: { text } });

  // Byte length exceeds maxBytes even though JS string length would fit.
  const utf8Heavy = JSON.stringify({ t: 'ɖ'.repeat(10) });
  assert.ok(utf8Heavy.length < Buffer.byteLength(utf8Heavy, 'utf8'));
  const tooLarge = await readBoundedJson(
    new Response(utf8Heavy, { headers: { 'content-type': 'application/json' } }),
    { maxBytes: utf8Heavy.length, contentTypeMode: 'normalized' },
  );
  assert.deepEqual(tooLarge, { ok: false, reason: 'too-large' });
});

test('readBoundedJson rejects invalid UTF-8 and malformed JSON with invalid-json', async () => {
  const badUtf8 = new Response(new Uint8Array([0x7b, 0x22, 0xff, 0x22, 0x7d]), {
    headers: { 'content-type': 'application/json' },
  });
  assert.deepEqual(
    await readBoundedJson(badUtf8, { maxBytes: 128, contentTypeMode: 'normalized' }),
    { ok: false, reason: 'invalid-json' },
  );

  const truncatedUtf8 = new Response(new Uint8Array([0x7b, 0xc9]), {
    headers: { 'content-type': 'application/json' },
  });
  assert.deepEqual(
    await readBoundedJson(truncatedUtf8, { maxBytes: 128, contentTypeMode: 'normalized' }),
    { ok: false, reason: 'invalid-json' },
  );

  const badJson = new Response('{not valid json', {
    headers: { 'content-type': 'application/json' },
  });
  assert.deepEqual(
    await readBoundedJson(badJson, { maxBytes: 128, contentTypeMode: 'normalized' }),
    { ok: false, reason: 'invalid-json' },
  );
});

test('readBoundedJson respects contentTypeMode exact, trimmed, and normalized', async () => {
  const make = (ct) => new Response('{"ok":true}', { headers: ct === null ? {} : { 'content-type': ct } });

  for (const [header, exact, trimmed, normalized] of [
    ['application/json', true, true, true],
    ['application/json; charset=utf-8', true, true, true],
    [' application/json ; charset=utf-8', false, true, true],
    ['Application/JSON', false, false, true],
    [' Application/JSON ; charset=utf-8', false, false, true],
    ['text/plain', false, false, false],
    [null, false, false, false],
  ]) {
    assert.equal((await readBoundedJson(make(header), { maxBytes: 64, contentTypeMode: 'exact' })).ok, exact, `exact: ${header}`);
    assert.equal((await readBoundedJson(make(header), { maxBytes: 64, contentTypeMode: 'trimmed' })).ok, trimmed, `trimmed: ${header}`);
    assert.equal((await readBoundedJson(make(header), { maxBytes: 64, contentTypeMode: 'normalized' })).ok, normalized, `normalized: ${header}`);
  }

  const badCt = await readBoundedJson(make('text/plain'), { maxBytes: 64, contentTypeMode: 'normalized' });
  assert.deepEqual(badCt, { ok: false, reason: 'content-type' });
});

test('readBoundedJson detects missing-body', async () => {
  const noBodyResponse = new Response(null, { headers: { 'content-type': 'application/json' } });
  assert.deepEqual(
    await readBoundedJson(noBodyResponse, { maxBytes: 64, contentTypeMode: 'normalized' }),
    { ok: false, reason: 'missing-body' },
  );

  const getRequest = new Request('https://example.invalid/empty', {
    method: 'GET',
    headers: { 'content-type': 'application/json' },
  });
  assert.deepEqual(
    await readBoundedJson(getRequest, { maxBytes: 64, contentTypeMode: 'normalized' }),
    { ok: false, reason: 'missing-body' },
  );
});

test('readBoundedJson checkContentLength rejects oversized or malformed headers before reading stream', async () => {
  for (const contentLength of ['65', 'not-a-number', '-1', '10.5']) {
    let pulls = 0;
    const stream = new ReadableStream({
      pull(controller) {
        pulls++;
        controller.enqueue(new TextEncoder().encode('{"ok":true}'));
        controller.close();
      },
    }, { highWaterMark: 0 });
    const res = new Response(stream, {
      headers: { 'content-type': 'application/json', 'content-length': contentLength },
    });
    const result = await readBoundedJson(res, {
      maxBytes: 64,
      contentTypeMode: 'normalized',
      checkContentLength: true,
    });
    assert.deepEqual(result, { ok: false, reason: 'too-large' });
    assert.equal(pulls, 0, `stream should not be read for content-length=${contentLength}`);
    assert.equal(res.bodyUsed, false);
    await stream.cancel();
  }

  // When checkContentLength is omitted/false, a bogus content-length does not block a valid small body.
  const ignoredRes = new Response('{"ok":true}', {
    headers: { 'content-type': 'application/json', 'content-length': '999999' },
  });
  assert.deepEqual(
    await readBoundedJson(ignoredRes, { maxBytes: 64, contentTypeMode: 'normalized' }),
    { ok: true, value: { ok: true } },
  );
});

test('readBoundedJson enforces AbortSignal timeout, cancels stream, and releases lock', async () => {
  // Pre-aborted signal
  let preCanceled = false;
  const preStream = new ReadableStream({
    pull() {},
    cancel() {
      preCanceled = true;
    },
  });
  const preRes = new Response(preStream, { headers: { 'content-type': 'application/json' } });
  const preResult = await readBoundedJson(preRes, {
    maxBytes: 64,
    contentTypeMode: 'normalized',
    signal: AbortSignal.abort(),
  });
  assert.deepEqual(preResult, { ok: false, reason: 'timeout' });
  assert.equal(preCanceled, true);
  assert.equal(preRes.body.locked, false);

  // Mid-stream abort
  let midCanceled = false;
  const controller = new AbortController();
  const midStream = new ReadableStream({
    start(ctrl) {
      ctrl.enqueue(new TextEncoder().encode('{"partial":'));
    },
    pull() {
      // Never completes; triggers timeout
    },
    cancel() {
      midCanceled = true;
    },
  });
  const midRes = new Response(midStream, { headers: { 'content-type': 'application/json' } });
  const pending = readBoundedJson(midRes, {
    maxBytes: 64,
    contentTypeMode: 'normalized',
    signal: controller.signal,
  });
  setTimeout(() => controller.abort(), 10);
  const midResult = await pending;
  assert.deepEqual(midResult, { ok: false, reason: 'timeout' });
  assert.equal(midCanceled, true);
  assert.equal(midRes.body.locked, false);
});

test('readBoundedJson requirePlainObject validates plain objects only', async () => {
  for (const raw of ['null', '[]', '"text"', '42', 'true']) {
    const res = new Response(raw, { headers: { 'content-type': 'application/json' } });
    assert.deepEqual(
      await readBoundedJson(res, { maxBytes: 64, contentTypeMode: 'normalized', requirePlainObject: true }),
      { ok: false, reason: 'not-object' },
      `requirePlainObject should reject ${raw}`,
    );

    const resLoose = new Response(raw, { headers: { 'content-type': 'application/json' } });
    assert.deepEqual(
      await readBoundedJson(resLoose, { maxBytes: 64, contentTypeMode: 'normalized' }),
      { ok: true, value: JSON.parse(raw) },
    );
  }

  const objRes = new Response('{"a":1}', { headers: { 'content-type': 'application/json' } });
  assert.deepEqual(
    await readBoundedJson(objRes, { maxBytes: 64, contentTypeMode: 'normalized', requirePlainObject: true }),
    { ok: true, value: { a: 1 } },
  );
});

test('jsonResponse sets status, body, and explicit header options accurately', async () => {
  const minimal = jsonResponse(201, { ok: true });
  assert.equal(minimal.status, 201);
  assert.equal(minimal.headers.get('content-type'), 'application/json');
  assert.equal(minimal.headers.get('cache-control'), 'no-store');
  assert.equal(minimal.headers.get('x-content-type-options'), null);
  assert.deepEqual(await minimal.json(), { ok: true });

  const full = jsonResponse(200, { state: 'ready' }, {
    cacheControl: 'private, no-store',
    includeCharset: true,
    nosniff: true,
    headers: { 'referrer-policy': 'no-referrer', 'set-cookie': 'a=b; HttpOnly', 'x-omit': undefined },
  });
  assert.equal(full.status, 200);
  assert.equal(full.headers.get('content-type'), 'application/json; charset=utf-8');
  assert.equal(full.headers.get('cache-control'), 'private, no-store');
  assert.equal(full.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(full.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(full.headers.get('set-cookie'), 'a=b; HttpOnly');
  assert.equal(full.headers.get('x-omit'), null);
  assert.deepEqual(await full.json(), { state: 'ready' });
});

test('qualification fixtures and protectedTableHttp preserve status codes, byte caps, and headers', async () => {
  // 1. service-lifecycle-fixture: 4,096-byte cap -> 413, exact content-type, no charset/nosniff
  const lifecycleDb = new DatabaseSync(':memory:');
  try {
    lifecycleDb.exec('CREATE TABLE hosting_requests (id TEXT PRIMARY KEY)');
    const requestId = '11111111-1111-4111-8111-111111111111';
    const lifecycle = createServiceLifecycleFixture(lifecycleDb, {
      async read() {
        return { id: requestId, hostId: 'qualification-host', cookId: 'qualification-cook' };
      },
    });
    const lifecycleUrl = `http://127.0.0.1:4178/api/hosting/v1/qualification/service/${requestId}`;
    const oversized = await lifecycle(new Request(lifecycleUrl, {
      method: 'POST',
      headers: {
        authorization: 'Bearer fixture-host',
        'idempotency-key': 'cmd-1',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ pad: 'x'.repeat(4200) }),
    }));
    assert.equal(oversized.status, 413);
    assert.deepEqual(await oversized.json(), { error: 'Command is too large.' });
    assert.equal(oversized.headers.get('content-type'), 'application/json');
    assert.equal(oversized.headers.get('cache-control'), 'no-store');
    assert.equal(oversized.headers.get('x-content-type-options'), null);

    const badCt = await lifecycle(new Request(lifecycleUrl, {
      method: 'POST',
      headers: {
        authorization: 'Bearer fixture-host',
        'idempotency-key': 'cmd-2',
        'content-type': 'application/json ; charset=utf-8',
      },
      body: '{}',
    }));
    assert.equal(badCt.status, 400);
    assert.deepEqual(await badCt.json(), { error: 'Expected a versioned synthetic command.' });
  } finally {
    lifecycleDb.close();
  }

  // 2. service-followup-fixture: 2,048-byte cap -> 400, exact content-type, no charset/nosniff
  const followupDb = new DatabaseSync(':memory:');
  try {
    followupDb.exec('CREATE TABLE qualification_services (request_id TEXT PRIMARY KEY, revision INTEGER, payload TEXT)');
    const requestId = '11111111-1111-4111-8111-111111111111';
    const followup = createServiceFollowupFixture(followupDb, {
      async read() {
        return { id: requestId, hostId: 'qualification-host', cookId: 'qualification-cook', city: 'Washington DC' };
      },
      async create() {
        throw new Error('not called');
      },
    });
    const followupUrl = `http://127.0.0.1:4178/api/hosting/v1/qualification/service/${requestId}/review`;
    const oversized = await followup(new Request(followupUrl, {
      method: 'POST',
      headers: { authorization: 'Bearer fixture-host', 'content-type': 'application/json' },
      body: JSON.stringify({ pad: 'x'.repeat(2200) }),
    }));
    assert.equal(oversized.status, 400);
    assert.deepEqual(await oversized.json(), { error: 'Invalid synthetic request.' });
    assert.equal(oversized.headers.get('content-type'), 'application/json');
    assert.equal(oversized.headers.get('cache-control'), 'no-store');
    assert.equal(oversized.headers.get('x-content-type-options'), null);
  } finally {
    followupDb.close();
  }

  // 3. profile-amendment-fixture: 8,192-byte cap -> 400, trimmed content-type, charset + nosniff
  const amendmentDb = new DatabaseSync(':memory:');
  try {
    amendmentDb.exec('CREATE TABLE hosting_businesses (id TEXT PRIMARY KEY, city TEXT, capacity INTEGER, livefire INTEGER, verified INTEGER)');
    amendmentDb.exec('CREATE TABLE hosting_profiles (business_id TEXT PRIMARY KEY, display_name TEXT, published INTEGER)');
    const amendment = createAmendmentFixture(amendmentDb);
    const amendmentUrl = 'http://127.0.0.1:4178/api/hosting/v1/professional/amendment';
    const oversized = await amendment(new Request(amendmentUrl, {
      method: 'POST',
      headers: { authorization: 'Bearer fixture-cook', 'content-type': ' application/json ' },
      body: JSON.stringify({ pad: 'x'.repeat(8500) }),
    }));
    assert.equal(oversized.status, 400);
    assert.deepEqual(await oversized.json(), { error: 'Invalid JSON.' });
    assert.equal(oversized.headers.get('content-type'), 'application/json; charset=utf-8');
    assert.equal(oversized.headers.get('cache-control'), 'no-store');
    assert.equal(oversized.headers.get('x-content-type-options'), 'nosniff');

    const uppercaseCt = await amendment(new Request(amendmentUrl, {
      method: 'POST',
      headers: { authorization: 'Bearer fixture-cook', 'content-type': 'Application/JSON' },
      body: '{}',
    }));
    assert.equal(uppercaseCt.status, 400);
    assert.deepEqual(await uppercaseCt.json(), { error: 'JSON required.' });
  } finally {
    amendmentDb.close();
  }

  // 4. protectedTableHttp: 8,192-byte cap -> 400, trimmed content-type, referrer-policy + nosniff
  const preview = 'https://vd-protected-fixture.vercel.app';
  const pin = { repository: 'elorm-infra/va-dunu', ref: 'integration/shared-table-rehearsal', commit: 'd'.repeat(40) };
  const start = Date.UTC(2026, 11, 6, 13);
  const end = start + 60_000;
  const deploymentId = 'dpl_123456789abc';
  const run = '200001-1';
  const http = createProtectedTableHttp({
    async readTrustedAdmission() {
      return {
        enabled: true,
        approval: { ...pin, origin: preview, start, end, deploymentId, run },
        deployment: { ...pin, origin: preview, id: deploymentId, target: 'preview', state: 'READY', protected: true },
        run: { ...pin, id: run, syntheticOnly: true },
      };
    },
    now: () => start,
    repository: {
      async publish() { return { ok: false }; },
      async read() { return { ok: false }; },
      async guestMenu() { return { ok: false }; },
      async redeem() { return { ok: false }; },
      async claim() { return { ok: false }; },
    },
  });
  const overTable = await http(new Request(preview + '/api/shared-table-rehearsal/menu', {
    method: 'POST',
    headers: { origin: preview, 'content-type': 'application/json' },
    body: JSON.stringify({ pad: 'x'.repeat(8500) }),
  }));
  assert.equal(overTable.status, 400);
  assert.deepEqual(await overTable.json(), { ok: false });
  assert.equal(overTable.headers.get('content-type'), 'application/json');
  assert.equal(overTable.headers.get('cache-control'), 'no-store');
  assert.equal(overTable.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(overTable.headers.get('x-content-type-options'), 'nosniff');
});
