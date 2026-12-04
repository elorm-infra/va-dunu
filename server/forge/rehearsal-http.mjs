import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createForgeRehearsal, RehearsalError } from './rehearsal.mjs';

const MAX_BODY = 2048;
const ROOT = '/forge-rehearsal/v1';
const CUSTOMER = '/forge-rehearsal/customer';
const customerAssets = new Map([
  [CUSTOMER, ['index.html', 'text/html; charset=utf-8']],
  [CUSTOMER + '/customer.css', ['customer.css', 'text/css; charset=utf-8']],
  [CUSTOMER + '/customer.js', ['customer.js', 'text/javascript; charset=utf-8']],
]);
async function sendCustomerAsset(res, [name, type]) {
  const body = await readFile(new URL('./customer/' + name, import.meta.url));
  res.writeHead(200, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex, nofollow',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  });
  res.end(body);
}
const bearer = () => randomBytes(32).toString('hex');
const envAllowed = env => env.VA_DUNU_FORGE_REHEARSAL === 'true' && env.NODE_ENV !== 'production' &&
  !['VERCEL', 'VERCEL_ENV', 'VERCEL_URL', 'DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY',
    'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'].some(key => env[key]);
const matches = (value, expected) => typeof value === 'string' && Buffer.byteLength(value) === expected.length &&
  timingSafeEqual(Buffer.from(value), Buffer.from(expected));
const fail = (status, code) => { throw new RehearsalError(status, code); };
const send = (res, status, payload) => {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(payload));
};
async function readJson(req) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') fail(415, 'JSON_REQUIRED');
  const len = req.headers['content-length'];
  if (len !== undefined && (!/^\d+$/.test(len) || Number(len) > MAX_BODY)) fail(413, 'PAYLOAD_TOO_LARGE');
  const chunks = [];
  let size = 0;
  // Keep the connection alive long enough to send the bounded error.
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > MAX_BODY) { req.resume(); fail(413, 'PAYLOAD_TOO_LARGE'); }
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { fail(400, 'INVALID_JSON'); }
}

// Separate listener. Never import it into api/index.mjs or server/index.mjs.
export async function startForgeRehearsal({ env = process.env, now, port = 0, databaseDirectory, customerPreview = false } = {}) {
  if (!envAllowed(env)) throw new Error('Forge rehearsal requires an isolated local configuration.');
  const runtime = createForgeRehearsal({ now, databaseDirectory });
  const shopperA = bearer(), shopperB = bearer(), operator = bearer();
  let host;
  const server = createServer(async (req, res) => {
    try {
      const origin = req.headers.origin;
      const localOrigin = 'http://' + host;
      if (req.socket.remoteAddress !== '127.0.0.1' || req.headers.host !== host ||
          (origin && (!customerPreview || origin !== localOrigin)) || req.headers['sec-fetch-site'] === 'cross-site') fail(403, 'LOOPBACK_ONLY');
      const asset = customerPreview && req.method === 'GET' ? customerAssets.get(req.url) : undefined;
      if (asset) return await sendCustomerAsset(res, asset);
      const authorization = req.headers.authorization;
      const customer = matches(authorization,'Bearer ' + shopperA) ? 'shopper-a' :
        matches(authorization,'Bearer ' + shopperB) ? 'shopper-b' : null;
      const isOperator = matches(authorization,'Bearer ' + operator);
      if (!customer && !isOperator) fail(401, 'REHEARSAL_TOKEN_REQUIRED');
      const path = req.url;
      if (path === ROOT + '/events' && req.method === 'POST') {
        if (!isOperator || origin) fail(403, 'OPERATOR_ONLY');
        return send(res, 200, runtime.simulate(await readJson(req)));
      }
      if (!customer) fail(403, 'SHOPPER_ONLY');
      if (path === ROOT + '/quotes' && req.method === 'POST') return send(res, 201, { quote: runtime.quote(await readJson(req), customer) });
      if (path === ROOT + '/orders' && req.method === 'POST') {
        const result = runtime.place(await readJson(req), customer, req.headers['idempotency-key']);
        return send(res, result.replayed ? 200 : 201, result);
      }
      const match = typeof path === 'string' && path.match(/^\/forge-rehearsal\/v1\/orders\/([a-z0-9_-]{1,80})(\/cancel)?$/i);
      if (match && req.method === 'GET' && !match[2]) return send(res, 200, { order: runtime.get(match[1], customer) });
      if (match && req.method === 'POST' && match[2]) {
        const body = await readJson(req);
        if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length) fail(400, 'INVALID_FIELDS');
        return send(res, 200, { order: runtime.cancel(match[1], customer) });
      }
      return send(res, 404, { code: 'ROUTE_NOT_FOUND' });
    } catch (error) {
      if (error instanceof RehearsalError) return send(res, error.status, { code: error.code });
      return send(res, 500, { code: 'REHEARSAL_ERROR' });
    }
  });
  server.requestTimeout = 10_000;
  await new Promise((resolve, reject) => {
    const onError = error => { runtime.close(); reject(error); };
    server.once('error', onError);
    server.listen(port, '127.0.0.1', () => {
      server.removeListener('error', onError);
      host = '127.0.0.1:' + server.address().port;
      resolve();
    });
  });
  return {
    url: 'http://' + host + ROOT,
    tokens: { shopperA, shopperB, operator },
    ...(customerPreview ? { customerUrl: 'http://' + host + CUSTOMER + '#' + shopperA } : {}),
    close: () => new Promise((resolve, reject) => server.close(error => { runtime.close(); return error ? reject(error) : resolve(); })),
  };
}
