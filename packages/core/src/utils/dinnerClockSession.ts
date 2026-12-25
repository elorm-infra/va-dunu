import { RECIPE_BY_ID } from '../data/recipes';
import {
  DinnerClock,
  subscribeDinnerClockControls,
  type ClockSpeed,
} from './dinnerClock';
import {
  computeRestoredRemainingSeconds,
  dinnerScheduleKey,
  type DinnerRecovery,
} from './dinnerRecovery';
import {
  formatShiftedServeTime,
  type DinnerDelayMinutes,
} from './dinnerRunOfShow';
import { DINNER_SERVE_READY_CUE, makePhraseClipId } from './formatters';
import {
  buildOrchestratedDinnerPlan,
  type DinnerDishSelection,
  type OrchestratedDinnerPlan,
  type ScheduledPhase,
} from './orchestrator';

const SERVE_TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Parse a 24-hour serve time ("HH:MM") plus delay shift into `[hour, minute]`.
 * Empty or malformed inputs deterministically fall back to 19:00 on every platform.
 */
export function parseServeTime(
  serveTime: string,
  serveShift = 0,
): { hour: number; minute: number } {
  const trimmed = typeof serveTime === 'string' ? serveTime.trim() : '';
  const match = SERVE_TIME_PATTERN.exec(trimmed);
  const baseHour = match ? Number(match[1]) : 19;
  const baseMinute = match ? Number(match[2]) : 0;
  const shift = Number.isFinite(serveShift) ? Math.max(0, Math.round(serveShift)) : 0;
  const totalMinutes = baseHour * 60 + baseMinute + shift;
  return {
    hour: Math.floor(totalMinutes / 60),
    minute: totalMinutes % 60,
  };
}

/**
 * Toggle a dish between `'kit'` and `'scratch'` only when the recipe supports kit mode.
 */
export function toggleDinnerDishMode(
  selections: readonly DinnerDishSelection[],
  recipeId: string,
  hasKitMode: (id: string) => boolean = (id) => Boolean(RECIPE_BY_ID[id]?.kitMode),
): DinnerDishSelection[] {
  if (!hasKitMode(recipeId)) return [...selections];
  return selections.map((sel) =>
    sel.recipeId === recipeId
      ? { ...sel, mode: sel.mode === 'kit' ? 'scratch' : 'kit' }
      : sel,
  );
}

/**
 * Format the spoken phase cue for normal starts and post-sleep wake-sync catch-up.
 */
export function buildPhaseSpeechCue(
  newlyCrossed: readonly ScheduledPhase[],
  jumpedWhileAway: boolean,
): string {
  if (newlyCrossed.length === 0) return '';
  if (jumpedWhileAway) {
    return newlyCrossed.length === 1
      ? `Synced after sleep. ${newlyCrossed[0].recipeTitle}: ${newlyCrossed[0].stepTitle}.`
      : `Synced after sleep. ${newlyCrossed.length} steps started while away: ${newlyCrossed
          .slice(0, 3)
          .map((p) => `${p.recipeTitle} ${p.stepTitle}`)
          .join(', ')}.`;
  }
  const first = newlyCrossed[0];
  return `Now starting ${first.recipeTitle}: ${first.stepTitle}`;
}

export interface DinnerClockPersistenceAdapter {
  /** Read validated recovery data (sync for web history.state, async for AsyncStorage). */
  load?: (currentPath: string, now: number) => DinnerRecovery | null | Promise<DinnerRecovery | null>;
  /** Persist live recovery snapshot or clear when null. Returning false signals a write failure. */
  save?: (payload: DinnerRecovery | null) => boolean | void | Promise<boolean | void>;
}

export interface DinnerClockAlertAdapter {
  onFinish?: (cue: string) => void;
  onPhaseCrossed?: (phases: ScheduledPhase[], meta: { jumpedWhileAway: boolean }) => void;
}

export interface DinnerClockSpeechAdapter {
  speak?: (text: string, options?: { clipId?: string }) => void;
  stop?: () => void;
}

export interface DinnerClockSessionAdapters {
  getPath?: () => string;
  hasKitMode?: (recipeId: string) => boolean;
  persistence?: DinnerClockPersistenceAdapter;
  alerts?: DinnerClockAlertAdapter;
  speech?: DinnerClockSpeechAdapter;
}

