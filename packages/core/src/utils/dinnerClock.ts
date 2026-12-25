export type ClockSpeed = 1 | 30 | 120;

export interface ClockReading {
  remainingSeconds: number;
  running: boolean;
  speed: ClockSpeed;
}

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
export function subscribeDinnerClockControls(
  clock: DinnerClock,
  listener: () => void,
  active = true,
): () => void {
  if (!active) return () => {};
  let prev = getDinnerClockControlState(clock);
  return clock.subscribe(() => {
    const next = getDinnerClockControlState(clock);
    if (next !== prev) {
      prev = next;
      listener();
    }
  });
}

/** A timestamp keeps the countdown accurate when a phone or browser suspends its ticker. */
export class DinnerClock {
  private remainingMs: number;
  private startedAt: number | null = null;
  private reading: ClockReading;
  private listeners = new Set<() => void>();
  private interval?: ReturnType<typeof setInterval>;

  private readonly totalSeconds: number;
  private readonly now: () => number;

  constructor(totalSeconds: number, now = Date.now) {
    this.totalSeconds = totalSeconds;
    this.now = now;
    this.remainingMs = totalSeconds * 1000;
    this.reading = { remainingSeconds: totalSeconds, running: false, speed: 1 };
  }

  getSnapshot = () => this.reading;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    this.updateTicker();
    return () => {
      this.listeners.delete(listener);
      this.updateTicker();
    };
  };

  private currentMs() {
    if (this.startedAt === null) return this.remainingMs;
    const now = this.now();
    const elapsedMs = Math.max(0, now - this.startedAt);
    const nextMs = Math.max(0, this.remainingMs - elapsedMs * this.reading.speed);
    this.remainingMs = nextMs;
    this.startedAt = now;
    return nextMs;
  }

  sync() {
    this.publish();
  }

  private publish(speed = this.reading.speed) {
    const ms = this.currentMs();
    if (ms === 0) {
      this.startedAt = null;
      this.remainingMs = 0;
    }
    const remainingSeconds = Math.ceil(ms / 1000);
    const running = this.startedAt !== null;
    if (remainingSeconds !== this.reading.remainingSeconds || running !== this.reading.running || speed !== this.reading.speed) {
      this.reading = { remainingSeconds, running, speed };
      for (const listener of this.listeners) listener();
    }
    this.updateTicker();
  }

  private updateTicker() {
    if (this.listeners.size && this.startedAt !== null) {
      this.interval ??= setInterval(() => this.publish(), 250);
    } else {
      clearInterval(this.interval);
      this.interval = undefined;
    }
  }

  toggle() {
    if (this.startedAt === null) {
      if (this.remainingMs === 0) this.remainingMs = this.totalSeconds * 1000;
      this.startedAt = this.now();
    } else {
      this.remainingMs = this.currentMs();
      this.startedAt = null;
    }
    this.publish();
  }

  reset() {
    this.startedAt = null;
    this.remainingMs = this.totalSeconds * 1000;
    this.publish(1);
  }

  setSpeed(speed: ClockSpeed) {
    this.remainingMs = this.currentMs();
    if (this.startedAt !== null) this.startedAt = this.now();
    this.publish(speed);
  }

  seek(seconds: number) {
    this.remainingMs = Math.min(this.totalSeconds, Math.max(0, seconds)) * 1000;
    if (this.startedAt !== null) this.startedAt = this.now();
    this.publish();
  }
}
