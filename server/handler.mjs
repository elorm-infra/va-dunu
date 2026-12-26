import crypto from 'node:crypto';
import { getStore, HttpError } from './store.mjs';
import {
  DEFAULT_LIVE_TTS_MODEL,
  DEFAULT_VOICE_NAME,
  synthesizeGeminiSpeech,
} from './geminiTts.mjs';

export const TTS_CACHE_LIMIT = 120;
export const TTS_CACHE_MAX_BYTES = 16 * 1024 * 1024;
export const DEFAULT_LIVE_TTS_TIMEOUT_MS = 5_000;
export const MAX_TTS_TIMEOUT_MS = 14_000;

const MAX_TTS_TEXT_LENGTH = 900;
const MAX_TTS_STYLE_LENGTH = 160;
const ALLOWED_CORS_METHODS = 'GET, POST, PUT, PATCH, DELETE, OPTIONS';
const ALLOWED_CORS_HEADERS = 'Content-Type, Authorization';

const ttsCache = new Map();
const inFlightTts = new Map();
let ttsCacheBytes = 0;

export function resolveTtsTimeoutMs(env) {
  const raw = env?.GEMINI_TTS_TIMEOUT_MS;
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return DEFAULT_LIVE_TTS_TIMEOUT_MS;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_LIVE_TTS_TIMEOUT_MS;
  }
  return Math.max(1, Math.min(Math.floor(parsed), MAX_TTS_TIMEOUT_MS));
}

function isTimeoutOrAbortError(err) {
  if (!err || typeof err !== 'object') return false;
  if (err.name === 'TimeoutError' || err.name === 'AbortError') return true;
  const cause = err.cause;
  return Boolean(
    cause && typeof cause === 'object' && (cause.name === 'TimeoutError' || cause.name === 'AbortError')
  );
}

function getCachedTts(cacheKey) {
  const entry = ttsCache.get(cacheKey);
  if (!entry) return undefined;
  ttsCache.delete(cacheKey);
  ttsCache.set(cacheKey, entry);
  return entry;
}

function setCachedTts(cacheKey, entry) {
  const entryBytes = entry?.audioBuffer?.length || 0;
  if (entryBytes > TTS_CACHE_MAX_BYTES) {
    return false;
  }
  const existing = ttsCache.get(cacheKey);
  if (existing) {
    ttsCacheBytes -= existing.audioBuffer?.length || 0;
    ttsCache.delete(cacheKey);
  }
  while (
    ttsCache.size > 0 &&
    (ttsCache.size >= TTS_CACHE_LIMIT || ttsCacheBytes + entryBytes > TTS_CACHE_MAX_BYTES)
  ) {
    const oldestKey = ttsCache.keys().next().value;
    const oldest = ttsCache.get(oldestKey);
    ttsCache.delete(oldestKey);
    ttsCacheBytes -= oldest?.audioBuffer?.length || 0;
  }
  ttsCache.set(cacheKey, entry);
  ttsCacheBytes += entryBytes;
  return true;
}

export function getTtsCacheStats() {
  return {
    entries: ttsCache.size,
    bytes: ttsCacheBytes,
    maxEntries: TTS_CACHE_LIMIT,
    maxBytes: TTS_CACHE_MAX_BYTES,
    inFlight: inFlightTts.size,
  };
}

export function clearTtsCache() {
  ttsCache.clear();
  ttsCacheBytes = 0;
}

const DISPATCH_STAGES = [
  'Bulk kit shipped',
  'Prep in progress',
  'Temp check verified',
  'Dispatched',
];

function getSingleHeader(req, name) {
  const target = name.toLowerCase();
  if (Array.isArray(req?.rawHeaders)) {
    const values = [];
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      if (String(req.rawHeaders[i]).toLowerCase() === target) {
        values.push(req.rawHeaders[i + 1]);
      }
    }
    if (values.length > 1) return { duplicate: true, value: undefined };
    if (values.length === 1) return { duplicate: false, value: String(values[0]) };
  }
  const headers = req?.headers;
  if (headers && typeof headers === 'object') {
    for (const [key, value] of Object.entries(headers)) {
      if (key.toLowerCase() === target) {
        if (Array.isArray(value)) return { duplicate: true, value: undefined };
        return { duplicate: false, value: typeof value === 'string' ? value : undefined };
      }
    }
  }
  return { duplicate: false, value: undefined };
}

function normalizeAllowedOrigin(raw, allowLoopbackHttp) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '*') return null;
  try {
    const url = new URL(trimmed);
    if (url.pathname !== '/' || url.search || url.hash || url.username || url.password) return null;
    if (url.protocol === 'https:') return url.origin;
    if (
      allowLoopbackHttp &&
      url.protocol === 'http:' &&
      (url.hostname === 'localhost' || url.hostname === '127.0.0.1')
    ) {
      return url.origin;
    }
    return null;
  } catch {
    return null;
  }
}

