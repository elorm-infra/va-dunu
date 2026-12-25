export const DEFAULT_STEPPER_ANNOUNCE_DEBOUNCE_MS = 180;

export interface StepperBounds {
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}

export interface StepperBoundState {
  decrementDisabled: boolean;
  incrementDisabled: boolean;
}

export interface StepperStepResult {
  nextValue: number;
  changed: boolean;
  decrementDisabled: boolean;
  incrementDisabled: boolean;
}

export function clampStepperValue(
  value: number,
  bounds: Pick<StepperBounds, 'min' | 'max'>
): number {
  let clamped = value;
  if (bounds.min !== undefined && clamped < bounds.min) {
    clamped = bounds.min;
  }
  if (bounds.max !== undefined && clamped > bounds.max) {
    clamped = bounds.max;
  }
  return clamped;
}

export function getStepperBoundState(
  value: number,
  bounds: Pick<StepperBounds, 'min' | 'max' | 'disabled'>
): StepperBoundState {
  const locked = Boolean(bounds.disabled);
  return {
    decrementDisabled: locked || (bounds.min !== undefined && value <= bounds.min),
    incrementDisabled: locked || (bounds.max !== undefined && value >= bounds.max),
  };
}

export function stepStepperValue(
  currentValue: number,
  direction: -1 | 1,
  bounds: StepperBounds
): StepperStepResult {
  const step = bounds.step !== undefined && Number.isFinite(bounds.step) && bounds.step > 0
    ? bounds.step
    : 1;
  const currentState = getStepperBoundState(currentValue, bounds);

  if (
    (direction === -1 && currentState.decrementDisabled) ||
    (direction === 1 && currentState.incrementDisabled)
  ) {
    return {
      nextValue: currentValue,
      changed: false,
      ...currentState,
    };
  }

  const candidate = currentValue + direction * step;
  const nextValue = clampStepperValue(candidate, bounds);
  const nextState = getStepperBoundState(nextValue, bounds);

  return {
    nextValue,
    changed: nextValue !== currentValue,
    ...nextState,
  };
}

export interface TrailingAnnounceDebouncerConfig {
  onAnnounce: (message: string) => void;
  delayMs?: number;
  schedule?: (fn: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  cancel?: (handle: ReturnType<typeof setTimeout>) => void;
}

export interface TrailingAnnounceDebouncer {
  schedule: (message: string) => void;
  cancel: () => void;
  dispose: () => void;
}

export function createTrailingAnnounceDebouncer({
  onAnnounce,
  delayMs = DEFAULT_STEPPER_ANNOUNCE_DEBOUNCE_MS,
  schedule = (fn, ms) => setTimeout(fn, ms),
  cancel = (handle) => clearTimeout(handle),
}: TrailingAnnounceDebouncerConfig): TrailingAnnounceDebouncer {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pendingMessage: string | null = null;
  let disposed = false;

  function clearTimer() {
    if (timer !== null) {
      cancel(timer);
      timer = null;
    }
    pendingMessage = null;
  }

  function scheduleMessage(rawMessage: string) {
    if (disposed) return;
    const message = rawMessage.trim();
    if (!message) {
      clearTimer();
      return;
    }

    if (timer !== null) {
      cancel(timer);
    }
    pendingMessage = message;
    timer = schedule(() => {
      timer = null;
      const toAnnounce = pendingMessage;
      pendingMessage = null;
      if (!disposed && toAnnounce) {
        onAnnounce(toAnnounce);
      }
    }, delayMs);
  }

  function dispose() {
    disposed = true;
    clearTimer();
  }

  return {
    schedule: scheduleMessage,
    cancel: clearTimer,
    dispose,
  };
}
