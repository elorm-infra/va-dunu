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
