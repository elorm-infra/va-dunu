import { useCallback } from 'react';
import type { KeyboardEvent, MouseEvent, ReactNode, RefObject } from 'react';
import { useModalFocus } from '../utils/useModalFocus';
import { LiveStatusRegion } from './LiveStatusRegion';
import './ModalDialog.css';

export type ModalBackdropVariant = 'scrim' | 'transparent' | 'fullscreen';

export interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  id?: string;
  className?: string;
  backdrop?: ModalBackdropVariant;
  closeOnBackdropClick?: boolean;
  dismissible?: boolean;
  suppressCommandPalette?: boolean;
  initialFocusRef?: RefObject<HTMLElement | null>;
  fallbackSelector?: string;
  shouldRestoreFocus?: () => boolean;
  dialogRef?: RefObject<HTMLDialogElement | null>;
  onKeyDown?: (event: KeyboardEvent<HTMLDialogElement>) => void;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
}

/** Shared native top-layer <dialog> primitive backed by useModalFocus. */
export function ModalDialog({
  open,
  onClose,
  children,
  id,
  className,
  backdrop = 'transparent',
  closeOnBackdropClick = true,
  dismissible = true,
  suppressCommandPalette = true,
  initialFocusRef,
  fallbackSelector,
  shouldRestoreFocus,
  dialogRef: externalDialogRef,
  onKeyDown: callerOnKeyDown,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
}: ModalDialogProps) {
  const { dialogRef, onKeyDown: hookOnKeyDown } = useModalFocus(open, onClose, {
    fallbackSelector,
    initialFocusRef,
    shouldRestoreFocus,
    suppressCommandPalette,
    dismissible,
  });

  const setDialogElement = useCallback(
    (node: HTMLDialogElement | null) => {
      dialogRef.current = node;
      if (externalDialogRef) {
        externalDialogRef.current = node;
      }
    },
    [dialogRef, externalDialogRef],
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    hookOnKeyDown(event);
    if (!event.defaultPrevented) {
      callerOnKeyDown?.(event);
    }
  };

  const handleClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (!closeOnBackdropClick || !dismissible) return;
    if (event.target !== event.currentTarget) return;
    if (backdrop === 'scrim') {
      const rect = event.currentTarget.getBoundingClientRect();
      const inside =
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom;
      if (inside) return;
    }
    onClose();
  };

  return (
    <dialog
      ref={setDialogElement}
      id={id}
      data-va-dunu-dialog=""
      data-backdrop={backdrop}
      className={className}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-describedby={ariaDescribedBy}
      onKeyDown={handleKeyDown}
      onCancel={(event) => {
        event.preventDefault();
        if (dismissible) onClose();
      }}
      onClick={handleClick}
    >
      {open ? <LiveStatusRegion>{children}</LiveStatusRegion> : null}
    </dialog>
  );
}
