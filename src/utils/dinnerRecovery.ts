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

export function readDinnerRecovery(
  currentPath: string,
  now: number,
  accepts: (id: string) => boolean,
): DinnerRecovery | null {
  return validateDinnerRecovery(window.history.state?.[KEY], currentPath, now, accepts);
}

export function keepDinnerRecovery(value: DinnerRecovery | null): boolean {
  return writeHistoryStateKey(KEY, value);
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
