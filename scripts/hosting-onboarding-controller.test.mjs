import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());

const {
  createOnboardingController,
  classifyOnboardingSimpleError,
  classifyOnboardingStatusError,
} = await vite.ssrLoadModule('/packages/core/src/hosting/onboarding-controller.ts');
const { HostingClientError } = await vite.ssrLoadModule('/packages/core/src/hosting/client.ts');

const payload = {
  displayName: 'Accra Kitchen',
  city: 'Washington DC',
  capacity: 40,
  livefire: false,
  specialty: 'Ghanaian catering',
  acknowledgesReview: true,
};

function sampleApp(overrides = {}) {
  return {
    id: 'app-1',
    ...payload,
    status: 'submitted',
    version: 0,
    businessId: null,
    ...overrides,
  };
}

test('onboarding controller supports web load, retainPendingBeforeSubmit, simple error classification, and edit flow', async () => {
  let failApply = true;
  let editArgs = null;
  let currentApp = null;

  const client = {
    getApplication: async () => currentApp,
    applyProfessional: async (input) => {
      if (failApply) {
        failApply = false;
        throw new Error('Network dropped');
      }
      currentApp = sampleApp({ ...input, version: 0 });
      return currentApp;
    },
    editProfessional: async (version, input) => {
      editArgs = { version, input };
      currentApp = sampleApp({ ...input, version: version + 1 });
      return currentApp;
    },
  };

  const controller = createOnboardingController({
    client,
    retainPendingBeforeSubmit: true,
    classifySubmitError: classifyOnboardingSimpleError,
  });

  await controller.load();
  assert.equal(controller.getSnapshot().loaded, true);
  assert.equal(controller.getSnapshot().application, null);

  // First submit fails; web retains pending payload and surfaces error message.
  await controller.submit(payload);
  assert.equal(controller.getSnapshot().pending?.payload.displayName, 'Accra Kitchen');
  assert.equal(controller.getSnapshot().error, 'Network dropped');

  // Refresh while server still has null clears pending so the form unlocks.
  await controller.refresh();
  assert.equal(controller.getSnapshot().pending, null);

  // Subsequent submit succeeds and stores the created application.
  await controller.submit(payload);
  assert.equal(controller.getSnapshot().pending, null);
  assert.equal(controller.getSnapshot().application?.version, 0);

  // Edit submitted application uses optimistic version 0 -> 1.
  const started = controller.startEdit();
  assert.equal(started?.id, 'app-1');
  assert.equal(controller.getSnapshot().editing, true);

  await controller.submit({ ...payload, displayName: 'Updated Kitchen' });
  assert.equal(editArgs.version, 0);
  assert.equal(controller.getSnapshot().application?.version, 1);
  assert.equal(controller.getSnapshot().application?.displayName, 'Updated Kitchen');
  assert.equal(controller.getSnapshot().editing, false);
});

test('onboarding controller supports mobile status error classification (5xx, 409, 400, 403) and sync callback', async () => {
  let serverApp = null;
  let nextError = null;
  const synced = [];

  const client = {
    getApplication: async () => serverApp,
    applyProfessional: async (input) => {
      if (nextError) throw nextError;
      serverApp = sampleApp({ ...input, version: 0 });
      return serverApp;
    },
    editProfessional: async (version, input) => {
      if (nextError) throw nextError;
      serverApp = sampleApp({ ...input, version: version + 1 });
      return serverApp;
    },
  };

  const controller = createOnboardingController({
    client,
    classifySubmitError: classifyOnboardingStatusError,
    refreshErrorMessage: 'Could not check your application. Try refreshing again.',
    onApplicationSync: (app) => synced.push(app),
  });

  await controller.refresh();
  assert.equal(controller.getSnapshot().loaded, true);

  // 503 uncertain outcome retains pending payload.
  nextError = new HostingClientError(503, 'Service unavailable');
  await controller.submit(payload);
  assert.equal(controller.getSnapshot().pending?.version, undefined);
  assert.equal(controller.getSnapshot().needsRefresh, false);
  assert.match(controller.getSnapshot().error, /result is uncertain/i);

  // Refresh when still absent clears pending payload and does not sync form.
  await controller.refresh();
  assert.equal(controller.getSnapshot().pending, null);
  assert.equal(synced.length, 0);

  // Resubmit succeeds and syncs form.
  nextError = null;
  await controller.submit(payload);
  assert.equal(controller.getSnapshot().pending, null);
  assert.equal(controller.getSnapshot().application?.version, 0);
  assert.equal(synced.length, 1);

  // 409 conflict on edit sets needsRefresh and clears pending.
  controller.startEdit();
  nextError = new HostingClientError(409, 'Conflict');
  await controller.submit({ ...payload, displayName: 'Stale Edit' });
  assert.equal(controller.getSnapshot().needsRefresh, true);
  assert.equal(controller.getSnapshot().pending, null);
  assert.match(controller.getSnapshot().error, /application changed/i);

  // Refresh after 409 clears needsRefresh and syncs latest.
  await controller.refresh();
  assert.equal(controller.getSnapshot().needsRefresh, false);
  assert.equal(controller.getSnapshot().editing, false);
  assert.equal(synced.length, 2);

  // 400 validation error surfaces specific client message and falls back when generic/empty; 403 stays unavailable.
  controller.startEdit();
  nextError = new HostingClientError(400, 'Invalid event date.', 'INVALID');
  await controller.submit({ ...payload, displayName: 'Bad' });
  assert.equal(controller.getSnapshot().error, 'Invalid event date.');

  nextError = new HostingClientError(400, 'Check the request details.');
  await controller.submit({ ...payload, displayName: 'Bad generic' });
  assert.equal(controller.getSnapshot().error, 'Check your application details and try again.');

  nextError = new HostingClientError(403, 'Forbidden');
  await controller.submit({ ...payload, displayName: 'Denied' });
  assert.equal(controller.getSnapshot().error, 'This application is unavailable.');
});

