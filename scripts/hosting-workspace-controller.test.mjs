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

