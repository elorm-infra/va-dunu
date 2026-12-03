import { useId, useRef } from 'react';
import { PANTRY_INGREDIENTS } from '../data/pantryAndTechniques';
import './PrekeseSubstitutions.css';

const prekese = PANTRY_INGREDIENTS.find(({ id }) => id === 'VD-I005');

export function PrekeseSubstitutions() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogId = useId();
  const headingId = useId();
  const guideId = useId();

  if (!prekese) return null;
  const { preferred, acceptable, emergency } = prekese.substitutions;

  return (
    <div className="prekese-swap">
      <button
        ref={triggerRef}
        type="button"
        className="btn-secondary prekese-swap-trigger"
        aria-haspopup="dialog"
        aria-controls={dialogId}
        onClick={() => {
          dialogRef.current?.showModal();
          headingRef.current?.focus({ preventScroll: true });
        }}
      >
        Can’t find prekese?
      </button>
      <dialog
        ref={dialogRef}
        id={dialogId}
        className="prekese-swap-dialog"
        aria-labelledby={headingId}
        aria-describedby={guideId}
        onClose={(event) => {
          const dialog = event.currentTarget;
          const doc = dialog.ownerDocument;
          const active = doc.activeElement;
          // Native close restores focus synchronously. The queued close event
          // is only a fallback if no other control or dialog has taken focus.
          if (doc.querySelector('dialog[open]')) return;
          if (active && active !== doc.body && active !== doc.documentElement && !dialog.contains(active)) return;
          triggerRef.current?.focus({ preventScroll: true });
        }}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
            event.preventDefault();
            event.stopPropagation();
          }
          // Close is the only interactive control in this dialog.
          if (event.key === 'Tab') {
            event.preventDefault();
            closeRef.current?.focus();
          }
        }}
      >
        <h2 ref={headingRef} id={headingId} tabIndex={-1}>Prekese substitutions</h2>
        <p id={guideId}>
          Prekese is optional in this Light Soup. These are Pantry suggestions; your recipe and grocery list stay as they are.
        </p>
        <dl>
          <div><dt>Preferred</dt><dd>{preferred}</dd></div>
          <div><dt>Closest substitute</dt><dd>{acceptable}</dd></div>
          <div><dt>Flavor echo only</dt><dd>{emergency}</dd></div>
        </dl>
        <p><strong>Using the whole pod:</strong> {prekese.workingNote}</p>
        <button
          ref={closeRef}
          type="button"
          className="btn-secondary prekese-swap-close"
          onClick={() => dialogRef.current?.close()}
        >
          Close substitutions
        </button>
      </dialog>
    </div>
  );
}
