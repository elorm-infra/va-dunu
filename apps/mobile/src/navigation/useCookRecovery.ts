import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { emptyCookRecovery, readCookRecovery, type CookRecovery } from './cookRecovery';

const pending = new Map<string, Promise<void>>();

function enqueue(key: string, write: () => Promise<void>) {
  const next = (pending.get(key) || Promise.resolve()).then(write).catch(() => {});
  pending.set(key, next);
  void next.then(() => {
    if (pending.get(key) === next) pending.delete(key);
  });
  return next;
}

export function useCookRecovery(key: string, plan: string, durations: readonly number[]) {
  const [session, setSession] = useState<CookRecovery | null>(null);
  const current = useRef<CookRecovery | null>(null);
  useEffect(() => {
    let alive = true;
    void (async () => {
      await pending.get(key);
      let raw: string | null = null;
      try { raw = await AsyncStorage.getItem(key); } catch { /* This cook can still proceed. */ }
      if (!alive) return;
      const state = readCookRecovery(raw, plan, durations);
      current.current = state;
      setSession(state);
    })();
    return () => { alive = false; };
  }, [durations, key, plan]);

  const save = useCallback((update: (previous: CookRecovery) => CookRecovery) => {
    if (!current.current) return;
    const next = update(current.current);
    current.current = next;
    setSession(next);
    void enqueue(key, () => AsyncStorage.setItem(key, JSON.stringify({ version: 1, plan, ...next })));
  }, [key, plan]);

  const finish = useCallback(() => {
    current.current = emptyCookRecovery();
    return enqueue(key, () => AsyncStorage.removeItem(key));
  }, [key]);

  return { session, save, finish };
}
