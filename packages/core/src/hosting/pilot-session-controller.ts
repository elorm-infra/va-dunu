import { createHostingClient, type HostingClient } from './client';
import { admitPilotSession, createPilotAuth, type PilotConfig, type PilotSession } from './pilot-auth';

export interface PilotSessionState {
  session: PilotSession | null;
  client: HostingClient | null;
  busy: boolean;
  error: string;
}

export interface PilotSessionControllerOptions {
  config: PilotConfig;
  apiOrigin?: string;
  abortOnSignOut?: boolean;
  fetchImpl?: typeof fetch;
  clock?: () => number;
  setTimer?: typeof setTimeout;
  clearTimer?: typeof clearTimeout;
  auth?: ReturnType<typeof createPilotAuth>;
}

export interface PilotSessionController {
  getSnapshot(): PilotSessionState;
  subscribe(listener: () => void): () => void;
  signIn(email: string, password: string): Promise<void>;
  signOut(message?: string): void;
  abort(): void;
  dispose(): void;
}

export function createPilotSessionController(options: PilotSessionControllerOptions): PilotSessionController {
  const clock = options.clock ?? Date.now;
  const setTimer = options.setTimer ?? setTimeout;
  const clearTimer = options.clearTimer ?? clearTimeout;
  const abortOnSignOut = options.abortOnSignOut ?? false;
  const auth = options.auth ?? createPilotAuth(options.config, options.fetchImpl, clock);

  const listeners = new Set<() => void>();
  let active: AbortController | null = null;
  let live: PilotSession | null = null;
  let lock = false;
  let expiryTimer: ReturnType<typeof setTimeout> | null = null;

  let snapshot: PilotSessionState = {
    session: null,
    client: null,
    busy: false,
    error: '',
  };

  function emit(patch: Partial<PilotSessionState>) {
    const next: PilotSessionState = { ...snapshot, ...patch };
    if (
      next.session === snapshot.session &&
      next.client === snapshot.client &&
      next.busy === snapshot.busy &&
      next.error === snapshot.error
    ) {
      return;
    }
    snapshot = next;
    for (const listener of listeners) listener();
  }

  function clearExpiryTimer() {
    if (expiryTimer !== null) {
      clearTimer(expiryTimer);
      expiryTimer = null;
    }
  }

  function scheduleExpiry(session: PilotSession) {
    clearExpiryTimer();
    expiryTimer = setTimer(() => {
      if (live === session) signOut('Your session expired. Sign in again.');
    }, Math.max(0, session.expiresAt - clock()));
  }

  function buildClient(session: PilotSession): HostingClient {
    return createHostingClient({
      apiOrigin: options.apiOrigin,
      fetchImpl: options.fetchImpl,
      token: async () => {
        if (live !== session || clock() >= session.expiresAt) throw Error('Session expired');
        return session.accessToken;
      },
      onAccessDenied: () => {
        if (live === session) signOut('Access ended. Sign in again to check your invitation.');
      },
    });
  }

  function signOut(message = '') {
    if (abortOnSignOut) active?.abort();
    clearExpiryTimer();
    const previous = live;
    live = null;
    emit({
      session: null,
      client: null,
      error: message,
      ...(abortOnSignOut ? { busy: false } : {}),
    });
    if (previous) void auth.signOut(previous);
  }

  async function signIn(email: string, password: string): Promise<void> {
    if (lock || active || live) return;
    lock = true;
    const controller = new AbortController();
    active = controller;
    emit({ busy: true, error: '' });
    let next: PilotSession | null = null;
    try {
      next = await admitPilotSession(auth, email, password, {
        apiOrigin: options.apiOrigin,
        fetchImpl: options.fetchImpl,
        signal: controller.signal,
        clock,
      });
      if (controller.signal.aborted) {
        void auth.signOut(next);
        return;
      }
      live = next;
      const client = buildClient(next);
      scheduleExpiry(next);
      emit({ session: next, client });
    } catch {
      if (next) void auth.signOut(next);
      if (!controller.signal.aborted) {
        emit({ error: 'Unable to access the pilot. Check your credentials and invitation.' });
      }
    } finally {
      lock = false;
      if (active === controller) {
        active = null;
        if (!abortOnSignOut || !controller.signal.aborted) {
          emit({ busy: false });
        }
      }
    }
  }

  function abort() {
    active?.abort();
  }

  function dispose() {
    clearExpiryTimer();
    active?.abort();
    const previous = live;
    live = null;
    if (snapshot.session !== null || snapshot.client !== null) {
      snapshot = { ...snapshot, session: null, client: null };
    }
    if (previous) void auth.signOut(previous);
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    signIn,
    signOut,
    abort,
    dispose,
  };
}
