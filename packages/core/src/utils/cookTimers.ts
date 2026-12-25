import type { KitchenTimer } from '../types/cookbook';
import { hasAsciiControlChar } from './asciiControl.ts';

export interface CookTimerMetadata {
  recipeId: string;
  stepIndex: number;
  guests: number;
  mode: 'kit' | 'scratch';
  sessionKey: string;
}

/** Display seconds round up; running timers keep an absolute wall-clock deadline. */
export type WebKitchenTimer = KitchenTimer & {
  deadlineAt: number | null;
  remainingMs?: number;
  cookMeta?: CookTimerMetadata;
};

const MAX_TIMERS = 64;
const MAX_TOTAL_SECONDS = 7 * 24 * 60 * 60;
const MAX_SAVED_LENGTH = 128 * 1024;
const MAX_DATE_MS = 8.64e15;
const MAX_TIMEOUT_MS = 2_147_483_647;
const SECONDS = 1000;
const LIMIT_MS = MAX_TOTAL_SECONDS * SECONDS;

const numeric = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const wallTime = (value: number): number => numeric(value) && Math.abs(value) <= MAX_DATE_MS - LIMIT_MS ? value : 0;
const remainingLimit = (timer: WebKitchenTimer): number => timer.totalSeconds * SECONDS;
const ceilSeconds = (ms: number): number => Math.ceil(ms / SECONDS);
const validId = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 96 && value.trim() !== '' && !hasAsciiControlChar(value);

function exactRemaining(timer: WebKitchenTimer): number {
  const max = remainingLimit(timer);
  const stored = timer.remainingMs;
  if (numeric(stored) && stored >= 0 && stored <= max && ceilSeconds(stored) === timer.remainingSeconds) return stored;
  return Math.max(0, Math.min(max, timer.remainingSeconds * SECONDS));
}

export function webTimerRemainingMs(timer: WebKitchenTimer, now: number): number {
  if (timer.completed) return 0;
  const captured = exactRemaining(timer);
  if (!timer.running || timer.deadlineAt === null) return captured;
  const untilDeadline = timer.deadlineAt - wallTime(now);
  return Math.max(0, Math.min(captured, untilDeadline));
}

export function webTimerDisplaySeconds(timer: WebKitchenTimer, now: number): number {
  return ceilSeconds(webTimerRemainingMs(timer, now));
}

export function nextWebTimerBoundaryMs(timers: readonly WebKitchenTimer[], now: number): number | null {
  let earliest: number | null = null;
  for (const timer of timers) {
    if (timer.completed || !timer.running || timer.deadlineAt === null) continue;
    const remainingMs = webTimerRemainingMs(timer, now);
    if (remainingMs <= 0) continue;
    const delay = ((remainingMs % SECONDS) || SECONDS) + 1;
    if (earliest === null || delay < earliest) earliest = delay;
  }
  return earliest;
}

export function nextWebTimerDeadlineMs(timers: readonly WebKitchenTimer[], now: number): number | null {
  let earliest: number | null = null;
  for (const timer of timers) {
    if (timer.completed || !timer.running || timer.deadlineAt === null) continue;
    const remainingMs = webTimerRemainingMs(timer, now);
    if (earliest === null || remainingMs < earliest) earliest = remainingMs;
  }
  return earliest === null ? null : Math.min(earliest, MAX_TIMEOUT_MS);
}

export function shouldPersistWebTimers(
  previous: readonly WebKitchenTimer[] | null,
  next: readonly WebKitchenTimer[],
): boolean {
  if (!previous || previous.length !== next.length) return true;
  for (let index = 0; index < next.length; index++) {
    const prior = previous[index];
    const timer = next[index];
    if (
      prior.id !== timer.id ||
      prior.deadlineAt !== timer.deadlineAt ||
      prior.running !== timer.running ||
      prior.completed !== timer.completed
    ) {
      return true;
    }
    if (!timer.running && (prior.remainingMs !== timer.remainingMs || prior.remainingSeconds !== timer.remainingSeconds)) {
      return true;
    }
  }
  return false;
}

function finish(timer: WebKitchenTimer): WebKitchenTimer {
  if (timer.completed && !timer.running && timer.deadlineAt === null && timer.remainingSeconds === 0 && timer.remainingMs === 0) return timer;
  return { ...timer, deadlineAt: null, remainingMs: 0, remainingSeconds: 0, running: false, completed: true };
}

export function makeWebTimer(
  id: string,
  label: string,
  recipeTitle: string,
  totalSeconds: number,
  now: number,
  cookMeta?: CookTimerMetadata,
): WebKitchenTimer {
  const duration = numeric(totalSeconds) ? Math.max(1, Math.min(MAX_TOTAL_SECONDS, Math.round(totalSeconds))) : 1;
  const remainingMs = duration * SECONDS;
  return {
    id,
    label: label.trim().slice(0, 160) || 'Timer',
    recipeTitle: recipeTitle.slice(0, 160),
    totalSeconds: duration,
    remainingSeconds: duration,
    remainingMs,
    deadlineAt: wallTime(now) + remainingMs,
    running: true,
    completed: false,
    ...(cookMeta ? { cookMeta } : {}),
  };
}

