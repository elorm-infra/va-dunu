import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { PANTRY_INGREDIENTS } from '../data/pantryAndTechniques';
import { ModalDialog } from './ui';
import './PrekeseSubstitutions.css';

const prekese = PANTRY_INGREDIENTS.find(({ id }) => id === 'VD-I005');

export function PrekeseSubstitutions() {
  const [open, setOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const dialogId = useId();
  const headingId = useId();
  const guideId = useId();

  if (!prekese) return null;
  const { preferred, acceptable, emergency } = prekese.substitutions;

  return (
    <div className="prekese-swap">
      <button
        type="button"
        className="btn-secondary prekese-swap-trigger"
        aria-haspopup="dialog"
        aria-controls={dialogId}
        onClick={() => setOpen(true)}
      >
        Can’t find prekese?
      </button>
      <ModalDialog
        open={open}
        onClose={() => setOpen(false)}
        keepMounted
        initialFocusRef={headingRef}
        fallbackFocusSelector=".prekese-swap-trigger"
        id={dialogId}
        className="prekese-swap-dialog"
        aria-labelledby={headingId}
        aria-describedby={guideId}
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
          type="button"
          className="btn-secondary prekese-swap-close"
          onClick={() => flushSync(() => setOpen(false))}
        >
          Close substitutions
        </button>
      </ModalDialog>
    </div>
  );
}
