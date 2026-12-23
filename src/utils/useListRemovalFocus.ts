import { useCallback, useLayoutEffect, useRef } from 'react';
import { canFocus } from './useModalFocus';

export interface UseListRemovalFocusOptions {
  /** Current number of rendered items in the removable list. */
  itemCount: number;
  /** Returns the ordered focusable controls for remaining list items after commit. */
  getItemTargets: () => Array<HTMLElement | null>;
  /** Returns ordered fallback targets (e.g. remaining item action or landmark) when no adjacent item target can receive focus. */
  getFallbackTargets?: () => Array<HTMLElement | null>;
}

interface PendingRemoval {
  index: number;
  previousCount: number;
}

/**
 * Restores keyboard focus after a removable list item unmounts so focus does not
 * drop to document.body (WCAG 2.2 SC 2.4.3 Focus Order).
 */
export function useListRemovalFocus({
  itemCount,
  getItemTargets,
  getFallbackTargets,
}: UseListRemovalFocusOptions) {
  const pendingRef = useRef<PendingRemoval | null>(null);
  const itemCountRef = useRef(itemCount);
  const callbacksRef = useRef({ getItemTargets, getFallbackTargets });

  useLayoutEffect(() => {
    itemCountRef.current = itemCount;
    callbacksRef.current = { getItemTargets, getFallbackTargets };
  });

  const prepareRemoval = useCallback((index: number, scope?: HTMLElement | null) => {
    const active = document.activeElement;
    if (!active || !scope || !scope.contains(active)) return;
    pendingRef.current = { index, previousCount: itemCountRef.current };
  }, []);

  useLayoutEffect(() => {
    const pending = pendingRef.current;
    if (!pending) return;
    pendingRef.current = null;
    if (itemCount >= pending.previousCount) return;
    if (document.querySelector('dialog[open]')) return;

    const targets = callbacksRef.current.getItemTargets();
    const sameIndexTarget = targets[pending.index] ?? null;
    if (canFocus(sameIndexTarget)) {
      sameIndexTarget.focus();
      return;
    }

    const previousIndexTarget = pending.index > 0 ? (targets[pending.index - 1] ?? null) : null;
    if (canFocus(previousIndexTarget)) {
      previousIndexTarget.focus();
      return;
    }

    const fallbacks = callbacksRef.current.getFallbackTargets?.() ?? [];
    for (const fallback of fallbacks) {
      if (canFocus(fallback)) {
        fallback.focus({ preventScroll: true });
        return;
      }
    }
  }, [itemCount]);

  return { prepareRemoval };
}
