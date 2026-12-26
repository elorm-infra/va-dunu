import { HostingClientError, type HostingClient } from './client';
import type { ProfessionalApplication, ProfessionalApplicationInput } from './onboarding';

export interface PendingOnboardingMutation {
  payload: ProfessionalApplicationInput;
  version?: number;
}

export interface OnboardingErrorClassification {
  error: string;
  pending: PendingOnboardingMutation | null;
  needsRefresh: boolean;
}

export type OnboardingErrorClassifier = (
  error: unknown,
  context: { isEdit: boolean; mutation: PendingOnboardingMutation },
) => OnboardingErrorClassification;

export function classifyOnboardingStatusError(
  error: unknown,
  context: { isEdit: boolean; mutation: PendingOnboardingMutation },
): OnboardingErrorClassification {
  const status = error instanceof HostingClientError ? error.status : 0;
  if (status === 0 || status >= 500) {
    return {
      error: 'The result is uncertain. Check the current status before changing or retrying your application.',
      pending: context.mutation,
      needsRefresh: false,
    };
  }
  if (status === 409) {
    return {
      error: 'The application changed. Refresh to see the latest version; this will discard any unsaved edits.',
      pending: null,
      needsRefresh: true,
    };
  }
  if (status === 400) {
    const raw = error instanceof HostingClientError ? error.message : '';
    const cleaned = raw.replace(/\p{Cc}/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 200).trimEnd();
    return {
      error:
        cleaned && cleaned !== 'Check the request details.'
          ? cleaned
          : 'Check your application details and try again.',
      pending: null,
      needsRefresh: false,
    };
  }
  return {
    error: 'This application is unavailable.',
    pending: null,
    needsRefresh: false,
  };
}

export function classifyOnboardingSimpleError(
  error: unknown,
  context: { isEdit: boolean; mutation: PendingOnboardingMutation },
): OnboardingErrorClassification {
  return {
    error: context.isEdit
      ? 'Changes could not be saved. Refresh the application status before retrying.'
      : error instanceof Error
        ? error.message
        : 'Unable to submit your application. Refresh or retry the same application.',
    pending: context.isEdit ? null : context.mutation,
    needsRefresh: false,
  };
}

export interface OnboardingState {
  application: ProfessionalApplication | null;
  loaded: boolean;
  editing: boolean;
  busy: boolean;
  pending: PendingOnboardingMutation | null;
  needsRefresh: boolean;
  error: string;
}

export interface OnboardingControllerOptions {
  client: HostingClient;
  retainPendingBeforeSubmit?: boolean;
  classifySubmitError?: OnboardingErrorClassifier;
  initialLoadErrorMessage?: string;
  refreshErrorMessage?: string;
  onApplicationSync?: (application: ProfessionalApplication | null) => void;
}

export interface OnboardingController {
  getSnapshot(): OnboardingState;
  subscribe(listener: () => void): () => void;
  activate(): void;
  dispose(): void;
  load(): Promise<void>;
  refresh(): Promise<void>;
  submit(payload: ProfessionalApplicationInput): Promise<void>;
  startEdit(): ProfessionalApplication | null;
  cancelEdit(): void;
  setError(message: string): void;
}

export function createOnboardingController(options: OnboardingControllerOptions): OnboardingController {
  const retainPendingBeforeSubmit = options.retainPendingBeforeSubmit ?? false;
  const classifySubmitError = options.classifySubmitError ?? classifyOnboardingStatusError;
  const initialLoadErrorMessage =
    options.initialLoadErrorMessage ?? 'Unable to load your application. Refresh to try again.';
  const refreshErrorMessage = options.refreshErrorMessage ?? 'Unable to load your application.';

  const listeners = new Set<() => void>();
  let active = true;
  let lock = false;
  let loadGeneration = 0;

  let application: ProfessionalApplication | null = null;
  let loaded = false;
  let editing = false;
  let busy = false;
  let pending: PendingOnboardingMutation | null = null;
  let needsRefresh = false;
  let error = '';

  function buildSnapshot(): OnboardingState {
    return {
      application,
      loaded,
      editing,
      busy,
      pending,
      needsRefresh,
      error,
    };
  }

  let snapshot: OnboardingState = buildSnapshot();

  function notify() {
    snapshot = buildSnapshot();
    for (const listener of listeners) listener();
  }

  function activate() {
    active = true;
  }

  function dispose() {
    active = false;
    loadGeneration += 1;
  }

  async function load(): Promise<void> {
    active = true;
    const generation = ++loadGeneration;
    loaded = false;
    application = null;
    pending = null;
    needsRefresh = false;
    error = '';
    editing = false;
    notify();
    try {
      const latest = await options.client.getApplication();
      if (!active || generation !== loadGeneration) return;
      application = latest;
      loaded = true;
      notify();
    } catch {
      if (!active || generation !== loadGeneration) return;
      error = initialLoadErrorMessage;
      notify();
    }
  }

  async function refresh(): Promise<void> {
    if (lock) return;
    lock = true;
    busy = true;
    error = '';
    notify();
    try {
      const latest = await options.client.getApplication();
      if (!active) return;
      const shouldSync = Boolean(latest || needsRefresh);
      application = latest;
      loaded = true;
      if (shouldSync) {
        editing = false;
        pending = null;
        needsRefresh = false;
        options.onApplicationSync?.(latest);
      } else {
        editing = false;
      }
      notify();
    } catch {
      if (active) {
        error = refreshErrorMessage;
        notify();
      }
    } finally {
      lock = false;
      if (active) {
        busy = false;
        notify();
      }
    }
  }

  async function submit(payload: ProfessionalApplicationInput): Promise<void> {
    if (
      lock ||
      !loaded ||
      needsRefresh ||
      (application && (!editing || application.status !== 'submitted'))
    ) {
      return;
    }
    const current = editing ? application : null;
    const mutation: PendingOnboardingMutation =
      pending ?? (current ? { version: current.version, payload } : { payload });
    const isEdit = mutation.version !== undefined;

    lock = true;
    busy = true;
    error = '';
    if (retainPendingBeforeSubmit && !isEdit) {
      pending = mutation;
    }
    notify();
    try {
      const saved =
        mutation.version === undefined
          ? await options.client.applyProfessional(mutation.payload)
          : await options.client.editProfessional(mutation.version, mutation.payload);
      if (!active) return;
      application = saved;
      editing = false;
      pending = null;
      needsRefresh = false;
      options.onApplicationSync?.(saved);
      notify();
    } catch (e) {
      if (!active) return;
      const outcome = classifySubmitError(e, { isEdit, mutation });
      error = outcome.error;
      pending = outcome.pending;
      needsRefresh = outcome.needsRefresh;
      notify();
    } finally {
      lock = false;
      if (active) {
        busy = false;
        notify();
      }
    }
  }

  function startEdit(): ProfessionalApplication | null {
    if (application?.status !== 'submitted') return null;
    editing = true;
    error = '';
    notify();
    return application;
  }

  function cancelEdit() {
    editing = false;
    error = '';
    notify();
  }

  function setError(message: string) {
    if (error === message) return;
    error = message;
    notify();
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    activate,
    dispose,
    load,
    refresh,
    submit,
    startEdit,
    cancelEdit,
    setError,
  };
}
