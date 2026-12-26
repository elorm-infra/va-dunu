import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BellRing, ChevronDown, ChevronUp, Pause, Play, RotateCcw, X } from 'lucide-react';
import {
  designFoundations,
  formatTimerRemainingForSpeech,
  webTimerDisplaySeconds,
  type WebKitchenTimer,
} from '@va-dunu/core';
import { formatTimerSeconds } from '@va-dunu/core';
import { useListRemovalFocus } from '../utils/useListRemovalFocus';
import { canFocus } from '../utils/useModalFocus';
import { useWebTimerNow } from '../utils/useWebTimerClock';
import { useStatusAnnouncer } from '../utils/useStatusAnnouncer';
import { StatusNotice } from './ui/StatusNotice';
import './KitchenTimers.css';

export interface KitchenTimerDockProps {
  timers: WebKitchenTimer[];
  onToggleTimer: (id: string) => void;
  onResetTimer: (id: string) => void;
  onRemoveTimer: (id: string) => void;
}

type TimerActionVerb = 'Pause' | 'Resume' | 'Reset' | 'Dismiss';

function normalizeTimerLabel(label: string): string {
  return (label.trim().replace(/\s+/g, ' ') || 'Timer').toLowerCase();
}

function formatTimerActionLabel(
  action: TimerActionVerb,
  timer: WebKitchenTimer,
  hasDuplicateLabel: boolean,
): string {
  const label = timer.label.trim().replace(/\s+/g, ' ') || 'Timer';
  const recipeTitle = timer.recipeTitle.trim().replace(/\s+/g, ' ');
  const subject = hasDuplicateLabel && recipeTitle ? `${label} (${recipeTitle})` : label;
  if (/\btimer$/i.test(label)) {
    return `${action} ${subject}`;
  }
  return `${action} ${subject} timer`;
}

