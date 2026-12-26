import { createContext, useContext } from 'react';
import type { ThemePreference } from '@va-dunu/core';

export const APPEARANCE_OPTIONS: readonly {
  value: ThemePreference;
  label: string;
}[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

export interface PreferencesSheetContextValue {
  openPreferences: () => void;
}

export const PreferencesSheetContext = createContext<PreferencesSheetContextValue | null>(null);

export function usePreferencesSheet(): PreferencesSheetContextValue {
  const ctx = useContext(PreferencesSheetContext);
  if (!ctx) {
    throw new Error('usePreferencesSheet must be used inside PreferencesSheetProvider');
  }
  return ctx;
}
