import { useLayoutEffect, useRef } from 'react';
import type { DialogHTMLAttributes, KeyboardEvent, ReactNode, RefObject } from 'react';

const FOCUSABLE =
  'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex], [contenteditable="true"]';
const DEFAULT_FALLBACK_SELECTOR = '[data-bag-target="true"]';

function canFocus(element: HTMLElement | null): element is HTMLElement {
  return Boolean(
    element?.isConnected &&
      !element.matches(':disabled') &&
      !element.closest('[hidden], [inert], [aria-hidden="true"]') &&
      element.getClientRects().length &&
      getComputedStyle(element).visibility !== 'hidden',
  );
}

export interface ModalDialogProps
  extends Omit<DialogHTMLAttributes<HTMLDialogElement>, 'open'> {
  open: boolean;
  onClose: () => void;
  initialFocusRef?: RefObject<HTMLElement | null>;
  fallbackFocusSelector?: string;
  dismissOnBackdrop?: boolean;
  keepMounted?: boolean;
  dialogRef?: RefObject<HTMLDialogElement | null>;
  children: ReactNode;
}

/**
 * Shared accessible native `<dialog>` primitive for all Va Dunu web modals.
 * Consolidates `showModal()`, `onCancel`, backdrop click dismissal, Cmd/Ctrl+K
 * suppression, DOM-order-preserving Tab trapping, and microtask focus restoration.
 */
export function ModalDialog({
  open,
  onClose,
  initialFocusRef,
  fallbackFocusSelector = DEFAULT_FALLBACK_SELECTOR,
  dismissOnBackdrop = true,
  keepMounted = false,
  dialogRef,
  className,
  onKeyDown,
  onCancel,
  onClick,
  children,
  ...rest
}: ModalDialogProps) {
  const internalRef = useRef<HTMLDialogElement>(null);
  const resolvedRef = dialogRef ?? internalRef;

  useLayoutEffect(() => {
    const dialog = resolvedRef.current;
    if (!open || !dialog) return;
    const active = document.activeElement;
    const opener = active instanceof HTMLElement && active !== document.body ? active : null;
    if (!dialog.open) dialog.showModal();
    initialFocusRef?.current?.focus({ preventScroll: true });

    return () => {
      if (dialog.open) dialog.close();
      // Wait for any replacement dialog (e.g., drawer -> grocery) or explicit
      // focus handoff to settle before restoring focus to the opener.
      queueMicrotask(() => {
        if (document.querySelector('dialog[open]')) return;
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
        const fallback = fallbackFocusSelector
          ? [...document.querySelectorAll<HTMLElement>(fallbackFocusSelector)].find(canFocus)
          : null;
        if (canFocus(opener)) opener.focus({ preventScroll: true });
        else if (fallback) fallback.focus({ preventScroll: true });
      });
    };
  }, [fallbackFocusSelector, initialFocusRef, open, resolvedRef]);

  if (!open && !keepMounted) return null;

  const handleKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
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
    if (event.key === 'Tab' && !event.defaultPrevented) {
      const controls = Array.from(
        event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE),
      ).filter((control) => control.tabIndex >= 0 && canFocus(control));
      if (controls.length > 0) {
        const index = controls.findIndex((control) => control === document.activeElement);
        const active = document.activeElement;
        if (index < 0 && active && event.currentTarget.contains(active) && active !== event.currentTarget) {
          const preceding = controls.filter((element) =>
            Boolean(active.compareDocumentPosition(element) & Node.DOCUMENT_POSITION_PRECEDING),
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
      }
      return;
    }
    onKeyDown?.(event);
  };

  const classes = ['va-modal-dialog', className ?? ''].filter(Boolean).join(' ');

  return (
    <dialog
      ref={resolvedRef}
      className={classes}
      onKeyDown={handleKeyDown}
      onCancel={(event) => {
        event.preventDefault();
        onCancel?.(event);
        onClose();
      }}
      onClick={(event) => {
        onClick?.(event);
        if (dismissOnBackdrop && event.target === event.currentTarget) {
          onClose();
        }
      }}
      {...rest}
    >
      {children}
    </dialog>
  );
}
