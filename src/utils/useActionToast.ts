import { createContext, useContext } from 'react';

export interface ActionToastAction {
  label: string;
  onClick: () => void;
}

export interface ActionToastOptions {
  message: string;
  action?: ActionToastAction;
  durationMs?: number;
}

export interface ActionToastContextValue {
  showToast: (input: string | ActionToastOptions) => void;
  dismissToast: () => void;
}

const NOOP_ACTION_TOAST: ActionToastContextValue = {
  showToast: () => {},
  dismissToast: () => {},
};

export const ActionToastContext = createContext<ActionToastContextValue>(NOOP_ACTION_TOAST);

export function useActionToast(): ActionToastContextValue {
  return useContext(ActionToastContext);
}
