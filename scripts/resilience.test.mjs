import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { handleApiRequest } from '../server/handler.mjs';

const vite = await createServer({
  resolve: {
    alias: {
      '@va-dunu/core': fileURLToPath(new URL('../packages/core/src/index.ts', import.meta.url)),
    },
  },
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'silent',
});

const {
  APP_STORAGE_KEYS,
  CART_STORAGE_KEY,
  clearSavedAppStorage,
  COOKLOGS_STORAGE_KEY,
  HUB_STORAGE_KEY,
  loadValidatedJSON,
  MARKET_STORAGE_KEY,
  readCartItems,
  readCookLogs,
  readHubId,
  readMarketItems,
  readTheme,
  THEME_STORAGE_KEY,
} = await vite.ssrLoadModule('/src/utils/storageGuards.ts');

test.after(async () => {
  await vite.close();
});

test('apiFetch classifies success, disabled 503, other HTTP errors, timeout, and network failures', async () => {
  const { apiFetch, checkBackendHealth } = await vite.ssrLoadModule('/packages/core/src/services/api.ts');
  const originalFetch = globalThis.fetch;

  try {
    // 1. Success
    globalThis.fetch = async () => new Response(JSON.stringify({ status: 'ok', cookLogsEnabled: false }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
    const okResult = await apiFetch('/health');
    assert.deepEqual(okResult, {
      ok: true,
      status: 200,
      data: { status: 'ok', cookLogsEnabled: false },
    });

    // 2. Disabled endpoint (503 + COMMERCE_DISABLED)
    globalThis.fetch = async () => new Response(JSON.stringify({
      error: 'Prototype API unavailable. Live commerce has not been enabled.',
      code: 'COMMERCE_DISABLED',
    }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
    const disabledResult = await apiFetch('/cook-logs');
    assert.deepEqual(disabledResult, {
      ok: false,
      kind: 'disabled',
      status: 503,
      code: 'COMMERCE_DISABLED',
      message: 'Prototype API unavailable. Live commerce has not been enabled.',
    });

    // 3. Other HTTP error (500 with JSON)
    globalThis.fetch = async () => new Response(JSON.stringify({ error: 'Database unavailable', code: 'DB_DOWN' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
    const httpError = await apiFetch('/cook-logs');
    assert.deepEqual(httpError, {
      ok: false,
      kind: 'http',
      status: 500,
      code: 'DB_DOWN',
      message: 'Database unavailable',
    });

    // 4. Other 503 without COMMERCE_DISABLED and non-JSON body
    globalThis.fetch = async () => new Response('Service Unavailable', { status: 503 });
    const plainHttpError = await apiFetch('/cook-logs');
    assert.deepEqual(plainHttpError, {
      ok: false,
      kind: 'http',
      status: 503,
      code: undefined,
      message: undefined,
    });

    // 5. Timeout via AbortController
    globalThis.fetch = (_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        const abortErr = new Error('The operation was aborted.');
        abortErr.name = 'AbortError';
        reject(abortErr);
      });
    });
    const timeoutResult = await apiFetch('/health', { timeoutMs: 15 });
    assert.deepEqual(timeoutResult, { ok: false, kind: 'timeout' });

    // 6. Network failure
    const netErr = new TypeError('Failed to fetch');
    globalThis.fetch = async () => { throw netErr; };
    const networkResult = await apiFetch('/health');
    assert.equal(networkResult.ok, false);
    assert.equal(networkResult.kind, 'network');
    assert.equal(networkResult.error, netErr);

    // 7. checkBackendHealth exposes cookLogsEnabled accurately
    globalThis.fetch = async () => new Response(JSON.stringify({
      status: 'ok',
      engine: 'disabled',
      stripeConnectMode: 'disabled',
      cookLogsEnabled: false,
      geminiTtsEnabled: false,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const previewHealth = await checkBackendHealth();
    assert.equal(previewHealth.connected, true);
    assert.equal(previewHealth.cookLogsEnabled, false);

    globalThis.fetch = async () => new Response(JSON.stringify({
      status: 'ok',
      engine: 'node-sqlite',
      stripeConnectMode: 'connect_test_mode',
      cookLogsEnabled: true,
      geminiTtsEnabled: false,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const demoHealth = await checkBackendHealth();
    assert.equal(demoHealth.connected, true);
    assert.equal(demoHealth.cookLogsEnabled, true);

    globalThis.fetch = async () => { throw new TypeError('Offline'); };
    const offlineHealth = await checkBackendHealth();
    assert.equal(offlineHealth.connected, false);
    assert.equal(offlineHealth.cookLogsEnabled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('/api/health reports cookLogsEnabled false outside local demo mode and true in local demo mode', async () => {
  const invokeHealth = async (env, store) => {
    let status;
    let payload;
    await handleApiRequest(
      { method: 'GET', url: '/api/health' },
      { writeHead(code) { status = code; }, end(body) { payload = JSON.parse(body); } },
      { env, store },
    );
    return { status, payload };
  };

  const nonDemo = await invokeHealth({});
  assert.equal(nonDemo.status, 200);
  assert.equal(nonDemo.payload.cookLogsEnabled, false);
  assert.equal(nonDemo.payload.commerceEnabled, false);

  const prodBlocked = await invokeHealth({
    NODE_ENV: 'production',
    VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true',
  });
  assert.equal(prodBlocked.status, 200);
  assert.equal(prodBlocked.payload.cookLogsEnabled, false);

  const localDemo = await invokeHealth(
    { VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true' },
    {
      engine: 'memory-test',
      async getHealthCounts() {
        return { ordersCount: 0, preordersCount: 0, groceryHandoffsCount: 0 };
      },
    },
  );
  assert.equal(localDemo.status, 200);
  assert.equal(localDemo.payload.cookLogsEnabled, true);
  assert.equal(localDemo.payload.demoMode, true);
});

test('storage guards validate all five localStorage keys and reject corrupted shapes', () => {
  // 1. Hub ID
  assert.equal(readHubId('uk'), 'uk');
  assert.equal(readHubId('gh'), 'gh');
  assert.equal(readHubId('mars'), 'us');
  assert.equal(readHubId('toString'), 'us');
  assert.equal(readHubId('__proto__'), 'us');
  assert.equal(readHubId(42), 'us');
  assert.equal(readHubId(null), 'us');

  // 2. Theme
  assert.equal(readTheme('system'), 'system');
  assert.equal(readTheme('light'), 'light');
  assert.equal(readTheme('dark'), 'dark');
  assert.equal(readTheme('midnight'), 'system');
  assert.equal(readTheme(true), 'system');
  assert.equal(readTheme({}), 'system');

  // 3. Cart items
  const validCartItem = {
    id: 'cart-1',
    productId: 'jollof-kit',
    name: 'Party Jollof Kit',
    category: 'Meal Kits',
    variantLabel: 'Table Box (4-6)',
    unitPriceUsd: 48,
    quantity: 2,
    image: '/images/jollof.jpg',
  };
  assert.deepEqual(readCartItems({}), []);
  assert.deepEqual(readCartItems(123), []);
  assert.deepEqual(readCartItems([
    null,
    'bad',
    [],
    { ...validCartItem, id: '' },
    { ...validCartItem, quantity: 0 },
    { ...validCartItem, quantity: -3 },
    { ...validCartItem, quantity: Number.NaN },
    { ...validCartItem, quantity: Number.POSITIVE_INFINITY },
    { ...validCartItem, unitPriceUsd: -1 },
    { ...validCartItem, variantLabel: 42 },
    { ...validCartItem, category: 'Unknown Category' },
    { id: 'old-kit', productId: 'KIT-JOLLOF', name: 'Saved test meal kit', category: 'Meal Kits', quantity: 1, price: 10 },
    { ...validCartItem, image: 12345 }, // image is optional; invalid image stripped, item preserved
    validCartItem,
  ]), [
    {
      id: 'old-kit',
      productId: 'KIT-JOLLOF',
      name: 'Saved test meal kit',
      category: 'Meal Kits',
      variantLabel: '',
      unitPriceUsd: 10,
      quantity: 1,
    },
    {
      id: 'cart-1',
      productId: 'jollof-kit',
      name: 'Party Jollof Kit',
      category: 'Meal Kits',
      variantLabel: 'Table Box (4-6)',
      unitPriceUsd: 48,
      quantity: 2,
    },
    validCartItem,
  ]);

  // 4. Market items
  const validMarketItem = {
    id: 'mkt-1',
    name: 'Roma Tomatoes',
    amountLabel: '2 lbs',
    marketSection: 'Produce',
    sourceLabel: 'Party Jollof',
    checked: false,
  };
  assert.deepEqual(readMarketItems({}), []);
  assert.deepEqual(readMarketItems(123), []);
  assert.deepEqual(readMarketItems([
    null,
    'tomato',
    { ...validMarketItem, id: '' },
    { ...validMarketItem, name: 42 },
    { ...validMarketItem, amountLabel: 5 },
    { ...validMarketItem, checked: 'yes' },
    { ...validMarketItem, marketSection: 'Hardware Store' },
    { ...validMarketItem, groceryLine: { bad: true } }, // malformed groceryLine dropped, item kept
    validMarketItem,
  ]), [validMarketItem, validMarketItem]);

  // 5. Cook logs
  const validLog = {
    recipeId: 'VD-009',
    date: '2026-12-20',
    cookModeUsed: 'scratch',
    guestsCookedFor: 6,
    rating: 5,
    notes: 'Great smoky bottom.',
    verdict: 'House Favorite',
  };
  assert.deepEqual(readCookLogs([]), {});
  assert.deepEqual(readCookLogs('bad'), {});
  assert.deepEqual(readCookLogs(null), {});
  assert.deepEqual(readCookLogs({
    'VD-009': validLog,
    'VD-BAD-MODE': { ...validLog, recipeId: 'VD-BAD-MODE', cookModeUsed: 'microwave' },
    'VD-BAD-GUESTS': { ...validLog, recipeId: 'VD-BAD-GUESTS', guestsCookedFor: 0 },
    'VD-BAD-RATING': { ...validLog, recipeId: 'VD-BAD-RATING', rating: 9 },
    'VD-BAD-VERDICT': { ...validLog, recipeId: 'VD-BAD-VERDICT', verdict: 'Meh' },
    'VD-NULL': null,
    constructor: validLog,
  }), { 'VD-009': validLog });
});

test('loadValidatedJSON and clearSavedAppStorage handle corrupted JSON and storage errors', () => {
  const backing = new Map([
    [HUB_STORAGE_KEY, '"uk"'],
    [THEME_STORAGE_KEY, '"dark"'],
    [CART_STORAGE_KEY, '{}'],
    [MARKET_STORAGE_KEY, '123'],
    [COOKLOGS_STORAGE_KEY, '{not-valid-json'],
  ]);
  const storage = {
    getItem(key) { return backing.has(key) ? backing.get(key) : null; },
    removeItem(key) { backing.delete(key); },
  };

  assert.equal(loadValidatedJSON(HUB_STORAGE_KEY, 'us', readHubId, storage), 'uk');
  assert.equal(loadValidatedJSON(THEME_STORAGE_KEY, 'system', readTheme, storage), 'dark');
  assert.deepEqual(loadValidatedJSON(CART_STORAGE_KEY, [], readCartItems, storage), []);
  assert.deepEqual(loadValidatedJSON(MARKET_STORAGE_KEY, [], readMarketItems, storage), []);
  assert.deepEqual(loadValidatedJSON(COOKLOGS_STORAGE_KEY, {}, readCookLogs, storage), {});

  const throwingStorage = {
    getItem() { throw new Error('SecurityError'); },
    removeItem() { throw new Error('SecurityError'); },
  };
  assert.equal(loadValidatedJSON(HUB_STORAGE_KEY, 'us', readHubId, throwingStorage), 'us');
  assert.doesNotThrow(() => clearSavedAppStorage(throwingStorage));

  clearSavedAppStorage(storage);
  for (const key of APP_STORAGE_KEYS) {
    assert.equal(backing.has(key), false);
  }
});

test('ErrorBoundary renders children normally and displays plain-language recovery cards on error', async () => {
  const { ErrorBoundary } = await vite.ssrLoadModule('/src/components/ErrorBoundary.tsx');

  // Normal render
  const normalHtml = renderToStaticMarkup(
    React.createElement(ErrorBoundary, { scope: 'section' }, React.createElement('p', null, 'Kitchen ready'))
  );
  assert.match(normalHtml, /Kitchen ready/);

  // Static lifecycle derivation
  assert.deepEqual(ErrorBoundary.getDerivedStateFromError(new Error('Boom')), { hasError: true });

  // Section recovery fallback
  const caught = [];
  let wentHome = 0;
  const sectionInstance = new ErrorBoundary({
    scope: 'section',
    resetKey: '/home',
    onGoHome: () => { wentHome += 1; },
    onError: (err, info) => { caught.push({ err, info }); },
    children: React.createElement('p', null, 'Normal'),
  });
  sectionInstance.setState = (next) => {
    sectionInstance.state = { ...sectionInstance.state, ...next };
  };
  sectionInstance.componentDidCatch(new Error('TypeError: undefined is not a function'), { componentStack: 'at Child' });
  assert.equal(caught.length, 1);
  sectionInstance.state = ErrorBoundary.getDerivedStateFromError();
  const sectionHtml = renderToStaticMarkup(sectionInstance.render());
  assert.match(sectionHtml, /class="recovery-card"/);
  assert.match(sectionHtml, /class="recovery-actions"/);
  assert.match(sectionHtml, /Try again/);
  assert.match(sectionHtml, /Go to Va Dunu home/);
  assert.doesNotMatch(sectionHtml, /TypeError|stack|COMMERCE_DISABLED|undefined/i);

  // Route reset via resetKey change
  const resetPatch = ErrorBoundary.getDerivedStateFromProps(
    { ...sectionInstance.props, resetKey: '/pantry' },
    { hasError: true, prevResetKey: '/home' },
  );
  assert.deepEqual(resetPatch, { hasError: false, prevResetKey: '/pantry' });
  assert.equal(
    ErrorBoundary.getDerivedStateFromProps(
      { ...sectionInstance.props, resetKey: '/pantry' },
      { hasError: false, prevResetKey: '/pantry' },
    ),
    null,
  );

  let resetCalled = 0;
  let reloadCalled = 0;

  // Root recovery fallback wires clearSavedAppStorage in src/main.tsx
  const mainSource = readFileSync('src/main.tsx', 'utf8');
  assert.match(mainSource, /<ErrorBoundary\s+scope="root"\s+onResetStorage=\{clearSavedAppStorage\}/);
  const safeRootInstance = new ErrorBoundary({
    scope: 'root',
    onReload: () => { reloadCalled += 1; },
    children: React.createElement('p', null, 'App'),
  });
  safeRootInstance.state = { hasError: true };
  const safeRootHtml = renderToStaticMarkup(safeRootInstance.render());
  assert.match(safeRootHtml, /Reload page/);
  assert.doesNotMatch(safeRootHtml, /Reset saved data/);

  // Root recovery with clearSavedAppStorage clears all APP_STORAGE_KEYS before reloading
  const storageBacking = new Map(APP_STORAGE_KEYS.map((key) => [key, '"saved"']));
  const fakeStorage = {
    removeItem(key) { storageBacking.delete(key); },
  };
  const rootInstance = new ErrorBoundary({
    scope: 'root',
    onResetStorage: () => {
      resetCalled += 1;
      clearSavedAppStorage(fakeStorage);
    },
    onReload: () => { reloadCalled += 1; },
    children: React.createElement('p', null, 'App'),
  });
  rootInstance.state = { hasError: true };
  const rootHtml = renderToStaticMarkup(rootInstance.render());
  assert.match(rootHtml, /class="recovery-card"/);
  assert.match(rootHtml, /class="recovery-actions"/);
  assert.match(rootHtml, /Reload page/);
  assert.match(rootHtml, /Reset saved data/);
  rootInstance.handleResetStorage();
  assert.equal(resetCalled, 1);
  assert.equal(reloadCalled, 1);
  for (const key of APP_STORAGE_KEYS) {
    assert.equal(storageBacking.has(key), false, `expected ${key} to be cleared on root reset`);
  }

  // Modal recovery fallback
  let closed = 0;
  const modalInstance = new ErrorBoundary({
    scope: 'modal',
    onClose: () => { closed += 1; },
    onGoHome: () => { wentHome += 1; },
    children: React.createElement('p', null, 'Modal'),
  });
  modalInstance.setState = (next) => {
    modalInstance.state = { ...modalInstance.state, ...next };
  };
  modalInstance.state = { hasError: true };
  const modalHtml = renderToStaticMarkup(modalInstance.render());
  assert.match(modalHtml, /<dialog\b[^>]*data-va-dunu-dialog/);
  assert.match(modalHtml, /class="recovery-card"/);
  assert.match(modalHtml, /Close/);
  modalInstance.handleClose();
  assert.equal(closed, 1);
  assert.equal(modalInstance.state.hasError, false);
  sectionInstance.handleGoHome();
  assert.equal(wentHome, 1);
});

test('WebRecoveryStatus renders offline and update-ready banners, supports dismiss/restore transitions, and mounts below SiteHeader', async () => {
  const {
    WebRecoveryStatus,
    getActiveRecoveryNotice,
    recoveryStatusReducer,
  } = await vite.ssrLoadModule('/src/components/WebRecoveryStatus.tsx');

  const originalNavigatorDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const setOnline = (onLine) => {
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { onLine },
    });
  };

  try {
    // 1. Online with no update renders an empty live status region.
    setOnline(true);
    const idleHtml = renderToStaticMarkup(
      React.createElement(WebRecoveryStatus, { helpHref: '/about-preview.html' }),
    );
    assert.equal(idleHtml, '<div role="status" class="recovery-status"></div>');

    // 2. Offline renders the non-dismissible offline notice without refresh/dismiss buttons.
    setOnline(false);
    const offlineHtml = renderToStaticMarkup(
      React.createElement(WebRecoveryStatus, { helpHref: '/about-preview.html', initialUpdateReady: true }),
    );
    assert.match(offlineHtml, /role="status"/);
    assert.match(offlineHtml, /class="recovery-status-banner"/);
    assert.match(offlineHtml, /<strong>You’re offline\.<\/strong>/);
    assert.doesNotMatch(offlineHtml, /Refresh now/);
    assert.doesNotMatch(offlineHtml, /Later/);

    // 3. Online with an update ready renders About updates, Later, and Refresh now actions.
    setOnline(true);
    const updateHtml = renderToStaticMarkup(
      React.createElement(WebRecoveryStatus, { helpHref: '/about-preview.html', initialUpdateReady: true }),
    );
    assert.match(updateHtml, /role="status"/);
    assert.match(updateHtml, /class="recovery-status-banner"/);
    assert.match(updateHtml, /<strong>An update is ready\.<\/strong>/);
    assert.match(updateHtml, /href="\/about-preview\.html#offline"/);
    assert.match(updateHtml, /About updates/);
    assert.match(updateHtml, /class="btn-secondary"[^>]*>Later<\/button>/);
    assert.match(updateHtml, /class="btn-primary"[^>]*>Refresh now<\/button>/);
  } finally {
    if (originalNavigatorDesc) {
      Object.defineProperty(globalThis, 'navigator', originalNavigatorDesc);
    }
  }

  // 4. Reducer and active-notice priority rules: dismiss, offline override, online restore, and newer controllerchange reset.
  let state = { offline: false, updateReady: false, dismissed: false };
  assert.equal(getActiveRecoveryNotice(state), null);

  state = recoveryStatusReducer(state, { type: 'controllerchange' });
  assert.equal(getActiveRecoveryNotice(state), 'update');

  // Offline takes priority over updateReady; returning online restores update notice if not dismissed.
  state = recoveryStatusReducer(state, { type: 'offline' });
  assert.equal(getActiveRecoveryNotice(state), 'offline');
  state = recoveryStatusReducer(state, { type: 'online' });
  assert.equal(getActiveRecoveryNotice(state), 'update');

  // Dismissing hides the update notice, while offline remains non-dismissible.
  state = recoveryStatusReducer(state, { type: 'dismiss' });
  assert.equal(state.dismissed, true);
  assert.equal(getActiveRecoveryNotice(state), null);
  state = recoveryStatusReducer(state, { type: 'offline' });
  assert.equal(getActiveRecoveryNotice(state), 'offline');
  state = recoveryStatusReducer(state, { type: 'online' });
  assert.equal(getActiveRecoveryNotice(state), null);

  // A newer controllerchange resets dismissed to false and surfaces the update notice again.
  state = recoveryStatusReducer(state, { type: 'controllerchange' });
  assert.equal(state.dismissed, false);
  assert.equal(getActiveRecoveryNotice(state), 'update');

  // 5. App.tsx mounts WebRecoveryStatus directly below SiteHeader and not inside site-footer.
  const appSource = readFileSync('src/App.tsx', 'utf8');
  const headerCloseIdx = appSource.indexOf('onOpenCommandPalette={() => setPaletteOpen(true)}');
  const recoveryIdx = appSource.indexOf('<WebRecoveryStatus helpHref={helpHref} />');
  const footerIdx = appSource.indexOf('<footer className="site-footer">');
  assert.notEqual(headerCloseIdx, -1);
  assert.notEqual(recoveryIdx, -1);
  assert.notEqual(footerIdx, -1);
  assert(
    recoveryIdx > headerCloseIdx && recoveryIdx < footerIdx,
    'WebRecoveryStatus must mount after SiteHeader and before site-footer',
  );
  const footerSection = appSource.slice(footerIdx);
  assert.doesNotMatch(footerSection, /WebRecoveryStatus/);
});

test('StorageWarningBanner renders accessible alert markup and App routes all storage writes through persistStorage', async () => {
  const { StorageWarningBanner } = await vite.ssrLoadModule('/src/components/StorageWarningBanner.tsx');

  const emptyHtml = renderToStaticMarkup(
    React.createElement(StorageWarningBanner, { message: null, onDismiss: () => {} })
  );
  assert.equal(emptyHtml, '');

  const activeHtml = renderToStaticMarkup(
    React.createElement(StorageWarningBanner, {
      message: 'Browser storage is full or unavailable.',
      onDismiss: () => {},
    })
  );
  assert.match(activeHtml, /role="alert"/);
  assert.match(activeHtml, /Browser storage is full or unavailable\./);
  assert.match(activeHtml, /Dismiss/);

  const appSource = readFileSync('src/App.tsx', 'utf8');
  assert.doesNotMatch(appSource, /localStorage\.setItem/, 'src/App.tsx should route all writes through persistStorage');
  assert.match(appSource, /persistStorage\(MARKET_STORAGE_KEY/);
  assert.match(appSource, /persistStorage\(COOK_TIMERS_KEY/);
  assert.match(appSource, /persistStorage\(COOK_PROGRESS_KEY/);
  assert.match(appSource, /<StorageWarningBanner/);
});
