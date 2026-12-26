import assert from 'node:assert/strict';
import http from 'node:http';
import { Readable } from 'node:stream';
import test from 'node:test';
import { handleApiRequest } from '../server/handler.mjs';
import { createApiServer } from '../server/index.mjs';
import { HttpError } from '../server/store.mjs';

const LOCAL_DEMO_ENV = {
  VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true',
  NODE_ENV: 'development',
};

const ALLOWED_ORIGIN = 'http://localhost:5173';
const UNTRUSTED_ORIGIN = 'https://untrusted.example';

function createStubStore(overrides = {}) {
  return {
    engine: 'stub',
    getHealthCounts: async () => ({ ordersCount: 0, preordersCount: 0, groceryHandoffsCount: 0 }),
    listQrBatches: async () => [],
    getQrBatch: async (code) => (code === 'VD-ACC-1001' ? { code } : null),
    listOrders: async () => [],
    createOrder: async () => {},
    createPartnerDispatch: async () => {},
    listPartnerDispatch: async () => [],
    getPartnerDispatch: async (id) =>
      id === 'ORD-1' ? { id: 'ORD-1', stage: 'Bulk kit shipped' } : null,
    updatePartnerDispatchStage: async () => {},
    listPartnerApplications: async () => [],
    createPartnerApplication: async () => {},
    listCookLogs: async () => [],
    upsertCookLog: async () => {},
    deleteCookLog: async () => {},
    listHostBookings: async () => [],
    createHostBooking: async () => {},
    listChefReviews: async () => [],
    createChefReview: async () => {},
    listCommissaryReservations: async () => [],
    createCommissaryReservation: async () => {},
    listKitReviews: async () => [],
    createKitReview: async () => {},
    ...overrides,
  };
}

function createMockResponse() {
  let statusCode = 0;
  let headers = {};
  const chunks = [];
  const res = {
    headersSent: false,
    writableEnded: false,
    writeHead(code, hdrs = {}) {
      statusCode = code;
      headers = { ...hdrs };
      this.headersSent = true;
    },
    end(chunk) {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      this.writableEnded = true;
    },
  };
  return {
    res,
    result() {
      const text = Buffer.concat(chunks).toString('utf8');
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = null;
      }
      return { statusCode, headers, text, json };
    },
  };
}

function createStreamReq(method, url, rawBody, headers = {}) {
  const payload = rawBody === undefined ? '' : rawBody;
  const req = Readable.from(payload ? [Buffer.from(payload, 'utf8')] : []);
  req.method = method;
  req.url = url;
  req.headers = {
    ...(rawBody !== undefined ? { 'content-type': 'application/json' } : {}),
    ...headers,
  };
  return req;
}

async function invoke(req, options = {}) {
  const mock = createMockResponse();
  await handleApiRequest(req, mock.res, {
    env: LOCAL_DEMO_ENV,
    store: createStubStore(),
    ...options,
  });
  return mock.result();
}

test('malformed request URL returns HTTP 400 with CORS headers and does not reject', async () => {
  const allowedRes = await invoke({
    method: 'GET',
    url: '//[invalid',
    headers: { Origin: ALLOWED_ORIGIN },
  });
  assert.equal(allowedRes.statusCode, 400);
  assert.deepEqual(allowedRes.json, { error: 'Invalid request URL.' });
  assert.equal(allowedRes.headers['Access-Control-Allow-Origin'], ALLOWED_ORIGIN);
  assert.equal(allowedRes.headers.Vary, 'Origin');

  const untrustedRes = await invoke({
    method: 'GET',
    url: '//[invalid',
    headers: { Origin: UNTRUSTED_ORIGIN },
  });
  assert.equal(untrustedRes.statusCode, 400);
  assert.deepEqual(untrustedRes.json, { error: 'Invalid request URL.' });
  assert.equal(untrustedRes.headers['Access-Control-Allow-Origin'], undefined);
  assert.equal(untrustedRes.headers.Vary, 'Origin');
});

test('server/index.mjs HTTP server catches unexpected rejections without crashing', async () => {
  const loggedErrors = [];
  const logger = {
    error: (...args) => {
      loggedErrors.push(args);
    },
  };

  let unhandledCount = 0;
  const onUnhandled = () => {
    unhandledCount += 1;
  };
  process.on('unhandledRejection', onUnhandled);

  const server = createApiServer(async (req, res) => {
    if (req.url === '/reject-before-send') {
      throw new Error('secret-database-credentials');
    }
    if (req.url === '/reject-after-send') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true }));
      throw new Error('post-response-rejection');
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true }));
  }, logger);

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  const fetchHttp = (path) =>
    new Promise((resolve, reject) => {
      const req = http.get({ host: '127.0.0.1', port, path }, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode,
            body: JSON.parse(Buffer.concat(chunks).toString('utf8')),
          });
        });
      });
      req.on('error', reject);
    });

  try {
    const failed = await fetchHttp('/reject-before-send');
    assert.equal(failed.statusCode, 500);
    assert.deepEqual(failed.body, { error: 'Internal server error' });

    const afterSend = await fetchHttp('/reject-after-send');
    assert.equal(afterSend.statusCode, 200);
    assert.deepEqual(afterSend.body, { ok: true });

    // Wait a tick so any unhandledRejection would have fired
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(unhandledCount, 0);
    assert.equal(loggedErrors.length, 2);

    // Server remains healthy for subsequent requests
    const healthy = await fetchHttp('/ok');
    assert.equal(healthy.statusCode, 200);
    assert.deepEqual(healthy.body, { ok: true });
  } finally {
    process.off('unhandledRejection', onUnhandled);
    await new Promise((resolve) => server.close(resolve));
  }
});

