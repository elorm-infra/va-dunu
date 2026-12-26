import { createContext, useContext } from 'react';

export interface ToastAction {
  label: string;
  onPress: () => void;
}

export interface ToastOptions {
  message: string;
  action?: ToastAction;
  bottomOffset?: number;
  durationMs?: number;
}

export interface ToastContextValue {
  showToast: (input: string | ToastOptions) => void;
  dismissToast: () => void;
}

export const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
  dismissToast: () => {},
});

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}
