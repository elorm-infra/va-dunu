import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());

const { createHostingWorkspaceController, formatHostingUsd } = await vite.ssrLoadModule(
  '/packages/core/src/hosting/workspace-controller.ts',
);
const { HostingClientError } = await vite.ssrLoadModule('/packages/core/src/hosting/client.ts');

function sampleRequest(overrides = {}) {
  return {
    id: 'req-1',
    hostId: 'host-1',
    cookId: 'cook-1',
    city: 'Washington DC',
    guests: 24,
    eventDate: '2027-01-10',
    service: 'dropoff',
    status: 'draft',
    version: 0,
    quotes: [],
    ...overrides,
  };
}

test('formatHostingUsd formats integer cents as USD currency', () => {
  assert.equal(formatHostingUsd(45000), '$450.00');
  assert.equal(formatHostingUsd(52205), '$522.05');
});

test('workspace controller paginates directory and inbox and resets selection on fresh search', async () => {
  const calls = [];
  const client = {
    discover: async (query) => {
      calls.push({ kind: 'discover', query });
      if (!query.cursor) {
        return {
          items: [{ id: 'b1', displayName: 'Kitchen A', city: 'Washington DC', capacity: 40, livefire: false }],
          nextCursor: 'c2',
        };
      }
      return {
        items: [{ id: 'b2', displayName: 'Kitchen B', city: 'Washington DC', capacity: 80, livefire: true }],
        nextCursor: null,
      };
    },
    list: async (scope, cursor) => {
      calls.push({ kind: 'list', scope, cursor });
      if (!cursor) {
        return {
          items: [{ id: 'r1', cookId: 'b1', city: 'Washington DC', guests: 24, eventDate: '2027-01-10', service: 'dropoff', status: 'draft', version: 0 }],
          nextCursor: 'i2',
        };
      }
      return {
        items: [{ id: 'r2', cookId: 'b2', city: 'Washington DC', guests: 30, eventDate: '2027-02-10', service: 'livefire', status: 'submitted', version: 1 }],
        nextCursor: null,
      };
    },
  };

  const controller = createHostingWorkspaceController({ role: 'host', client });
  await controller.browseDirectory({ city: 'Washington DC', guests: 24, service: 'dropoff' });
  assert.equal(controller.getSnapshot().directory.items.length, 1);
  assert.equal(controller.getSnapshot().directory.nextCursor, 'c2');

  controller.selectBusiness(controller.getSnapshot().directory.items[0]);
  assert.equal(controller.getSnapshot().selected.id, 'b1');

  // Cursor load appends items and preserves selection.
  await controller.browseDirectory({ city: 'Washington DC', guests: 24, service: 'dropoff' }, 'c2');
  assert.deepEqual(
    controller.getSnapshot().directory.items.map((b) => b.id),
    ['b1', 'b2'],
  );
  assert.equal(controller.getSnapshot().selected.id, 'b1');

  // Fresh directory search clears selection.
  await controller.browseDirectory({ city: 'Washington DC', guests: 24, service: 'dropoff' });
  assert.equal(controller.getSnapshot().selected, null);

  // Inbox pagination appends items.
  await controller.browseInbox();
  await controller.browseInbox('i2');
  assert.deepEqual(
    controller.getSnapshot().inbox.items.map((r) => r.id),
    ['r1', 'r2'],
  );
});

