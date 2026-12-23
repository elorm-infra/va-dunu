export type StatusPoliteness = 'polite' | 'assertive';

export interface StatusAnnouncementOptions {
  politeness?: StatusPoliteness;
  dedupeKey?: string;
}

export interface LiveStatusState {
  polite: string;
  assertive: string;
}

export interface StatusAnnouncer {
  announce: (message: string, options?: StatusAnnouncementOptions) => void;
  clear: (politeness?: StatusPoliteness) => void;
}

export interface StatusAnnouncerController extends StatusAnnouncer {
  getState: () => LiveStatusState;
  dispose: () => void;
}

export interface StatusAnnouncerConfig {
  onChange: (state: LiveStatusState) => void;
  stepDelayMs?: number;
  repeatClearDelayMs?: number;
  dedupeWindowMs?: number;
  schedule?: (fn: () => void, delayMs: number) => ReturnType<typeof setTimeout>;
  cancel?: (handle: ReturnType<typeof setTimeout>) => void;
  now?: () => number;
}

interface QueuedAnnouncement {
  message: string;
}

interface ChannelRuntime {
  queue: QueuedAnnouncement[];
  busy: boolean;
  stepTimer: ReturnType<typeof setTimeout> | null;
  repeatTimer: ReturnType<typeof setTimeout> | null;
}

export const DEFAULT_STEP_DELAY_MS = 160;
export const DEFAULT_REPEAT_CLEAR_DELAY_MS = 40;
export const DEFAULT_DEDUPE_WINDOW_MS = 250;

export function createStatusAnnouncerController({
  onChange,
  stepDelayMs = DEFAULT_STEP_DELAY_MS,
  repeatClearDelayMs = DEFAULT_REPEAT_CLEAR_DELAY_MS,
  dedupeWindowMs = DEFAULT_DEDUPE_WINDOW_MS,
  schedule = (fn, delayMs) => setTimeout(fn, delayMs),
  cancel = (handle) => clearTimeout(handle),
  now = () => Date.now(),
}: StatusAnnouncerConfig): StatusAnnouncerController {
  let state: LiveStatusState = { polite: '', assertive: '' };
  let disposed = false;
  const recentDedupeKeys = new Map<string, number>();
  const channels: Record<StatusPoliteness, ChannelRuntime> = {
    polite: { queue: [], busy: false, stepTimer: null, repeatTimer: null },
    assertive: { queue: [], busy: false, stepTimer: null, repeatTimer: null },
  };

  function emit(politeness: StatusPoliteness, value: string) {
    if (disposed || state[politeness] === value) return;
    state = { ...state, [politeness]: value };
    onChange(state);
  }

  function clearChannelTimers(runtime: ChannelRuntime) {
    if (runtime.stepTimer !== null) {
      cancel(runtime.stepTimer);
      runtime.stepTimer = null;
    }
    if (runtime.repeatTimer !== null) {
      cancel(runtime.repeatTimer);
      runtime.repeatTimer = null;
    }
  }

  function finishStep(politeness: StatusPoliteness) {
    const runtime = channels[politeness];
    runtime.stepTimer = schedule(() => {
      runtime.stepTimer = null;
      if (disposed) return;
      if (runtime.queue.length > 0) {
        const next = runtime.queue.shift()!;
        present(politeness, next.message);
      } else {
        runtime.busy = false;
      }
    }, stepDelayMs);
  }

  function present(politeness: StatusPoliteness, message: string) {
    const runtime = channels[politeness];
    runtime.busy = true;

    if (state[politeness] === message) {
      // Clear first so screen readers detect a DOM mutation when repeating identical text.
      emit(politeness, '');
      runtime.repeatTimer = schedule(() => {
        runtime.repeatTimer = null;
        if (disposed) return;
        emit(politeness, message);
        finishStep(politeness);
      }, repeatClearDelayMs);
      return;
    }

    emit(politeness, message);
    finishStep(politeness);
  }

  function announce(rawMessage: string, options?: StatusAnnouncementOptions) {
    if (disposed) return;
    const message = rawMessage.trim();
    if (!message) return;

    const politeness: StatusPoliteness = options?.politeness ?? 'polite';
    const dedupeKey = options?.dedupeKey;
    if (dedupeKey) {
      const timestamp = now();
      const previous = recentDedupeKeys.get(dedupeKey);
      if (previous !== undefined && timestamp - previous < dedupeWindowMs) {
        return;
      }
      recentDedupeKeys.set(dedupeKey, timestamp);
    }

    const runtime = channels[politeness];
    if (runtime.busy) {
      runtime.queue.push({ message });
      return;
    }

    present(politeness, message);
  }

  function clear(politeness?: StatusPoliteness) {
    if (disposed) return;
    const targets: StatusPoliteness[] = politeness ? [politeness] : ['polite', 'assertive'];
    for (const channel of targets) {
      const runtime = channels[channel];
      clearChannelTimers(runtime);
      runtime.queue.length = 0;
      runtime.busy = false;
      emit(channel, '');
    }
  }

  function dispose() {
    disposed = true;
    clearChannelTimers(channels.polite);
    clearChannelTimers(channels.assertive);
    channels.polite.queue.length = 0;
    channels.assertive.queue.length = 0;
    channels.polite.busy = false;
    channels.assertive.busy = false;
    recentDedupeKeys.clear();
  }

  return {
    announce,
    clear,
    getState: () => state,
    dispose,
  };
}

export function formatActivePhasesAnnouncement(
  phases: ReadonlyArray<{ recipeTitle: string; stepTitle: string }>
): string {
  if (phases.length === 0) return '';
  if (phases.length === 1) {
    return `Now starting ${phases[0].recipeTitle}: ${phases[0].stepTitle}.`;
  }
  const summary = phases
    .map((phase) => `${phase.recipeTitle}: ${phase.stepTitle}`)
    .join('; ');
  return `Now starting ${summary}.`;
}
