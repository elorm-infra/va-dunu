import type { ScheduledPhase } from './orchestrator';

export const DINNER_DELAY_OPTIONS = [5, 10, 15] as const;
export type DinnerDelayMinutes = (typeof DINNER_DELAY_OPTIONS)[number];

/** A timing window describes the schedule, not what a cook has completed. */
export function dinnerPhaseWindow(
  phase: Pick<ScheduledPhase, 'startBeforeServe' | 'endBeforeServe'>,
  remainingSeconds: number,
): 'upcoming' | 'scheduled' | 'elapsed' | 'unknown' {
  const start = phase.startBeforeServe * 60;
  const end = phase.endBeforeServe * 60;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start <= end || end < 0
    || !Number.isFinite(remainingSeconds) || remainingSeconds < 0) return 'unknown';
  if (remainingSeconds > start) return 'upcoming';
  return remainingSeconds > end ? 'scheduled' : 'elapsed';
}

/** Select scheduled checkpoints, not kitchen completion state. */
export function dinnerRunOfShow(
  phases: readonly ScheduledPhase[],
  remainingSeconds: number,
): { now: ScheduledPhase[]; next: ScheduledPhase[] } {
  const now: ScheduledPhase[] = [];
  const next: ScheduledPhase[] = [];
  if (!Number.isFinite(remainingSeconds) || remainingSeconds <= 0) return { now, next };

  let nextStart = -Infinity;
  for (const phase of phases) {
    const start = phase.startBeforeServe * 60;
    const end = phase.endBeforeServe * 60;
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < 0 || start <= end) continue;

    if (remainingSeconds <= start && remainingSeconds > end) {
      now.push(phase);
    } else if (start < remainingSeconds && start >= nextStart) {
      // In a countdown the larger T-minus value occurs first.
      if (start > nextStart) {
        nextStart = start;
        next.length = 0;
      }
      next.push(phase);
    }
  }

  const byLane = (a: ScheduledPhase, b: ScheduledPhase) =>
    a.laneIndex - b.laneIndex || a.stepIndex - b.stepIndex;
  now.sort((a, b) => b.startBeforeServe - a.startBeforeServe || byLane(a, b));
  next.sort(byLane);
  return { now, next };
}

/** Format without Date or locale defaults, retaining midnight/day rollover. */
export function formatShiftedServeTime(serveTime: string, additionalMinutes: number): string {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(serveTime.trim());
  const clockMinutes = match ? Number(match[1]) * 60 + Number(match[2]) : 19 * 60;
  const delay = Number.isFinite(additionalMinutes)
    ? Math.min(Number.MAX_SAFE_INTEGER - 1440, Math.max(0, Math.round(additionalMinutes)))
    : 0;
  const totalMinutes = clockMinutes + delay;
  const days = Math.floor(totalMinutes / 1440);
  const clock = totalMinutes % 1440;
  const hour = Math.floor(clock / 60);
  const minute = String(clock % 60).padStart(2, '0');
  const dayNote = days === 1 ? ' (next day)' : days > 1 ? ` (${days} days later)` : '';
  return `${hour % 12 || 12}:${minute} ${hour >= 12 ? 'PM' : 'AM'}${dayNote}`;
}
