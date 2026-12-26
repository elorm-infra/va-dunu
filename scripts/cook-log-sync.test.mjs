import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createServer as createViteServer } from 'vite';

function createMockReq(method, url, body = null, headers = {}) {
  const payload = body === null ? '' : typeof body === 'string' ? body : JSON.stringify(body);
  const req = Readable.from(payload ? [Buffer.from(payload)] : []);
  req.method = method;
  req.url = url;
  req.headers = {
    host: '127.0.0.1:8787',
    ...(body !== null ? { 'content-type': 'application/json' } : {}),
    ...headers,
  };
  return req;
}

function createMockRes() {
  let statusCode = 200;
  let headers = {};
  const chunks = [];
  return {
    writeHead(code, nextHeaders = {}) {
      statusCode = code;
      headers = { ...headers, ...nextHeaders };
    },
    end(chunk) {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    },
    get statusCode() {
      return statusCode;
    },
    get headers() {
      return headers;
    },
    get json() {
      const text = Buffer.concat(chunks).toString('utf8');
      return text ? JSON.parse(text) : null;
    },
  };
}

test('DELETE /api/cook-logs/:recipeId removes row in SQLite store and preserves uncooked notes', async () => {
  const { handleApiRequest } = await import('../server/handler.mjs');
  const { createSqliteStore } = await import('../server/store.mjs');

  const store = await createSqliteStore();
  const env = { ...process.env, VA_DUNU_ENABLE_LOCAL_DEMO_API: 'true', NODE_ENV: 'development' };

  try {
    await store.deleteCookLog('VD-001');
    await store.deleteCookLog('VD-009');
    // 1. PUT a cooked entry
    const putRes = createMockRes();
    await handleApiRequest(
      createMockReq('PUT', '/api/cook-logs/VD-001', {
        recipeId: 'VD-001',
        date: '2026-12-23',
        cookModeUsed: 'scratch',
        guestsCookedFor: 6,
        rating: 5,
        notes: 'Used 2 habaneros and toasted dried shrimp longer.',
        verdict: 'House Favorite',
        cooked: true,
        updatedAt: '2026-12-23T12:00:00.000Z',
      }),
      putRes,
      { store, env }
    );
    assert.equal(putRes.statusCode, 200);
    assert.deepEqual(putRes.json, { saved: true, recipeId: 'VD-001' });

    // 2. PUT an uncooked note-only entry (must not force-mark cooked)
    const putUncookedRes = createMockRes();
    await handleApiRequest(
      createMockReq('PUT', '/api/cook-logs/VD-009', {
        recipeId: 'VD-009',
        date: '',
        cookModeUsed: 'scratch',
        guestsCookedFor: 4,
        rating: 4,
        notes: 'Try smoked paprika next time.',
        verdict: 'Retest',
        cooked: false,
        updatedAt: '2026-12-23T12:05:00.000Z',
      }),
      putUncookedRes,
      { store, env }
    );
    assert.equal(putUncookedRes.statusCode, 200);

    // 3. GET returns both entries with cooked flags intact
    const getRes1 = createMockRes();
    await handleApiRequest(createMockReq('GET', '/api/cook-logs'), getRes1, { store, env });
    assert.equal(getRes1.statusCode, 200);
    assert.equal(getRes1.json.cookLogs['VD-001'].cooked, true);
    assert.equal(getRes1.json.cookLogs['VD-001'].date, '2026-12-23');
    assert.equal(getRes1.json.cookLogs['VD-009'].cooked, false);
    assert.equal(getRes1.json.cookLogs['VD-009'].date, '');
    assert.equal(getRes1.json.cookLogs['VD-009'].notes, 'Try smoked paprika next time.');

    // 4. DELETE removes VD-001 and returns HTTP 200
    const delRes = createMockRes();
    await handleApiRequest(createMockReq('DELETE', '/api/cook-logs/VD-001'), delRes, { store, env });
    assert.equal(delRes.statusCode, 200);
    assert.deepEqual(delRes.json, { deleted: true, recipeId: 'VD-001' });

    // 5. GET confirms VD-001 is permanently removed while VD-009 remains
    const getRes2 = createMockRes();
    await handleApiRequest(createMockReq('GET', '/api/cook-logs'), getRes2, { store, env });
    assert.equal(getRes2.statusCode, 200);
    assert.equal('VD-001' in getRes2.json.cookLogs, false);
    assert.equal(getRes2.json.cookLogs['VD-009'].notes, 'Try smoked paprika next time.');
  } finally {
    await store.deleteCookLog('VD-001');
    await store.deleteCookLog('VD-009');
  }
});