test('onboarding controller unlocks busy when hosting client times out', async () => {
  const { createHostingClient } = await vite.ssrLoadModule('/packages/core/src/hosting/client.ts');
  const hangingFetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        reject(err);
      });
    });
  const client = createHostingClient({
    token: async () => 'fixture',
    fetchImpl: hangingFetch,
    timeoutMs: 25,
  });
  const controller = createOnboardingController({ client });
  await controller.refresh();
  assert.equal(controller.getSnapshot().busy, false);
  assert.ok(controller.getSnapshot().error);
});

test('onboarding controller ignores late responses after dispose', async () => {
  let resolveGet;
  const client = {
    getApplication: () =>
      new Promise((resolve) => {
        resolveGet = resolve;
      }),
  };

  const controller = createOnboardingController({ client });
  const pendingLoad = controller.load();
  controller.dispose();
  resolveGet(sampleApp());
  await pendingLoad;

  assert.equal(controller.getSnapshot().loaded, false);
  assert.equal(controller.getSnapshot().application, null);
});

test('onboarding controller allows immediate recovery after HTTP 400 validation error on initial submit', async () => {
  const received = [];
  let serverApp = null;
  const synced = [];

  const client = {
    getApplication: async () => serverApp,
    applyProfessional: async (input) => {
      received.push(input);
      if (input.capacity < 1 || !input.displayName.trim()) {
        throw new HostingClientError(400, 'Business name is required.', 'INVALID');
      }
      serverApp = sampleApp({ ...input, version: 0 });
      return serverApp;
    },
    editProfessional: async () => {
      throw new Error('Unexpected edit');
    },
  };

  const controller = createOnboardingController({
    client,
    classifySubmitError: classifyOnboardingStatusError,
    onApplicationSync: (app) => synced.push(app),
  });

  await controller.load();
  await controller.submit({ ...payload, displayName: '   ' });

  assert.equal(controller.getSnapshot().pending, null);
  assert.equal(controller.getSnapshot().needsRefresh, false);
  assert.equal(controller.getSnapshot().error, 'Business name is required.');

  // Cook fixes the invalid field and submits immediately without refreshing.
  await controller.submit({ ...payload, displayName: 'Corrected Kitchen' });
  assert.equal(received.length, 2);
  assert.equal(received[1].displayName, 'Corrected Kitchen');
  assert.equal(controller.getSnapshot().pending, null);
  assert.equal(controller.getSnapshot().application?.displayName, 'Corrected Kitchen');
  assert.equal(synced.length, 1);
});

