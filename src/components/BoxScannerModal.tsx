import { ArrowRight, QrCode, X } from 'lucide-react';
import { useModalFocus } from '../utils/useModalFocus';
import './ShoppingDialogs.css';
import './WebRecovery.css';
import { designFoundations } from '../../packages/core/src/design/tokens';

interface BoxScannerModalProps {
  helpHref: string;
  onClose: () => void;
  onBrowseKits: () => void;
}

export function BoxScannerModal({ helpHref, onClose, onBrowseKits }: BoxScannerModalProps) {
  const { dialogRef, closeButtonRef, onKeyDown } = useModalFocus(
    true,
    onClose,
    '[data-scanner-trigger], [data-search-trigger]',
  );

  return (
    <dialog
      ref={dialogRef}
      className="modal-backdrop va-dunu-shopping-dialog scanner-preview-dialog"
      aria-labelledby="scanner-preview-title"
      aria-describedby="scanner-preview-description"
      onKeyDown={onKeyDown}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="modal-shell">
        <div className="modal-head">
          <span className="recovery-kicker"><QrCode size={designFoundations.icon.size.lg} aria-hidden="true" /> Kit lid scanner</span>
          <button type="button" className="icon-control" ref={closeButtonRef} onClick={onClose} aria-label="Close scanner">
            <X size={designFoundations.icon.size.lg} aria-hidden="true" />
          </button>
        </div>
        <h2 className="section-heading" id="scanner-preview-title">Lid verification isn’t open yet</h2>
        <p id="scanner-preview-description">
          You don’t need to scan a lid to see what’s inside a kit. Browse the kit previews instead.
        </p>
        <div className="recovery-actions">
          <button type="button" className="btn-primary" onClick={onBrowseKits}>
            Browse kit previews <ArrowRight size={designFoundations.icon.size.md} aria-hidden="true" />
          </button>
          <a className="btn-secondary" href={helpHref}>Preview help</a>
        </div>
      </div>
    </dialog>
  );
}
