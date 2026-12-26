import { useLayoutEffect, useRef } from 'react';
import type { KeyboardEvent, RefObject } from 'react';

const FOCUSABLE = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex], [contenteditable="true"]';
const BAG_OPENER = '[data-bag-target="true"]';

export interface UseModalFocusOptions {
  fallbackSelector?: string;
  initialFocusRef?: RefObject<HTMLElement | null>;
  shouldRestoreFocus?: () => boolean;
  suppressCommandPalette?: boolean;
  dismissible?: boolean;
}

export function canFocus(element: HTMLElement | null): element is HTMLElement {
  return Boolean(element?.isConnected &&
    !element.matches(':disabled') &&
    !element.closest('[hidden], [inert], [aria-hidden="true"]') &&
    element.getClientRects().length &&
    getComputedStyle(element).visibility !== 'hidden');
}

function findFallback(selector: string): HTMLElement | undefined {
  for (const part of selector.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const match = [...document.querySelectorAll<HTMLElement>(trimmed)].find(canFocus);
    if (match) return match;
  }
  return undefined;
}

/** Use a native modal to make the page inert, and own the edge cases around focus. */
export function useModalFocus(
  open: boolean,
  onClose: () => void,
  optionsOrFallback: string | UseModalFocusOptions = BAG_OPENER,
) {
  const options: UseModalFocusOptions = typeof optionsOrFallback === 'string'
    ? { fallbackSelector: optionsOrFallback }
    : optionsOrFallback;
  const {
    fallbackSelector = BAG_OPENER,
    initialFocusRef,
    shouldRestoreFocus,
    suppressCommandPalette = true,
    dismissible = true,
  } = options;

  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const fallbackSelectorRef = useRef(fallbackSelector);
  const initialFocusRefHolder = useRef(initialFocusRef);
  const shouldRestoreFocusRef = useRef(shouldRestoreFocus);

  useLayoutEffect(() => {
    fallbackSelectorRef.current = fallbackSelector;
    initialFocusRefHolder.current = initialFocusRef;
    shouldRestoreFocusRef.current = shouldRestoreFocus;
  });

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) {
      if (!open) openerRef.current = null;
      return;
    }
    if (!openerRef.current) {
      const active = document.activeElement;
      if (
        active instanceof HTMLElement &&
        active !== document.body &&
        active !== document.documentElement &&
        !dialog.contains(active)
      ) {
        openerRef.current = active;
      }
    }
    if (!dialog.open) dialog.showModal();
    const initialTarget = initialFocusRefHolder.current?.current ?? closeButtonRef.current;
    initialTarget?.focus({ preventScroll: true });

    return () => {
      const opener = openerRef.current;
      if (dialog.open) {
        dialog.close();
        if (opener && document.activeElement === opener) {
          opener.blur();
        }
      }
      // During drawer → grocery, wait for the next dialog to open before trying
      // to restore focus. Never draw focus out of the newly opened top layer.
      queueMicrotask(() => {
        if (document.querySelector('dialog[open]')) return;
        openerRef.current = null;
        if (shouldRestoreFocusRef.current && !shouldRestoreFocusRef.current()) return;
        const focused = document.activeElement;
        if (
          focused &&
          focused !== document.body &&
          focused !== document.documentElement &&
          focused !== opener &&
          !dialog.contains(focused)
        ) {
          return;
        }
        if (canFocus(opener)) opener.focus({ preventScroll: true });
        else {
          const fallback = findFallback(fallbackSelectorRef.current);
          if (fallback) fallback.focus({ preventScroll: true });
        }
      });
    };
  }, [open]);

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (suppressCommandPalette && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      if (dismissible) onClose();
      return;
    }
    if (event.key !== 'Tab' || event.defaultPrevented) return;
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE))
      .filter((control) => control.tabIndex >= 0 && canFocus(control));
    if (controls.length === 0) {
      event.preventDefault();
      return;
    }
    const active = document.activeElement;
    const index = controls.findIndex((control) => control === active);
    // Preserve native DOM tab order when focus sits on a programmatically focused heading (tabIndex={-1}).
    if (index < 0 && active && event.currentTarget.contains(active) && active !== event.currentTarget) {
      const preceding = controls.filter((control) =>
        Boolean(active.compareDocumentPosition(control) & Node.DOCUMENT_POSITION_PRECEDING)
      );
      const next = event.shiftKey
        ? preceding.at(-1) ?? controls.at(-1)
        : controls[preceding.length] ?? controls[0];
      if (next) {
        event.preventDefault();
        next.focus();
      }
    } else if (index < 0 || (event.shiftKey ? index === 0 : index === controls.length - 1)) {
      event.preventDefault();
      (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
    }
  };

  return { dialogRef, closeButtonRef, onKeyDown };
}
