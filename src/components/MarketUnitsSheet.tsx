import { Check, X } from 'lucide-react';
import { GLOBAL_HUBS } from '../data/commerce';
import { formatHubMetaLabel } from '../data/navigation';
import type { GlobalHubId } from '../types/cookbook';
import { useModalFocus } from '../utils/useModalFocus';
import './MarketUnitsSheet.css';

interface MarketUnitsSheetProps {
  open: boolean;
  hubId: GlobalHubId;
  onChangeHub: (hubId: GlobalHubId) => void;
  onClose: () => void;
}

export function MarketUnitsSheet({
  open,
  hubId,
  onChangeHub,
  onClose,
}: MarketUnitsSheetProps) {
  const { dialogRef, closeButtonRef, onKeyDown } = useModalFocus(
    open,
    onClose,
    '[data-market-trigger="true"]',
  );

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className="market-units-dialog"
      aria-labelledby="market-units-title"
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="market-units-panel">
        <div className="market-units-handle" aria-hidden="true" />
        <div className="market-units-head">
          <h2 id="market-units-title">Market &amp; units</h2>
          <button
            type="button"
            ref={closeButtonRef}
            className="market-units-close"
            onClick={onClose}
            aria-label="Close Market & units"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div
          className="market-units-list"
          role="radiogroup"
          aria-label="Select region and units"
        >
          {GLOBAL_HUBS.map((hub) => {
            const selected = hub.id === hubId;
            return (
              <button
                key={hub.id}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`market-units-option${selected ? ' selected' : ''}`}
                onClick={() => {
                  onChangeHub(hub.id);
                  onClose();
                }}
              >
                <span className="market-units-copy">
                  <strong className="market-units-name">{hub.name}</strong>
                  <span className="market-units-meta">{formatHubMetaLabel(hub)}</span>
                </span>
                {selected && (
                  <span className="market-units-check" aria-hidden="true">
                    <Check size={14} strokeWidth={2.5} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </dialog>
  );
}
