export function currentUrl(): string {
  return window.location.pathname + window.location.search + window.location.hash;
}

export function writeHistoryStateKey(key: string, value: unknown): boolean {
  try {
    const state: Record<string, unknown> = { ...window.history.state };
    if (value === null || value === undefined) {
      if (!Object.hasOwn(state, key)) return true;
      delete state[key];
    } else {
      state[key] = value;
    }
    window.history.replaceState(state, '');
    return true;
  } catch {
    return false;
  }
}

export function scheduleViewportClampedFocus(
  resolveTarget: () => HTMLElement | null,
): () => void {
  const frame = requestAnimationFrame(() => {
    const target = resolveTarget();
    if (!target) return;
    target.focus({ preventScroll: true });
    const bounds = target.getBoundingClientRect();
    if (bounds.top < window.innerHeight * 0.2 || bounds.bottom > window.innerHeight * 0.78) {
      target.scrollIntoView({ block: 'center' });
    }
  });
  return () => cancelAnimationFrame(frame);
}
