import type { CookLogEntry } from '../types/cookbook';

export interface CookLogSyncState {
  pendingSaves: Record<string, string>;
  pendingDeletes: Record<string, string>;
  lastWriteAt: Record<string, string>;
}

export interface CookLogReconciliationResult {
  merged: Record<string, CookLogEntry>;
  toPush: CookLogEntry[];
  toDelete: string[];
}

export type CookLogSyncStatusKind = 'idle' | 'syncing' | 'synced' | 'error';

export interface CookLogRecipeSyncStatus {
  state: CookLogSyncStatusKind;
  error?: string;
  pendingOp?: 'save' | 'delete';
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function readTimestampMap(raw: unknown): Record<string, string> {
  if (!isPlainObject(raw)) return {};
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!key.trim() || FORBIDDEN_KEYS.has(key) || typeof value !== 'string' || !value.trim()) {
      continue;
    }
    result[key] = value.trim();
  }
  return result;
}

function parseTimestampMs(value?: string): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export const COOK_LOG_UNDO_WINDOW_MS = 8000;

/**
 * Returns whether a cook log entry marks the recipe as cooked.
 * Backwards-compatible with legacy entries that omit `cooked`: those are cooked when `date` is non-empty.
 */
export function isCookLogCooked(entry?: CookLogEntry | null): boolean {
  if (!entry) return false;
  if (typeof entry.cooked === 'boolean') return entry.cooked;
  return typeof entry.date === 'string' && entry.date.trim().length > 0;
}

/**
 * Returns whether a cook log entry has saved personal journal content
 * (non-empty notes, a non-default rating, or a non-default verdict).
 */
export function hasCookLogContent(entry?: CookLogEntry | null): boolean {
  if (!entry) return false;
  if (typeof entry.notes === 'string' && entry.notes.trim().length > 0) return true;
  if (typeof entry.rating === 'number' && entry.rating !== 5) return true;
  if (typeof entry.verdict === 'string' && entry.verdict !== 'Saved') return true;
  return false;
}

export function createEmptyCookLogSyncState(): CookLogSyncState {
  return {
    pendingSaves: {},
    pendingDeletes: {},
    lastWriteAt: {},
  };
}

export function readCookLogSyncState(raw: unknown): CookLogSyncState {
  if (!isPlainObject(raw)) return createEmptyCookLogSyncState();
  return {
    pendingSaves: readTimestampMap(raw.pendingSaves),
    pendingDeletes: readTimestampMap(raw.pendingDeletes),
    lastWriteAt: readTimestampMap(raw.lastWriteAt),
  };
}

export function recordPendingCookLogSave(
  state: CookLogSyncState,
  recipeId: string,
  timestamp = new Date().toISOString()
): CookLogSyncState {
  const nextDeletes = { ...state.pendingDeletes };
  delete nextDeletes[recipeId];
  return {
    pendingSaves: { ...state.pendingSaves, [recipeId]: timestamp },
    pendingDeletes: nextDeletes,
    lastWriteAt: { ...state.lastWriteAt, [recipeId]: timestamp },
  };
}

export function recordPendingCookLogDelete(
  state: CookLogSyncState,
  recipeId: string,
  timestamp = new Date().toISOString()
): CookLogSyncState {
  const nextSaves = { ...state.pendingSaves };
  delete nextSaves[recipeId];
  return {
    pendingSaves: nextSaves,
    pendingDeletes: { ...state.pendingDeletes, [recipeId]: timestamp },
    lastWriteAt: { ...state.lastWriteAt, [recipeId]: timestamp },
  };
}

export function clearPendingCookLogOp(
  state: CookLogSyncState,
  recipeId: string,
  op?: 'save' | 'delete'
): CookLogSyncState {
  const nextSaves = { ...state.pendingSaves };
  const nextDeletes = { ...state.pendingDeletes };
  if (!op || op === 'save') {
    delete nextSaves[recipeId];
  }
  if (!op || op === 'delete') {
    delete nextDeletes[recipeId];
  }
  return {
    pendingSaves: nextSaves,
    pendingDeletes: nextDeletes,
    lastWriteAt: state.lastWriteAt,
  };
}

/**
 * Reconciles local cook logs with server cook logs using pending saves,
 * deletion tombstones, and last-write timestamps so deleted entries never resurrect.
 */
export function reconcileCookLogsWithServer(
  localLogs: Record<string, CookLogEntry>,
  serverLogs: Record<string, CookLogEntry>,
  syncState: CookLogSyncState
): CookLogReconciliationResult {
  const merged: Record<string, CookLogEntry> = {};
  const toPush: CookLogEntry[] = [];
  const toDelete: string[] = [];

  const allIds = new Set([
    ...Object.keys(localLogs),
    ...Object.keys(serverLogs),
    ...Object.keys(syncState.pendingSaves),
    ...Object.keys(syncState.pendingDeletes),
  ]);

  for (const recipeId of allIds) {
    if (FORBIDDEN_KEYS.has(recipeId)) continue;
    const localEntry = localLogs[recipeId];
    const serverEntry = serverLogs[recipeId];
    const pendingDeleteAt = syncState.pendingDeletes[recipeId];
    const pendingSaveAt = syncState.pendingSaves[recipeId];

    // 1. Local deletion tombstone: never resurrect from server; retry DELETE on server.
    if (pendingDeleteAt) {
      toDelete.push(recipeId);
      continue;
    }

    // 2. Pending local save: keep local entry and push to server.
    if (pendingSaveAt && localEntry) {
      merged[recipeId] = localEntry;
      toPush.push(localEntry);
      continue;
    }

    // 3. Present on both local and server with no pending ops: last-write-wins via updatedAt.
    if (localEntry && serverEntry) {
      const localTs = parseTimestampMs(localEntry.updatedAt || syncState.lastWriteAt[recipeId]);
      const serverTs = parseTimestampMs(serverEntry.updatedAt);
      merged[recipeId] = serverTs >= localTs ? serverEntry : localEntry;
      continue;
    }

    // 4. Server-only entry (and not tombstoned): hydrate into local state.
    if (serverEntry) {
      merged[recipeId] = serverEntry;
      continue;
    }

    // 5. Local-only entry (no pending delete): keep locally.
    if (localEntry) {
      merged[recipeId] = localEntry;
    }
  }

  return { merged, toPush, toDelete };
}
