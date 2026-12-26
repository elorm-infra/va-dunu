import { AlertTriangle } from 'lucide-react';
import { designFoundations } from '@va-dunu/core';
import './WebRecovery.css';

export interface StorageWarningBannerProps {
  message: string | null;
  onDismiss: () => void;
  inline?: boolean;
}

export function StorageWarningBanner({
  message,
  onDismiss,
  inline = false,
}: StorageWarningBannerProps) {
  if (!message) return null;

  const banner = (
    <div
      className={inline ? 'storage-warning-banner storage-warning-banner--inline' : 'storage-warning-banner'}
      role="alert"
    >
      <div className="storage-warning-body">
        <AlertTriangle
          size={designFoundations.icon.size.md}
          className="storage-warning-icon"
          aria-hidden="true"
        />
        <p className="storage-warning-text">{message}</p>
      </div>
      <button
        type="button"
        className="storage-warning-dismiss"
        onClick={onDismiss}
      >
        Dismiss
      </button>
    </div>
  );

  if (inline) {
    return banner;
  }

  return (
    <div className="storage-warning-region">
      <div className="container">{banner}</div>
    </div>
  );
}
