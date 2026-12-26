import { useRef } from 'react';
import { ArrowRight, QrCode, X } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import './ShoppingDialogs.css';
import './LazyModalShell.css';
import './WebRecovery.css';
import { designFoundations } from '../../packages/core/src/design/tokens';

interface BoxScannerModalProps {
  helpHref: string;
  onClose: () => void;
  onBrowseKits: () => void;
}

export function BoxScannerModal({ helpHref, onClose, onBrowseKits }: BoxScannerModalProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  return (
    <ModalDialog
      open
      onClose={onClose}
      className="modal-backdrop va-dunu-shopping-dialog scanner-preview-dialog"
      backdrop="transparent"
      aria-labelledby="scanner-preview-title"
      aria-describedby="scanner-preview-description"
      initialFocusRef={closeButtonRef}
      fallbackSelector="[data-scanner-trigger], [data-search-trigger]"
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
    </ModalDialog>
  );
}