test('workspace controller handles 5xx uncertain outcomes with retryable lock, preserved idempotency key, and onBusyChange', async () => {
  const seenKeys = [];
  const busyChanges = [];
  let failFirst = true;
  let seq = 0;

  const client = {
    create: async (_input, key) => {
      seenKeys.push(key);
      if (failFirst) {
        failFirst = false;
        throw new HostingClientError(503, 'The service is unavailable. Retry the same action.');
      }
      return sampleRequest({ id: 'req-created' });
    },
  };

  const controller = createHostingWorkspaceController({
    role: 'host',
    client,
    newKey: () => `key-${++seq}`,
    onBusyChange: (b) => busyChanges.push(b),
  });

  await controller.createRequest({
    cookId: 'cook-1',
    city: 'Washington DC',
    guests: 24,
    eventDate: '2027-01-10',
    service: 'dropoff',
  });

  const uncertain = controller.getSnapshot();
  assert.equal(uncertain.retryable, true);
  assert.equal(uncertain.editable, false);
  assert.equal(uncertain.request, null);
  assert.match(uncertain.error, /unavailable/i);
  assert.deepEqual(busyChanges, [true, true]);

  // Retry reuses the exact same idempotency key and clears retryable/busy.
  await controller.retryPending();
  const recovered = controller.getSnapshot();
  assert.equal(recovered.retryable, false);
  assert.equal(recovered.editable, true);
  assert.equal(recovered.request?.id, 'req-created');
  assert.deepEqual(seenKeys, ['key-1', 'key-1']);
  assert.deepEqual(busyChanges, [true, true, true, false]);
});

test('workspace controller handles 409 conflicts, 401/403 session resets, and quote validation', async () => {
  let actError = new HostingClientError(409, 'This request has changed.');
  const acted = [];

  const client = {
    read: async () => sampleRequest({ status: 'submitted', version: 2 }),
    act: async (id, version, action, key) => {
      acted.push({ id, version, action, key });
      if (actError) throw actError;
      return sampleRequest({ status: 'quoted', version: version + 1 });
    },
  };

  const controller = createHostingWorkspaceController({
    role: 'cook',
    client,
    newKey: () => 'fixed-key',
    clock: () => 1000,
  });

  // Load request then hit 409 conflict.
  await controller.readRequest('req-1');
  assert.equal(controller.getSnapshot().request?.version, 2);

  await controller.act({ type: 'decline' });
  assert.equal(controller.getSnapshot().refreshNeeded, true);
  assert.equal(controller.getSnapshot().editable, false);
  assert.equal(controller.getSnapshot().request?.id, 'req-1');

  // Refresh clears refreshNeeded.
  await controller.readRequest('req-1');
  assert.equal(controller.getSnapshot().refreshNeeded, false);
  assert.equal(controller.getSnapshot().editable, true);

  // Invalid quote sets error without calling act.
  const invalid = await controller.issueQuote({
    price: '0',
    inclusions: 'Dinner',
    cancellationTerms: '24h notice',
    invalidMessage: 'Enter a positive price, inclusions and cancellation terms.',
  });
  assert.equal(invalid, false);
  assert.equal(
    controller.getSnapshot().error,
    'Enter a positive price, inclusions and cancellation terms.',
  );

  // Valid quote calls act with parsed cents and 24h expiry.
  actError = null;
  const valid = await controller.issueQuote({
    price: '450.25',
    inclusions: 'Dinner',
    cancellationTerms: '24h notice',
  });
  assert.equal(valid, true);
  assert.equal(acted.at(-1).action.quote.subtotalCents, 45025);
  assert.equal(acted.at(-1).action.quote.expiresAt, 1000 + 86400000);

  // 401/403 resets request to null.
  actError = new HostingClientError(401, 'You do not have access to this request.');
  await controller.act({ type: 'decline' });
  assert.equal(controller.getSnapshot().request, null);
  assert.equal(controller.getSnapshot().retryable, false);
});

