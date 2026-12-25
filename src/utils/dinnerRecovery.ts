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