test('onboarding controller retains pending on HTTP 500 and timeout until retry or null refresh, preserving form sync semantics', async () => {
  const received = [];
  let serverApp = null;
  let nextError = null;
  const synced = [];

  const client = {
    getApplication: async () => serverApp,
    applyProfessional: async (input) => {
      received.push(input);
      if (nextError) throw nextError;
      serverApp = sampleApp({ ...input, version: 0 });
      return serverApp;
    },
    editProfessional: async () => {
      throw new Error('Unexpected edit');
    },
  };

  const controller = createOnboardingController({
    client,
    classifySubmitError: classifyOnboardingStatusError,
    onApplicationSync: (app) => synced.push(app),
  });

  await controller.load();

  // HTTP 500 retains pending and replays the original payload on immediate retry.
  nextError = new HostingClientError(500, 'Internal error');
  await controller.submit(payload);
  assert.deepEqual(controller.getSnapshot().pending, { payload });
  assert.equal(controller.getSnapshot().needsRefresh, false);

  await controller.submit({ ...payload, displayName: 'Should Be Ignored While Pending' });
  assert.equal(received.length, 2);
  assert.equal(received[1].displayName, 'Accra Kitchen');
  assert.deepEqual(controller.getSnapshot().pending, { payload });

  // Null refresh clears pending without calling onApplicationSync(null).
  await controller.refresh();
  assert.equal(controller.getSnapshot().pending, null);
  assert.equal(controller.getSnapshot().needsRefresh, false);
  assert.equal(synced.length, 0);

  // Timeout (status 0) also retains pending until null refresh unlocks the form.
  nextError = new HostingClientError(0, 'Request timed out');
  const revisedPayload = { ...payload, displayName: 'Revised Kitchen', capacity: 60 };
  await controller.submit(revisedPayload);
  assert.equal(received.length, 3);
  assert.equal(received[2].displayName, 'Revised Kitchen');
  assert.deepEqual(controller.getSnapshot().pending, { payload: revisedPayload });

  await controller.refresh();
  assert.equal(controller.getSnapshot().pending, null);
  assert.equal(synced.length, 0);

  // After null refresh clears pending, submitting updated values sends the new payload.
  nextError = null;
  const finalPayload = { ...payload, displayName: 'Final Kitchen', capacity: 75 };
  await controller.submit(finalPayload);
  assert.equal(received.length, 4);
  assert.equal(received[3].displayName, 'Final Kitchen');
  assert.equal(received[3].capacity, 75);
  assert.equal(controller.getSnapshot().pending, null);
  assert.equal(controller.getSnapshot().application?.displayName, 'Final Kitchen');
  assert.equal(synced.length, 1);
  assert.equal(synced[0]?.displayName, 'Final Kitchen');
});

test('onboarding controller handles HTTP 409 needsRefresh by blocking submit and syncing on refresh', async () => {
  let serverApp = sampleApp({ version: 0, displayName: 'Initial Kitchen' });
  let editCalls = 0;
  const synced = [];

  const client = {
    getApplication: async () => serverApp,
    applyProfessional: async () => {
      throw new HostingClientError(409, 'An application already exists.');
    },
    editProfessional: async () => {
      editCalls += 1;
      throw new HostingClientError(409, 'Application changed; refresh.');
    },
  };

  const controller = createOnboardingController({
    client,
    classifySubmitError: classifyOnboardingStatusError,
    onApplicationSync: (app) => synced.push(app),
  });

  await controller.load();
  controller.startEdit();

  // 409 conflict sets needsRefresh, clears pending, and blocks subsequent submits until refresh.
  await controller.submit({ ...payload, displayName: 'Stale Local Edit' });
  assert.equal(editCalls, 1);
  assert.equal(controller.getSnapshot().needsRefresh, true);
  assert.equal(controller.getSnapshot().pending, null);
  assert.match(controller.getSnapshot().error, /application changed/i);

  await controller.submit({ ...payload, displayName: 'Blocked Submit' });
  assert.equal(editCalls, 1);

  // Refresh loads latest server version, clears needsRefresh, and invokes onApplicationSync.
  serverApp = sampleApp({ version: 1, displayName: 'Server Updated Kitchen' });
  await controller.refresh();
  assert.equal(controller.getSnapshot().needsRefresh, false);
  assert.equal(controller.getSnapshot().editing, false);
  assert.equal(controller.getSnapshot().application?.displayName, 'Server Updated Kitchen');
  assert.equal(synced.length, 1);
  assert.equal(synced[0]?.displayName, 'Server Updated Kitchen');

  // If needsRefresh is true and refresh finds null, onApplicationSync(null) is still invoked.
  controller.startEdit();
  await controller.submit({ ...payload, displayName: 'Another Stale Edit' });
  assert.equal(controller.getSnapshot().needsRefresh, true);
  serverApp = null;
  await controller.refresh();
  assert.equal(controller.getSnapshot().needsRefresh, false);
  assert.equal(controller.getSnapshot().pending, null);
  assert.equal(synced.length, 2);
  assert.equal(synced[1], null);
});
