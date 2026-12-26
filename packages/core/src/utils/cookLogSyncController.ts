import type { CookLogEntry } from '../types/cookbook';
import {
  checkBackendHealth as defaultCheckBackendHealth,
  deleteCookLogFromBackend as defaultDeleteCookLogFromBackend,
  fetchCookLogs as defaultFetchCookLogs,
  syncCookLogToBackend as defaultSyncCookLogToBackend,
  type BackendHealth,
} from '../services/api';
import {
  clearPendingCookLogOp,
  createEmptyCookLogSyncState,
  hasCookLogContent,
  isCookLogCooked,
  readCookLogSyncState,
  reconcileCookLogsWithServer,
  recordPendingCookLogDelete,
  recordPendingCookLogSave,
  type CookLogRecipeSyncStatus,
  type CookLogSyncState,
} from './cookLogSync';

export const COOK_LOG_SAVED_NOTICE_MS = 2200;

export const COOK_LOG_SYNC_ERRORS = {
  saveFailed: 'Could not sync your kitchen journal to the server. Your changes are kept on this device.',
  deleteFailed: 'Could not remove this cook log from the server. It stays cleared here until sync succeeds.',
  fallback: 'Could not sync your kitchen journal. Your changes remain on this device.',
} as const;

export function getCookLogSyncErrorMessage(status?: CookLogRecipeSyncStatus | null): string {
  const custom = status?.error?.trim();
  return custom || COOK_LOG_SYNC_ERRORS.fallback;
}

export interface CookLogEntryDraft {
  notes?: string;
  rating?: number;
  verdict?: CookLogEntry['verdict'];
}

export interface CookLogEntryOverrides {
  cooked?: boolean;
  date?: string;
  notes?: string;
  rating?: number;
  verdict?: CookLogEntry['verdict'];
}

export interface BuildCookLogEntryInput {
  recipeId: string;
  cookModeUsed: 'scratch' | 'kit';
  guestsCookedFor: number;
  savedEntry?: CookLogEntry | null;
  draft?: CookLogEntryDraft;
  overrides?: CookLogEntryOverrides;
  now?: Date | string;
}

function resolveIsoTimestamp(now?: Date | string): string {
  if (typeof now === 'string' && now.trim()) return now;
  if (now instanceof Date) return now.toISOString();
  return new Date().toISOString();
}

export function buildCookLogEntry(input: BuildCookLogEntryInput): CookLogEntry {
  const updatedAt = resolveIsoTimestamp(input.now);
  const todayIso = updatedAt.slice(0, 10);
  const currentlyCooked = isCookLogCooked(input.savedEntry);
  const nextCooked = input.overrides?.cooked ?? currentlyCooked;
  const nextDate = nextCooked
    ? input.overrides?.date ?? (input.savedEntry?.date?.trim() || todayIso)
    : '';
  const rawNotes = input.overrides?.notes ?? input.draft?.notes ?? input.savedEntry?.notes ?? '';
  const nextRating = input.overrides?.rating ?? input.draft?.rating ?? input.savedEntry?.rating ?? 5;
  const nextVerdict = input.overrides?.verdict ?? input.draft?.verdict ?? input.savedEntry?.verdict ?? 'Saved';

  return {
    recipeId: input.recipeId,
    date: nextDate,
    cookModeUsed: input.cookModeUsed,
    guestsCookedFor: input.guestsCookedFor,
    rating: nextRating,
    notes: rawNotes.trim(),
    verdict: nextVerdict,
    cooked: nextCooked,
    updatedAt,
  };
}

export type ToggleCookedResolution =
  | {
      action: 'save';
      entry: CookLogEntry;
      announcement: string;
    }
  | {
      action: 'remove';
      recipeId: string;
      announcement: string;
    };

