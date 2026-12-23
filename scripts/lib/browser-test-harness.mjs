import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer as createNetServer } from 'node:net';
import { extname, resolve, sep } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const require = createRequire(import.meta.url);

export const EXPO_ORIGIN = 'https://native-qualification.example';
export const EXPO_MOUNT = '/va-dunu/mobile';

const EXPO_ROOT = resolve('apps/mobile/dist');
const EXPO_MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
};

export async function launchChromium() {
  const { chromium } = require(process.env.VA_DUNU_PLAYWRIGHT || 'playwright');
  return chromium.launch(process.env.VA_DUNU_CHROMIUM
    ? { executablePath: process.env.VA_DUNU_CHROMIUM, args: ['--no-sandbox', '--disable-dev-shm-usage'] }
    : { channel: 'chrome', headless: true });
}

export function allocatePort(host = '127.0.0.1') {
  return new Promise((resolvePort, reject) => {
    const server = createNetServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, host, () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close((error) => (error ? reject(error) : resolvePort(port)));
    });
  });
}

export async function installRouteIsolation(target, origin, options = {}) {
  const {
    allowedMethods = ['GET'],
    stubApi = true,
    apiError = 'Local preview',
    trackPathPrefixes = [],
    trackCrossOrigin = false,
    abortHosts = [],
    onAllowedRequest,
  } = options;
  const allowedOrigin = typeof origin === 'string' ? new URL(origin).origin : origin.origin;
  const writes = [];
  await target.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    if (method === 'GET' && abortHosts.includes(url.hostname)) return route.abort();
    const methodAllowed = allowedMethods.includes(method);
    const sameOrigin = url.origin === allowedOrigin;
    if (!methodAllowed || (trackCrossOrigin && !sameOrigin) || trackPathPrefixes.some((prefix) => url.pathname.startsWith(prefix))) {
      writes.push(`${method} ${url.pathname}`);
    }
    if (!sameOrigin || !methodAllowed) return route.abort();
    if (onAllowedRequest && await onAllowedRequest(route, request, url) === true) return;
    if (url.pathname.startsWith('/api/')) {
      if (stubApi === 'abort') return route.abort();
      if (stubApi) return route.fulfill({ status: 503, json: { error: apiError } });
    }
    return route.continue();
  });
  return writes;
}

async function stopProcess(child, timeoutMs = 5000) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, 'exit').catch(() => {});
  child.kill('SIGTERM');
  const ac = new AbortController();
  try {
    await Promise.race([
      exited,
      delay(timeoutMs, undefined, { signal: ac.signal }).then(() => {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
      }).catch(() => {}),
    ]);
  } finally {
    ac.abort();
  }
}

export async function withViteBrowser(optionsOrFn, maybeFn) {
  const options = typeof optionsOrFn === 'function' ? {} : (optionsOrFn || {});
  const fn = typeof optionsOrFn === 'function' ? optionsOrFn : maybeFn;
  const {
    mode = 'preview',
    port: explicitPort,
    attempts = 45,
    intervalMs = 200,
    shutdownTimeoutMs = 5000,
  } = options;
  const port = explicitPort ?? await allocatePort('127.0.0.1');
  const origin = `http://127.0.0.1:${port}`;
  const args = ['node_modules/vite/bin/vite.js'];
  if (mode === 'preview') args.push('preview');
  else if (mode !== 'dev') throw new Error(`Unsupported Vite mode: ${mode}`);
  args.push('--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock');

  const vite = spawn(process.execPath, args, { stdio: 'ignore' });
  let browser;
  try {
    let ready = false;
    for (let attempt = 0; attempt < attempts && vite.exitCode === null; attempt++) {
      try {
        if ((await fetch(origin)).ok) { ready = true; break; }
      } catch { /* Vite is starting. */ }
      await delay(intervalMs);
    }
    if (!ready || vite.exitCode !== null) {
      throw new Error(`fresh Vite ${mode} server not available at ${origin}`);
    }
    browser = await launchChromium();
    const isolate = (target, routeOptions) => installRouteIsolation(target, origin, routeOptions);
    return await fn({ browser, origin, port, vite, isolate });
  } finally {
    await browser?.close();
    await stopProcess(vite, shutdownTimeoutMs);
  }
}

export async function openExpoBrowser(viewport = { width: 390, height: 844 }, colorScheme = 'light') {
  const browser = await launchChromium();
  try {
    const context = await browser.newContext({ viewport, colorScheme, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const writes = [];
    await context.route('**/*', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.method() !== 'GET') writes.push(`${request.method()} ${url.pathname}`);
      if (request.method() !== 'GET' || url.origin !== EXPO_ORIGIN ||
          (url.pathname !== EXPO_MOUNT && !url.pathname.startsWith(`${EXPO_MOUNT}/`))) return route.abort();
      try {
        const path = decodeURIComponent(url.pathname.slice(EXPO_MOUNT.length)) || '/';
        let file = resolve(EXPO_ROOT, `.${path}`);
        if (file !== EXPO_ROOT && !file.startsWith(EXPO_ROOT + sep)) return route.fulfill({ status: 404 });
        try {
          if ((await stat(file)).isDirectory()) file = resolve(file, 'index.html');
          await stat(file);
        } catch {
          if (extname(path)) return route.fulfill({ status: 404 });
          file = resolve(EXPO_ROOT, 'index.html');
        }
        return route.fulfill({ status: 200, contentType: EXPO_MIME[extname(file)] || 'application/octet-stream', body: await readFile(file) });
      } catch {
        return route.fulfill({ status: 404 });
      }
    });
    return { browser, context, writes, origin: EXPO_ORIGIN, mount: EXPO_MOUNT };
  } catch (error) {
    await browser.close();
    throw error;
  }
}

export function resolveLoopbackOrigin(originEnv, fallback = 'http://127.0.0.1:4181/') {
  const origin = new URL((originEnv && process.env[originEnv]) || fallback);
  if (origin.protocol !== 'http:' || origin.hostname !== '127.0.0.1') {
    throw new Error(`Expected loopback http://127.0.0.1 origin, received ${origin.href}`);
  }
  return origin;
}

export async function withExternalOriginBrowser(optionsOrFn, maybeFn) {
  const options = typeof optionsOrFn === 'function' ? {} : (optionsOrFn || {});
  const fn = typeof optionsOrFn === 'function' ? optionsOrFn : maybeFn;
  const origin = resolveLoopbackOrigin(options.originEnv, options.fallbackOrigin);
  const browser = await launchChromium();
  try {
    const isolate = (target, routeOptions) => installRouteIsolation(target, origin, routeOptions);
    return await fn({ browser, origin, isolate });
  } finally {
    await browser.close();
  }
}