test('all local demo routes attach CORS headers for allowed origins and omit ACAO for untrusted origins', async () => {
  const routes = [
    { method: 'GET', url: '/api/batches', expectedStatus: 200, expectNoStore: true },
    { method: 'GET', url: '/api/batches/VD-ACC-1001', expectedStatus: 200, expectNoStore: true },
    { method: 'GET', url: '/api/batches/INVALID', expectedStatus: 400, expectNoStore: true },
    { method: 'GET', url: '/api/orders', expectedStatus: 200 },
    {
      method: 'POST',
      url: '/api/orders',
      body: { items: [{ name: 'Jollof Kit', unitPriceUsd: 25, quantity: 1 }] },
      expectedStatus: 201,
    },
    { method: 'GET', url: '/api/partners/dispatch', expectedStatus: 200 },
    { method: 'PATCH', url: '/api/partners/dispatch/ORD-1/stage', expectedStatus: 200 },
    { method: 'GET', url: '/api/partners/applications', expectedStatus: 200 },
    {
      method: 'POST',
      url: '/api/partners/applications',
      body: { kitchenName: 'Accra Kitchen', city: 'Atlanta' },
      expectedStatus: 201,
    },
    { method: 'GET', url: '/api/cook-logs', expectedStatus: 200 },
    { method: 'PUT', url: '/api/cook-logs/VD-001', body: { notes: 'Great' }, expectedStatus: 200 },
    { method: 'DELETE', url: '/api/cook-logs/VD-001', expectedStatus: 200 },
    { method: 'GET', url: '/api/bookings', expectedStatus: 200 },
    { method: 'POST', url: '/api/bookings', body: { occasion: 'Dinner' }, expectedStatus: 201 },
    { method: 'GET', url: '/api/partners/chef-1/reviews', expectedStatus: 200 },
    { method: 'POST', url: '/api/partners/chef-1/reviews', body: { quote: 'Delicious' }, expectedStatus: 201 },
    { method: 'GET', url: '/api/commissary/reservations', expectedStatus: 200 },
    { method: 'POST', url: '/api/commissary/reservations', body: { kitchenId: 'k-1' }, expectedStatus: 201 },
    { method: 'GET', url: '/api/kits/kit-1/reviews', expectedStatus: 200 },
    { method: 'POST', url: '/api/kits/kit-1/reviews', body: { quote: 'Easy to cook' }, expectedStatus: 201 },
  ];

  for (const route of routes) {
    const allowed = await invoke({
      method: route.method,
      url: route.url,
      headers: { Origin: ALLOWED_ORIGIN },
      ...(route.body !== undefined ? { body: route.body } : {}),
    });
    assert.equal(allowed.statusCode, route.expectedStatus, `${route.method} ${route.url} allowed status`);
    assert.equal(
      allowed.headers['Access-Control-Allow-Origin'],
      ALLOWED_ORIGIN,
      `${route.method} ${route.url} must include ACAO`
    );
    assert.equal(allowed.headers.Vary, 'Origin', `${route.method} ${route.url} must include Vary: Origin`);
    if (route.expectNoStore) {
      assert.equal(allowed.headers['Cache-Control'], 'no-store');
    }

    const untrusted = await invoke({
      method: route.method,
      url: route.url,
      headers: { Origin: UNTRUSTED_ORIGIN },
      ...(route.body !== undefined ? { body: route.body } : {}),
    });
    assert.equal(untrusted.statusCode, route.expectedStatus, `${route.method} ${route.url} untrusted status`);
    assert.equal(
      untrusted.headers['Access-Control-Allow-Origin'],
      undefined,
      `${route.method} ${route.url} must omit ACAO for untrusted origin`
    );
    assert.equal(untrusted.headers.Vary, 'Origin');
  }
});