export interface DinnerClockSessionOptions extends DinnerClockSessionAdapters {
  initialSelections: DinnerDishSelection[];
  initialGuests: number;
  initialServeTime?: string;
  unitSystem: 'metric' | 'us';
  isActive?: boolean;
  voiceEnabled?: boolean;
  /** Time source for deterministic testing (defaults to Date.now). */
  now?: () => number;
  /** Subscribe to foreground wake events (visibilitychange/pageshow/AppState). */
  subscribeWake?: (onWake: () => void) => () => void;
}

export interface DinnerClockSessionState {
  selections: DinnerDishSelection[];
  guests: number;
  serveTime: string;
  serveHour: number;
  serveMinute: number;
  serveShift: number;
  serveLabel: string;
  unitSystem: 'metric' | 'us';
  plan: OrchestratedDinnerPlan;
  totalClockSeconds: number;
  clock: DinnerClock;
  runStarted: boolean;
  checkedPrep: string[];
  delayOpen: boolean;
  delayMinutes: DinnerDelayMinutes;
  delayedDeadline: number | null;
  livePath: string;
  savedDinner: DinnerRecovery | null;
  recoveryNotice: string;
  catchUpPhases: ScheduledPhase[];
  voiceEnabled: boolean;
}

export type RestoreDinnerResult =
  | { ok: true }
  | { ok: false; reason: 'missing' | 'schedule_changed' };

export interface DinnerClockSessionController {
  getSnapshot(): DinnerClockSessionState;
  subscribe(listener: () => void): () => void;
  updateAdapters(adapters: DinnerClockSessionAdapters): void;
  setActive(active: boolean): void;
  setUnitSystem(unitSystem: 'metric' | 'us'): void;
  setVoiceEnabled(enabled: boolean): void;
  toggleVoice(): void;
  setSelections(selections: DinnerDishSelection[], options?: { reset?: boolean }): void;
  setGuests(guests: number, options?: { reset?: boolean; clearCheckedPrep?: boolean }): void;
  setServeTime(serveTime: string): void;
  setCheckedPrep(checkedPrep: string[]): void;
  toggleCheckedPrepItem(ingredient: string, checked: boolean): void;
  setDelayOpen(open: boolean): void;
  setDelayMinutes(minutes: DinnerDelayMinutes): void;
  setSpeed(speed: ClockSpeed): void;
  dismissCatchUp(): void;
  toggleRun(): void;
  applyDelay(): boolean;
  resetClock(options?: { stopSpeech?: boolean }): void;
  scrub(elapsedSeconds: number): void;
  toggleDishMode(recipeId: string): boolean;
  hydrateSavedDinner(): Promise<DinnerRecovery | null>;
  restoreSavedDinner(): Promise<RestoreDinnerResult>;
  syncOnWake(): void;
  connect(): void;
  dispose(): void;
}

const DEFAULT_SERVE_TIME = '19:00';
const SAVE_FAILURE_NOTICE = 'This browser could not save the live clock. Keep this tab open.';
const CLEAR_FAILURE_NOTICE = 'This browser could not clear the saved clock.';
const MISSING_SAVED_NOTICE = 'That saved clock is no longer available. Review your plan before starting.';
const SCHEDULE_CHANGED_NOTICE = 'The saved schedule has changed. Review your plan before starting.';

function isPromiseLike<T>(value: T | Promise<T>): value is Promise<T> {
  return Boolean(value && typeof (value as Promise<T>).then === 'function');
}

function normalizePersistedServeTime(serveTime: string): string {
  const trimmed = typeof serveTime === 'string' ? serveTime.trim() : '';
  return SERVE_TIME_PATTERN.test(trimmed) ? trimmed : DEFAULT_SERVE_TIME;
}