test('Supabase store deleteCookLog enforces user_id and recipe_id scoping', async () => {
  const { createSupabaseStore } = await import('../server/store.mjs');
  const recordedCalls = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    recordedCalls.push({ url: String(url), method: init.method || 'GET', headers: init.headers || {} });
    return new Response(null, { status: 204 });
  };

  try {
    const sbStore = createSupabaseStore({
      url: 'https://demo.supabase.co',
      key: 'service-role-key',
    });

    await assert.rejects(
      () => sbStore.deleteCookLog('VD-001'),
      (err) => err.name === 'HttpError' && err.statusCode === 400
    );
    await assert.rejects(
      () => sbStore.deleteCookLog('', '11111111-1111-4111-8111-111111111111'),
      (err) => err.name === 'HttpError' && err.statusCode === 400
    );

    await sbStore.deleteCookLog('VD-001', '11111111-1111-4111-8111-111111111111');
    assert.equal(recordedCalls.length, 1);
    assert.equal(recordedCalls[0].method, 'DELETE');
    assert.equal(
      recordedCalls[0].url,
      'https://demo.supabase.co/rest/v1/cook_logs?user_id=eq.11111111-1111-4111-8111-111111111111&recipe_id=eq.VD-001'
    );
    assert.equal(recordedCalls[0].headers.Prefer, 'return=minimal');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('cookLogSync reconciles tombstones, pending saves, last-write-wins, and API delete helper', async () => {
  const vite = await createViteServer({
    root: process.cwd(),
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'silent',
  });

  const origFetch = globalThis.fetch;
  try {
    const sync = await vite.ssrLoadModule('/packages/core/src/utils/cookLogSync.ts');
    const api = await vite.ssrLoadModule('/packages/core/src/services/api.ts');
    const guards = await vite.ssrLoadModule('/src/utils/storageGuards.ts');

    // 1. isCookLogCooked handles legacy entries and explicit cooked: false
    assert.equal(
      sync.isCookLogCooked({
        recipeId: 'VD-001',
        date: '2026-12-20',
        cookModeUsed: 'scratch',
        guestsCookedFor: 4,
        rating: 5,
        notes: 'Legacy cooked',
        verdict: 'Saved',
      }),
      true
    );
    assert.equal(
      sync.isCookLogCooked({
        recipeId: 'VD-001',
        date: '',
        cookModeUsed: 'scratch',
        guestsCookedFor: 4,
        rating: 5,
        notes: 'Note only',
        verdict: 'Saved',
        cooked: false,
      }),
      false
    );

    // 1b. hasCookLogContent detects non-empty notes, non-default ratings, and non-default verdicts
    assert.equal(sync.hasCookLogContent(null), false);
    assert.equal(sync.hasCookLogContent(undefined), false);
    assert.equal(
      sync.hasCookLogContent({
        recipeId: 'VD-001',
        date: '2026-12-20',
        cookModeUsed: 'scratch',
        guestsCookedFor: 4,
        rating: 5,
        notes: '   ',
        verdict: 'Saved',
        cooked: true,
      }),
      false
    );
    assert.equal(
      sync.hasCookLogContent({
        recipeId: 'VD-001',
        date: '',
        cookModeUsed: 'scratch',
        guestsCookedFor: 4,
        rating: 5,
        notes: 'Add more ginger next time',
        verdict: 'Saved',
        cooked: false,
      }),
      true
    );
    assert.equal(
      sync.hasCookLogContent({
        recipeId: 'VD-001',
        date: '',
        cookModeUsed: 'scratch',
        guestsCookedFor: 4,
        rating: 4,
        notes: '',
        verdict: 'Saved',
        cooked: false,
      }),
      true
    );
    assert.equal(
      sync.hasCookLogContent({
        recipeId: 'VD-001',
        date: '',
        cookModeUsed: 'scratch',
        guestsCookedFor: 4,
        rating: 5,
        notes: '',
        verdict: 'House Favorite',
        cooked: false,
      }),
      true
    );
    assert.equal(
      sync.hasCookLogContent({
        recipeId: 'VD-001',
        date: '',
        cookModeUsed: 'scratch',
        guestsCookedFor: 4,
        rating: 5,
        notes: '',
        verdict: 'Retest',
        cooked: false,
      }),
      true
    );
    assert.equal(sync.COOK_LOG_UNDO_WINDOW_MS, 8000);

    // 2. Pending delete tombstone prevents resurrection from server and schedules toDelete
    let state = sync.createEmptyCookLogSyncState();
    state = sync.recordPendingCookLogDelete(state, 'VD-001', '2026-12-23T12:10:00.000Z');
    state = sync.recordPendingCookLogSave(state, 'VD-009', '2026-12-23T12:12:00.000Z');

    const localLogs = {
      'VD-009': {
        recipeId: 'VD-009',
        date: '2026-12-23',
        cookModeUsed: 'scratch',
        guestsCookedFor: 6,
        rating: 5,
        notes: 'Local pending note',
        verdict: 'House Favorite',
        cooked: true,
        updatedAt: '2026-12-23T12:12:00.000Z',
      },
      'VD-010': {
        recipeId: 'VD-010',
        date: '2026-12-20',
        cookModeUsed: 'scratch',
        guestsCookedFor: 4,
        rating: 4,
        notes: 'Older local',
        verdict: 'Saved',
        cooked: true,
        updatedAt: '2026-12-20T10:00:00.000Z',
      },
    };
    const serverLogs = {
      'VD-001': {
        recipeId: 'VD-001',
        date: '2026-12-19',
        cookModeUsed: 'scratch',
        guestsCookedFor: 4,
        rating: 5,
        notes: 'Should stay deleted',
        verdict: 'Saved',
        cooked: true,
        updatedAt: '2026-12-19T10:00:00.000Z',
      },
      'VD-009': {
        recipeId: 'VD-009',
        date: '2026-12-18',
        cookModeUsed: 'scratch',
        guestsCookedFor: 4,
        rating: 3,
        notes: 'Stale server note',
        verdict: 'Retest',
        cooked: true,
        updatedAt: '2026-12-18T10:00:00.000Z',
      },
      'VD-010': {
        recipeId: 'VD-010',
        date: '2026-12-22',
        cookModeUsed: 'scratch',
        guestsCookedFor: 4,
        rating: 5,
        notes: 'Newer server note',
        verdict: 'House Favorite',
        cooked: true,
        updatedAt: '2026-12-22T10:00:00.000Z',
      },
    };

    const reconciled = sync.reconcileCookLogsWithServer(localLogs, serverLogs, state);
    assert.equal('VD-001' in reconciled.merged, false, 'tombstoned entry must not resurrect');
    assert.deepEqual(reconciled.toDelete, ['VD-001']);
    assert.equal(reconciled.merged['VD-009'].notes, 'Local pending note');
    assert.equal(reconciled.toPush.length, 1);
    assert.equal(reconciled.toPush[0].recipeId, 'VD-009');
    assert.equal(reconciled.merged['VD-010'].notes, 'Newer server note');

    // 3. clearPendingCookLogOp removes tombstone after server confirmation
    const cleared = sync.clearPendingCookLogOp(state, 'VD-001', 'delete');
    assert.equal('VD-001' in cleared.pendingDeletes, false);

    // 4. deleteCookLogFromBackend sends DELETE and handles 200 vs 500
    api.configureVaDunuApi({ baseUrl: 'http://127.0.0.1:8787/api' });
    let capturedDelete = null;
    globalThis.fetch = async (url, init = {}) => {
      capturedDelete = { url: String(url), method: init.method };
      return new Response(JSON.stringify({ deleted: true, recipeId: 'VD-001' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };
    assert.equal(await api.deleteCookLogFromBackend('VD-001'), true);
    assert.equal(capturedDelete.method, 'DELETE');
    assert.equal(capturedDelete.url, 'http://127.0.0.1:8787/api/cook-logs/VD-001');

    globalThis.fetch = async () => new Response('Server error', { status: 500 });
    assert.equal(await api.deleteCookLogFromBackend('VD-001'), false);

    // 5. storageGuards preserves legacy cook logs and reports quota errors cleanly
    const legacyParsed = guards.readCookLogs({
      'VD-001': {
        recipeId: 'VD-001',
        date: '2026-12-01',
        cookModeUsed: 'scratch',
        guestsCookedFor: 4,
        rating: 5,
        notes: 'Legacy entry',
        verdict: 'Saved',
      },
    });
    assert.equal(legacyParsed['VD-001'].notes, 'Legacy entry');
    assert.equal(
      guards.safeSetStorageItem('test-key', 'value', {
        setItem() {
          throw new Error('QuotaExceededError');
        },
      }),
      false
    );
  } finally {
    globalThis.fetch = origFetch;
    await vite.close();
  }
});

test('createCookLogSyncController handles hydration, reconciliation, save/delete/retry, error recovery, and disposal', async () => {
  const vite = await createViteServer({
    root: process.cwd(),
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const core = await vite.ssrLoadModule('/packages/core/src/index.ts');
    let tick = 0;
    const clock = () => `2026-12-25T12:00:0${tick++}.000Z`;

    // 1. Hydration merges local storage while preserving pre-hydration writes and tombstones
    const savedLogsWrites = [];
    const savedSyncWrites = [];
    const hydrationController = core.createCookLogSyncController({
      clock,
      storage: {
        saveCookLogs: (logs) => savedLogsWrites.push(logs),
        saveSyncState: (state) => savedSyncWrites.push(state),
      },
      api: {
        checkBackendHealth: async () => ({ connected: false, cookLogsEnabled: false }),
        fetchCookLogs: async () => null,
        syncCookLogToBackend: async () => true,
        deleteCookLogFromBackend: async () => true,
      },
    });

    await hydrationController.saveCookLog({
      recipeId: 'VD-002',
      date: '2026-12-25',
      cookModeUsed: 'scratch',
      guestsCookedFor: 4,
      rating: 5,
      notes: 'Pre-hydration edit',
      verdict: 'House Favorite',
      cooked: true,
    });
    await hydrationController.removeCookLog('VD-003');

    hydrationController.hydrate(
      {
        'VD-001': {
          recipeId: 'VD-001',
          date: '2026-12-20',
          cookModeUsed: 'scratch',
          guestsCookedFor: 4,
          rating: 4,
          notes: 'Hydrated from disk',
          verdict: 'Saved',
          cooked: true,
          updatedAt: '2026-12-20T10:00:00.000Z',
        },
        'VD-002': {
          recipeId: 'VD-002',
          date: '2026-12-19',
          cookModeUsed: 'scratch',
          guestsCookedFor: 4,
          rating: 3,
          notes: 'Stale disk copy',
          verdict: 'Saved',
          cooked: true,
          updatedAt: '2026-12-19T10:00:00.000Z',
        },
        'VD-003': {
          recipeId: 'VD-003',
          date: '2026-12-18',
          cookModeUsed: 'scratch',
          guestsCookedFor: 4,
          rating: 5,
          notes: 'Deleted before hydration',
          verdict: 'Saved',
          cooked: true,
          updatedAt: '2026-12-18T10:00:00.000Z',
        },
      },
      {
        pendingSaves: { 'VD-003': '2026-12-18T10:00:00.000Z' },
        pendingDeletes: {},
        lastWriteAt: { 'VD-001': '2026-12-20T10:00:00.000Z' },
      }
    );

    const hydratedSnap = hydrationController.getSnapshot();
    assert.equal(hydratedSnap.cookLogs['VD-001'].notes, 'Hydrated from disk');
    assert.equal(hydratedSnap.cookLogs['VD-002'].notes, 'Pre-hydration edit');
    assert.equal('VD-003' in hydratedSnap.cookLogs, false, 'pre-hydration tombstone must not resurrect');
    assert.equal('VD-003' in hydratedSnap.syncState.pendingDeletes, true);
    assert.equal('VD-003' in hydratedSnap.syncState.pendingSaves, false);

    // 2. Startup reconciliation pushes pending saves, retries pending deletes, and merges server logs
    const pushedIds = [];
    const deletedIds = [];
    let allowSave = false;
    let allowDelete = false;
    const storageEvents = [];
    let listenerCalls = 0;

    const initialSyncState = core.recordPendingCookLogDelete(
      core.recordPendingCookLogSave(
        core.createEmptyCookLogSyncState(),
        'VD-009',
        '2026-12-23T12:12:00.000Z'
      ),
      'VD-001',
      '2026-12-23T12:10:00.000Z'
    );

    const controller = core.createCookLogSyncController({
      clock,
      initialCookLogs: {
        'VD-009': {
          recipeId: 'VD-009',
          date: '2026-12-23',
          cookModeUsed: 'scratch',
          guestsCookedFor: 6,
          rating: 5,
          notes: 'Pending offline note',
          verdict: 'House Favorite',
          cooked: true,
          updatedAt: '2026-12-23T12:12:00.000Z',
        },
      },
      initialSyncState,
      storage: {
        saveCookLogs: (logs) => storageEvents.push({ type: 'logs', keys: Object.keys(logs).sort() }),
        saveSyncState: (state) => storageEvents.push({ type: 'sync', state }),
      },
      api: {
        checkBackendHealth: async () => ({ connected: true, cookLogsEnabled: true }),
        fetchCookLogs: async () => ({
          'VD-001': {
            recipeId: 'VD-001',
            date: '2026-12-19',
            cookModeUsed: 'scratch',
            guestsCookedFor: 4,
            rating: 5,
            notes: 'Must stay deleted',
            verdict: 'Saved',
            cooked: true,
            updatedAt: '2026-12-19T10:00:00.000Z',
          },
          'VD-010': {
            recipeId: 'VD-010',
            date: '2026-12-22',
            cookModeUsed: 'scratch',
            guestsCookedFor: 4,
            rating: 5,
            notes: 'Server only entry',
            verdict: 'House Favorite',
            cooked: true,
            updatedAt: '2026-12-22T10:00:00.000Z',
          },
        }),
        syncCookLogToBackend: async (entry) => {
          pushedIds.push(entry.recipeId);
          return allowSave;
        },
        deleteCookLogFromBackend: async (recipeId) => {
          deletedIds.push(recipeId);
          return allowDelete;
        },
      },
    });

    const unsubscribe = controller.subscribe(() => {
      listenerCalls += 1;
    });

    await controller.reconcileWithBackend();
    assert.ok(listenerCalls > 0);
    assert.equal(controller.getSnapshot().cookLogsEnabled, true);
    assert.deepEqual(deletedIds, ['VD-001']);
    assert.deepEqual(pushedIds, ['VD-009']);
    assert.equal('VD-001' in controller.getSnapshot().cookLogs, false);
    assert.equal(controller.getSnapshot().cookLogs['VD-010'].notes, 'Server only entry');
    assert.equal(controller.getSnapshot().syncStatus['VD-010'].state, 'synced');
    assert.equal(controller.getSnapshot().syncStatus['VD-009'].state, 'error');
    assert.equal(
      controller.getSnapshot().syncStatus['VD-009'].error,
      core.COOK_LOG_SYNC_ERRORS.saveFailed
    );
    assert.equal(controller.getSnapshot().syncStatus['VD-001'].state, 'error');
    assert.equal(
      controller.getSnapshot().syncStatus['VD-001'].error,
      core.COOK_LOG_SYNC_ERRORS.deleteFailed
    );

    // 3. Retry recovers both failed save and failed delete and clears pending ops
    allowSave = true;
    allowDelete = true;
    assert.equal(await controller.retryCookLogSync('VD-009'), true);
    assert.equal(controller.getSnapshot().syncStatus['VD-009'].state, 'synced');
    assert.equal('VD-009' in controller.getSnapshot().syncState.pendingSaves, false);

    assert.equal(await controller.retryCookLogSync('VD-001'), true);
    assert.equal(controller.getSnapshot().syncStatus['VD-001'].state, 'idle');
    assert.equal('VD-001' in controller.getSnapshot().syncState.pendingDeletes, false);

    // 4. Online save and remove persist to storage and sync immediately
    const beforeStorageCount = storageEvents.length;
    assert.equal(
      await controller.saveCookLog({
        recipeId: 'VD-015',
        date: '2026-12-25',
        cookModeUsed: 'kit',
        guestsCookedFor: 6,
        rating: 5,
        notes: 'Fresh save',
        verdict: 'House Favorite',
        cooked: true,
      }),
      true
    );
    assert.equal(controller.getSnapshot().syncStatus['VD-015'].state, 'synced');
    assert.ok(storageEvents.length > beforeStorageCount);

    assert.equal(await controller.removeCookLog('VD-015'), true);
    assert.equal('VD-015' in controller.getSnapshot().cookLogs, false);
    assert.equal(controller.getSnapshot().syncStatus['VD-015'].state, 'idle');

    unsubscribe();

    // 5. dispose() cancels in-flight async updates, clears listeners, and blocks late storage writes
    let resolveHealth;
    const deferredHealth = new Promise((resolve) => {
      resolveHealth = resolve;
    });
    let lateListenerFired = false;
    let lateStorageWritten = false;
    const disposableController = core.createCookLogSyncController({
      storage: {
        saveCookLogs: () => {
          lateStorageWritten = true;
        },
        saveSyncState: () => {
          lateStorageWritten = true;
        },
      },
      api: {
        checkBackendHealth: () => deferredHealth,
        fetchCookLogs: async () => ({
          'VD-099': {
            recipeId: 'VD-099',
            date: '2026-12-25',
            cookModeUsed: 'scratch',
            guestsCookedFor: 4,
            rating: 5,
            notes: 'Should never apply',
            verdict: 'Saved',
            cooked: true,
            updatedAt: '2026-12-25T12:00:00.000Z',
          },
        }),
      },
    });
    disposableController.subscribe(() => {
      lateListenerFired = true;
    });

    const reconcilePromise = disposableController.reconcileWithBackend();
    disposableController.dispose();
    resolveHealth({ connected: true, cookLogsEnabled: true });
    await reconcilePromise;

    assert.equal(lateListenerFired, false);
    assert.equal(lateStorageWritten, false);
    assert.equal(disposableController.getSnapshot().cookLogsEnabled, false);
    assert.equal('VD-099' in disposableController.getSnapshot().cookLogs, false);
  } finally {
    await vite.close();
  }
});

test('kitchen journal helpers build entries, resolve toggle-cooked actions, and format labels/errors', async () => {
  const vite = await createViteServer({
    root: process.cwd(),
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const core = await vite.ssrLoadModule('/packages/core/src/index.ts');
    const fixedNow = '2026-12-25T15:30:00.000Z';

    assert.equal(core.COOK_LOG_SAVED_NOTICE_MS, 2200);
    assert.equal(
      core.getCookLogSyncErrorMessage(undefined),
      core.COOK_LOG_SYNC_ERRORS.fallback
    );
    assert.equal(
      core.getCookLogSyncErrorMessage({ state: 'error', error: '  Custom server outage  ' }),
      'Custom server outage'
    );

    // 1. buildCookLogEntry trims notes and stamps updatedAt
    const built = core.buildCookLogEntry({
      recipeId: 'VD-001',
      cookModeUsed: 'kit',
      guestsCookedFor: 6,
      draft: { notes: '  Add extra ginger  ', rating: 4, verdict: 'Retest' },
      overrides: { cooked: true },
      now: fixedNow,
    });
    assert.deepEqual(built, {
      recipeId: 'VD-001',
      date: '2026-12-25',
      cookModeUsed: 'kit',
      guestsCookedFor: 6,
      rating: 4,
      notes: 'Add extra ginger',
      verdict: 'Retest',
      cooked: true,
      updatedAt: fixedNow,
    });

    // 2. resolveToggleCookedAction marks uncooked recipe as cooked today
    const marked = core.resolveToggleCookedAction({
      recipeId: 'VD-001',
      cookModeUsed: 'scratch',
      guestsCookedFor: 4,
      savedEntry: undefined,
      now: fixedNow,
    });
    assert.equal(marked.action, 'save');
    assert.equal(marked.entry.cooked, true);
    assert.equal(marked.entry.date, '2026-12-25');
    assert.equal(marked.announcement, 'Marked as cooked.');

    // 3. resolveToggleCookedAction preserves private notes when unmarking cooked
    const unmarkedWithNote = core.resolveToggleCookedAction({
      recipeId: 'VD-001',
      cookModeUsed: 'scratch',
      guestsCookedFor: 4,
      savedEntry: built,
      now: fixedNow,
    });
    assert.equal(unmarkedWithNote.action, 'save');
    assert.equal(unmarkedWithNote.entry.cooked, false);
    assert.equal(unmarkedWithNote.entry.date, '');
    assert.equal(unmarkedWithNote.entry.notes, 'Add extra ginger');
    assert.equal(unmarkedWithNote.announcement, 'Unmarked as cooked. Private note kept.');

    // 4. resolveToggleCookedAction preserves rating/verdict-only journal entries and removes empty entries
    const unmarkedWithVerdictOnly = core.resolveToggleCookedAction({
      recipeId: 'VD-001',
      cookModeUsed: 'scratch',
      guestsCookedFor: 4,
      savedEntry: { ...built, notes: '   ' },
      now: fixedNow,
    });
    assert.equal(unmarkedWithVerdictOnly.action, 'save');
    assert.equal(unmarkedWithVerdictOnly.entry.cooked, false);
    assert.equal(unmarkedWithVerdictOnly.entry.date, '');
    assert.equal(unmarkedWithVerdictOnly.announcement, 'Unmarked as cooked. Journal entry kept.');

    const removedWithoutContent = core.resolveToggleCookedAction({
      recipeId: 'VD-001',
      cookModeUsed: 'scratch',
      guestsCookedFor: 4,
      savedEntry: { ...built, notes: '   ', rating: 5, verdict: 'Saved' },
      now: fixedNow,
    });
    assert.deepEqual(removedWithoutContent, {
      action: 'remove',
      recipeId: 'VD-001',
      announcement: 'Cook log cleared.',
    });

    // 5. Toolbar sync label formatting
    assert.equal(
      core.formatCookLogToolbarSyncLabel({
        savedCookLog: built,
        cookLogsEnabled: true,
        syncStatus: { state: 'syncing' },
      }),
      'Syncing…'
    );
    assert.equal(
      core.formatCookLogToolbarSyncLabel({
        savedCookLog: built,
        cookLogsEnabled: true,
        syncStatus: { state: 'error' },
      }),
      'Sync failed'
    );
    assert.equal(
      core.formatCookLogToolbarSyncLabel({
        savedCookLog: built,
        cookLogsEnabled: true,
      }),
      'Synced'
    );
    assert.equal(
      core.formatCookLogToolbarSyncLabel({
        savedCookLog: built,
        cookLogsEnabled: false,
      }),
      'Saved on device'
    );
    assert.equal(
      core.formatCookLogToolbarSyncLabel({
        savedCookLog: undefined,
        cookLogsEnabled: false,
      }),
      null
    );

    // 6. Journal subtitle formatting (web detailed vs mobile compact)
    assert.equal(
      core.formatCookLogJournalSubtitle({
        savedCookLog: built,
        cookLogsEnabled: true,
        todayIso: '2026-12-25',
        justSaved: true,
        variant: 'detailed',
      }),
      'Cooked today · Synced across web and mobile · Saved'
    );
    assert.equal(
      core.formatCookLogJournalSubtitle({
        savedCookLog: built,
        cookLogsEnabled: true,
        todayIso: '2026-12-25',
        justSaved: false,
        variant: 'compact',
      }),
      'Cooked today · Synced'
    );
    assert.equal(
      core.formatCookLogJournalSubtitle({
        savedCookLog: { ...built, cooked: false, date: '' },
        cookLogsEnabled: false,
        todayIso: '2026-12-25',
        variant: 'detailed',
      }),
      'Not cooked yet · Entry saved · Saved privately on this device'
    );
    assert.equal(
      core.formatCookLogJournalSubtitle({
        savedCookLog: { ...built, date: '2026-12-20' },
        cookLogsEnabled: false,
        syncStatus: { state: 'error' },
        todayIso: '2026-12-25',
        variant: 'compact',
      }),
      'Cooked 2026-12-20 · Sync failed'
    );
  } finally {
    await vite.close();
  }
});

test('reconcileWithBackend gates cookLogsEnabled on fetchCookLogs and marks pending ops as retryable errors on failure', async () => {
  const vite = await createViteServer({
    root: process.cwd(),
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const core = await vite.ssrLoadModule('/packages/core/src/index.ts');

    const localOnlyEntry = {
      recipeId: 'VD-002',
      date: '2026-12-24',
      cookModeUsed: 'scratch',
      guestsCookedFor: 4,
      rating: 5,
      notes: 'Local only note',
      verdict: 'Saved',
      cooked: true,
      updatedAt: '2026-12-24T10:00:00.000Z',
    };
    const pendingSaveEntry = {
      recipeId: 'VD-009',
      date: '2026-12-25',
      cookModeUsed: 'scratch',
      guestsCookedFor: 6,
      rating: 5,
      notes: 'Unsent local note',
      verdict: 'House Favorite',
      cooked: true,
      updatedAt: '2026-12-25T10:00:00.000Z',
    };

    const initialSyncState = core.recordPendingCookLogDelete(
      core.recordPendingCookLogSave(
        core.createEmptyCookLogSyncState(),
        'VD-009',
        '2026-12-25T10:00:00.000Z'
      ),
      'VD-001',
      '2026-12-25T09:55:00.000Z'
    );

    // 1. fetchCookLogs returning null keeps cookLogsEnabled false and marks pending ops as error
    const enabledSeenDuringNullFetch = [];
    const nullFetchController = core.createCookLogSyncController({
      initialCookLogs: {
        'VD-002': localOnlyEntry,
        'VD-009': pendingSaveEntry,
      },
      initialSyncState,
      api: {
        checkBackendHealth: async () => ({ connected: true, cookLogsEnabled: true }),
        fetchCookLogs: async () => null,
        syncCookLogToBackend: async () => true,
        deleteCookLogFromBackend: async () => true,
      },
    });
    nullFetchController.subscribe(() => {
      enabledSeenDuringNullFetch.push(nullFetchController.getSnapshot().cookLogsEnabled);
    });

    await nullFetchController.reconcileWithBackend();

    const nullSnap = nullFetchController.getSnapshot();
    assert.equal(nullSnap.cookLogsEnabled, false);
    assert.equal(enabledSeenDuringNullFetch.includes(true), false);
    assert.deepEqual(nullSnap.syncStatus['VD-009'], {
      state: 'error',
      pendingOp: 'save',
      error: core.COOK_LOG_SYNC_ERRORS.saveFailed,
    });
    assert.deepEqual(nullSnap.syncStatus['VD-001'], {
      state: 'error',
      pendingOp: 'delete',
      error: core.COOK_LOG_SYNC_ERRORS.deleteFailed,
    });
    assert.equal(nullSnap.syncStatus['VD-002'], undefined);

    // Pending save shows Sync failed, never Synced
    assert.equal(
      core.formatCookLogToolbarSyncLabel({
        savedCookLog: nullSnap.cookLogs['VD-009'],
        cookLogsEnabled: nullSnap.cookLogsEnabled,
        syncStatus: nullSnap.syncStatus['VD-009'],
      }),
      'Sync failed'
    );
    assert.equal(
      core.formatCookLogJournalSubtitle({
        savedCookLog: nullSnap.cookLogs['VD-009'],
        cookLogsEnabled: nullSnap.cookLogsEnabled,
        syncStatus: nullSnap.syncStatus['VD-009'],
        todayIso: '2026-12-25',
        variant: 'compact',
      }),
      'Cooked today · Sync failed'
    );

    // Local-only entry shows Saved on device, never Synced
    assert.equal(
      core.formatCookLogToolbarSyncLabel({
        savedCookLog: nullSnap.cookLogs['VD-002'],
        cookLogsEnabled: nullSnap.cookLogsEnabled,
        syncStatus: nullSnap.syncStatus['VD-002'],
      }),
      'Saved on device'
    );
    assert.equal(
      core.formatCookLogJournalSubtitle({
        savedCookLog: nullSnap.cookLogs['VD-002'],
        cookLogsEnabled: nullSnap.cookLogsEnabled,
        syncStatus: nullSnap.syncStatus['VD-002'],
        todayIso: '2026-12-25',
        variant: 'detailed',
      }),
      'Cooked 2026-12-24 · Saved privately on this device'
    );

    // 2. fetchCookLogs throwing after healthy check behaves identically
    const throwingFetchController = core.createCookLogSyncController({
      initialCookLogs: { 'VD-009': pendingSaveEntry },
      initialSyncState,
      api: {
        checkBackendHealth: async () => ({ connected: true, cookLogsEnabled: true }),
        fetchCookLogs: async () => {
          throw new Error('503 Service Unavailable');
        },
      },
    });
    await throwingFetchController.reconcileWithBackend();
    const throwSnap = throwingFetchController.getSnapshot();
    assert.equal(throwSnap.cookLogsEnabled, false);
    assert.equal(throwSnap.syncStatus['VD-009'].state, 'error');
    assert.equal(throwSnap.syncStatus['VD-009'].pendingOp, 'save');
    assert.equal(throwSnap.syncStatus['VD-001'].state, 'error');
    assert.equal(throwSnap.syncStatus['VD-001'].pendingOp, 'delete');

    // 3. Successful reconcile does not mark queued toPush entries as synced before push completes
    let resolvePush;
    const pendingPushStatuses = [];
    const gatedPushController = core.createCookLogSyncController({
      initialCookLogs: { 'VD-009': pendingSaveEntry },
      initialSyncState: core.recordPendingCookLogSave(
        core.createEmptyCookLogSyncState(),
        'VD-009',
        '2026-12-25T10:00:00.000Z'
      ),
      api: {
        checkBackendHealth: async () => ({ connected: true, cookLogsEnabled: true }),
        fetchCookLogs: async () => ({
          'VD-010': {
            recipeId: 'VD-010',
            date: '2026-12-22',
            cookModeUsed: 'scratch',
            guestsCookedFor: 4,
            rating: 5,
            notes: 'Already synced on server',
            verdict: 'Saved',
            cooked: true,
            updatedAt: '2026-12-22T10:00:00.000Z',
          },
        }),
        syncCookLogToBackend: () =>
          new Promise((resolve) => {
            resolvePush = resolve;
          }),
      },
    });
    gatedPushController.subscribe(() => {
      pendingPushStatuses.push(gatedPushController.getSnapshot().syncStatus['VD-009']?.state);
    });

    const reconcilePromise = gatedPushController.reconcileWithBackend();
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(gatedPushController.getSnapshot().cookLogsEnabled, true);
    assert.equal(gatedPushController.getSnapshot().syncStatus['VD-010']?.state, 'synced');
    assert.equal(gatedPushController.getSnapshot().syncStatus['VD-009']?.state, 'syncing');
    assert.equal(pendingPushStatuses.includes('synced'), false);

    resolvePush(true);
    await reconcilePromise;
    assert.equal(gatedPushController.getSnapshot().syncStatus['VD-009']?.state, 'synced');
  } finally {
    await vite.close();
  }
});

test('createCookLogSyncController per-recipe sequence guards ignore stale save and save-then-delete responses', async () => {
  const vite = await createViteServer({
    root: process.cwd(),
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    logLevel: 'silent',
  });

  try {
    const core = await vite.ssrLoadModule('/packages/core/src/index.ts');

    // 1. Overlapping saveCookLog(v1) resolves true AFTER saveCookLog(v2) fails
    const deferredSaves = [];
    const syncStateWrites = [];
    const saveRaceController = core.createCookLogSyncController({
      storage: {
        saveSyncState: (state) => syncStateWrites.push(state),
      },
      api: {
        checkBackendHealth: async () => ({ connected: true, cookLogsEnabled: true }),
        fetchCookLogs: async () => ({}),
        syncCookLogToBackend: (entry) =>
          new Promise((resolve) => {
            deferredSaves.push({ entry, resolve });
          }),
      },
    });

    await saveRaceController.reconcileWithBackend();
    assert.equal(saveRaceController.getSnapshot().cookLogsEnabled, true);

    const v1 = {
      recipeId: 'VD-001',
      date: '2026-12-25',
      cookModeUsed: 'scratch',
      guestsCookedFor: 4,
      rating: 4,
      notes: 'Version 1 note',
      verdict: 'Saved',
      cooked: true,
      updatedAt: '2026-12-25T12:00:01.000Z',
    };
    const v2 = {
      ...v1,
      rating: 5,
      notes: 'Version 2 note',
      verdict: 'House Favorite',
      updatedAt: '2026-12-25T12:00:02.000Z',
    };

    const p1 = saveRaceController.saveCookLog(v1);
    const p2 = saveRaceController.saveCookLog(v2);
    assert.equal(deferredSaves.length, 2);

    // v2 fails first
    deferredSaves[1].resolve(false);
    assert.equal(await p2, false);
    assert.equal(saveRaceController.getSnapshot().syncStatus['VD-001']?.state, 'error');
    assert.equal('VD-001' in saveRaceController.getSnapshot().syncState.pendingSaves, true);

    const writesBeforeStaleV1 = syncStateWrites.length;
    // Stale v1 resolves true afterwards — must be completely ignored
    deferredSaves[0].resolve(true);
    assert.equal(await p1, false);

    const afterSaveRace = saveRaceController.getSnapshot();
    assert.equal(afterSaveRace.cookLogs['VD-001'].notes, 'Version 2 note');
    assert.equal('VD-001' in afterSaveRace.syncState.pendingSaves, true);
    assert.deepEqual(afterSaveRace.syncStatus['VD-001'], {
      state: 'error',
      pendingOp: 'save',
      error: core.COOK_LOG_SYNC_ERRORS.saveFailed,
    });
    assert.equal(syncStateWrites.length, writesBeforeStaleV1);

    // 2. Overlapping saveCookLog resolves true AFTER removeCookLog runs
    let resolveInFlightSave;
    let resolveInFlightDelete;
    const deleteRaceWrites = [];
    const deleteRaceController = core.createCookLogSyncController({
      storage: {
        saveSyncState: (state) => deleteRaceWrites.push(state),
      },
      api: {
        checkBackendHealth: async () => ({ connected: true, cookLogsEnabled: true }),
        fetchCookLogs: async () => ({}),
        syncCookLogToBackend: () =>
          new Promise((resolve) => {
            resolveInFlightSave = resolve;
          }),
        deleteCookLogFromBackend: () =>
          new Promise((resolve) => {
            resolveInFlightDelete = resolve;
          }),
      },
    });

    await deleteRaceController.reconcileWithBackend();

    const savePromise = deleteRaceController.saveCookLog(v1);
    const removePromise = deleteRaceController.removeCookLog('VD-001');

    // Delete fails first, leaving tombstone in pendingDeletes and error status
    resolveInFlightDelete(false);
    assert.equal(await removePromise, false);
    const writesBeforeStaleSave = deleteRaceWrites.length;

    // Late save resolves true — must not clear tombstone or mark recipe as synced
    resolveInFlightSave(true);
    assert.equal(await savePromise, false);

    const afterDeleteRace = deleteRaceController.getSnapshot();
    assert.equal('VD-001' in afterDeleteRace.cookLogs, false);
    assert.equal('VD-001' in afterDeleteRace.syncState.pendingDeletes, true);
    assert.equal('VD-001' in afterDeleteRace.syncState.pendingSaves, false);
    assert.deepEqual(afterDeleteRace.syncStatus['VD-001'], {
      state: 'error',
      pendingOp: 'delete',
      error: core.COOK_LOG_SYNC_ERRORS.deleteFailed,
    });
    assert.equal(deleteRaceWrites.length, writesBeforeStaleSave);
  } finally {
    await vite.close();
  }
});
