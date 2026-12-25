import {
  validateDinnerRecovery,
  type DinnerRecovery,
} from '../../packages/core/src/utils/dinnerRecovery.ts';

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
  try {
    const state = { ...window.history.state };
    if (value) state[KEY] = value;
    else {
      if (!Object.hasOwn(state, KEY)) return true;
      delete state[KEY];
    }
    window.history.replaceState(state, '');
    return true;
  } catch {
    return false;
  }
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