function isAllowedOrigin(origin, env, localDemo) {
  const normalized = normalizeAllowedOrigin(origin, localDemo);
  if (!normalized) return false;

  if (localDemo) {
    try {
      const parsed = new URL(normalized);
      if (parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
        return true;
      }
    } catch {
      return false;
    }
  }

  const allowlist = new Set();
  const configured = String(env.VA_DUNU_ALLOWED_ORIGINS || '').split(',');
  for (const entry of configured) {
    const allowed = normalizeAllowedOrigin(entry, localDemo);
    if (allowed) allowlist.add(allowed);
  }
  for (const host of [env.VERCEL_URL, env.VERCEL_BRANCH_URL, env.VERCEL_PROJECT_PRODUCTION_URL]) {
    if (typeof host === 'string' && /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(host)) {
      allowlist.add(`https://${host}`);
    }
  }

  return allowlist.has(normalized);
}

function resolveCors(req, env, localDemo) {
  const { duplicate, value: origin } = getSingleHeader(req, 'origin');
  if (duplicate) {
    return { originPresent: true, allowed: false, headers: { Vary: 'Origin' } };
  }
  if (!origin) {
    return { originPresent: false, allowed: true, headers: {} };
  }
  const normalized = normalizeAllowedOrigin(origin, localDemo);
  if (normalized && isAllowedOrigin(normalized, env, localDemo)) {
    return {
      originPresent: true,
      allowed: true,
      headers: {
        'Access-Control-Allow-Origin': normalized,
        Vary: 'Origin',
        'Access-Control-Allow-Methods': ALLOWED_CORS_METHODS,
        'Access-Control-Allow-Headers': ALLOWED_CORS_HEADERS,
      },
    };
  }
  return { originPresent: true, allowed: false, headers: { Vary: 'Origin' } };
}

function extractBearerToken(req) {
  const { duplicate, value } = getSingleHeader(req, 'authorization');
  if (duplicate || !value) return null;
  const match = /^Bearer\s+([A-Za-z0-9._-]{1,8192})$/i.exec(value.trim());
  return match ? match[1] : null;
}

function createTtsIdentityVerifier(env, options) {
  if (typeof options.verifyIdentity === 'function') {
    return options.verifyIdentity;
  }
  const projectUrl = env.SUPABASE_URL || '';
  const publishableKey = env.SUPABASE_PUBLISHABLE_KEY || '';
  if (!projectUrl || !publishableKey) return null;
  try {
    const url = new URL(projectUrl);
    if (
      url.protocol !== 'https:' ||
      !/^[a-z0-9-]+\.supabase\.co$/.test(url.hostname) ||
      url.port ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== '/'
    ) {
      return null;
    }
  } catch {
    return null;
  }
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)) {
    return null;
  }
  let verifierPromise = null;
  const fetchImpl = options.authFetchImpl || options.fetchImpl || fetch;
  return async (token) => {
    if (!verifierPromise) {
      verifierPromise = import('./hosting/identity.ts')
        .then(({ createSupabaseIdentityVerifier }) =>
          createSupabaseIdentityVerifier({ projectUrl, publishableKey, fetchImpl })
        )
        .catch(() => null);
    }
    const verify = await verifierPromise;
    return verify ? verify(token) : null;
  };
}

export function hashTtsCacheKey({ model, voiceRef, style, text }) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify([model, voiceRef, style, text]))
    .digest('hex');
}

function sendJson(res, statusCode, payload, headers = {}, corsHeaders = {}) {
  res.writeHead(statusCode, {
    ...corsHeaders,
    ...headers,
    'Content-Type': 'application/json; charset=utf-8',
  });
  res.end(JSON.stringify(payload));
}

const MAX_BODY_BYTES = 1_000_000;

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function parseRequestUrl(rawUrl) {
  try {
    return new URL(rawUrl, 'http://localhost');
  } catch (err) {
    if (err instanceof TypeError) {
      throw new HttpError(400, 'Invalid request URL.');
    }
    throw err;
  }
}

function decodePathParam(value) {
  try {
    return decodeURIComponent(value);
  } catch (err) {
    if (err instanceof URIError) {
      throw new HttpError(400, 'Invalid URL encoding.');
    }
    throw err;
  }
}

function parseJsonText(raw) {
  if (!raw) return {};
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new HttpError(400, 'Invalid JSON payload.');
  }
  if (!isPlainObject(parsed)) {
    throw new HttpError(400, 'Invalid JSON payload.');
  }
  return parsed;
}

function hasOversizedContentLength(req) {
  const headers = req?.headers;
  if (!headers || typeof headers !== 'object') return false;
  let raw = headers['content-length'];
  if (raw === undefined) {
    for (const [key, value] of Object.entries(headers)) {
      if (key.toLowerCase() === 'content-length') {
        raw = value;
        break;
      }
    }
  }
  if (raw === undefined || raw === null) return false;
  const values = Array.isArray(raw) ? raw : [raw];
  for (const entry of values) {
    const trimmed = String(entry).trim();
    if (/^\d+$/.test(trimmed) && Number(trimmed) > MAX_BODY_BYTES) {
      return true;
    }
  }
  return false;
}

