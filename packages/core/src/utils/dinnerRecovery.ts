import type { DinnerDishSelection, ScheduledPhase } from './orchestrator';

export const DINNER_RECOVERY_MAX_AGE_MS = 12 * 60 * 60 * 1000;

export interface DinnerRecovery {
  path: string;
  savedAt: number;
  remainingSeconds: number;
  running: boolean;
  guests: number;
  serveTime: string;
  serveShift: number;
  delayedDeadline?: number;
  selections: DinnerDishSelection[];
  schedule: string;
  checkedPrep?: string[];
}

const integerIn = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;

export function dinnerScheduleKey(
  phases: readonly Pick<ScheduledPhase, 'id' | 'startBeforeServe' | 'endBeforeServe' | 'stepTitle' | 'instruction'>[],
): string {
  return JSON.stringify(
    phases.map((p) => [p.id, p.startBeforeServe, p.endBeforeServe, p.stepTitle, p.instruction]),
  );
}

export function validateDinnerRecovery(
  saved: unknown,
  currentPath: string,
  now: number,
  accepts: (id: string) => boolean,
): DinnerRecovery | null {
  if (!saved || typeof saved !== 'object') return null;
  const s = saved as Partial<DinnerRecovery>;
  if (
    s.path !== currentPath ||
    !integerIn(s.savedAt, now - DINNER_RECOVERY_MAX_AGE_MS, now) ||
    !integerIn(s.remainingSeconds, 0, DINNER_RECOVERY_MAX_AGE_MS / 1000) ||
    typeof s.running !== 'boolean' ||
    !integerIn(s.guests, 1, 500) ||
    !integerIn(s.serveShift, 0, 24 * 60) ||
    typeof s.serveTime !== 'string' ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(s.serveTime) ||
    typeof s.schedule !== 'string' ||
    !Array.isArray(s.selections) ||
    s.selections.length < 1 ||
    s.selections.length > 4 ||
    !s.selections.every(
      (item) =>
        item &&
        typeof item.recipeId === 'string' &&
        accepts(item.recipeId) &&
        (item.mode === 'scratch' || item.mode === 'kit'),
    ) ||
    new Set(s.selections.map((item) => item.recipeId)).size !== s.selections.length
  ) {
    return null;
  }
  // Older clocks did not save the prep checklist. An invalid optional list
  // must not prevent recovery of an otherwise valid timer.
  const checkedPrep =
    Array.isArray(s.checkedPrep) && s.checkedPrep.length <= 128
      ? s.checkedPrep.filter((item) => typeof item === 'string' && item.length <= 512)
      : [];
  return {
    path: currentPath,
    savedAt: s.savedAt,
    remainingSeconds: s.remainingSeconds,
    running: s.running,
    ...(!s.running && integerIn(s.delayedDeadline, 0, s.savedAt + s.remainingSeconds * 1000 + 1000)
      ? { delayedDeadline: s.delayedDeadline }
      : {}),
    guests: s.guests,
    serveTime: s.serveTime,
    serveShift: s.serveShift,
    selections: s.selections.map(({ recipeId, mode }) => ({ recipeId, mode })),
    schedule: s.schedule,
    checkedPrep,
  };
}

export function computeRestoredRemainingSeconds(
  saved: Pick<DinnerRecovery, 'remainingSeconds' | 'running' | 'savedAt'>,
  now: number,
): number {
  const elapsedSeconds = saved.running ? Math.max(0, Math.floor((now - saved.savedAt) / 1000)) : 0;
  return Math.max(0, saved.remainingSeconds - elapsedSeconds);
}