test('malformed percent-encoding returns HTTP 400 with CORS headers across all parameterized routes', async () => {
  const routes = [
    { method: 'GET', url: '/api/batches/%E0%A4%A' },
    { method: 'PATCH', url: '/api/partners/dispatch/%E0%A4%A/stage' },
    { method: 'PUT', url: '/api/cook-logs/%E0%A4%A', body: { notes: 'test' } },
    { method: 'DELETE', url: '/api/cook-logs/%E0%A4%A' },
    { method: 'GET', url: '/api/partners/%E0%A4%A/reviews' },
    { method: 'POST', url: '/api/partners/%E0%A4%A/reviews', body: { quote: 'test' } },
    { method: 'GET', url: '/api/kits/%E0%A4%A/reviews' },
    { method: 'POST', url: '/api/kits/%E0%A4%A/reviews', body: { quote: 'test' } },
  ];

  for (const route of routes) {
    const res = await invoke({
      method: route.method,
      url: route.url,
      headers: { Origin: ALLOWED_ORIGIN },
      ...(route.body !== undefined ? { body: route.body } : {}),
    });
    assert.equal(res.statusCode, 400, `${route.method} ${route.url} must return 400`);
    assert.deepEqual(res.json, { error: 'Invalid URL encoding.' });
    assert.equal(res.headers['Access-Control-Allow-Origin'], ALLOWED_ORIGIN);
    assert.equal(res.headers.Vary, 'Origin');
  }
});

test('non-object JSON bodies return HTTP 400 with CORS headers on PUT and POST routes while empty bodies resolve to {}', async () => {
  const mutationRoutes = [
    { method: 'PUT', url: '/api/cook-logs/test' },
    { method: 'POST', url: '/api/orders' },
    { method: 'POST', url: '/api/partners/applications' },
    { method: 'POST', url: '/api/bookings' },
    { method: 'POST', url: '/api/partners/chef-1/reviews' },
    { method: 'POST', url: '/api/commissary/reservations' },
    { method: 'POST', url: '/api/kits/kit-1/reviews' },
  ];

  const invalidRawPayloads = ['null', '[]', '"text"', '42', 'true', '{broken'];
  const invalidPreParsedBodies = [null, [], 42, true];

  for (const route of mutationRoutes) {
    for (const raw of invalidRawPayloads) {
      const streamed = await invoke(
        createStreamReq(route.method, route.url, raw, { Origin: ALLOWED_ORIGIN })
      );
      assert.equal(streamed.statusCode, 400, `${route.method} ${route.url} streamed ${raw}`);
      assert.deepEqual(streamed.json, { error: 'Invalid JSON payload.' });
      assert.equal(streamed.headers['Access-Control-Allow-Origin'], ALLOWED_ORIGIN);
      assert.equal(streamed.headers.Vary, 'Origin');
    }

    for (const body of invalidPreParsedBodies) {
      const preParsed = await invoke({
        method: route.method,
        url: route.url,
        headers: { Origin: ALLOWED_ORIGIN },
        body,
      });
      assert.equal(
        preParsed.statusCode,
        400,
        `${route.method} ${route.url} pre-parsed ${JSON.stringify(body)}`
      );
      assert.deepEqual(preParsed.json, { error: 'Invalid JSON payload.' });
      assert.equal(preParsed.headers['Access-Control-Allow-Origin'], ALLOWED_ORIGIN);
      assert.equal(preParsed.headers.Vary, 'Origin');
    }
  }

  // Empty bodies still resolve to {} and reach normal route validation/handling.
  const emptyPut = await invoke(
    createStreamReq('PUT', '/api/cook-logs/test', '', { Origin: ALLOWED_ORIGIN })
  );
  assert.equal(emptyPut.statusCode, 200);
  assert.deepEqual(emptyPut.json, { saved: true, recipeId: 'test' });

  const emptyOrder = await invoke(
    createStreamReq('POST', '/api/orders', '', { Origin: ALLOWED_ORIGIN })
  );
  assert.equal(emptyOrder.statusCode, 400);
  assert.deepEqual(emptyOrder.json, { error: 'Cart must contain at least one item.' });
});

test('non-HttpError exceptions return generic 500 without leaking details while HttpError preserves status and 413 headers', async () => {
  const internalFail = await invoke(
    { method: 'GET', url: '/api/cook-logs', headers: { Origin: ALLOWED_ORIGIN } },
    {
      store: createStubStore({
        listCookLogs: async () => {
          throw new Error('SQLITE_CORRUPT: /var/private/db.sqlite');
        },
      }),
    }
  );
  assert.equal(internalFail.statusCode, 500);
  assert.deepEqual(internalFail.json, { error: 'Internal server error' });
  assert.equal(internalFail.headers['Access-Control-Allow-Origin'], ALLOWED_ORIGIN);
  assert.equal(internalFail.headers.Vary, 'Origin');

  const httpErrFail = await invoke(
    { method: 'GET', url: '/api/cook-logs', headers: { Origin: ALLOWED_ORIGIN } },
    {
      store: createStubStore({
        listCookLogs: async () => {
          throw new HttpError(413, 'Payload too large');
        },
      }),
    }
  );
  assert.equal(httpErrFail.statusCode, 413);
  assert.deepEqual(httpErrFail.json, { error: 'Payload too large' });
  assert.equal(httpErrFail.headers.Connection, 'close');
  assert.equal(httpErrFail.headers['Access-Control-Allow-Origin'], ALLOWED_ORIGIN);
});