export function createDinnerClockSessionController(
  options: DinnerClockSessionOptions,
): DinnerClockSessionController {
  const now = options.now ?? Date.now;
  let adapters: DinnerClockSessionAdapters = {
    getPath: options.getPath,
    hasKitMode: options.hasKitMode,
    persistence: options.persistence,
    alerts: options.alerts,
    speech: options.speech,
  };

  const getPath = () => adapters.getPath?.() ?? '';
  const hasKitMode = (id: string) =>
    adapters.hasKitMode ? adapters.hasKitMode(id) : Boolean(RECIPE_BY_ID[id]?.kitMode);

  const listeners = new Set<() => void>();
  let disposed = false;
  let isActive = options.isActive ?? true;

  let selections: DinnerDishSelection[] = [...options.initialSelections];
  let guests = options.initialGuests;
  let serveTime = options.initialServeTime ?? DEFAULT_SERVE_TIME;
  let serveShift = 0;
  let unitSystem: 'metric' | 'us' = options.unitSystem;
  let runStarted = false;
  let checkedPrep: string[] = [];
  let delayOpen = false;
  let delayMinutes: DinnerDelayMinutes = 5;
  let delayedDeadline: number | null = null;
  let livePath = '';
  let savedDinner: DinnerRecovery | null = null;
  let recoveryNotice = '';
  let catchUpPhases: ScheduledPhase[] = [];
  let voiceEnabled = options.voiceEnabled ?? false;

  // Imperative tracking state (never causes root renders on ordinary countdown ticks)
  let announcedIds = new Set<string>();
  let finished = false;
  let prevRemainingSeconds: number | null = null;
  let wasRunning = false;
  let wakeSync = false;

  let plan: OrchestratedDinnerPlan = buildOrchestratedDinnerPlan(selections, guests, unitSystem);
  let totalClockSeconds = (plan.totalLeadMinutes + serveShift) * 60;
  let clock = new DinnerClock(totalClockSeconds, now);

  let unsubClockAlerts: (() => void) | null = null;
  let unsubClockControls: (() => void) | null = null;
  let unsubWake: (() => void) | null = null;
  let connected = false;

  function buildSnapshot(): DinnerClockSessionState {
    const { hour: serveHour, minute: serveMinute } = parseServeTime(serveTime, serveShift);
    return {
      selections,
      guests,
      serveTime,
      serveHour,
      serveMinute,
      serveShift,
      serveLabel: formatShiftedServeTime(serveTime, serveShift),
      unitSystem,
      plan,
      totalClockSeconds,
      clock,
      runStarted,
      checkedPrep,
      delayOpen,
      delayMinutes,
      delayedDeadline,
      livePath,
      savedDinner,
      recoveryNotice,
      catchUpPhases,
      voiceEnabled,
    };
  }

  let snapshot: DinnerClockSessionState = buildSnapshot();

  function notify() {
    snapshot = buildSnapshot();
    for (const listener of listeners) listener();
  }

  function clearTrackingState() {
    announcedIds = new Set();
    finished = false;
    prevRemainingSeconds = null;
    wasRunning = false;
    wakeSync = false;
  }

  function saveRecovery(payload: DinnerRecovery | null, failureNotice: string): boolean {
    if (!adapters.persistence?.save) return true;
    try {
      const result = adapters.persistence.save(payload);
      if (isPromiseLike(result)) {
        void result
          .then((ok) => {
            if (disposed) return;
            if (ok === false && recoveryNotice !== failureNotice) {
              recoveryNotice = failureNotice;
              notify();
            }
          })
          .catch(() => {});
        return true;
      }
      if (result === false) {
        recoveryNotice = failureNotice;
        return false;
      }
      if (recoveryNotice === failureNotice) {
        recoveryNotice = '';
      }
      return true;
    } catch {
      recoveryNotice = failureNotice;
      return false;
    }
  }

  function persistLiveSession() {
    if (!isActive || !runStarted) return;
    const snap = clock.getSnapshot();
    if (snap.speed !== 1) return;
    const currentPath = getPath();
    if (currentPath !== livePath) return;

    const payload: DinnerRecovery = {
      path: currentPath,
      savedAt: now(),
      remainingSeconds: snap.remainingSeconds,
      running: snap.running,
      guests,
      serveTime: normalizePersistedServeTime(serveTime),
      serveShift,
      selections: selections.map(({ recipeId, mode }) => ({ recipeId, mode })),
      schedule: dinnerScheduleKey(plan.phases),
      checkedPrep: [...checkedPrep],
      ...(delayedDeadline === null ? {} : { delayedDeadline }),
    };

    const ok = saveRecovery(payload, SAVE_FAILURE_NOTICE);
    if (!ok) {
      notify();
    } else if (recoveryNotice === SAVE_FAILURE_NOTICE) {
      recoveryNotice = '';
      notify();
    }
  }

  function handleClockUpdate() {
    const { remainingSeconds, running, speed } = clock.getSnapshot();

    if (remainingSeconds === 0 && !finished) {
      adapters.alerts?.onFinish?.(DINNER_SERVE_READY_CUE);
      if (voiceEnabled) {
        adapters.speech?.speak?.(DINNER_SERVE_READY_CUE, {
          clipId: makePhraseClipId(DINNER_SERVE_READY_CUE),
        });
      }
    }
    finished = remainingSeconds === 0;

    const isTickingOrJustFinished = running || (wasRunning && remainingSeconds === 0);
    const prevSeconds = prevRemainingSeconds;
    prevRemainingSeconds = remainingSeconds;
    wasRunning = running;
    if (!isTickingOrJustFinished) return;

    // Exact boundary matching dinnerRunOfShow / dinnerPhaseWindow (no 0.01-min tolerance).
    const newlyCrossed = plan.phases.filter(
      (phase) =>
        remainingSeconds <= phase.startBeforeServe * 60 &&
        !announcedIds.has(phase.id),
    );
    if (newlyCrossed.length === 0) {
      wakeSync = false;
      return;
    }

    for (const phase of newlyCrossed) announcedIds.add(phase.id);

    const missedFinished = newlyCrossed.filter(
      (phase) => remainingSeconds <= phase.endBeforeServe * 60,
    );
    const jumpedWhileAway =
      speed === 1 &&
      (missedFinished.length > 0 ||
        wakeSync ||
        (prevSeconds !== null && prevSeconds - remainingSeconds >= 30));
    wakeSync = false;

    if (jumpedWhileAway) {
      const seen = new Set(catchUpPhases.map((p) => p.id));
      const additions = newlyCrossed.filter((p) => !seen.has(p.id));
      if (additions.length > 0) {
        catchUpPhases = [...catchUpPhases, ...additions];
        notify();
      }
    }

    adapters.alerts?.onPhaseCrossed?.(newlyCrossed, { jumpedWhileAway });
    if (voiceEnabled) {
      const cue = buildPhaseSpeechCue(newlyCrossed, jumpedWhileAway);
      if (cue) adapters.speech?.speak?.(cue);
    }
  }

  function detachClockListeners() {
    unsubClockAlerts?.();
    unsubClockAlerts = null;
    unsubClockControls?.();
    unsubClockControls = null;
  }

  function attachClockListeners() {
    detachClockListeners();
    handleClockUpdate();
    unsubClockAlerts = clock.subscribe(handleClockUpdate);
    unsubClockControls = subscribeDinnerClockControls(clock, () => {
      persistLiveSession();
    });
  }

  function rebuildClock(checkpoint?: { seconds: number; running: boolean }) {
    totalClockSeconds = (plan.totalLeadMinutes + serveShift) * 60;
    const nextClock = new DinnerClock(totalClockSeconds, now);
    if (checkpoint) {
      nextClock.seek(checkpoint.seconds);
      if (checkpoint.running && checkpoint.seconds > 0) nextClock.toggle();
    }
    clock = nextClock;
    attachClockListeners();
  }

  function rebuildPlanAndClockIfNeeded(checkpoint?: { seconds: number; running: boolean }) {
    plan = buildOrchestratedDinnerPlan(selections, guests, unitSystem);
    const nextTotal = (plan.totalLeadMinutes + serveShift) * 60;
    if (checkpoint || nextTotal !== totalClockSeconds) {
      rebuildClock(checkpoint);
    }
  }

  function applyHydratedRecovery(loaded: DinnerRecovery | null) {
    if (disposed) return;
    if (loaded) {
      savedDinner = loaded;
      notify();
    }
  }

  async function hydrateSavedDinner(): Promise<DinnerRecovery | null> {
    if (!adapters.persistence?.load) return savedDinner;
    try {
      const result = adapters.persistence.load(getPath(), now());
      const loaded = isPromiseLike(result) ? await result : result;
      if (disposed) return null;
      savedDinner = loaded;
      notify();
      return loaded;
    } catch {
      return null;
    }
  }

  function finishRestore(saved: DinnerRecovery | null): RestoreDinnerResult {
    if (!saved) {
      savedDinner = null;
      recoveryNotice = MISSING_SAVED_NOTICE;
      notify();
      return { ok: false, reason: 'missing' };
    }

    const restored = buildOrchestratedDinnerPlan(saved.selections, saved.guests, unitSystem);
    if (
      dinnerScheduleKey(restored.phases) !== saved.schedule ||
      saved.remainingSeconds > (restored.totalLeadMinutes + saved.serveShift) * 60
    ) {
      saveRecovery(null, CLEAR_FAILURE_NOTICE);
      savedDinner = null;
      recoveryNotice = SCHEDULE_CHANGED_NOTICE;
      notify();
      return { ok: false, reason: 'schedule_changed' };
    }

    const seconds = computeRestoredRemainingSeconds(saved, now());
    // Seed tracking state so no old step alerts or finish chime fire on restoration.
    announcedIds = new Set(
      restored.phases
        .filter((phase) => seconds <= phase.startBeforeServe * 60)
        .map((phase) => phase.id),
    );
    prevRemainingSeconds = seconds;
    wasRunning = saved.running;
    wakeSync = false;
    finished = seconds === 0;
    catchUpPhases = [];

    selections = saved.selections.map(({ recipeId, mode }) => ({ recipeId, mode }));
    guests = saved.guests;
    checkedPrep = restored.preparedIngredients.filter((item) => saved.checkedPrep?.includes(item));
    serveTime = saved.serveTime;
    serveShift = saved.serveShift;
    delayedDeadline = saved.delayedDeadline ?? null;
    livePath = saved.path;
    savedDinner = null;
    recoveryNotice = '';
    runStarted = true;
    plan = restored;

    rebuildClock({ seconds, running: saved.running });
    notify();
    persistLiveSession();
    return { ok: true };
  }

  async function restoreSavedDinner(): Promise<RestoreDinnerResult> {
    if (adapters.persistence?.load) {
      try {
        const result = adapters.persistence.load(getPath(), now());
        if (isPromiseLike(result)) {
          const loaded = await result;
          if (disposed) return { ok: false, reason: 'missing' };
          return finishRestore(loaded);
        }
        return finishRestore(result);
      } catch {
        return finishRestore(savedDinner);
      }
    }
    return finishRestore(savedDinner);
  }

  function resetClock(resetOptions?: { stopSpeech?: boolean }) {
    if (isActive && (runStarted || savedDinner)) {
      const cleared = saveRecovery(null, CLEAR_FAILURE_NOTICE);
      savedDinner = null;
      recoveryNotice = cleared ? '' : CLEAR_FAILURE_NOTICE;
    } else if (savedDinner) {
      savedDinner = null;
    }
    if (resetOptions?.stopSpeech) {
      adapters.speech?.stop?.();
    }
    livePath = '';
    clearTrackingState();
    catchUpPhases = [];
    runStarted = false;
    checkedPrep = [];
    const hadShift = serveShift !== 0;
    serveShift = 0;
    delayedDeadline = null;
    delayOpen = false;
    if (hadShift) {
      rebuildClock();
    } else {
      clock.reset();
    }
    notify();
  }

  function toggleRun() {
    if (totalClockSeconds <= 0) return;
    const currentRemaining = clock.getSnapshot().remainingSeconds;

    if (!runStarted) {
      if (savedDinner) {
        const cleared = saveRecovery(null, CLEAR_FAILURE_NOTICE);
        savedDinner = null;
        if (!cleared) {
          recoveryNotice = CLEAR_FAILURE_NOTICE;
        }
      }
      livePath = getPath();
      runStarted = true;
    }

    if (currentRemaining === 0) {
      // Restart finished countdown cleanly when totalClockSeconds > 0.
      clearTrackingState();
      catchUpPhases = [];
      delayedDeadline = null;
      notify();
      clock.toggle();
      persistLiveSession();
      return;
    }

    if (delayedDeadline !== null) {
      const seconds = Math.max(0, Math.ceil((delayedDeadline - now()) / 1000));
      delayedDeadline = null;
      notify();
      clock.seek(seconds);
      if (seconds === 0) {
        persistLiveSession();
        return;
      }
    } else {
      notify();
    }

    clock.toggle();
    persistLiveSession();
  }

  function applyDelay(): boolean {
    const snap = clock.getSnapshot();
    if (!runStarted || snap.remainingSeconds <= 0 || !delayOpen) return false;
    if (snap.running) clock.toggle();
    const currentNow = now();
    const deadline =
      (delayedDeadline ?? currentNow + clock.getSnapshot().remainingSeconds * 1000) +
      delayMinutes * 60000;
    const seconds = Math.max(0, Math.ceil((deadline - currentNow) / 1000));
    delayedDeadline = seconds > 0 ? deadline : null;
    serveShift += delayMinutes;
    delayOpen = false;
    rebuildClock({ seconds, running: false });
    notify();
    persistLiveSession();
    return true;
  }

  function scrub(elapsedSeconds: number) {
    const targetRemaining = Math.min(totalClockSeconds, Math.max(0, totalClockSeconds - elapsedSeconds));
    announcedIds = new Set();
    prevRemainingSeconds = targetRemaining;
    wakeSync = false;
    if (catchUpPhases.length > 0) {
      catchUpPhases = [];
      notify();
    }
    clock.seek(targetRemaining);
  }

  function toggleDishMode(recipeId: string): boolean {
    if (runStarted) return false;
    if (!selections.some((sel) => sel.recipeId === recipeId)) return false;
    if (!hasKitMode(recipeId)) return false;

    resetClock();
    selections = toggleDinnerDishMode(selections, recipeId, hasKitMode);
    rebuildPlanAndClockIfNeeded();
    notify();
    return true;
  }

  function syncOnWake() {
    wakeSync = true;
    clock.sync();
  }

  function connect() {
    if (connected) return;
    disposed = false;
    connected = true;
    attachClockListeners();
    if (options.subscribeWake) {
      unsubWake = options.subscribeWake(syncOnWake);
    }
  }

  // Connect immediately so direct non-React consumers work out of the box
  connect();

  // Initial recovery hydration if active
  if (isActive && adapters.persistence?.load) {
    try {
      const initial = adapters.persistence.load(getPath(), now());
      if (isPromiseLike(initial)) {
        void initial.then(applyHydratedRecovery).catch(() => {});
      } else if (initial) {
        savedDinner = initial;
        snapshot = buildSnapshot();
      }
    } catch {
      // Ignore storage load failures on init
    }
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    updateAdapters(nextAdapters) {
      adapters = { ...adapters, ...nextAdapters };
    },
    setActive(active) {
      if (isActive === active) return;
      isActive = active;
      if (isActive && runStarted) {
        persistLiveSession();
      }
    },
    setUnitSystem(nextUnitSystem) {
      if (unitSystem === nextUnitSystem) return;
      unitSystem = nextUnitSystem;
      plan = buildOrchestratedDinnerPlan(selections, guests, unitSystem);
      const nextTotal = (plan.totalLeadMinutes + serveShift) * 60;
      if (nextTotal !== totalClockSeconds) {
        const snap = clock.getSnapshot();
        rebuildClock(
          runStarted
            ? { seconds: Math.min(nextTotal, snap.remainingSeconds), running: snap.running }
            : undefined,
        );
      }
      notify();
    },
    setVoiceEnabled(enabled) {
      if (voiceEnabled === enabled) return;
      voiceEnabled = enabled;
      if (!enabled) adapters.speech?.stop?.();
      notify();
    },
    toggleVoice() {
      voiceEnabled = !voiceEnabled;
      if (!voiceEnabled) adapters.speech?.stop?.();
      notify();
    },
    setSelections(nextSelections, setOptions) {
      if (setOptions?.reset) resetClock();
      selections = [...nextSelections];
      rebuildPlanAndClockIfNeeded();
      notify();
    },
    setGuests(nextGuests, setOptions) {
      if (setOptions?.reset) resetClock();
      if (setOptions?.clearCheckedPrep) checkedPrep = [];
      guests = nextGuests;
      rebuildPlanAndClockIfNeeded();
      notify();
    },
    setServeTime(nextServeTime) {
      if (serveTime === nextServeTime) return;
      serveTime = nextServeTime;
      notify();
      persistLiveSession();
    },
    setCheckedPrep(nextCheckedPrep) {
      checkedPrep = [...nextCheckedPrep];
      notify();
      persistLiveSession();
    },
    toggleCheckedPrepItem(ingredient, checked) {
      checkedPrep = checked
        ? [...checkedPrep.filter((item) => item !== ingredient), ingredient]
        : checkedPrep.filter((item) => item !== ingredient);
      notify();
      persistLiveSession();
    },
    setDelayOpen(open) {
      if (delayOpen === open) return;
      delayOpen = open;
      notify();
    },
    setDelayMinutes(minutes) {
      if (delayMinutes === minutes) return;
      delayMinutes = minutes;
      notify();
    },
    setSpeed(speed) {
      clock.setSpeed(speed);
    },
    dismissCatchUp() {
      if (catchUpPhases.length === 0) return;
      catchUpPhases = [];
      notify();
    },
    toggleRun,
    applyDelay,
    resetClock,
    scrub,
    toggleDishMode,
    hydrateSavedDinner,
    restoreSavedDinner,
    syncOnWake,
    connect,
    dispose() {
      disposed = true;
      connected = false;
      detachClockListeners();
      unsubWake?.();
      unsubWake = null;
    },
  };
}
