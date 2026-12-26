import {
  validateDinnerRecovery,
  type DinnerRecovery,
} from '../../packages/core/src/utils/dinnerRecovery.ts';
import { writeHistoryStateKey } from './historyState.ts';

export {
  DINNER_RECOVERY_MAX_AGE_MS,
  computeRestoredRemainingSeconds,
  dinnerScheduleKey,
  validateDinnerRecovery,
  type DinnerRecovery,
} from '../../packages/core/src/utils/dinnerRecovery.ts';

const KEY = 'vaDunuLiveDinnerV1';

function readSessionDinnerRecovery(): unknown {
  try {
    const raw = window.sessionStorage?.getItem(KEY);
    return raw ? JSON.parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

function writeSessionDinnerRecovery(value: DinnerRecovery | null): boolean {
  try {
    if (!window.sessionStorage) return false;
    if (value === null) {
      window.sessionStorage.removeItem(KEY);
    } else {
      window.sessionStorage.setItem(KEY, JSON.stringify(value));
    }
    return true;
  } catch {
    return false;
  }
}

function isPlainDinnerPath(path: string): boolean {
  return path.endsWith('#/dinner');
}

function isSameBaseDinnerPath(savedPath: unknown, currentPath: string): boolean {
  if (typeof savedPath !== 'string' || !isPlainDinnerPath(currentPath)) return false;
  const base = currentPath.slice(0, -'#/dinner'.length);
  return savedPath === currentPath || savedPath.startsWith(`${base}#/dinner/`);
}

export function readDinnerRecovery(
  currentPath: string,
  now: number,
  accepts: (id: string) => boolean,
): DinnerRecovery | null {
  const fromHistory = window.history.state?.[KEY];
  if (fromHistory !== undefined) {
    return validateDinnerRecovery(fromHistory, currentPath, now, accepts);
  }
  const fromSession = readSessionDinnerRecovery();
  if (fromSession === undefined) return null;
  if (
    fromSession &&
    typeof fromSession === 'object' &&
    isSameBaseDinnerPath((fromSession as Partial<DinnerRecovery>).path, currentPath)
  ) {
    return validateDinnerRecovery(
      { ...(fromSession as Record<string, unknown>), path: currentPath },
      currentPath,
      now,
      accepts,
    );
  }
  return validateDinnerRecovery(fromSession, currentPath, now, accepts);
}

export function keepDinnerRecovery(value: DinnerRecovery | null): boolean {
  const historyOk = writeHistoryStateKey(KEY, value);
  if (value === null) {
    const sessionOk = writeSessionDinnerRecovery(null);
    return historyOk || sessionOk;
  }
  if (!historyOk) {
    return false;
  }
  writeSessionDinnerRecovery(value);
  return true;
}

export const DINNER_RECOVERY_SAVE_ERROR =
  'This browser could not save the live clock. Keep this tab open.';

export interface DinnerRecoveryStatusStore {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => string;
  save: (value: DinnerRecovery | null) => boolean;
  clearNotice: () => void;
}

export function createDinnerRecoveryStatusStore(
  persist: (value: DinnerRecovery | null) => boolean = keepDinnerRecovery,
): DinnerRecoveryStatusStore {
  let notice = '';
  const listeners = new Set<() => void>();

  const setNotice = (next: string) => {
    if (next === notice) return;
    notice = next;
    for (const listener of listeners) {
      listener();
    }
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot() {
      return notice;
    },
    save(value) {
      const stored = persist(value);
      setNotice(stored ? '' : value ? DINNER_RECOVERY_SAVE_ERROR : '');
      return stored;
    },
    clearNotice() {
      setNotice('');
    },
  };
}
