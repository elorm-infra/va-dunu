/* The production Vite build replaces this marker with its exact public bundle. */
const BUILD = /* VA_DUNU_BUILD */ null;
const scope = new URL(self.registration.scope);
const prefix = `va-dunu:pwa:${encodeURIComponent(scope.pathname)}:`;
const cacheName = BUILD ? prefix + BUILD.id : '';
const entryAssetUrls = new Set(BUILD?.entryAssets?.map((path) => new URL(path, scope).href));
const lazyAssetUrls = new Set(BUILD?.lazyAssets?.map((path) => new URL(path, scope).href));
const manifestUrl = new URL('audio/manifest.json', scope).href;
const warmUrls = new Set(BUILD?.warm.map((path) => new URL(path, scope).href));
const offlineKey = new URL('__va_dunu_offline_snapshot__', scope).href;
const ownBuild = (name) => name.startsWith(prefix) && /^[0-9a-f]{20}$/.test(name.slice(prefix.length));
const rootPaths = new Set([scope.pathname, new URL('index.html', scope).pathname]);
const anonymousFetch = (url, cache = 'no-store') => fetch(url, { credentials: 'omit', cache, redirect: 'error' });

async function completeOlderBuilds() {
  const names = (await caches.keys()).filter((name) => ownBuild(name) && name !== cacheName);
  const complete = await Promise.all(names.map((name) => caches.match(offlineKey, { cacheName: name })));
  return names.filter((_, index) => Boolean(complete[index]));
}

function isPublicAsset(response, url) {
  if (response.status !== 200 || response.type !== 'basic' || response.redirected || response.url !== url) return false;
  const control = response.headers.get('cache-control') || '';
  if (/\b(?:private|no-store)\b/i.test(control) || response.headers.get('vary')?.includes('*')) return false;
  const type = (response.headers.get('content-type') || '').toLowerCase();
  const path = new URL(url).pathname;
  if (/\.m?js$/.test(path)) return /(?:javascript|ecmascript)/.test(type);
  if (/\.css$/.test(path)) return type.includes('text/css');
  if (/\.(?:png|jpe?g|webp|gif|svg|avif|ico)$/.test(path)) return type.startsWith('image/');
  if (/\.(?:mp3|wav|ogg|m4a)$/.test(path)) return type.startsWith('audio/');
  if (/\.(?:json|webmanifest)$/.test(path)) return type.includes('json');
  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    if (!BUILD) throw new Error('Missing Va Dunu build snapshot');
    if (BUILD.networkOnly) return self.skipWaiting();
    // A rollback can reuse an already installed byte-identical snapshot.
    if (await caches.match(offlineKey, { cacheName })) return self.skipWaiting();
    try {
      const cache = await caches.open(cacheName);
      const results = await Promise.allSettled([...entryAssetUrls].map(async (url) => {
        const response = await anonymousFetch(url, 'default');
        if (!isPublicAsset(response, url)) throw new Error('Va Dunu bundle is incomplete');
        await cache.put(url, response);
      }));
      if (results.some(({ status }) => status === 'rejected')) throw new Error('Va Dunu bundle is incomplete');
      await cache.put(offlineKey, new Response(BUILD.html, {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'strict-origin-when-cross-origin',
        },
      }));
    } catch (error) {
      await caches.delete(cacheName);
      throw error;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // Retain two previous complete builds for open tabs. The old v17 key
    // was not scoped, so never read it or delete it across app scopes.
    const previous = await completeOlderBuilds();
    const discard = BUILD.networkOnly
      ? (await caches.keys()).filter(ownBuild)
      : previous.slice(0, -2);
    await Promise.all(discard.map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function fromOlderBuild(url) {
  const names = (await completeOlderBuilds()).reverse();
  for (const name of names) {
    const response = await caches.match(url, { cacheName: name });
    if (response) return response;
  }
  return undefined;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (!BUILD || BUILD.networkOnly || req.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname) || req.headers.has('Authorization') || req.headers.has('Range')) return;
  if (req.mode === 'navigate') {
    if (!rootPaths.has(url.pathname)) return;
    event.respondWith((async () => {
      try { return await fetch(req, { cache: 'no-store' }); }
      catch (error) {
        const fallback = !url.search && await caches.match(offlineKey, { cacheName });
        if (fallback) return fallback;
        throw error;
      }
    })());
    return;
  }
  if (url.search) return;
  const relative = url.pathname.slice(scope.pathname.length);
  const isKnownAsset = entryAssetUrls.has(url.href) || lazyAssetUrls.has(url.href);
  const isHashedAsset = /^assets\/[A-Za-z0-9_-]+-[A-Za-z0-9_-]{8,}\.(?:m?js|css)$/.test(relative);
  if (isKnownAsset || isHashedAsset) {
    event.respondWith((async () => {
      const current = await caches.match(url.href, { cacheName });
      if (current) return current;
      const older = await fromOlderBuild(url.href);
      if (older) return older;
      if (!isKnownAsset) return fetch(req);
      const response = await anonymousFetch(url.href, 'default');
      if (isPublicAsset(response, url.href)) {
        try {
          const cache = await caches.open(cacheName);
          await cache.put(url.href, response.clone());
        } catch { /* Online execution still works if runtime caching fails. */ }
      }
      return response;
    })());
  } else if (url.href === manifestUrl && warmUrls.has(url.href)) {
    event.respondWith((async () => {
      try {
        const response = await anonymousFetch(url.href, 'default');
        if (isPublicAsset(response, url.href)) {
          try {
            const cache = await caches.open(cacheName);
            await cache.put(url.href, response.clone());
          } catch { /* Online playback still works if warming fails. */ }
        }
        return response;
      } catch (error) {
        const fallback = await caches.match(url.href, { cacheName });
        if (fallback) return fallback;
        throw error;
      }
    })());
  } else if (warmUrls.has(url.href)) {
    event.respondWith((async () => {
      const cached = await caches.match(url.href, { cacheName });
      if (cached) return cached;
      const response = await anonymousFetch(url.href, 'default');
      if (isPublicAsset(response, url.href)) {
        try {
          const cache = await caches.open(cacheName);
          await cache.put(url.href, response.clone());
        } catch { /* Online playback still works if warming fails. */ }
      }
      return response;
    })());
  }
});
