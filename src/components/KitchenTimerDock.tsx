import { useEffect, useRef, useState } from 'react';
import { BellRing, Pause, Play, RotateCcw, X } from 'lucide-react';
import {
  formatTimerRemainingForSpeech,
  nextWebTimerBoundaryMs,
  webTimerDisplaySeconds,
  type WebKitchenTimer,
} from '../utils/cookTimers';
import { formatTimerSeconds } from '../utils/formatters';
import { useListRemovalFocus } from '../utils/useListRemovalFocus';
import './KitchenTimers.css';

export interface KitchenTimerDockProps {
  timers: WebKitchenTimer[];
  onToggleTimer: (id: string) => void;
  onResetTimer: (id: string) => void;
  onRemoveTimer: (id: string) => void;
}

export function KitchenTimerDock({
  timers,
  onToggleTimer,
  onResetTimer,
  onRemoveTimer,
}: KitchenTimerDockProps) {
  const [now, setNow] = useState(Date.now);
  const timerDockRef = useRef<HTMLElement>(null);
  const { prepareRemoval: prepareTimerRemoval } = useListRemovalFocus({
    itemCount: timers.length,
    getItemTargets: () =>
      Array.from(timerDockRef.current?.querySelectorAll<HTMLElement>('button[aria-label="Dismiss timer"]') ?? []),
    getFallbackTargets: () => [document.getElementById('main-content')],
  });
  const hasRunningTimers = timers.some(
    (timer) => timer.running && !timer.completed && timer.deadlineAt !== null
  );

  useEffect(() => {
    if (!hasRunningTimers) return;
    let timeoutId: number | undefined;
    const schedule = () => {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      const delay = nextWebTimerBoundaryMs(timers, Date.now());
      if (delay === null) return;
      timeoutId = window.setTimeout(() => {
        setNow(Date.now());
        schedule();
      }, delay);
    };
    const resync = () => {
      setNow(Date.now());
      schedule();
    };
    schedule();
    window.addEventListener('pageshow', resync);
    window.addEventListener('focus', resync);
    document.addEventListener('visibilitychange', resync);
    return () => {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      window.removeEventListener('pageshow', resync);
      window.removeEventListener('focus', resync);
      document.removeEventListener('visibilitychange', resync);
    };
  }, [hasRunningTimers, timers]);

  if (timers.length === 0) return null;

  return (
    <aside ref={timerDockRef} className="timer-dock" aria-label="Active kitchen timers">
      {timers.map((timer, idx) => {
        const remainingSeconds = webTimerDisplaySeconds(timer, now);
        const state = timer.completed ? 'Done' : timer.running ? 'Running' : 'Paused';
        const elapsed = Math.min(1, Math.max(0, 1 - remainingSeconds / timer.totalSeconds));
        return (
          <div
            key={timer.id}
            className={`timer-card ${timer.completed ? 'completed' : ''}`}
            role="group"
            aria-label={timer.label}
            data-timer-state={state.toLowerCase()}
          >
            <div className="kitchen-timer-heading">
              <span className="kitchen-timer-label">{timer.label}</span>
              <span className="kitchen-timer-state">
                {timer.completed && <BellRing size={14} aria-hidden="true" />}
                {state}
              </span>
            </div>
            <div className="kitchen-timer-context">{timer.recipeTitle}</div>
            <div className="kitchen-timer-readout-row">
              <span
                role="timer"
                aria-label={`${timer.label}: ${formatTimerRemainingForSpeech(remainingSeconds)}`}
                aria-live="off"
                className="kitchen-timer-readout tabular"
              >
                <span aria-hidden="true">{formatTimerSeconds(remainingSeconds)}</span>
              </span>
              <div className="kitchen-timer-controls">
                {!timer.completed && (
                  <button
                    type="button"
                    className="icon-control kitchen-timer-control"
                    onClick={() => onToggleTimer(timer.id)}
                    aria-label={timer.running ? 'Pause timer' : 'Resume timer'}
                  >
                    {timer.running ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                  </button>
                )}
                <button
                  type="button"
                  className="icon-control kitchen-timer-control"
                  onClick={() => onResetTimer(timer.id)}
                  aria-label="Reset timer"
                >
                  <RotateCcw size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="icon-control kitchen-timer-control"
                  onClick={(event) => {
                    prepareTimerRemoval(
                      idx,
                      event.currentTarget.closest<HTMLElement>('.timer-card') ?? event.currentTarget
                    );
                    onRemoveTimer(timer.id);
                  }}
                  aria-label="Dismiss timer"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="kitchen-timer-track" aria-hidden="true">
              <span style={{ inlineSize: `${elapsed * 100}%` }} />
            </div>
            <div role="status" aria-atomic="true" className="kitchen-timer-finish">
              {timer.completed && (
                <>
                  <span className="sr-only">{timer.label} is done. </span>
                  Check the food before moving on.
                </>
              )}
            </div>
          </div>
        );
      })}
    </aside>
  );
}