async function readBody(req) {
  if (hasOversizedContentLength(req)) {
    throw new HttpError(413, 'Payload too large');
  }

  if (req.body !== undefined) {
    if (Buffer.isBuffer(req.body)) {
      if (req.body.byteLength > MAX_BODY_BYTES) {
        throw new HttpError(413, 'Payload too large');
      }
      return parseJsonText(req.body.toString('utf8'));
    }
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > MAX_BODY_BYTES) {
        throw new HttpError(413, 'Payload too large');
      }
      return parseJsonText(req.body);
    }
    if (!isPlainObject(req.body)) {
      throw new HttpError(400, 'Invalid JSON payload.');
    }
    const serialized = JSON.stringify(req.body) || '';
    if (Buffer.byteLength(serialized, 'utf8') > MAX_BODY_BYTES) {
      throw new HttpError(413, 'Payload too large');
    }
    return req.body;
  }

  if (typeof req?.[Symbol.asyncIterator] === 'function') {
    const chunks = [];
    let totalBytes = 0;
    for await (const chunk of req) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.byteLength;
      if (totalBytes > MAX_BODY_BYTES) {
        chunks.length = 0;
        if (typeof req.on === 'function') {
          req.on('error', () => {});
        }
        throw new HttpError(413, 'Payload too large');
      }
      chunks.push(buf);
    }
    if (totalBytes === 0) return {};
    return parseJsonText(Buffer.concat(chunks, totalBytes).toString('utf8'));
  }

  if (typeof req?.on !== 'function') {
    return {};
  }

  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;

    const cleanup = () => {
      if (typeof req.off === 'function') {
        req.off('data', onData);
        req.off('end', onEnd);
        req.off('error', onError);
      } else if (typeof req.removeListener === 'function') {
        req.removeListener('data', onData);
        req.removeListener('end', onEnd);
        req.removeListener('error', onError);
      }
    };

    const onData = (chunk) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.byteLength;
      if (totalBytes > MAX_BODY_BYTES) {
        settled = true;
        chunks.length = 0;
        cleanup();
        if (typeof req.pause === 'function') req.pause();
        if (typeof req.destroy === 'function') {
          req.on('error', () => {});
          req.destroy();
        }
        reject(new HttpError(413, 'Payload too large'));
        return;
      }
      chunks.push(buf);
    };

    const onEnd = () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (totalBytes === 0) return resolve({});
      try {
        resolve(parseJsonText(Buffer.concat(chunks, totalBytes).toString('utf8')));
      } catch (err) {
        reject(err);
      }
    };

    const onError = (err) => {
      if (settled) return;
      settled = true;
      chunks.length = 0;
      cleanup();
      reject(err);
    };

    req.on('data', onData);
    req.on('end', onEnd);
    req.on('error', onError);
  });
}

function createStripeSplitReference(prefix, totalUsd, hubId) {
  const token = crypto.randomBytes(6).toString('hex');
  return {
    stripeMode: 'connect_test_mode',
    stripeIntentId: `pi_${prefix}_${hubId}_${token}`,
    stripeTransferGroup: `grp_vadunu_${token}`,
    amountCents: Math.round(totalUsd * 100),
  };
}

