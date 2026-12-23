import { useLayoutEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';

const FOCUSABLE = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex], [contenteditable="true"]';
const BAG_OPENER = '[data-bag-target="true"]';

export function canFocus(element: HTMLElement | null): element is HTMLElement {
  return Boolean(element?.isConnected &&
    !element.matches(':disabled') &&
    !element.closest('[hidden], [inert], [aria-hidden="true"]') &&
    element.getClientRects().length &&
    getComputedStyle(element).visibility !== 'hidden');
}

/** Use a native modal to make the page inert, and own the edge cases around focus. */
export function useModalFocus(open: boolean, onClose: () => void, fallbackSelector = BAG_OPENER) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    const active = document.activeElement;
    const opener = active instanceof HTMLElement && active !== document.body ? active : null;
    dialog.showModal();
    closeButtonRef.current?.focus({ preventScroll: true });

    return () => {
      if (dialog.open) dialog.close();
      // During drawer → grocery, wait for the next dialog to open before trying
      // to restore focus. Never draw focus out of the newly opened top layer.
      queueMicrotask(() => {
        if (document.querySelector('dialog[open]')) return;
        const fallback = [...document.querySelectorAll<HTMLElement>(fallbackSelector)].find(canFocus);
        if (canFocus(opener)) opener.focus({ preventScroll: true });
        else if (fallback) fallback.focus({ preventScroll: true });
      });
    };
  }, [fallbackSelector, open]);

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab' || event.defaultPrevented) return;
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE))
      .filter((control) => control.tabIndex >= 0 && canFocus(control));
    const index = controls.findIndex((control) => control === document.activeElement);
    if (index < 0 || (event.shiftKey ? index === 0 : index === controls.length - 1)) {
      event.preventDefault();
      (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
    }
  };

  return { dialogRef, closeButtonRef, onKeyDown };
}
