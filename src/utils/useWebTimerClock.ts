import { useEffect, useState } from 'react';
import {
  nextWebTimerBoundaryMs,
  type WebKitchenTimer,
} from '../../packages/core/src/utils/cookTimers.ts';

type PageWakeTarget = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;

export interface PageWakeTargets {
  window?: PageWakeTarget | null;
  document?: PageWakeTarget | null;
}

export type WebTimerClockInput =
  | WebKitchenTimer
  | readonly WebKitchenTimer[]
  | null
  | undefined;

function isTimerArray(timers: WebTimerClockInput): timers is readonly WebKitchenTimer[] {
  return Array.isArray(timers);
}

function isRunningWebTimer(timer: WebKitchenTimer | null | undefined): timer is WebKitchenTimer {
  return Boolean(timer && timer.running && !timer.completed && timer.deadlineAt !== null);
}

function hasRunningWebTimer(timers: WebTimerClockInput): boolean {
  if (!timers) return false;
  if (isTimerArray(timers)) {
    return timers.some(isRunningWebTimer);
  }
  return isRunningWebTimer(timers);
}

/**
 * Registers browser page wake-up listeners (`window` `pageshow`/`focus` and
 * `document` `visibilitychange`) and returns a single cleanup callback.
 */
export function subscribeToPageWake(
  onWake: () => void,
  targets?: PageWakeTargets,
): () => void {
  const win = targets && 'window' in targets
    ? targets.window
    : (typeof window !== 'undefined' ? window : null);
  const doc = targets && 'document' in targets
    ? targets.document
    : (typeof document !== 'undefined' ? document : null);

  win?.addEventListener('pageshow', onWake);
  win?.addEventListener('focus', onWake);
  doc?.addEventListener('visibilitychange', onWake);

  return () => {
    win?.removeEventListener('pageshow', onWake);
    win?.removeEventListener('focus', onWake);
    doc?.removeEventListener('visibilitychange', onWake);
  };
}

/**
 * Tracks wall-clock `now` for one or more web kitchen timers, waking only on
 * whole-second display boundaries and browser page-wake events.
 */
export function useWebTimerNow(timers: WebTimerClockInput): number {
  const [now, setNow] = useState(Date.now);
  const hasRunning = hasRunningWebTimer(timers);

  useEffect(() => {
    if (!timers || !hasRunning) return;
    let timeoutId: number | undefined;
    const active: readonly WebKitchenTimer[] = isTimerArray(timers) ? timers : [timers];

    const schedule = () => {
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
        timeoutId = undefined;
      }
      const delay = nextWebTimerBoundaryMs(active, Date.now());
      if (delay === null) return;
      timeoutId = window.setTimeout(() => {
        timeoutId = undefined;
        setNow(Date.now());
        schedule();
      }, delay);
    };

    const resync = () => {
      setNow(Date.now());
      schedule();
    };

    schedule();
    const unsubscribeWake = subscribeToPageWake(resync);
    return () => {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      unsubscribeWake();
    };
  }, [hasRunning, timers]);

  return now;
}
