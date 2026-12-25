import {
  HostingClientError,
  type HostingClient,
  type HostingClientAction,
  type HostingCreateInput,
} from './client';
import {
  hostingRequestSummary,
  type HostingBusinessCard,
  type HostingDirectoryQuery,
  type HostingPage,
  type HostingRequestScope,
  type HostingRequestSummary,
} from './directory';
import { hostingAvailableActions, parseQuoteSubtotal } from './presentation';
import type { HostingQuote, HostingRequest } from './request';

export function formatHostingUsd(cents: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}

export interface HostingWorkspaceState {
  directory: HostingPage<HostingBusinessCard> | null;
  inbox: HostingPage<HostingRequestSummary> | null;
  inboxLoading: boolean;
  selected: HostingBusinessCard | null;
  request: HostingRequest | null;
  busy: boolean;
  error: string;
  retryable: boolean;
  refreshNeeded: boolean;
  editable: boolean;
  latestQuote: HostingQuote | undefined;
  availableActions: HostingClientAction['type'][];
}

export interface HostingWorkspaceControllerOptions {
  role: HostingRequestScope;
  client: HostingClient;
  newKey?: () => string;
  onBusyChange?: (busy: boolean) => void;
  browseErrorMessage?: string;
  clock?: () => number;
}

export interface IssueQuoteInput {
  price: string;
  inclusions: string;
  cancellationTerms: string;
  invalidMessage?: string;
}

export interface HostingWorkspaceController {
  getSnapshot(): HostingWorkspaceState;
  subscribe(listener: () => void): () => void;
  browseDirectory(query: Omit<HostingDirectoryQuery, 'cursor'>, cursor?: string): Promise<void>;
  browseInbox(cursor?: string): Promise<void>;
  selectBusiness(business: HostingBusinessCard | null): void;
  resetDirectory(): void;
  clearRequest(): void;
  setError(message: string): void;
  createRequest(input: HostingCreateInput): Promise<void>;
  readRequest(id: string): Promise<void>;
  act(action: HostingClientAction): Promise<void>;
  retryPending(): Promise<void>;
  issueQuote(input: IssueQuoteInput): Promise<boolean>;
}

const DEFAULT_ERROR_MESSAGE = 'The action could not be completed.';
const QUOTE_EXPIRY_MS = 24 * 60 * 60 * 1000;

