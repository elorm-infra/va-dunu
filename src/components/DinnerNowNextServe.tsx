import { useEffect, useId, useRef } from 'react';
import { formatTimerSeconds } from '@va-dunu/core';
import type { ScheduledPhase } from '@va-dunu/core';
import { useStatusAnnouncer } from '../utils/useStatusAnnouncer';
import { FormField } from './ui/FormField';
import { StatusNotice } from './ui/StatusNotice';
import './DinnerNowNextServe.css';

type DelayMinutes = 5 | 10 | 15;

interface DinnerNowNextServeProps {
  now: ScheduledPhase[];
  next: ScheduledPhase[];
  remainingSeconds: number;
  status: 'running' | 'paused' | 'finished';
  serveLabel: string;
  proposedServeLabel: string | null;
  delayMinutes: DelayMinutes;
  onDelayMinutesChange: (minutes: DelayMinutes) => void;
  onOpenDelay: () => void;
  onCancelDelay: () => void;
  onConfirmDelay: () => void;
  onInspect: (phase: ScheduledPhase) => void;
  announceCompletion?: boolean;
}

export function DinnerNowNextServe({
  now,
  next,
  remainingSeconds,
  status,
  serveLabel,
  proposedServeLabel,
  delayMinutes,
  onDelayMinutesChange,
  onOpenDelay,
  onCancelDelay,
  onConfirmDelay,
  onInspect,
  announceCompletion = true,
}: DinnerNowNextServeProps) {
  const delayId = useId();
  const delaySelectId = useId();
  const delayTrigger = useRef<HTMLButtonElement>(null);
  const { announce } = useStatusAnnouncer();
  const finished = status === 'finished';
  const wasFinishedRef = useRef(finished);
  const editingDelay = proposedServeLabel !== null && !finished;

  useEffect(() => {
    if (announceCompletion && finished && !wasFinishedRef.current) {
      announce('The schedule has ended. Check each dish before serving.', {
        dedupeKey: 'dinner-serving-window',
      });
    }
    wasFinishedRef.current = finished;
  }, [announceCompletion, finished, announce]);

  function closeDelay(action: () => void) {
    action();
    delayTrigger.current?.focus();
  }

  return (
    <section className="dinner-live-plan" aria-label="Live dinner plan">
      <section className="dinner-live-plan__card dinner-live-plan__now" aria-label="Now">
        <h2>Now</h2>
        {finished ? (
          <p>The schedule has ended.</p>
        ) : now.length === 0 ? (
          <p>No step scheduled right now.</p>
        ) : (
          <ul className="dinner-live-plan__steps">
            {now.map((phase) => (
              <li key={phase.id} className="dinner-live-plan__step">
                <p className="dinner-live-plan__dish">{phase.recipeTitle}</p>
                <h3>{phase.stepTitle}</h3>
                <p className="dinner-live-plan__instruction">{phase.instruction}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="dinner-live-plan__side">
        <section className="dinner-live-plan__card" aria-label="Next">
          <h2>Next</h2>
          {finished || next.length === 0 ? (
            <p>No upcoming steps.</p>
          ) : (
            <ol className="dinner-live-plan__steps">
              {next.map((phase) => (
                <li key={phase.id} className="dinner-live-plan__step">
                  <button
                    className="dinner-live-plan__inspect"
                    type="button"
                    onClick={() => onInspect(phase)}
                  >
                    <span className="dinner-live-plan__dish">{phase.recipeTitle}</span>{' '}
                    <span className="dinner-live-plan__step-title">{phase.stepTitle}</span>
                    <span className="sr-only">, inspect step</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className="dinner-live-plan__card" aria-label="Serve">
          <h2>Serve</h2>
          <p className="dinner-live-plan__serve-target">Planned serve time: <strong>{serveLabel}</strong></p>
          {finished ? (
            <p>The schedule has ended. Check each dish before serving.</p>
          ) : (
            <>
              <p className="dinner-live-plan__clock">
                <span role="timer" aria-label="Time to planned serve" aria-live="off" className="timer-type timer-type--compact">
                  {formatTimerSeconds(Math.max(0, remainingSeconds))}
                </span>
                <span className="dinner-live-plan__clock-label">
                  {status === 'paused' ? 'remaining · clock paused' : 'until planned serve'}
                </span>
              </p>
              <button
                ref={delayTrigger}
                type="button"
                className="btn-secondary dinner-live-plan__control"
                aria-expanded={editingDelay}
                aria-controls={delayId}
                onClick={() => {
                  if (editingDelay) onCancelDelay();
                  else onOpenDelay();
                }}
              >
                Running late?
              </button>
              <div id={delayId} hidden={!editingDelay} className="dinner-live-plan__delay">
                {editingDelay && (
                  <>
                    <FormField
                      id={delaySelectId}
                      label="Delay serve time"
                      helper="Shift the planned serve target in 5-minute increments."
                    >
                      <select
                        className="dinner-live-plan__control"
                        value={delayMinutes}
                        onChange={(event) => {
                          const minutes = Number(event.target.value);
                          if (minutes === 5 || minutes === 10 || minutes === 15) onDelayMinutesChange(minutes);
                        }}
                      >
                        <option value={5}>5 minutes</option>
                        <option value={10}>10 minutes</option>
                        <option value={15}>15 minutes</option>
                      </select>
                    </FormField>
                    <dl className="dinner-live-plan__delay-times" aria-live="polite">
                      <div><dt>Current serve target</dt><dd>{serveLabel}</dd></div>
                      <div><dt>Proposed serve target</dt><dd>{proposedServeLabel}</dd></div>
                    </dl>
                    <StatusNotice tone="warning" role="none">
                      Reminders pause until you resume. Time spent paused counts toward the new serve target.
                    </StatusNotice>
                    <div className="dinner-live-plan__actions">
                      <button type="button" className="btn-primary dinner-live-plan__control" onClick={() => closeDelay(onConfirmDelay)}>
                        Apply delay
                      </button>
                      <button type="button" className="btn-secondary dinner-live-plan__control" onClick={() => closeDelay(onCancelDelay)}>
                        Keep current plan
                      </button>
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </section>
  );
}