export async function handleApiRequest(req, res, options = {}) {
  const env = options.env || process.env;
  // Existing transactional endpoints are prototype-only until authorization and payment integration ship.
  const localDemo = env.VA_DUNU_ENABLE_LOCAL_DEMO_API === 'true' &&
    env.NODE_ENV !== 'production' && !env.VERCEL && !env.VERCEL_ENV && !env.VERCEL_URL &&
    !env.SUPABASE_URL && !env.SUPABASE_SERVICE_ROLE_KEY && !env.STRIPE_SECRET_KEY;
  const GEMINI_API_KEY = env.GEMINI_API_KEY || '';
  const cors = resolveCors(req, env, localDemo);
  const respond = (statusCode, payload, headers = {}) =>
    sendJson(res, statusCode, payload, headers, cors.headers);
  const ttsIdentityVerifier = !localDemo ? createTtsIdentityVerifier(env, options) : null;
  const liveTtsEnabled = localDemo
    ? Boolean(GEMINI_API_KEY)
    : env.VA_DUNU_ENABLE_LIVE_TTS === 'true' && Boolean(GEMINI_API_KEY) && Boolean(ttsIdentityVerifier);

  if (!req.url) return respond(400, { error: 'Missing URL' });
  if (req.method === 'OPTIONS') {
    if (cors.originPresent && !cors.allowed) {
      return respond(403, { error: 'Origin not allowed.' }, { 'Cache-Control': 'no-store' });
    }
    res.writeHead(204, { ...cors.headers });
    return res.end();
  }

  try {
    const parsedUrl = parseRequestUrl(req.url);
    const pathname = parsedUrl.pathname.startsWith('/api')
      ? parsedUrl.pathname
      : `/api${parsedUrl.pathname.startsWith('/') ? '' : '/'}${parsedUrl.pathname}`;
    // 0. Live Gemini 3.8 TTS synthesis (non-commerce, optional, cached in memory; works without DB)
    if (req.method === 'POST' && pathname === '/api/tts') {
      if (!liveTtsEnabled) {
        return respond(
          503,
          { error: 'Gemini live TTS is not enabled on this server.' },
          { 'Cache-Control': 'no-store' }
        );
      }
      if (cors.originPresent && !cors.allowed) {
        return respond(403, { error: 'Origin not allowed.' }, { 'Cache-Control': 'no-store' });
      }
      if (!localDemo) {
        const token = extractBearerToken(req);
        if (!token) {
          return respond(
            401,
            { error: 'Authentication required for live TTS.' },
            { 'Cache-Control': 'no-store', 'WWW-Authenticate': 'Bearer' }
          );
        }
        const identity = await ttsIdentityVerifier(token);
        if (!identity) {
          return respond(
            401,
            { error: 'Invalid or expired authentication token.' },
            { 'Cache-Control': 'no-store', 'WWW-Authenticate': 'Bearer' }
          );
        }
      }
      const body = await readBody(req);
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return respond(400, { error: 'Invalid JSON payload.' });
      }
      if (body.text !== undefined && typeof body.text !== 'string') {
        return respond(400, { error: 'Text must be a string.' });
      }
      if (body.style !== undefined && typeof body.style !== 'string') {
        return respond(400, { error: 'Style must be a string.' });
      }
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      const style = typeof body.style === 'string' ? body.style.trim() : '';
      if (!text || text.length > MAX_TTS_TEXT_LENGTH) {
        return respond(400, { error: `Text must be between 1 and ${MAX_TTS_TEXT_LENGTH} characters.` });
      }
      if (style.length > MAX_TTS_STYLE_LENGTH) {
        return respond(400, { error: `Style must be ${MAX_TTS_STYLE_LENGTH} characters or fewer.` });
      }
      const model = env.GEMINI_TTS_LIVE_MODEL || DEFAULT_LIVE_TTS_MODEL;
      const voiceName = env.GEMINI_VOICE_NAME || DEFAULT_VOICE_NAME;
      const voiceId = env.GEMINI_VOICE_ID || '';
      const timeoutMs = resolveTtsTimeoutMs(env);
      const cacheKey = hashTtsCacheKey({
        model,
        voiceRef: voiceId || voiceName,
        style,
        text,
      });

      let cached = getCachedTts(cacheKey);
      if (!cached) {
        let pending = inFlightTts.get(cacheKey);
        if (!pending) {
          pending = (async () => {
            try {
              const result = await synthesizeGeminiSpeech({
                apiKey: GEMINI_API_KEY,
                text,
                style: style || undefined,
                model,
                voiceName,
                voiceId,
                timeoutMs,
                fetchImpl: options.fetchImpl || fetch,
              });
              setCachedTts(cacheKey, result);
              return result;
            } finally {
              if (inFlightTts.get(cacheKey) === pending) {
                inFlightTts.delete(cacheKey);
              }
            }
          })();
          inFlightTts.set(cacheKey, pending);
        }
        try {
          cached = await pending;
        } catch (err) {
          if (isTimeoutOrAbortError(err)) {
            return respond(504, { error: 'Gemini TTS request timed out.' });
          }
          throw err;
        }
      }

      res.writeHead(200, {
        ...cors.headers,
        'Content-Type': cached.contentType,
        'Content-Length': String(cached.audioBuffer.length),
        'Cache-Control': 'private, max-age=86400',
      });
      return res.end(cached.audioBuffer);
    }

    // This legacy API never represents a customer cart or an Instacart order.
    // Keep public and local runtimes closed while the new contract is qualified.
    if (pathname === '/api/grocery/checkout-link' || pathname === '/api/grocery/handoffs') {
      return respond(503, { code: 'GROCERY_PROVIDER_DISABLED', error: 'Use your local grocery list.' },
        { 'Cache-Control': 'no-store' });
    }

    // Retired cookware surface. No store access, parsing, or reservation receipt.
    if (pathname === '/api/preorders' || pathname.startsWith('/api/preorders/')) {
      return respond(410, { code: 'PREORDERS_RETIRED', error: 'Cookware preorders are no longer offered.' },
        { 'Cache-Control': 'no-store' });
    }

    if (!localDemo) {
      if (req.method === 'GET' && pathname === '/api/health') {
        return respond(200, {
          status: 'ok',
          service: 'va-dunu-api',
          engine: 'disabled',
          stripeConnectMode: 'disabled',
          commerceEnabled: false,
          cookLogsEnabled: false,
          geminiTtsEnabled: liveTtsEnabled,
          geminiTtsAuthRequired: true,
        });
      }
      if (req.method === 'GET' && (pathname === '/api/batches' || pathname.startsWith('/api/batches/'))) {
        return respond(503, { status: 'unavailable' }, { 'Cache-Control': 'no-store' });
      }
      return respond(503, { error: 'Prototype API unavailable. Live commerce has not been enabled.', code: 'COMMERCE_DISABLED' });
    }

    const store = options.store || (await getStore(env));

    // 1. Health, Stripe Connect, Instacart IDP & Gemini TTS Status
    if (req.method === 'GET' && pathname === '/api/health') {
      const counts = await store.getHealthCounts();
      return respond(200, {
        status: 'ok',
        service: 'va-dunu-api',
        engine: store.engine,
        stripeConnectMode: 'connect_test_mode',
        commerceEnabled: false,
        cookLogsEnabled: true,
        demoMode: true,
        instacartIdpMode: 'disabled',
        geminiTtsEnabled: liveTtsEnabled,
        geminiTtsAuthRequired: false,
        ordersCount: counts.ordersCount,
        preordersCount: counts.preordersCount,
        groceryHandoffsCount: counts.groceryHandoffsCount,
        timestamp: new Date().toISOString(),
      });
    }

    // These routes are reachable only in the local demo; seeded rows are not registry evidence.
    if (req.method === 'GET' && pathname === '/api/batches') {
      const rows = await store.listQrBatches();
      return respond(200, { batches: rows, demoMode: true, verifiedByServer: false }, { 'Cache-Control': 'no-store' });
    }

    if (req.method === 'GET' && pathname.startsWith('/api/batches/')) {
      const code = decodePathParam(pathname.slice('/api/batches/'.length)).trim().toUpperCase();
      const noStore = { 'Cache-Control': 'no-store' };
      if (!/^VD-[A-Z]{3}-\d{4}$/.test(code)) return respond(400, { status: 'invalid' }, noStore);
      const row = await store.getQrBatch(code);
      return respond(row ? 200 : 404, {
        code,
        status: 'demo',
        demoMode: true,
        verifiedByServer: false,
      }, noStore);
    }

    // 4. Unified Store Bag & Partner Event Orders (Stripe Connect 3-Way Split)
    if (req.method === 'GET' && pathname === '/api/orders') {
      const rows = await store.listOrders();
      return respond(200, { orders: rows });
    }

    if (req.method === 'POST' && pathname === '/api/orders') {
      const body = await readBody(req);
      const { hubId = 'us', currencyCode = 'USD', items = [], shippingUsd = 0 } = body;
      if (!Array.isArray(items) || items.length === 0) {
        return respond(400, { error: 'Cart must contain at least one item.' });
      }

      const subtotalUsd = items.reduce(
        (sum, item) => sum + Math.round(Number(item.unitPriceUsd || 0) * Number(item.quantity || 1)),
        0
      );
      const roundedShipping = Math.round(Number(shippingUsd || 0));
      const totalUsd = subtotalUsd + roundedShipping;

      let bulkSupplyUsd = 0;
      let platformFeeUsd = 0;
      let partnerPayoutUsd = 0;
      for (const item of items) {
        const lineTotal = Math.round(Number(item.unitPriceUsd || 0) * Number(item.quantity || 1));
        if (item.category === 'Event Fulfillment') {
          const bulkSlice = Math.round(lineTotal * 0.34);
          const opsSlice = Math.round(lineTotal * 0.12);
          bulkSupplyUsd += bulkSlice;
          platformFeeUsd += opsSlice;
          partnerPayoutUsd += Math.max(0, lineTotal - bulkSlice - opsSlice);
        } else {
          bulkSupplyUsd += lineTotal;
        }
      }

      const stripeRef = createStripeSplitReference('ord', totalUsd, hubId);
      const orderId = `VD-${hubId.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const now = new Date().toISOString();

      await store.createOrder({
        id: orderId,
        hub_id: hubId,
        currency_code: currencyCode,
        items_json: items,
        subtotal_usd: subtotalUsd,
        shipping_usd: roundedShipping,
        total_usd: totalUsd,
        bulk_supply_usd: bulkSupplyUsd,
        platform_fee_usd: platformFeeUsd,
        partner_payout_usd: partnerPayoutUsd,
        stripe_intent_id: stripeRef.stripeIntentId,
        stripe_transfer_group: stripeRef.stripeTransferGroup,
        status: 'confirmed',
        created_at: now,
      });

      for (const item of items) {
        if (item.category === 'Event Fulfillment') {
          const dispatchId = `ORD-${hubId.toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;
          const lineTotal = Math.round(Number(item.unitPriceUsd || 0) * Number(item.quantity || 1));
          const bulkSlice = Math.round(lineTotal * 0.34);
          const opsSlice = Math.round(lineTotal * 0.12);
          const partnerSlice = Math.max(0, lineTotal - bulkSlice - opsSlice);
          await store.createPartnerDispatch({
            id: dispatchId,
            event_name: String(item.name || 'Va Dunu Hosted Feast'),
            hub_id: hubId,
            city: `${hubId.toUpperCase()} Hub`,
            partner_name: String(item.variantLabel || 'Matched Certified Partner'),
            guests: 20,
            playbook_title: String(item.name || 'Hosting Playbook'),
            event_date_label: 'Scheduled via Checkout',
            stage: 'Bulk kit shipped',
            order_total_usd: lineTotal,
            bulk_supply_revenue_usd: bulkSlice,
            platform_fee_usd: opsSlice,
            partner_payout_usd: partnerSlice,
            updated_at: now,
          });
        }
      }

      return respond(201, {
        order: {
          id: orderId,
          hubId,
          currencyCode,
          subtotalUsd,
          shippingUsd: roundedShipping,
          totalUsd,
          split: {
            bulkSupplyUsd,
            platformFeeUsd,
            partnerPayoutUsd,
          },
          stripeIntentId: stripeRef.stripeIntentId,
          stripeTransferGroup: stripeRef.stripeTransferGroup,
          stripeMode: stripeRef.stripeMode,
          createdAt: now,
        },
      });
    }

    // 5. Certified Partner Fulfillment Dispatch Queue
    if (req.method === 'GET' && pathname === '/api/partners/dispatch') {
      const rows = await store.listPartnerDispatch();
      const orders = rows.map((r) => ({
        id: r.id,
        eventName: r.event_name,
        hubId: r.hub_id,
        city: r.city,
        partnerName: r.partner_name,
        guests: r.guests,
        playbookTitle: r.playbook_title,
        eventDateLabel: r.event_date_label,
        stage: r.stage,
        orderTotalUsd: r.order_total_usd,
        bulkSupplyRevenueUsd: r.bulk_supply_revenue_usd,
        platformFeeUsd: r.platform_fee_usd,
        partnerPayoutUsd: r.partner_payout_usd,
      }));
      return respond(200, { orders });
    }

    if (req.method === 'PATCH' && pathname.startsWith('/api/partners/dispatch/') && pathname.endsWith('/stage')) {
      const id = decodePathParam(
        pathname.replace('/api/partners/dispatch/', '').replace('/stage', '')
      );
      const row = await store.getPartnerDispatch(id);
      if (!row) return respond(404, { error: 'Dispatch order not found' });

      const currentIdx = DISPATCH_STAGES.indexOf(row.stage);
      const nextStage = DISPATCH_STAGES[(currentIdx + 1) % DISPATCH_STAGES.length];
      const now = new Date().toISOString();
      await store.updatePartnerDispatchStage(id, nextStage, now);
      return respond(200, { id, stage: nextStage, updatedAt: now });
    }

    // 6. Certified Partner Onboarding Applications
    if (req.method === 'GET' && pathname === '/api/partners/applications') {
      const rows = await store.listPartnerApplications();
      return respond(200, { applications: rows });
    }

    if (req.method === 'POST' && pathname === '/api/partners/applications') {
      const body = await readBody(req);
      const { kitchenName, city, hubId = 'us', email = '', specialty = 'Full Ghanaian Menu' } = body;
      if (!kitchenName || !city) {
        return respond(400, { error: 'Kitchen name and metro city are required.' });
      }
      const id = `APP-${hubId.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const now = new Date().toISOString();
      await store.createPartnerApplication({
        id,
        kitchen_name: String(kitchenName).trim(),
        city: String(city).trim(),
        hub_id: hubId,
        email: String(email).trim(),
        specialty: String(specialty).trim(),
        status: 'received',
        created_at: now,
      });
      return respond(201, {
        application: { id, kitchenName, city, hubId, status: 'received', createdAt: now },
      });
    }

    // 7. Personal Kitchen Cook Logs
    if (req.method === 'GET' && pathname === '/api/cook-logs') {
      const rows = await store.listCookLogs();
      const map = {};
      for (const r of rows) {
        const date = typeof r.date === 'string' ? r.date : '';
        map[r.recipe_id] = {
          recipeId: r.recipe_id,
          date,
          cookModeUsed: r.cook_mode_used,
          guestsCookedFor: r.guests_cooked_for,
          rating: r.rating,
          notes: r.notes,
          verdict: r.verdict,
          cooked: date.trim().length > 0,
          ...(typeof r.updated_at === 'string' && r.updated_at ? { updatedAt: r.updated_at } : {}),
        };
      }
      return respond(200, { cookLogs: map });
    }

    if (req.method === 'PUT' && pathname.startsWith('/api/cook-logs/')) {
      const recipeId = decodePathParam(pathname.replace('/api/cook-logs/', '')).trim();
      if (!recipeId) {
        return respond(400, { error: 'recipeId is required.' });
      }
      const body = await readBody(req);
      const now = new Date().toISOString();
      const isCooked = body.cooked !== false;
      const dateValue = isCooked
        ? typeof body.date === 'string' && body.date.trim()
          ? body.date.trim()
          : now.slice(0, 10)
        : '';
      const updatedAt =
        typeof body.updatedAt === 'string' && body.updatedAt.trim() ? body.updatedAt.trim() : now;
      await store.upsertCookLog({
        recipe_id: recipeId,
        date: dateValue,
        cook_mode_used: body.cookModeUsed || 'scratch',
        guests_cooked_for: Number(body.guestsCookedFor || 4),
        rating: Number(body.rating || 5),
        notes: String(body.notes || ''),
        verdict: body.verdict || 'Saved',
        updated_at: updatedAt,
      });
      return respond(200, { saved: true, recipeId });
    }

    if (req.method === 'DELETE' && pathname.startsWith('/api/cook-logs/')) {
      const recipeId = decodePathParam(pathname.replace('/api/cook-logs/', '')).trim();
      if (!recipeId) {
        return respond(400, { error: 'recipeId is required.' });
      }
      await store.deleteCookLog(recipeId);
      return respond(200, { deleted: true, recipeId });
    }

    // 9. Host Bookings (closed-loop synced into Partner Dispatch)
    if (req.method === 'GET' && pathname === '/api/bookings') {
      const rows = await store.listHostBookings();
      return respond(200, { bookings: rows });
    }

    if (req.method === 'POST' && pathname === '/api/bookings') {
      const body = await readBody(req);
      const id = `BKG-${Math.floor(100000 + Math.random() * 900000)}`;
      const now = new Date().toISOString();
      const totalUsd = Math.round(Number(body.totalUsd || 0));
      const depositUsd = Math.round(Number(body.depositUsd || Math.round(totalUsd * 0.25)));
      const serviceMode = String(body.serviceMode || 'partner-dropoff');
      const guestsCount = Number(body.guests || 20);
      const occasion = String(body.occasion || 'Gathering');
      const partnerName = String(body.partnerName || '');
      const hubId = String(body.hubId || 'us');
      const city = String(body.city || '');
      const eventDate = String(body.eventDate || 'Upcoming weekend');
      const serveTime = String(body.serveTime || '18:30');
      const hostName = String(body.hostName || 'Va Dunu Host');

      await store.createHostBooking({
        id,
        partner_id: String(body.partnerId || ''),
        partner_name: partnerName,
        hub_id: hubId,
        city,
        occasion,
        service_mode: serviceMode,
        guests: guestsCount,
        event_date: eventDate,
        serve_time: serveTime,
        host_name: hostName,
        host_email: String(body.hostEmail || ''),
        total_usd: totalUsd,
        deposit_usd: depositUsd,
        created_at: now,
      });

      if (serviceMode !== 'diy-bulk' && totalUsd > 0) {
        const bulkSlice = Math.round(totalUsd * 0.30);
        const opsSlice = Math.round(totalUsd * 0.12);
        const partnerSlice = Math.max(0, totalUsd - bulkSlice - opsSlice);
        const cleanPartnerName = partnerName.includes('·')
          ? partnerName.split('·').slice(1).join('·').trim()
          : partnerName || 'Matched Certified Partner';
        await store.createPartnerDispatch({
          id,
          event_name: `${hostName} ${guestsCount}-Guest ${occasion}`,
          hub_id: hubId,
          city: city || `${hubId.toUpperCase()} Hub`,
          partner_name: cleanPartnerName,
          guests: guestsCount,
          playbook_title: occasion,
          event_date_label: `${eventDate} · ${serveTime}`,
          stage: 'Bulk kit shipped',
          order_total_usd: totalUsd,
          bulk_supply_revenue_usd: bulkSlice,
          platform_fee_usd: opsSlice,
          partner_payout_usd: partnerSlice,
          updated_at: now,
        });
      }

      return respond(201, {
        booking: {
          id,
          partnerId: String(body.partnerId || ''),
          partnerName,
          occasion,
          guests: guestsCount,
          eventDate,
          serveTime,
          totalUsd,
          depositUsd,
          createdAt: now,
          persistedToBackend: true,
        },
      });
    }

    // 10. Verified Partner Chef Reviews
    if (req.method === 'GET' && pathname.startsWith('/api/partners/') && pathname.endsWith('/reviews')) {
      const partnerId = decodePathParam(pathname.split('/')[3] || '');
      const rows = await store.listChefReviews(partnerId);
      return respond(200, {
        reviews: rows.map((r) => ({
          id: r.id,
          hostName: r.host_name,
          city: r.city,
          occasion: r.occasion,
          guests: r.guests,
          rating: r.rating,
          quote: r.quote,
          dateLabel: 'Verified host',
          repeatHost: Boolean(r.repeat_host),
        })),
      });
    }

    if (req.method === 'POST' && pathname.startsWith('/api/partners/') && pathname.endsWith('/reviews')) {
      const partnerId = decodePathParam(pathname.split('/')[3] || '');
      const body = await readBody(req);
      const id = `REV-${Math.floor(100000 + Math.random() * 900000)}`;
      const now = new Date().toISOString();
      const rating = Math.max(1, Math.min(5, Number(body.rating || 5)));
      await store.createChefReview({
        id,
        partner_id: partnerId,
        host_name: String(body.hostName || 'Verified Host'),
        city: String(body.city || ''),
        occasion: String(body.occasion || 'Gathering'),
        guests: Number(body.guests || 20),
        rating,
        quote: String(body.quote || ''),
        repeat_host: Boolean(body.repeatHost),
        created_at: now,
      });
      return respond(201, {
        review: {
          id,
          hostName: String(body.hostName || 'Verified Host'),
          city: String(body.city || ''),
          occasion: String(body.occasion || 'Gathering'),
          guests: Number(body.guests || 20),
          rating,
          quote: String(body.quote || ''),
          dateLabel: 'Just now',
          repeatHost: Boolean(body.repeatHost),
        },
      });
    }

    // 11. Commercial Commissary Kitchen Reservations
    if (req.method === 'GET' && pathname === '/api/commissary/reservations') {
      const rows = await store.listCommissaryReservations();
      return respond(200, { reservations: rows });
    }

    if (req.method === 'POST' && pathname === '/api/commissary/reservations') {
      const body = await readBody(req);
      const id = `COM-${Math.floor(100000 + Math.random() * 900000)}`;
      const now = new Date().toISOString();
      const totalUsd = Math.round(Number(body.totalUsd || 0));
      await store.createCommissaryReservation({
        id,
        kitchen_id: String(body.kitchenId || ''),
        kitchen_name: String(body.kitchenName || ''),
        hub_id: String(body.hubId || 'us'),
        partner_name: String(body.partnerName || 'Partner Chef'),
        plan_type: String(body.planType || 'shift'),
        shift_label: String(body.shiftLabel || ''),
        shift_date: String(body.shiftDate || 'Upcoming weekend'),
        walk_in_bulk_drop: Boolean(body.walkInBulkDrop),
        total_usd: totalUsd,
        created_at: now,
      });
      return respond(201, {
        reservation: {
          id,
          kitchenId: String(body.kitchenId || ''),
          kitchenName: String(body.kitchenName || ''),
          partnerName: String(body.partnerName || 'Partner Chef'),
          planType: String(body.planType || 'shift'),
          shiftLabel: String(body.shiftLabel || ''),
          shiftDate: String(body.shiftDate || 'Upcoming weekend'),
          walkInBulkDrop: Boolean(body.walkInBulkDrop),
          totalUsd,
          createdAt: now,
          persistedToBackend: true,
        },
      });
    }

    // 12. Verified Home-Cook Meal Kit Reviews
    if (req.method === 'GET' && pathname.startsWith('/api/kits/') && pathname.endsWith('/reviews')) {
      const kitId = decodePathParam(pathname.split('/')[3] || '');
      const rows = await store.listKitReviews(kitId);
      const reviews = rows.map((r) => ({
        id: r.id,
        cookName: r.cook_name,
        city: r.city,
        tierCooked: r.tier_cooked,
        rating: r.rating,
        quote: r.quote,
        dateLabel: 'Verified cook',
        firstTimeGhanaianCook: Boolean(r.first_time_cook),
      }));
      return respond(200, { reviews });
    }

    if (req.method === 'POST' && pathname.startsWith('/api/kits/') && pathname.endsWith('/reviews')) {
      const kitId = decodePathParam(pathname.split('/')[3] || '');
      const body = await readBody(req);
      const id = `KREV-${Math.floor(100000 + Math.random() * 900000)}`;
      const now = new Date().toISOString();
      const rating = Math.max(1, Math.min(5, Number(body.rating || 5)));
      await store.createKitReview({
        id,
        kit_id: kitId,
        cook_name: String(body.cookName || 'Home Cook'),
        city: String(body.city || 'Verified Kitchen'),
        tier_cooked: String(body.tierCooked || 'Table Box (4–6)'),
        rating,
        quote: String(body.quote || ''),
        first_time_cook: Boolean(body.firstTimeGhanaianCook),
        created_at: now,
      });
      return respond(201, {
        review: {
          id,
          cookName: String(body.cookName || 'Home Cook'),
          city: String(body.city || 'Verified Kitchen'),
          tierCooked: String(body.tierCooked || 'Table Box (4–6)'),
          rating,
          quote: String(body.quote || ''),
          dateLabel: 'Just now',
          firstTimeGhanaianCook: Boolean(body.firstTimeGhanaianCook),
        },
      });
    }

    return respond(404, { error: `Unknown endpoint: ${req.method} ${pathname}` });
  } catch (err) {
    if (err instanceof HttpError) {
      const headers = err.statusCode === 413 ? { Connection: 'close' } : {};
      return respond(err.statusCode, { error: err.message }, headers);
    }
    return respond(500, { error: 'Internal server error' });
  }
}