test('workspace controller computes availableActions for host and cook roles before and after quote expiry', async () => {
  const quote = {
    revision: 1,
    subtotalCents: 45000,
    feesCents: 4500,
    taxCents: 2705,
    totalCents: 52205,
    inclusions: 'Dinner service',
    cancellationTerms: '24h notice',
    expiresAt: 2000,
  };

  let now = 1500;
  let current = sampleRequest({ status: 'draft' });
  const client = {
    read: async () => current,
  };

  const hostController = createHostingWorkspaceController({
    role: 'host',
    client,
    clock: () => now,
  });

  // Empty when no request is loaded.
  assert.deepEqual(hostController.getSnapshot().availableActions, []);

  // Draft -> submit + cancel for host.
  await hostController.readRequest('req-1');
  assert.deepEqual(hostController.getSnapshot().availableActions, ['submit', 'cancel']);

  // Submitted -> cancel only for host.
  current = sampleRequest({ status: 'submitted', version: 1 });
  await hostController.readRequest('req-1');
  assert.deepEqual(hostController.getSnapshot().availableActions, ['cancel']);

  // Quoted before expiry -> accept + cancel for host.
  current = sampleRequest({ status: 'quoted', version: 2, quotes: [quote] });
  await hostController.readRequest('req-1');
  assert.deepEqual(hostController.getSnapshot().availableActions, ['accept', 'cancel']);

  // Quoted at/after expiry -> cancel only for host.
  now = 2000;
  await hostController.readRequest('req-1');
  assert.deepEqual(hostController.getSnapshot().availableActions, ['cancel']);

  // Clearing request resets availableActions to empty.
  hostController.clearRequest();
  assert.deepEqual(hostController.getSnapshot().availableActions, []);

  // Cook role: draft -> [], submitted -> quote + decline, quoted (before & after expiry) -> quote + decline.
  let cookNow = 1500;
  let cookCurrent = sampleRequest({ status: 'draft' });
  const cookController = createHostingWorkspaceController({
    role: 'cook',
    client: { read: async () => cookCurrent },
    clock: () => cookNow,
  });

  assert.deepEqual(cookController.getSnapshot().availableActions, []);

  await cookController.readRequest('req-1');
  assert.deepEqual(cookController.getSnapshot().availableActions, []);

  cookCurrent = sampleRequest({ status: 'submitted', version: 1 });
  await cookController.readRequest('req-1');
  assert.deepEqual(cookController.getSnapshot().availableActions, ['quote', 'decline']);

  cookCurrent = sampleRequest({ status: 'quoted', version: 2, quotes: [quote] });
  await cookController.readRequest('req-1');
  assert.deepEqual(cookController.getSnapshot().availableActions, ['quote', 'decline']);

  cookNow = 2500;
  await cookController.readRequest('req-1');
  assert.deepEqual(cookController.getSnapshot().availableActions, ['quote', 'decline']);

  cookCurrent = sampleRequest({ status: 'accepted', version: 3, quotes: [quote] });
  await cookController.readRequest('req-1');
  assert.deepEqual(cookController.getSnapshot().availableActions, []);
});