export function resolveToggleCookedAction(
  input: Omit<BuildCookLogEntryInput, 'overrides'>
): ToggleCookedResolution {
  const updatedAt = resolveIsoTimestamp(input.now);
  const todayIso = updatedAt.slice(0, 10);
  const currentlyCooked = isCookLogCooked(input.savedEntry);

  if (!currentlyCooked) {
    return {
      action: 'save',
      entry: buildCookLogEntry({
        ...input,
        now: updatedAt,
        overrides: { cooked: true, date: todayIso },
      }),
      announcement: 'Marked as cooked.',
    };
  }

  if (hasCookLogContent(input.savedEntry)) {
    const existingNotes = (input.savedEntry?.notes ?? '').trim();
    return {
      action: 'save',
      entry: buildCookLogEntry({
        ...input,
        now: updatedAt,
        overrides: {
          cooked: false,
          date: '',
          notes: input.savedEntry?.notes ?? '',
          rating: input.savedEntry?.rating ?? 5,
          verdict: input.savedEntry?.verdict ?? 'Saved',
        },
      }),
      announcement: existingNotes
        ? 'Unmarked as cooked. Private note kept.'
        : 'Unmarked as cooked. Journal entry kept.',
    };
  }

  return {
    action: 'remove',
    recipeId: input.recipeId,
    announcement: 'Cook log cleared.',
  };
}

export interface CookLogToolbarSyncLabelInput {
  savedCookLog?: CookLogEntry | null;
  cookLogsEnabled: boolean;
  syncStatus?: CookLogRecipeSyncStatus | null;
}

export function formatCookLogToolbarSyncLabel(input: CookLogToolbarSyncLabelInput): string | null {
  if (input.syncStatus?.state === 'syncing') return 'Syncing…';
  if (input.syncStatus?.state === 'error') return 'Sync failed';
  if (input.cookLogsEnabled && (input.savedCookLog || input.syncStatus?.state === 'synced')) {
    return 'Synced';
  }
  if (input.savedCookLog) return 'Saved on device';
  return null;
}

export interface CookLogJournalSubtitleInput {
  savedCookLog?: CookLogEntry | null;
  cookLogsEnabled: boolean;
  syncStatus?: CookLogRecipeSyncStatus | null;
  todayIso?: string;
  justSaved?: boolean;
  variant?: 'detailed' | 'compact';
}

export function formatCookLogJournalSubtitle(input: CookLogJournalSubtitleInput): string {
  const todayIso = input.todayIso || new Date().toISOString().slice(0, 10);
  const isCooked = isCookLogCooked(input.savedCookLog);
  const cookedPart = isCooked
    ? input.savedCookLog?.date === todayIso
      ? 'Cooked today'
      : `Cooked ${input.savedCookLog?.date || todayIso}`
    : hasCookLogContent(input.savedCookLog)
      ? 'Not cooked yet · Entry saved'
      : 'Not cooked yet';

  let syncPart: string;
  if (input.syncStatus?.state === 'syncing') {
    syncPart = 'Syncing…';
  } else if (input.syncStatus?.state === 'error') {
    syncPart = 'Sync failed';
  } else if (input.cookLogsEnabled) {
    syncPart = input.variant === 'compact' ? 'Synced' : 'Synced across web and mobile';
  } else {
    syncPart = input.variant === 'compact' ? 'Saved on device' : 'Saved privately on this device';
  }

  const savedSuffix = input.justSaved ? ' · Saved' : '';
  return `${cookedPart} · ${syncPart}${savedSuffix}`;
}

export interface CookLogSyncSnapshot {
  cookLogs: Record<string, CookLogEntry>;
  syncState: CookLogSyncState;
  syncStatus: Record<string, CookLogRecipeSyncStatus>;
  cookLogsEnabled: boolean;
}

export interface CookLogSyncApi {
  checkBackendHealth: () => Promise<Pick<BackendHealth, 'connected' | 'cookLogsEnabled'>>;
  fetchCookLogs: () => Promise<Record<string, CookLogEntry> | null>;
  syncCookLogToBackend: (entry: CookLogEntry) => Promise<boolean>;
  deleteCookLogFromBackend: (recipeId: string) => Promise<boolean>;
}

export interface CookLogSyncStorage {
  saveCookLogs?: (cookLogs: Record<string, CookLogEntry>) => void;
  saveSyncState?: (syncState: CookLogSyncState) => void;
}

export interface CookLogSyncControllerOptions {
  initialCookLogs?: Record<string, CookLogEntry>;
  initialSyncState?: CookLogSyncState;
  storage?: CookLogSyncStorage;
  api?: Partial<CookLogSyncApi>;
  clock?: () => string;
}

