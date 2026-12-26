import { useEffect, useReducer } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { StatusNotice } from './ui/StatusNotice';
import './WebRecovery.css';
import { designFoundations } from '@va-dunu/core';

export interface RecoveryStatusState {
  offline: boolean;
  updateReady: boolean;
  dismissed: boolean;
}

export type RecoveryStatusAction =
  | { type: 'online' }
  | { type: 'offline' }
  | { type: 'controllerchange' }
  | { type: 'dismiss' };

export type ActiveRecoveryNotice = 'offline' | 'update' | null;

export function recoveryStatusReducer(
  state: RecoveryStatusState,
  action: RecoveryStatusAction,
): RecoveryStatusState {
  switch (action.type) {
    case 'offline':
      return { ...state, offline: true };
    case 'online':
      return { ...state, offline: false };
    case 'controllerchange':
      return { ...state, updateReady: true, dismissed: false };
    case 'dismiss':
      return { ...state, dismissed: true };
  }
}

export function getActiveRecoveryNotice(state: RecoveryStatusState): ActiveRecoveryNotice {
  if (state.offline) return 'offline';
  if (state.updateReady && !state.dismissed) return 'update';
  return null;
}

export interface WebRecoveryStatusProps {
  helpHref: string;
  initialUpdateReady?: boolean;
  onRefresh?: () => void;
}

export function WebRecoveryStatus({
  helpHref,
  initialUpdateReady = false,
  onRefresh,
}: WebRecoveryStatusProps) {
  const [state, dispatch] = useReducer(
    recoveryStatusReducer,
    initialUpdateReady,
    (updateReady): RecoveryStatusState => ({
      offline: typeof navigator !== 'undefined' && navigator.onLine === false,
      updateReady,
      dismissed: false,
    }),
  );

  useEffect(() => {
    const updateConnection = () => {
      dispatch({ type: navigator.onLine === false ? 'offline' : 'online' });
    };
    window.addEventListener('online', updateConnection);
    window.addEventListener('offline', updateConnection);
    const workers = navigator.serviceWorker;
    let controller = workers?.controller;
    const updateController = () => {
      const next = workers?.controller;
      if (controller && next && controller !== next) {
        dispatch({ type: 'controllerchange' });
      }
      controller = next;
    };
    workers?.addEventListener('controllerchange', updateController);
    return () => {
      window.removeEventListener('online', updateConnection);
      window.removeEventListener('offline', updateConnection);
      workers?.removeEventListener('controllerchange', updateController);
    };
  }, []);

  const activeNotice = getActiveRecoveryNotice(state);
  const handleRefresh = () => {
    if (onRefresh) {
      onRefresh();
    } else {
      window.location.reload();
    }
  };

  return (
    <div role="status" className="recovery-status">
      {activeNotice === 'offline' ? (
        <div className="recovery-status-banner">
          <StatusNotice
            tone="warning"
            compact
            role="none"
            icon={
              <span className="recovery-status-icon" aria-hidden="true">
                <WifiOff size={designFoundations.icon.size.md} aria-hidden="true" />
              </span>
            }
          >
            <p className="recovery-status-copy">
              <strong>You’re offline.</strong> Keep this tab open to continue. Some photos and audio may need a connection.
            </p>
          </StatusNotice>
        </div>
      ) : activeNotice === 'update' ? (
        <div className="recovery-status-banner">
          <StatusNotice
            tone="neutral"
            compact
            role="none"
            icon={
              <span className="recovery-status-icon" aria-hidden="true">
                <RefreshCw size={designFoundations.icon.size.md} aria-hidden="true" />
              </span>
            }
            action={
              <div className="recovery-status-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => dispatch({ type: 'dismiss' })}
                >
                  Later
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={handleRefresh}
                >
                  Refresh now
                </button>
              </div>
            }
          >
            <p className="recovery-status-copy">
              <strong>An update is ready.</strong> Keep cooking. Refresh this tab when you’re finished.{' '}
              <a className="recovery-status-link" href={helpHref + '#offline'}>About updates</a>
            </p>
          </StatusNotice>
        </div>
      ) : null}
    </div>
  );
}