test('workspace controller preserves inbox on readRequest and reconciles createRequest and act in place', async () => {
  let stored = sampleRequest({ id: 'req-1', status: 'submitted', version: 1 });
  let listCalls = 0;

  const client = {
    list: async () => {
      listCalls += 1;
      return {
        items: [
          {
            id: 'req-1',
            cookId: 'cook-1',
            city: 'Washington DC',
            guests: 24,
            eventDate: '2027-01-10',
            service: 'dropoff',
            status: 'submitted',
            version: 1,
          },
          {
            id: 'req-2',
            cookId: 'cook-2',
            city: 'Silver Spring',
            guests: 40,
            eventDate: '2027-01-18',
            service: 'livefire',
            status: 'quoted',
            version: 2,
          },
        ],
        nextCursor: 'cursor-next',
      };
    },
    read: async () => stored,
    create: async () => sampleRequest({ id: 'req-3', city: 'Alexandria', guests: 18, status: 'draft', version: 0 }),
    act: async (_id, version, action) => {
      stored = sampleRequest({
        id: 'req-1',
        status: action.type === 'quote' ? 'quoted' : action.type === 'decline' ? 'declined' : 'submitted',
        version: version + 1,
      });
      return stored;
    },
  };

  const controller = createHostingWorkspaceController({ role: 'cook', client, newKey: () => 'k-1', clock: () => 1000 });

  // Track inboxLoading during initial browseInbox
  const loadingStates = [];
  const unsubscribe = controller.subscribe(() => {
    loadingStates.push(controller.getSnapshot().inboxLoading);
  });
  await controller.browseInbox();
  unsubscribe();
  assert.equal(listCalls, 1);
  assert.deepEqual(loadingStates, [true, false]);
  assert.equal(controller.getSnapshot().inbox?.items.length, 2);
  assert.equal(controller.getSnapshot().inbox?.nextCursor, 'cursor-next');

  // Opening a request preserves inbox and nextCursor
  await controller.readRequest('req-1');
  assert.equal(controller.getSnapshot().request?.id, 'req-1');
  assert.equal(controller.getSnapshot().inbox?.items.length, 2);
  assert.equal(controller.getSnapshot().inbox?.nextCursor, 'cursor-next');

  // Acting on a request reconciles the updated summary in place
  await controller.issueQuote({ price: '450.00', inclusions: 'Jollof', cancellationTerms: '24h notice' });
  const afterQuote = controller.getSnapshot();
  assert.equal(afterQuote.request?.status, 'quoted');
  assert.equal(afterQuote.request?.version, 2);
  assert.deepEqual(
    afterQuote.inbox?.items.map((item) => [item.id, item.status, item.version]),
    [
      ['req-1', 'quoted', 2],
      ['req-2', 'quoted', 2],
    ],
  );
  assert.equal(afterQuote.inbox?.nextCursor, 'cursor-next');

  // Creating a new request reconciles it into the visible inbox without wiping existing items
  await controller.createRequest({
    cookId: 'cook-1',
    city: 'Alexandria',
    guests: 18,
    eventDate: '2027-02-02',
    service: 'dropoff',
  });
  const afterCreate = controller.getSnapshot();
  assert.deepEqual(
    afterCreate.inbox?.items.map((item) => [item.id, item.status]),
    [
      ['req-3', 'draft'],
      ['req-1', 'quoted'],
      ['req-2', 'quoted'],
    ],
  );
  assert.equal(afterCreate.inbox?.nextCursor, 'cursor-next');
});

