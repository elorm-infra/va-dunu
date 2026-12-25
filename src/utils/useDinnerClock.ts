import { useCallback, useSyncExternalStore } from 'react';
import {
  getDinnerClockControlState,
  subscribeDinnerClockControls,
  type ClockControlState,
  type DinnerClock,
} from '../../packages/core/src/utils/dinnerClock.ts';
import type {
  DinnerClockSessionController,
  DinnerClockSessionState,
} from '../../packages/core/src/utils/dinnerClockSession.ts';

export { getDinnerClockControlState, type ClockControlState };

/** Subscribes to low-frequency Dinner Clock session state transitions (never ordinary ticks). */
export function useDinnerClockSession(
  controller: DinnerClockSessionController,
): DinnerClockSessionState {
  return useSyncExternalStore(controller.subscribe, controller.getSnapshot);
}

/** Subscribes only to low-frequency control transitions (running, speed, finished). */
export function useDinnerClockControls(clock: DinnerClock, active = true): ClockControlState {
  const subscribe = useCallback(
    (onStoreChange: () => void) => subscribeDinnerClockControls(clock, onStoreChange, active),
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