export interface CookLogSyncController {
  getSnapshot(): CookLogSyncSnapshot;
  subscribe(listener: () => void): () => void;
  hydrate(localCookLogs: Record<string, CookLogEntry>, localSyncState?: CookLogSyncState): void;
  reconcileWithBackend(): Promise<void>;
  saveCookLog(entry: CookLogEntry): Promise<boolean>;
  removeCookLog(recipeId: string): Promise<boolean>;
  retryCookLogSync(recipeId: string): Promise<boolean>;
  dispose(): void;
}

export function createCookLogSyncController(
  options: CookLogSyncControllerOptions = {}
): CookLogSyncController {
  const clock = options.clock ?? (() => new Date().toISOString());
  const storage = options.storage;
  const api: CookLogSyncApi = {
    checkBackendHealth: options.api?.checkBackendHealth ?? defaultCheckBackendHealth,
    fetchCookLogs: options.api?.fetchCookLogs ?? defaultFetchCookLogs,
    syncCookLogToBackend: options.api?.syncCookLogToBackend ?? defaultSyncCookLogToBackend,
    deleteCookLogFromBackend: options.api?.deleteCookLogFromBackend ?? defaultDeleteCookLogFromBackend,
  };

  const listeners = new Set<() => void>();
  const recipeSequences = new Map<string, number>();
  let generation = 0;

  function nextRecipeSequence(recipeId: string): number {
    const next = (recipeSequences.get(recipeId) ?? 0) + 1;
    recipeSequences.set(recipeId, next);
    return next;
  }

  function isCurrentOperation(
    recipeId: string,
    opGeneration: number,
    opSequence: number
  ): boolean {
    return opGeneration === generation && recipeSequences.get(recipeId) === opSequence;
  }

  let snapshot: CookLogSyncSnapshot = {
    cookLogs: options.initialCookLogs ? { ...options.initialCookLogs } : {},
    syncState: options.initialSyncState
      ? readCookLogSyncState(options.initialSyncState)
      : createEmptyCookLogSyncState(),
    syncStatus: {},
    cookLogsEnabled: false,
  };

  function emit(patch: Partial<CookLogSyncSnapshot>) {
    const next: CookLogSyncSnapshot = { ...snapshot, ...patch };
    if (
      next.cookLogs === snapshot.cookLogs &&
      next.syncState === snapshot.syncState &&
      next.syncStatus === snapshot.syncStatus &&
      next.cookLogsEnabled === snapshot.cookLogsEnabled
    ) {
      return;
    }
    snapshot = next;
    for (const listener of listeners) {
      listener();
    }
  }

  async function syncEntryToServer(
    entry: CookLogEntry,
    opGeneration: number,
    opSequence: number
  ): Promise<boolean> {
    if (!isCurrentOperation(entry.recipeId, opGeneration, opSequence)) return false;
    emit({
      syncStatus: {
        ...snapshot.syncStatus,
        [entry.recipeId]: { state: 'syncing', pendingOp: 'save' },
      },
    });

    let ok = false;
    try {
      ok = await api.syncCookLogToBackend(entry);
    } catch {
      ok = false;
    }
    if (!isCurrentOperation(entry.recipeId, opGeneration, opSequence)) return false;

    if (ok) {
      const nextSyncState = clearPendingCookLogOp(snapshot.syncState, entry.recipeId, 'save');
      emit({
        syncState: nextSyncState,
        syncStatus: {
          ...snapshot.syncStatus,
          [entry.recipeId]: { state: 'synced' },
        },
      });
      storage?.saveSyncState?.(nextSyncState);
    } else {
      emit({
        syncStatus: {
          ...snapshot.syncStatus,
          [entry.recipeId]: {
            state: 'error',
            pendingOp: 'save',
            error: COOK_LOG_SYNC_ERRORS.saveFailed,
          },
        },
      });
    }
    return ok;
  }

  async function deleteEntryFromServer(
    recipeId: string,
    opGeneration: number,
    opSequence: number
  ): Promise<boolean> {
    if (!isCurrentOperation(recipeId, opGeneration, opSequence)) return false;
    emit({
      syncStatus: {
        ...snapshot.syncStatus,
        [recipeId]: { state: 'syncing', pendingOp: 'delete' },
      },
    });

    let ok = false;
    try {
      ok = await api.deleteCookLogFromBackend(recipeId);
    } catch {
      ok = false;
    }
    if (!isCurrentOperation(recipeId, opGeneration, opSequence)) return false;

    if (ok) {
      const nextSyncState = clearPendingCookLogOp(snapshot.syncState, recipeId, 'delete');
      emit({
        syncState: nextSyncState,
        syncStatus: {
          ...snapshot.syncStatus,
          [recipeId]: { state: 'idle' },
        },
      });
      storage?.saveSyncState?.(nextSyncState);
    } else {
      emit({
        syncStatus: {
          ...snapshot.syncStatus,
          [recipeId]: {
            state: 'error',
            pendingOp: 'delete',
            error: COOK_LOG_SYNC_ERRORS.deleteFailed,
          },
        },
      });
    }
    return ok;
  }

  function hydrate(
    localCookLogs: Record<string, CookLogEntry>,
    localSyncState?: CookLogSyncState
  ): void {
    const hydratedSync = localSyncState
      ? readCookLogSyncState(localSyncState)
      : createEmptyCookLogSyncState();

    const mergedPendingSaves: Record<string, string> = {
      ...hydratedSync.pendingSaves,
      ...snapshot.syncState.pendingSaves,
    };
    const mergedPendingDeletes: Record<string, string> = {
      ...hydratedSync.pendingDeletes,
      ...snapshot.syncState.pendingDeletes,
    };
    for (const id of Object.keys(snapshot.syncState.pendingDeletes)) {
      delete mergedPendingSaves[id];
    }
    for (const id of Object.keys(snapshot.syncState.pendingSaves)) {
      delete mergedPendingDeletes[id];
    }

    const nextSyncState: CookLogSyncState = {
      pendingSaves: mergedPendingSaves,
      pendingDeletes: mergedPendingDeletes,
      lastWriteAt: {
        ...hydratedSync.lastWriteAt,
        ...snapshot.syncState.lastWriteAt,
      },
    };

    const nextCookLogs: Record<string, CookLogEntry> = {
      ...localCookLogs,
      ...snapshot.cookLogs,
    };
    for (const id of Object.keys(snapshot.syncState.pendingDeletes)) {
      delete nextCookLogs[id];
    }

    emit({
      cookLogs: nextCookLogs,
      syncState: nextSyncState,
    });
  }

  async function reconcileWithBackend(): Promise<void> {
    const opGeneration = generation;
    let enabled = false;
    try {
      const health = await api.checkBackendHealth();
      if (opGeneration !== generation) return;
      enabled = Boolean(health.connected && health.cookLogsEnabled);
    } catch {
      if (opGeneration !== generation) return;
      enabled = false;
    }

    if (!enabled) {
      emit({ cookLogsEnabled: false });
      return;
    }

    let serverLogs: Record<string, CookLogEntry> | null = null;
    try {
      serverLogs = await api.fetchCookLogs();
    } catch {
      serverLogs = null;
    }
    if (opGeneration !== generation) return;

    if (!serverLogs) {
      const pendingSaveIds = Object.keys(snapshot.syncState.pendingSaves);
      const pendingDeleteIds = Object.keys(snapshot.syncState.pendingDeletes);
      if (pendingSaveIds.length > 0 || pendingDeleteIds.length > 0) {
        const nextSyncStatus: Record<string, CookLogRecipeSyncStatus> = { ...snapshot.syncStatus };
        for (const recipeId of pendingSaveIds) {
          nextSyncStatus[recipeId] = {
            state: 'error',
            pendingOp: 'save',
            error: COOK_LOG_SYNC_ERRORS.saveFailed,
          };
        }
        for (const recipeId of pendingDeleteIds) {
          nextSyncStatus[recipeId] = {
            state: 'error',
            pendingOp: 'delete',
            error: COOK_LOG_SYNC_ERRORS.deleteFailed,
          };
        }
        emit({ cookLogsEnabled: false, syncStatus: nextSyncStatus });
      } else {
        emit({ cookLogsEnabled: false });
      }
      return;
    }

    const { merged, toPush, toDelete } = reconcileCookLogsWithServer(
      snapshot.cookLogs,
      serverLogs,
      snapshot.syncState
    );

    const queuedPushIds = new Set(toPush.map((entry) => entry.recipeId));
    const queuedDeleteIds = new Set(toDelete);
    const nextSyncStatus: Record<string, CookLogRecipeSyncStatus> = { ...snapshot.syncStatus };
    for (const id of Object.keys(merged)) {
      if (queuedPushIds.has(id) || queuedDeleteIds.has(id)) {
        continue;
      }
      if (!nextSyncStatus[id] || nextSyncStatus[id].state === 'idle') {
        nextSyncStatus[id] = { state: 'synced' };
      }
    }

    emit({
      cookLogsEnabled: true,
      cookLogs: merged,
      syncStatus: nextSyncStatus,
    });
    storage?.saveCookLogs?.(merged);

    const operations: Promise<boolean>[] = [];
    for (const recipeId of toDelete) {
      const opSequence = nextRecipeSequence(recipeId);
      operations.push(deleteEntryFromServer(recipeId, opGeneration, opSequence));
    }
    for (const entry of toPush) {
      const opSequence = nextRecipeSequence(entry.recipeId);
      operations.push(syncEntryToServer(entry, opGeneration, opSequence));
    }
    await Promise.all(operations);
  }

  async function saveCookLog(entry: CookLogEntry): Promise<boolean> {
    const opGeneration = generation;
    const opSequence = nextRecipeSequence(entry.recipeId);
    const updatedAt = entry.updatedAt || clock();
    const stamped: CookLogEntry = { ...entry, updatedAt };
    const nextCookLogs: Record<string, CookLogEntry> = {
      ...snapshot.cookLogs,
      [stamped.recipeId]: stamped,
    };
    const nextSyncState = recordPendingCookLogSave(
      snapshot.syncState,
      stamped.recipeId,
      updatedAt
    );

    emit({
      cookLogs: nextCookLogs,
      syncState: nextSyncState,
    });
    storage?.saveCookLogs?.(nextCookLogs);
    storage?.saveSyncState?.(nextSyncState);

    if (snapshot.cookLogsEnabled) {
      return syncEntryToServer(stamped, opGeneration, opSequence);
    }
    return true;
  }

  async function removeCookLog(recipeId: string): Promise<boolean> {
    const opGeneration = generation;
    const opSequence = nextRecipeSequence(recipeId);
    const deletedAt = clock();
    const hasEntry = recipeId in snapshot.cookLogs;
    let nextCookLogs = snapshot.cookLogs;
    if (hasEntry) {
      nextCookLogs = { ...snapshot.cookLogs };
      delete nextCookLogs[recipeId];
    }
    const nextSyncState = recordPendingCookLogDelete(snapshot.syncState, recipeId, deletedAt);

    emit({
      cookLogs: nextCookLogs,
      syncState: nextSyncState,
    });
    if (hasEntry) {
      storage?.saveCookLogs?.(nextCookLogs);
    }
    storage?.saveSyncState?.(nextSyncState);

    if (snapshot.cookLogsEnabled) {
      return deleteEntryFromServer(recipeId, opGeneration, opSequence);
    }
    return true;
  }

  async function retryCookLogSync(recipeId: string): Promise<boolean> {
    const opGeneration = generation;
    if (snapshot.syncState.pendingDeletes[recipeId]) {
      const opSequence = nextRecipeSequence(recipeId);
      return deleteEntryFromServer(recipeId, opGeneration, opSequence);
    }
    const entry = snapshot.cookLogs[recipeId];
    if (entry) {
      const opSequence = nextRecipeSequence(recipeId);
      return syncEntryToServer(entry, opGeneration, opSequence);
    }
    return false;
  }

  function dispose(): void {
    generation += 1;
    listeners.clear();
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    hydrate,
    reconcileWithBackend,
    saveCookLog,
    removeCookLog,
    retryCookLogSync,
    dispose,
  };
}
