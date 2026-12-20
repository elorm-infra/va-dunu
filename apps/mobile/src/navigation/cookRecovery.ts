export type StepTimer = { remainingMs: number; deadlineAt: number | null };
export type CookRecovery = { step: number; timers: Record<number, StepTimer> };

export const emptyCookRecovery = (): CookRecovery => ({ step: 0, timers: {} });

const MAX_TIMEOUT_MS = 2_147_483_647;

export function cookRemaining(timer: StepTimer, now: number): number {
  return timer.deadlineAt === null
    ? timer.remainingMs
    : Math.max(0, Math.min(timer.remainingMs, timer.deadlineAt - now));
}

export function nextCookTimerDeadlineMs(timers: Record<number, StepTimer>, now: number): number | null {
  let earliest: number | null = null;
  for (const timer of Object.values(timers)) {
    if (timer.deadlineAt === null) continue;
    const remainingMs = cookRemaining(timer, now);
    if (remainingMs <= 0) continue;
    if (earliest === null || remainingMs < earliest) earliest = remainingMs;
  }
  return earliest === null ? null : Math.min(earliest, MAX_TIMEOUT_MS);
}

export function nextCookTimerBoundaryMs(timer: StepTimer | undefined, now: number): number | null {
  if (!timer || timer.deadlineAt === null) return null;
  const remainingMs = cookRemaining(timer, now);
  if (remainingMs <= 0) return null;
  return ((remainingMs % 1000) || 1000) + 1;
}

export function changeCookTimer(timer: StepTimer | undefined, durationMs: number, now: number): StepTimer {
  const remaining = timer ? cookRemaining(timer, now) : durationMs;
  if (timer?.deadlineAt != null && remaining > 0) return { remainingMs: remaining, deadlineAt: null };
  const remainingMs = remaining || durationMs;
  return { remainingMs, deadlineAt: now + remainingMs };
}

export function readCookRecovery(raw: string | null, plan: string, durations: readonly number[]): CookRecovery {
  if (!raw || raw.length > 16000) return emptyCookRecovery();
  try {
    const data = JSON.parse(raw);
    if (data?.version !== 1 || data.plan !== plan ||
        !Number.isInteger(data.step) || data.step < 0 || data.step >= durations.length) return emptyCookRecovery();
    const timers: Record<number, StepTimer> = {};
    durations.forEach((duration, index) => {
      const timer = data.timers?.[index];
      if (duration <= 0 || !timer || !Number.isSafeInteger(timer.remainingMs) ||
          timer.remainingMs < 0 || timer.remainingMs > duration ||
          (timer.deadlineAt !== null && (!Number.isSafeInteger(timer.deadlineAt) ||
            timer.deadlineAt < 0))) return;
      timers[index] = { remainingMs: timer.remainingMs, deadlineAt: timer.deadlineAt };
    });
    return { step: data.step, timers };
  } catch {
    return emptyCookRecovery();
  }
}
