import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { Check, X } from 'lucide-react';
import { designFoundations } from '@va-dunu/core';
import {
  ActionToastContext,
  type ActionToastAction,
  type ActionToastContextValue,
  type ActionToastOptions,
} from '../utils/useActionToast';
import { useStatusAnnouncer } from '../utils/useStatusAnnouncer';
import './ActionToast.css';

const DEFAULT_DURATION_MS = 3500;
const ACTION_DURATION_MS = 5000;
const MIN_RESUME_DURATION_MS = 1200;

interface ActiveToast {
  id: number;
  message: string;
  action?: ActionToastAction;
  durationMs: number;
}

export interface ActionToastProviderProps {
  children: ReactNode;
}

export function ActionToastProvider({ children }: ActionToastProviderProps) {
  const { announce } = useStatusAnnouncer();
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const seqRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startedAtRef = useRef(0);
  const remainingRef = useRef(0);
  const hoveredRef = useRef(false);
  const focusedRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const dismissToast = useCallback(() => {
    clearTimer();
    hoveredRef.current = false;
    focusedRef.current = false;
    setToast(null);
  }, [clearTimer]);

  const scheduleDismiss = useCallback(
    (id: number, delayMs: number) => {
      clearTimer();
      remainingRef.current = delayMs;
      startedAtRef.current = Date.now();
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        setToast((current) => (current?.id === id ? null : current));
      }, delayMs);
    },
    [clearTimer]
  );

  const pauseTimer = useCallback(() => {
    if (timerRef.current === null) return;
    const elapsed = Date.now() - startedAtRef.current;
    remainingRef.current = Math.max(MIN_RESUME_DURATION_MS, remainingRef.current - elapsed);
    clearTimer();
  }, [clearTimer]);

  const resumeTimer = useCallback(
    (id: number) => {
      if (hoveredRef.current || focusedRef.current) return;
      if (timerRef.current !== null) return;
      const delayMs = Math.max(MIN_RESUME_DURATION_MS, remainingRef.current);
      scheduleDismiss(id, delayMs);
    },
    [scheduleDismiss]
  );

  const showToast = useCallback(
    (input: string | ActionToastOptions) => {
      const options: ActionToastOptions = typeof input === 'string' ? { message: input } : input;
      const message = options.message.trim();
      if (!message) return;

      clearTimer();
      seqRef.current += 1;
      const id = seqRef.current;
      const durationMs =
        options.durationMs ?? (options.action ? ACTION_DURATION_MS : DEFAULT_DURATION_MS);

      hoveredRef.current = false;
      focusedRef.current = false;
      setToast({
        id,
        message,
        action: options.action,
        durationMs,
      });

      announce(message);
      scheduleDismiss(id, durationMs);
    },
    [announce, clearTimer, scheduleDismiss]
  );

  useEffect(() => clearTimer, [clearTimer]);

  const handlePointerEnter = useCallback(() => {
    hoveredRef.current = true;
    pauseTimer();
  }, [pauseTimer]);

  const handlePointerLeave = useCallback(() => {
    hoveredRef.current = false;
    if (toast) resumeTimer(toast.id);
  }, [resumeTimer, toast]);

  const handleFocusCapture = useCallback(() => {
    focusedRef.current = true;
    pauseTimer();
  }, [pauseTimer]);

  const handleBlurCapture = useCallback(
    (event: FocusEvent<HTMLDivElement>) => {
      const nextTarget = event.relatedTarget as Node | null;
      if (nextTarget && event.currentTarget.contains(nextTarget)) return;
      focusedRef.current = false;
      if (toast) resumeTimer(toast.id);
    },
    [resumeTimer, toast]
  );

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        dismissToast();
      }
    },
    [dismissToast]
  );

  const value = useMemo<ActionToastContextValue>(
    () => ({ showToast, dismissToast }),
    [showToast, dismissToast]
  );

  return (
    <ActionToastContext.Provider value={value}>
      {children}
      {toast && (
        <div className="action-toast-viewport" data-action-toast-viewport="true">
          <div
            key={toast.id}
            className="action-toast"
            data-action-toast="true"
            onPointerEnter={handlePointerEnter}
            onPointerLeave={handlePointerLeave}
            onFocusCapture={handleFocusCapture}
            onBlurCapture={handleBlurCapture}
            onKeyDown={handleKeyDown}
          >
            <span className="action-toast-icon" aria-hidden="true">
              <Check
                size={designFoundations.icon.size.sm}
                strokeWidth={designFoundations.icon.stroke.emphasis}
              />
            </span>
            <p className="action-toast-message">{toast.message}</p>
            {toast.action && (
              <button
                type="button"
                className="action-toast-action"
                onClick={() => {
                  const callback = toast.action?.onClick;
                  dismissToast();
                  callback?.();
                }}
              >
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              className="action-toast-dismiss"
              aria-label="Dismiss notification"
              onClick={dismissToast}
            >
              <X size={designFoundations.icon.size.md} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </ActionToastContext.Provider>
  );
}
