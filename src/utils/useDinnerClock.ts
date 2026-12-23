import { useCallback, useSyncExternalStore } from 'react';
import type { ClockSpeed, DinnerClock } from '../../packages/core/src/utils/dinnerClock';

export interface ClockControlState {
  running: boolean;
  speed: ClockSpeed;
  finished: boolean;
}

const CONTROL_STATES = new Map<string, ClockControlState>();

export function getDinnerClockControlState(clock: DinnerClock): ClockControlState {
  const snap = clock.getSnapshot();
  const finished = snap.remainingSeconds === 0;
  const key = `${snap.running ? 1 : 0}:${snap.speed}:${finished ? 1 : 0}`;
  let state = CONTROL_STATES.get(key);
  if (!state) {
    state = { running: snap.running, speed: snap.speed, finished };
    CONTROL_STATES.set(key, state);
  }
  return state;
}

/** Subscribes only to low-frequency control transitions (running, speed, finished). */
export function useDinnerClockControls(clock: DinnerClock, active = true): ClockControlState {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (!active) return () => {};
      let prev = getDinnerClockControlState(clock);
      return clock.subscribe(() => {
        const next = getDinnerClockControlState(clock);
        if (next !== prev) {
          prev = next;
          onStoreChange();
        }
      });
    },
    [clock, active]
  );

  const getSnapshot = useCallback(() => getDinnerClockControlState(clock), [clock]);

  return useSyncExternalStore(subscribe, getSnapshot);
}

/** Subscribes to per-tick snapshots while active; suspends tick listeners when hidden. */
export function useDinnerClockSnapshot(clock: DinnerClock, active = true) {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (!active) return () => {};
      return clock.subscribe(onStoreChange);
    },
    [clock, active]
  );

  return useSyncExternalStore(subscribe, clock.getSnapshot);
}