export function createHostingWorkspaceController(
  options: HostingWorkspaceControllerOptions,
): HostingWorkspaceController {
  const newKey = options.newKey ?? (() => globalThis.crypto.randomUUID());
  const clock = options.clock ?? Date.now;
  const browseErrorMessage = options.browseErrorMessage ?? DEFAULT_ERROR_MESSAGE;

  const listeners = new Set<() => void>();
  let lock = false;
  let pending: (() => Promise<HostingRequest>) | null = null;

  let directory: HostingPage<HostingBusinessCard> | null = null;
  let inbox: HostingPage<HostingRequestSummary> | null = null;
  let inboxLoading = false;
  let selected: HostingBusinessCard | null = null;
  let request: HostingRequest | null = null;
  let busy = false;
  let error = '';
  let retryable = false;
  let refreshNeeded = false;

  function buildSnapshot(): HostingWorkspaceState {
    return {
      directory,
      inbox,
      inboxLoading,
      selected,
      request,
      busy,
      error,
      retryable,
      refreshNeeded,
      editable: !busy && !retryable && !refreshNeeded,
      latestQuote: request?.quotes.at(-1),
      availableActions: request ? hostingAvailableActions(request, options.role, clock()) : [],
    };
  }

  function reconcileInbox(
    current: HostingPage<HostingRequestSummary> | null,
    next: HostingRequest,
    insertIfMissing: boolean,
  ): HostingPage<HostingRequestSummary> | null {
    if (!current) return null;
    const summary = hostingRequestSummary(next);
    const index = current.items.findIndex((item) => item.id === next.id);
    if (index >= 0) {
      const items = current.items.slice();
      items[index] = summary;
      return { items, nextCursor: current.nextCursor };
    }
    if (insertIfMissing) {
      return { items: [summary, ...current.items], nextCursor: current.nextCursor };
    }
    return current;
  }

  let snapshot: HostingWorkspaceState = buildSnapshot();

  function notify() {
    snapshot = buildSnapshot();
    for (const listener of listeners) listener();
  }

  function begin(): boolean {
    if (lock) return false;
    lock = true;
    busy = true;
    error = '';
    options.onBusyChange?.(true);
    notify();
    return true;
  }

  function end(uncertain = false) {
    lock = false;
    busy = false;
    options.onBusyChange?.(uncertain);
    notify();
  }

  async function run(task: () => Promise<HostingRequest>, mutation: boolean): Promise<void> {
    if (!begin()) return;
    if (mutation) pending = task;
    let uncertain = false;
    try {
      const next = await task();
      request = next;
      inbox = reconcileInbox(inbox, next, mutation);
      retryable = false;
      refreshNeeded = false;
      pending = null;
    } catch (e) {
      const status = e instanceof HostingClientError ? e.status : 0;
      error = e instanceof HostingClientError ? e.message : DEFAULT_ERROR_MESSAGE;
      uncertain = mutation && (status === 0 || status >= 500);
      retryable = uncertain;
      refreshNeeded = status === 409 && !!request;
      if (!uncertain) pending = null;
      if (!mutation || status === 401 || status === 403) request = null;
    } finally {
      end(uncertain);
    }
  }

  async function browseDirectory(
    query: Omit<HostingDirectoryQuery, 'cursor'>,
    cursor?: string,
  ): Promise<void> {
    if (retryable || !begin()) return;
    try {
      const result = await options.client.discover({ ...query, cursor });
      directory =
        cursor && directory
          ? { items: [...directory.items, ...result.items], nextCursor: result.nextCursor }
          : result;
      if (!cursor) selected = null;
    } catch (e) {
      directory = null;
      selected = null;
      error = e instanceof HostingClientError ? e.message : browseErrorMessage;
    } finally {
      end();
    }
  }

  async function browseInbox(cursor?: string): Promise<void> {
    if (retryable || lock) return;
    inboxLoading = true;
    if (!begin()) {
      inboxLoading = false;
      return;
    }
    try {
      const result = await options.client.list(options.role, cursor);
      inbox =
        cursor && inbox
          ? { items: [...inbox.items, ...result.items], nextCursor: result.nextCursor }
          : result;
    } catch (e) {
      inbox = null;
      error = e instanceof HostingClientError ? e.message : browseErrorMessage;
    } finally {
      inboxLoading = false;
      end();
    }
  }

  function selectBusiness(business: HostingBusinessCard | null) {
    if (selected === business) return;
    selected = business;
    notify();
  }

  function resetDirectory() {
    if (directory === null && selected === null) return;
    directory = null;
    selected = null;
    notify();
  }

  function clearRequest() {
    request = null;
    directory = null;
    selected = null;
    refreshNeeded = false;
    error = '';
    notify();
  }

  function setError(message: string) {
    if (error === message) return;
    error = message;
    notify();
  }

  async function createRequest(input: HostingCreateInput): Promise<void> {
    if (!snapshot.editable) return;
    const key = newKey();
    await run(() => options.client.create(input, key), true);
  }

  async function readRequest(id: string): Promise<void> {
    if (retryable) return;
    await run(() => options.client.read(id), false);
  }

  async function act(action: HostingClientAction): Promise<void> {
    if (!request || !snapshot.editable) return;
    const { id, version } = request;
    const key = newKey();
    await run(() => options.client.act(id, version, action, key), true);
  }

  async function retryPending(): Promise<void> {
    if (!pending) return;
    await run(pending, true);
  }

  async function issueQuote(input: IssueQuoteInput): Promise<boolean> {
    const subtotalCents = parseQuoteSubtotal(input.price);
    if (subtotalCents === null || !input.inclusions.trim() || !input.cancellationTerms.trim()) {
      setError(input.invalidMessage ?? 'Enter a valid price, inclusions and cancellation terms.');
      return false;
    }
    await act({
      type: 'quote',
      quote: {
        subtotalCents,
        inclusions: input.inclusions,
        cancellationTerms: input.cancellationTerms,
        expiresAt: clock() + QUOTE_EXPIRY_MS,
      },
    });
    return true;
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    browseDirectory,
    browseInbox,
    selectBusiness,
    resetDirectory,
    clearRequest,
    setError,
    createRequest,
    readRequest,
    act,
    retryPending,
    issueQuote,
  };
}