export function tickWebTimer(timer: WebKitchenTimer, now: number): WebKitchenTimer {
  if (timer.completed || !timer.running || timer.deadlineAt === null) return timer;
  const time = wallTime(now);
  const untilDeadline = timer.deadlineAt - time;
  if (untilDeadline <= 0) return finish(timer);
  const captured = exactRemaining(timer);
  if (captured <= 0) return finish(timer);

  // A wall clock moved backward: never put elapsed time back on the timer.
  // Keep the previous observed duration and anchor it to the new clock.
  const remainingMs = Math.min(captured, untilDeadline);
  const deadlineAt = untilDeadline > captured ? time + captured : timer.deadlineAt;
  const remainingSeconds = ceilSeconds(remainingMs);
  if (deadlineAt === timer.deadlineAt && remainingMs === timer.remainingMs && remainingSeconds === timer.remainingSeconds) return timer;
  return { ...timer, deadlineAt, remainingMs, remainingSeconds };
}

export function toggleWebTimer(timer: WebKitchenTimer, now: number): WebKitchenTimer {
  if (timer.completed) return timer;
  if (timer.running) {
    const updated = tickWebTimer(timer, now);
    return updated.completed ? updated : { ...updated, running: false, deadlineAt: null };
  }

  const remainingMs = exactRemaining(timer);
  if (remainingMs <= 0) return finish(timer);
  return {
    ...timer,
    remainingMs,
    remainingSeconds: ceilSeconds(remainingMs),
    deadlineAt: wallTime(now) + remainingMs,
    running: true,
  };
}

export function resetWebTimer(timer: WebKitchenTimer): WebKitchenTimer {
  return {
    ...timer,
    remainingMs: remainingLimit(timer),
    remainingSeconds: timer.totalSeconds,
    deadlineAt: null,
    running: false,
    completed: false,
  };
}

function readCookTimerMeta(raw: unknown): CookTimerMetadata | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const meta = raw as Record<string, unknown>;
  if (
    !validId(meta.recipeId) ||
    !validId(meta.sessionKey) ||
    !numeric(meta.stepIndex) ||
    !Number.isInteger(meta.stepIndex) ||
    meta.stepIndex < 0 ||
    meta.stepIndex > 200 ||
    !numeric(meta.guests) ||
    !Number.isInteger(meta.guests) ||
    meta.guests < 1 ||
    meta.guests > 40 ||
    (meta.mode !== 'kit' && meta.mode !== 'scratch')
  ) {
    return undefined;
  }
  return {
    recipeId: meta.recipeId,
    stepIndex: meta.stepIndex,
    guests: meta.guests,
    mode: meta.mode,
    sessionKey: meta.sessionKey,
  };
}

export function readWebTimers(raw: unknown, now: number): WebKitchenTimer[] {
  let value = raw;
  if (typeof raw === 'string') {
    if (raw.length > MAX_SAVED_LENGTH) return [];
    try { value = JSON.parse(raw); } catch { return []; }
  }
  if (!Array.isArray(value)) return [];

  const result: WebKitchenTimer[] = [];
  const seen = new Set<string>();
  // A corrupt or oversized local payload cannot create an unbounded timer list.
  for (const row of value.slice(0, MAX_TIMERS)) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
    const item: Record<string, unknown> = row;
    const { id, label, recipeTitle, totalSeconds, remainingSeconds, deadlineAt, running, completed } = item;
    if (!validId(id) || seen.has(id) || typeof label !== 'string' || typeof recipeTitle !== 'string' ||
      !numeric(totalSeconds) || !Number.isSafeInteger(totalSeconds) || totalSeconds <= 0 || totalSeconds > MAX_TOTAL_SECONDS ||
      !numeric(remainingSeconds) || !Number.isSafeInteger(remainingSeconds) || remainingSeconds < 0 || remainingSeconds > totalSeconds ||
      typeof running !== 'boolean' || typeof completed !== 'boolean') continue;
    if (!completed && running && (!numeric(deadlineAt) || Math.abs(deadlineAt) > MAX_DATE_MS)) continue;

    const cookMeta = readCookTimerMeta(item.cookMeta);
    const timer: WebKitchenTimer = {
      id,
      label: label.trim().slice(0, 160) || 'Timer',
      recipeTitle: recipeTitle.slice(0, 160),
      totalSeconds,
      remainingSeconds,
      deadlineAt: running && numeric(deadlineAt) ? deadlineAt : null,
      running,
      completed,
      remainingMs: numeric(item.remainingMs) ? item.remainingMs : undefined,
      ...(cookMeta ? { cookMeta } : {}),
    };
    timer.remainingMs = exactRemaining(timer);
    const restored = completed || remainingSeconds === 0 ? finish(timer) : tickWebTimer(timer, now);
    result.push(restored);
    seen.add(id);
  }
  return result;
}

/** Compact visual countdown (0:00, 12:40, 1:05:00) for mobile chips and timer dock cards. */
export function formatCompactTimerSeconds(totalSeconds: number): string {
  const total = numeric(totalSeconds) ? Math.max(0, Math.floor(totalSeconds)) : 0;
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/** Unambiguous, on-demand name for a silent countdown. */
export function formatTimerRemainingForSpeech(totalSeconds: number): string {
  const total = Number.isFinite(totalSeconds) ? Math.max(0, Math.ceil(totalSeconds)) : 0;
  const parts = [
    [Math.floor(total / 3600), 'hour'],
    [Math.floor((total % 3600) / 60), 'minute'],
    [total % 60, 'second'],
  ] as const;
  const words = parts.filter(([amount]) => amount > 0)
    .map(([amount, unit]) => `${amount} ${unit}${amount === 1 ? '' : 's'}`);
  return `${words.join(', ') || '0 seconds'} remaining`;
}