test('browseInbox and readRequest remain usable during retryable recovery and checkStatus/dismissPending exit safely', async () => {
  let listCalls = 0;
  let readCalls = 0;
  let failRead = false;
  const busyChanges = [];
  const client = {
    list: async () => {
      listCalls += 1;
      return {
        items: [
          {
            id: 'req-1',
            cookId: 'cook-1',
            city: 'Washington DC',
            guests: 24,
            eventDate: '2027-01-10',
            service: 'dropoff',
            status: 'submitted',
            version: 1,
          },
        ],
        nextCursor: null,
      };
    },
    read: async () => {
      readCalls += 1;
      if (failRead) throw new HostingClientError(503, 'Service unavailable');
      return sampleRequest({ id: 'req-1', status: 'quoted', version: 2 });
    },
    act: async () => {
      throw new HostingClientError(0, 'The request timed out.');
    },
    create: async () => {
      throw new HostingClientError(503, 'Unavailable');
    },
  };

  const controller = createHostingWorkspaceController({
    role: 'cook',
    client,
    newKey: () => 'k-retry',
    onBusyChange: (b) => busyChanges.push(b),
  });

  // Load request then hit uncertain timeout on mutation.
  await controller.readRequest('req-1');
  assert.equal(controller.getSnapshot().request?.id, 'req-1');

  await controller.act({ type: 'decline' });
  assert.equal(controller.getSnapshot().retryable, true);
  assert.equal(controller.getSnapshot().editable, false);
  assert.equal(busyChanges.at(-1), true);

  // browseInbox still fires during retryable recovery and preserves onBusyChange(true).
  await controller.browseInbox();
  assert.equal(listCalls, 1);
  assert.equal(controller.getSnapshot().inbox?.items.length, 1);
  assert.equal(controller.getSnapshot().retryable, true);
  assert.equal(busyChanges.at(-1), true);

  // Failed checkStatus preserves open request and retryable state.
  failRead = true;
  await controller.checkStatus();
  assert.equal(readCalls, 2);
  assert.equal(controller.getSnapshot().request?.id, 'req-1');
  assert.equal(controller.getSnapshot().retryable, true);
  assert.equal(busyChanges.at(-1), true);

  // Successful checkStatus refreshes the open request and exits retryable.
  failRead = false;
  await controller.checkStatus();
  assert.equal(readCalls, 3);
  assert.equal(controller.getSnapshot().request?.version, 2);
  assert.equal(controller.getSnapshot().retryable, false);
  assert.equal(controller.getSnapshot().editable, true);
  assert.equal(busyChanges.at(-1), false);

  // Uncertain createRequest with no open request: dismissPending exits retryable cleanly.
  controller.clearRequest();
  await controller.createRequest({
    cookId: 'cook-1',
    city: 'Washington DC',
    guests: 24,
    eventDate: '2027-01-10',
    service: 'dropoff',
  });
  assert.equal(controller.getSnapshot().retryable, true);
  assert.equal(busyChanges.at(-1), true);

  controller.dismissPending();
  assert.equal(controller.getSnapshot().retryable, false);
  assert.equal(controller.getSnapshot().editable, true);
  assert.equal(controller.getSnapshot().error, '');
  assert.equal(busyChanges.at(-1), false);

  // Uncertain createRequest with no open request: checkStatus refreshes inbox and clears retryable.
  await controller.createRequest({
    cookId: 'cook-1',
    city: 'Washington DC',
    guests: 24,
    eventDate: '2027-01-10',
    service: 'dropoff',
  });
  assert.equal(controller.getSnapshot().retryable, true);
  await controller.checkStatus();
  assert.equal(listCalls, 2);
  assert.equal(controller.getSnapshot().retryable, false);
  assert.equal(controller.getSnapshot().editable, true);
  assert.equal(busyChanges.at(-1), false);
});

test('failed readRequest preserves open request on network/5xx errors and clears only on 401/403/404', async () => {
  let nextReadError = null;
  const client = {
    read: async () => {
      if (nextReadError) throw nextReadError;
      return sampleRequest({ id: 'req-open', status: 'submitted', version: 1 });
    },
  };
  const controller = createHostingWorkspaceController({ role: 'host', client });
  await controller.readRequest('req-open');
  assert.equal(controller.getSnapshot().request?.id, 'req-open');

  // Network (0) and 503 preserve the open request.
  for (const status of [0, 503]) {
    nextReadError = new HostingClientError(status, 'Temporary outage');
    await controller.readRequest('req-open');
    assert.equal(controller.getSnapshot().request?.id, 'req-open');
    assert.equal(controller.getSnapshot().error, 'Temporary outage');
  }

  // 404 clears the open request.
  nextReadError = new HostingClientError(404, 'Not found');
  await controller.readRequest('req-open');
  assert.equal(controller.getSnapshot().request, null);

  // 401 and 403 also clear the open request.
  for (const status of [401, 403]) {
    nextReadError = null;
    await controller.readRequest('req-open');
    assert.equal(controller.getSnapshot().request?.id, 'req-open');
    nextReadError = new HostingClientError(status, 'Access denied');
    await controller.readRequest('req-open');
    assert.equal(controller.getSnapshot().request, null);
  }
});

test('workspace controller unlocks busy and enters retryable when hosting client times out', async () => {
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
  const controller = createHostingWorkspaceController({ role: 'host', client, newKey: () => 'k-timeout' });
  await controller.createRequest({
    cookId: 'cook-1',
    city: 'Washington DC',
    guests: 24,
    eventDate: '2027-01-10',
    service: 'dropoff',
  });
  const snap = controller.getSnapshot();
  assert.equal(snap.busy, false);
  assert.equal(snap.retryable, true);
  assert.match(snap.error, /timed out/i);
});