export function KitchenTimerDock({
  timers,
  onToggleTimer,
  onResetTimer,
  onRemoveTimer,
}: KitchenTimerDockProps) {
  const now = useWebTimerNow(timers);
  const { announce } = useStatusAnnouncer();
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const timerDockRef = useRef<HTMLElement>(null);
  const expandButtonRef = useRef<HTMLButtonElement>(null);
  const collapseButtonRef = useRef<HTMLButtonElement>(null);
  const pendingToggleFocusRef = useRef<'expand' | 'collapse' | null>(null);
  const previousTimersRef = useRef<WebKitchenTimer[]>(timers);
  const { prepareRemoval: prepareTimerRemoval } = useListRemovalFocus({
    itemCount: timers.length,
    getItemTargets: () =>
      Array.from(timerDockRef.current?.querySelectorAll<HTMLElement>('button[data-timer-dismiss="true"]') ?? []),
    getFallbackTargets: () => [document.getElementById('main-content')],
  });
  const isMobileExpanded = mobileExpanded && timers.length > 0;

  useLayoutEffect(() => {
    const rootStyle = document.documentElement.style;
    const dockEl = timerDockRef.current;
    if (timers.length === 0 || !dockEl) {
      rootStyle.removeProperty('--timer-dock-clearance');
      return;
    }

    let rafId: number | null = null;
    const updateTimerDockClearance = () => {
      const rect = dockEl.getBoundingClientRect();
      const clearance = Math.ceil(window.innerHeight - rect.top);
      if (rect.height > 0 && clearance > 0) {
        rootStyle.setProperty('--timer-dock-clearance', `${clearance}px`);
      }
    };

    const scheduleTimerDockMeasurement = () => {
      updateTimerDockClearance();
      if (typeof window.requestAnimationFrame === 'function') {
        if (rafId !== null) window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(() => {
          rafId = null;
          updateTimerDockClearance();
        });
      }
    };

    scheduleTimerDockMeasurement();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateTimerDockClearance) : null;
    ro?.observe(dockEl);
    window.addEventListener('resize', scheduleTimerDockMeasurement);
    window.addEventListener('orientationchange', scheduleTimerDockMeasurement);
    const visualViewport = window.visualViewport;
    visualViewport?.addEventListener('resize', scheduleTimerDockMeasurement);
    const screenOrientation = typeof screen !== 'undefined' ? screen.orientation : undefined;
    screenOrientation?.addEventListener?.('change', scheduleTimerDockMeasurement);

    return () => {
      if (rafId !== null && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
      ro?.disconnect();
      window.removeEventListener('resize', scheduleTimerDockMeasurement);
      window.removeEventListener('orientationchange', scheduleTimerDockMeasurement);
      visualViewport?.removeEventListener('resize', scheduleTimerDockMeasurement);
      screenOrientation?.removeEventListener?.('change', scheduleTimerDockMeasurement);
      rootStyle.removeProperty('--timer-dock-clearance');
    };
  }, [timers.length, isMobileExpanded]);

  useLayoutEffect(() => {
    const pending = pendingToggleFocusRef.current;
    if (!pending) return;
    pendingToggleFocusRef.current = null;
    if (document.querySelector('dialog[open]')) return;
    const target = pending === 'expand' ? collapseButtonRef.current : expandButtonRef.current;
    if (canFocus(target)) {
      target.focus({ preventScroll: true });
    }
  }, [isMobileExpanded]);

  useEffect(() => {
    const previousById = new Map(previousTimersRef.current.map((timer) => [timer.id, timer]));
    for (const timer of timers) {
      const prior = previousById.get(timer.id);
      if (timer.completed && prior && !prior.completed) {
        const label = timer.label.trim().replace(/\s+/g, ' ') || 'Timer';
        announce(`${label} is done. Check the food before moving on.`, {
          dedupeKey: `timer-complete:${timer.id}`,
        });
      }
    }
    previousTimersRef.current = timers;
  }, [timers, announce]);

  const primaryTimer =
    timers.find((t) => t.completed) ??
    timers.find((t) => t.running) ??
    timers[0];

  if (timers.length === 0 || !primaryTimer) return null;

  const labelCounts = new Map<string, number>();
  for (const timer of timers) {
    const key = normalizeTimerLabel(timer.label);
    labelCounts.set(key, (labelCounts.get(key) ?? 0) + 1);
  }
  const hasDuplicateTimerLabel = (timer: WebKitchenTimer) =>
    (labelCounts.get(normalizeTimerLabel(timer.label)) ?? 0) > 1;

  const handleExpand = () => {
    pendingToggleFocusRef.current = 'expand';
    setMobileExpanded(true);
  };

  const handleCollapse = () => {
    pendingToggleFocusRef.current = 'collapse';
    setMobileExpanded(false);
  };

  const primaryRemaining = webTimerDisplaySeconds(primaryTimer, now);
  const primaryHasDuplicateLabel = hasDuplicateTimerLabel(primaryTimer);

  return (
    <aside
      ref={timerDockRef}
      className={`timer-dock ${isMobileExpanded ? 'timer-dock--expanded' : 'timer-dock--collapsed'}`}
      data-expanded={isMobileExpanded ? 'true' : 'false'}
      aria-label="Active kitchen timers"
    >
      {!isMobileExpanded && (
        <div
          className={`timer-dock-pill ${primaryTimer.completed ? 'completed' : ''}`}
          data-timer-state={primaryTimer.completed ? 'done' : primaryTimer.running ? 'running' : 'paused'}
        >
          <button
            type="button"
            className="timer-dock-pill-main"
            aria-expanded={false}
            aria-label={`Expand ${primaryTimer.label} timer (${formatTimerRemainingForSpeech(primaryRemaining)})`}
            onClick={handleExpand}
          >
            <span className="timer-dock-pill-dot" aria-hidden="true" />
            <span className="timer-dock-pill-label">{primaryTimer.label}</span>
            {timers.length > 1 && (
              <span className="timer-dock-pill-count tabular">+{timers.length - 1}</span>
            )}
            <span className="timer-dock-pill-time tabular" aria-hidden="true">
              {formatTimerSeconds(primaryRemaining)}
            </span>
          </button>
          <div className="timer-dock-pill-actions">
            {!primaryTimer.completed && (
              <button
                type="button"
                className="timer-dock-pill-btn"
                onClick={() => onToggleTimer(primaryTimer.id)}
                aria-label={formatTimerActionLabel(
                  primaryTimer.running ? 'Pause' : 'Resume',
                  primaryTimer,
                  primaryHasDuplicateLabel,
                )}
              >
                {primaryTimer.running ? <Pause size={designFoundations.icon.size.md} aria-hidden="true" /> : <Play size={designFoundations.icon.size.md} aria-hidden="true" />}
              </button>
            )}
            <button
              ref={expandButtonRef}
              type="button"
              className="timer-dock-pill-btn"
              aria-expanded={false}
              aria-label="Expand kitchen timers"
              onClick={handleExpand}
            >
              <ChevronUp size={designFoundations.icon.size.md} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {isMobileExpanded && (
        <div className="timer-dock-mobile-bar">
          <span className="timer-dock-mobile-title">
            Kitchen timers ({timers.length})
          </span>
          <button
            ref={collapseButtonRef}
            type="button"
            className="timer-dock-pill-btn"
            aria-expanded={true}
            aria-label="Collapse kitchen timers"
            onClick={handleCollapse}
          >
            <ChevronDown size={designFoundations.icon.size.md} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="timer-dock-stack">
      {timers.map((timer, idx) => {
        const remainingSeconds = webTimerDisplaySeconds(timer, now);
        const state = timer.completed ? 'Done' : timer.running ? 'Running' : 'Paused';
        const elapsed = Math.min(1, Math.max(0, 1 - remainingSeconds / timer.totalSeconds));
        const hasDuplicateLabel = hasDuplicateTimerLabel(timer);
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
                {timer.completed && <BellRing size={designFoundations.icon.size.sm} aria-hidden="true" />}
                {state}
              </span>
            </div>
            <div className="kitchen-timer-context">{timer.recipeTitle}</div>
            <div className="kitchen-timer-readout-row">
              <span
                role="timer"
                aria-label={`${timer.label}: ${formatTimerRemainingForSpeech(remainingSeconds)}`}
                aria-live="off"
                className="kitchen-timer-readout timer-type"
              >
                <span aria-hidden="true">{formatTimerSeconds(remainingSeconds)}</span>
              </span>
              <div className="kitchen-timer-controls">
                {!timer.completed && (
                  <button
                    type="button"
                    className="icon-control kitchen-timer-control"
                    onClick={() => onToggleTimer(timer.id)}
                    aria-label={formatTimerActionLabel(
                      timer.running ? 'Pause' : 'Resume',
                      timer,
                      hasDuplicateLabel,
                    )}
                  >
                    {timer.running ? <Pause size={designFoundations.icon.size.md} aria-hidden="true" /> : <Play size={designFoundations.icon.size.md} aria-hidden="true" />}
                  </button>
                )}
                <button
                  type="button"
                  className="icon-control kitchen-timer-control"
                  onClick={() => onResetTimer(timer.id)}
                  aria-label={formatTimerActionLabel('Reset', timer, hasDuplicateLabel)}
                >
                  <RotateCcw size={designFoundations.icon.size.md} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="icon-control kitchen-timer-control"
                  data-timer-dismiss="true"
                  onClick={(event) => {
                    prepareTimerRemoval(
                      idx,
                      event.currentTarget.closest<HTMLElement>('.timer-card') ?? event.currentTarget
                    );
                    onRemoveTimer(timer.id);
                  }}
                  aria-label={formatTimerActionLabel('Dismiss', timer, hasDuplicateLabel)}
                >
                  <X size={designFoundations.icon.size.md} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="kitchen-timer-track" aria-hidden="true">
              <span style={{ inlineSize: `${elapsed * 100}%` }} />
            </div>
            <div className="kitchen-timer-finish">
              {timer.completed ? (
                <StatusNotice tone="warning" compact role="none">
                  Check the food before moving on.
                </StatusNotice>
              ) : null}
            </div>
          </div>
        );
      })}
      </div>
    </aside>
  );
}
