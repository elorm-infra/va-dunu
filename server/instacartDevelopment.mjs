// Not registered by server/handler.mjs, the public API or any deployment.
import { INSTACART_SHOPPING_LIST_PATH, qualifyInstacartShoppingList }
  from '../packages/core/src/services/instacartShoppingList.ts';

export const DEVELOPMENT_ROUTE = '/api/qualification/instacart/shopping-list';
export const DEVELOPMENT_UPSTREAM = 'https://connect.dev.instacart.tools' + INSTACART_SHOPPING_LIST_PATH;

const MAX_INBOUND_BYTES = 512;
const MAX_PROVIDER_BYTES = 4096;
const BODY_TIMEOUT_MS = 3000;
const REQUEST_TIMEOUT_MS = 5000;
const ADMISSION_TIMEOUT_MS = 2000;
const WINDOW_MS = 60_000;
const GLOBAL_ATTEMPTS = 12;
const SUBJECT_ATTEMPTS = 3;
const MAX_IN_FLIGHT = 4;
const BUDGET_POLICY = Object.freeze({
  namespace: 'va-dunu-instacart-development',
  windowMs: WINDOW_MS, globalAttempts: GLOBAL_ATTEMPTS, subjectAttempts: SUBJECT_ATTEMPTS,
});
const CACHE_MS = 12 * 60 * 60 * 1000;
const MAX_CACHED = 64;
const PUBLIC_ORIGINS = new Set([
  'theghanatable.com', 'www.theghanatable.com', 'va-dunu.vercel.app',
  'va-dunu-infraiq-labs.vercel.app', 'va-dunu-git-main-infraiq-labs.vercel.app',
  'elorm-infra.github.io',
]);
const FIXTURE_IDS = new Set(['party-jollof', 'light-soup', 'groundnut-stew']);
const SUBJECT = /^[A-Za-z0-9_-]{8,128}$/;

const jsonType = (headers) => headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() === 'application/json';
const response = (state, status, extra = {}) => Response.json({ state, ...extra }, {
  status,
  headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
});

