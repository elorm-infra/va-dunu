import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false } });
after(() => vite.close());

const { createPilotSessionController } = await vite.ssrLoadModule(
  '/packages/core/src/hosting/pilot-session-controller.ts',
);

const config = {
  projectUrl: 'https://anlqytozkwxhhyugffns.supabase.co',
  key: 'sb_publishable_fixture',
};

function createFakeTimers() {
  let nextId = 1;
  const timers = new Map();
  return {
    setTimer(fn, delay) {
      const id = nextId++;
      timers.set(id, { fn, delay });
      return id;
    },
    clearTimer(id) {
      timers.delete(id);
    },
    fireAll() {
      for (const [id, entry] of [...timers.entries()]) {
        timers.delete(id);
        entry.fn();
      }
    },
    count: () => timers.size,
  };
}

test('pilot session controller signs in, creates client, checks token expiry, and auto-expires via timer', async () => {
  let now = 1000;
  const timers = createFakeTimers();
  const signOuts = [];
  let apiCalls = 0;

  const fetchImpl = async (url, init) => {
    if (String(url).includes('/auth/v1/token')) {
      return Response.json({
        access_token: 'aaa.bbb.ccc',
        token_type: 'bearer',
        expires_in: 60,
      });
    }
    if (String(url).includes('/auth/v1/logout')) {
      signOuts.push(init?.headers?.Authorization);
      return new Response(null, { status: 204 });
    }
    apiCalls++;
    return Response.json({ items: [], nextCursor: null });
  };

  const controller = createPilotSessionController({
    config,
    apiOrigin: 'https://preview.vercel.app',
    fetchImpl,
    clock: () => now,
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
  });

  const events = [];
  const unsubscribe = controller.subscribe(() => events.push(controller.getSnapshot()));

  await controller.signIn('host@example.invalid', 'secret');
  const signedIn = controller.getSnapshot();
  assert.equal(signedIn.busy, false);
  assert.equal(signedIn.error, '');
  assert.equal(signedIn.session?.accessToken, 'aaa.bbb.ccc');
  assert.equal(signedIn.session?.expiresAt, 61000);
  assert.ok(signedIn.client);
  assert.equal(timers.count(), 1);
  assert.ok(events.length >= 2);

  // Valid client request succeeds before expiry.
  const page = await signedIn.client.list('host');
  assert.deepEqual(page, { items: [], nextCursor: null });
  assert.equal(apiCalls, 2); // 1 during admitPilotSession + 1 here

  // Expiry timer triggers automatic sign-out with expiry message.
  now = 61000;
  timers.fireAll();
  const expired = controller.getSnapshot();
  assert.equal(expired.session, null);
  assert.equal(expired.client, null);
  assert.equal(expired.error, 'Your session expired. Sign in again.');
  assert.equal(signOuts.length, 1);

  // Previously created client rejects once session is no longer live.
  await assert.rejects(signedIn.client.list('host'), { status: 401 });

  unsubscribe();
  controller.dispose();
});

test('pilot session controller signs out on 401/403 access denial', async () => {
  let denyNext = false;
  let logouts = 0;

  const fetchImpl = async (url) => {
    if (String(url).includes('/auth/v1/token')) {
      return Response.json({ access_token: 'aaa.bbb.ccc', token_type: 'bearer', expires_in: 60 });
    }
    if (String(url).includes('/auth/v1/logout')) {
      logouts++;
      return new Response(null, { status: 204 });
    }
    if (denyNext) return new Response(null, { status: 403 });
    return Response.json({ items: [], nextCursor: null });
  };

  const controller = createPilotSessionController({ config, fetchImpl, clock: () => 1000 });
  await controller.signIn('host@example.invalid', 'secret');
  const client = controller.getSnapshot().client;
  assert.ok(client);

  denyNext = true;
  await assert.rejects(client.list('host'), { status: 403 });
  assert.equal(controller.getSnapshot().session, null);
  assert.equal(controller.getSnapshot().client, null);
  assert.equal(
    controller.getSnapshot().error,
    'Access ended. Sign in again to check your invitation.',
  );
  assert.equal(logouts, 1);
  controller.dispose();
});

test('pilot session controller respects abortOnSignOut difference and cleans up aborted sign-in races', async () => {
  // 1) abortOnSignOut: true (mobile) aborts active sign-in and signs out late resolved token
  let resolveAuth;
  const signedOutTokens = [];
  const auth = {
    signIn: async (_email, _password, signal) =>
      new Promise((resolve) => {
        resolveAuth = () => resolve({ accessToken: 'late.jwt.token', expiresAt: 61000 });
        signal?.addEventListener('abort', () => {});
      }),
    signOut: async (session) => {
      signedOutTokens.push(session.accessToken);
    },
  };

  const mobile = createPilotSessionController({
    config,
    auth,
    abortOnSignOut: true,
    fetchImpl: async () => Response.json({ items: [], nextCursor: null }),
    clock: () => 1000,
  });

  const inFlight = mobile.signIn('cook@example.invalid', 'secret');
  assert.equal(mobile.getSnapshot().busy, true);
  // Concurrent signIn is ignored while lock is held.
  await mobile.signIn('cook@example.invalid', 'secret');

  mobile.signOut();
  resolveAuth();
  await inFlight;

  assert.equal(mobile.getSnapshot().session, null);
  assert.equal(mobile.getSnapshot().client, null);
  assert.equal(mobile.getSnapshot().error, '');
  assert.deepEqual(signedOutTokens, ['late.jwt.token']);

  // 2) abortOnSignOut: false (web) does not abort active request on signOut(), only on abort()/dispose()
  let webResolve;
  const webSignedOut = [];
  const webAuth = {
    signIn: async () =>
      new Promise((resolve) => {
        webResolve = () => resolve({ accessToken: 'web.jwt.token', expiresAt: 61000 });
      }),
    signOut: async (session) => {
      webSignedOut.push(session.accessToken);
    },
  };

  const web = createPilotSessionController({
    config,
    auth: webAuth,
    abortOnSignOut: false,
    fetchImpl: async () => Response.json({ items: [], nextCursor: null }),
    clock: () => 1000,
  });

  const webFlight = web.signIn('host@example.invalid', 'secret');
  web.signOut();
  webResolve();
  await webFlight;
  assert.equal(web.getSnapshot().session?.accessToken, 'web.jwt.token');

  web.dispose();
  assert.deepEqual(webSignedOut, ['web.jwt.token']);
});

test('pilot session controller surfaces error on failed admission when not aborted', async () => {
  const controller = createPilotSessionController({
    config,
    fetchImpl: async () => new Response(null, { status: 401 }),
    clock: () => 1000,
  });

  await controller.signIn('host@example.invalid', 'wrong');
  assert.equal(controller.getSnapshot().session, null);
  assert.equal(controller.getSnapshot().busy, false);
  assert.equal(
    controller.getSnapshot().error,
    'Unable to access the pilot. Check your credentials and invitation.',
  );
  controller.dispose();
});