async function boundedJson(message, maxBytes, signal) {
  const length = message.headers.get('content-length');
  if (!jsonType(message.headers) || !message.body || (length !== null &&
      (!/^\d+$/.test(length) || Number(length) > maxBytes))) throw new Error('Unsupported JSON body');
  const reader = message.body.getReader();
  const timeouts = { once: true };
  let onAbort;
  const interrupt = new Promise((_, reject) => {
    onAbort = () => reject(new Error('Body timeout'));
    signal.addEventListener('abort', onAbort, timeouts);
    if (signal.aborted) onAbort();
  });
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let text = '';
  let size = 0;
  try {
    while (true) {
      const { done, value } = await Promise.race([reader.read(), interrupt]);
      if (done) return JSON.parse(text + decoder.decode());
      size += value.length;
      if (size > maxBytes) throw new Error('Body too large');
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    signal.removeEventListener('abort', onAbort, timeouts);
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

async function withDeadline(work, timeout) {
  const signal = AbortSignal.timeout(timeout);
  let onAbort;
  const expired = new Promise((_, reject) => {
    onAbort = () => reject(new Error('Qualification deadline expired'));
    signal.addEventListener('abort', onAbort, { once: true });
  });
  try {
    return await Promise.race([Promise.resolve().then(() => work(signal)), expired]);
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
}

/** A development transport. No default fetch, environment aliases, redirects or production URL. */
export function createInstacartDevelopmentTransport({ developmentKey, fetchImpl } = {}) {
  if (typeof developmentKey !== 'string' || !/^[A-Za-z0-9_.-]{8,256}$/.test(developmentKey) ||
      typeof fetchImpl !== 'function') return null;
  return {
    async createShoppingList(path, body) {
      if (path !== INSTACART_SHOPPING_LIST_PATH) throw new Error('Unsupported operation');
      const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
      const upstream = await fetchImpl(DEVELOPMENT_UPSTREAM, {
        method: 'POST', signal, redirect: 'error', cache: 'no-store', credentials: 'omit',
        headers: {
          Accept: 'application/json', 'Content-Type': 'application/json',
          Authorization: 'Bearer ' + developmentKey,
        },
        body: JSON.stringify(body),
      });
      if (upstream.status !== 200 || upstream.redirected || upstream.url !== DEVELOPMENT_UPSTREAM) {
        // Do not consume, log or pass through any rejected provider response.
        void upstream.body?.cancel().catch(() => {});
        throw new Error('Development shopping list unavailable');
      }
      return boundedJson(upstream, MAX_PROVIDER_BYTES, signal);
    },
  };
}

/** Instance-local defense in depth. Enablement also requires an independent atomic shared budget. */
function createLocalBudget() {
  const events = [];
  return (subject, now) => {
    // Sliding window, bounded by the global accepted-attempt limit.
    while (events.length && events[0].at + WINDOW_MS <= now) events.shift();
    if (events.length >= GLOBAL_ATTEMPTS ||
        events.filter(event => event.subject === subject).length >= SUBJECT_ATTEMPTS) return false;
    events.push({ subject, at: now });
    return true;
  };
}

function validPrivateOrigin(value) {
  try {
    const url = new URL(value);
    return url.origin === value && url.protocol === 'https:' &&
      !PUBLIC_ORIGINS.has(url.hostname);
  } catch {
    return false;
  }
}

/** Synthetic qualification only. Dependencies are server-owned; caller supplies only an allowlisted fixture ID. */
export function createInstacartDevelopmentHandler({
  enabled, environment, privateOrigin, authenticate, consumeSharedBudget, getSyntheticFixture, transport,
  now: wallClock = Date.now,
} = {}) {
  const configured = enabled === true && environment === 'development' && validPrivateOrigin(privateOrigin) &&
    typeof authenticate === 'function' && typeof consumeSharedBudget === 'function' &&
    typeof getSyntheticFixture === 'function' && typeof transport?.createShoppingList === 'function';
  const consumeLocalBudget = createLocalBudget();
  const inFlight = new Map();
  const cached = new Map();
  let lastTime = 0;
  const now = () => { lastTime = Math.max(lastTime, wallClock()); return lastTime; };

  return async function handle(request) {
    if (!configured) return response('disabled', 503);
    const address = new URL(request.url);
    if (address.origin !== privateOrigin || address.pathname !== DEVELOPMENT_ROUTE || address.search) {
      return response('not_found', 404);
    }
    if (request.method !== 'POST') return response('method_not_allowed', 405);
    if (request.headers.get('origin') !== privateOrigin) return response('not_found', 404);

    let subject;
    try { subject = await withDeadline(signal => authenticate(request, { signal }), ADMISSION_TIMEOUT_MS); } catch { return response('unavailable', 503); }
    if (typeof subject !== 'string' || !SUBJECT.test(subject)) return response('not_authorized', 403);

    let id;
    try {
      const body = await boundedJson(request, MAX_INBOUND_BYTES, AbortSignal.timeout(BODY_TIMEOUT_MS));
      if (!body || Object.keys(body).length !== 1 || !FIXTURE_IDS.has(body.fixtureId)) throw new Error('Unknown fixture');
      id = body.fixtureId;
    } catch { return response('invalid_fixture', 400); }

    const cacheKey = subject + ':' + id;
    const currentTime = now();
    const previous = cached.get(cacheKey);
    if (previous?.expiresAt > currentTime) return response('shopping_list_ready', 200, { shoppingListUrl: previous.url });
    if (previous) cached.delete(cacheKey);
    const running = inFlight.get(cacheKey);
    if (running) return (await running).clone();
    if (inFlight.size >= MAX_IN_FLIGHT || !consumeLocalBudget(subject, currentTime)) {
      return response('rate_limited', 429);
    }

    const work = (async () => {
      try {
        if (await withDeadline(signal => consumeSharedBudget(subject, BUDGET_POLICY, { signal }), ADMISSION_TIMEOUT_MS) !== true) return response('rate_limited', 429);
        const fixture = await withDeadline(signal => getSyntheticFixture(id, subject, { signal }), ADMISSION_TIMEOUT_MS);
        if (!Array.isArray(fixture) || !fixture.length || fixture.length > 100) return response('unavailable', 503);
        const result = await qualifyInstacartShoppingList(fixture, 'us', { transport });
        if (result.state !== 'shopping_list_ready') return response(result.state, 503);
        if (cached.size >= MAX_CACHED) cached.delete(cached.keys().next().value);
        cached.set(cacheKey, { url: result.shoppingListUrl, expiresAt: now() + CACHE_MS });
        return response('shopping_list_ready', 200, { shoppingListUrl: result.shoppingListUrl });
      } catch {
        return response('unavailable', 503);
      }
    })();
    inFlight.set(cacheKey, work);
    try { return (await work).clone(); } finally { inFlight.delete(cacheKey); }
  };
}
