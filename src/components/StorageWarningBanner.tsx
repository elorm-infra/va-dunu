import { AlertTriangle } from 'lucide-react';
import { designFoundations } from '@va-dunu/core';
import { StatusNotice } from './ui/StatusNotice';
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
    <StatusNotice
      tone="warning"
      compact
      role="alert"
      className={inline ? 'storage-warning-banner storage-warning-banner--inline' : 'storage-warning-banner'}
      icon={
        <AlertTriangle
          size={designFoundations.icon.size.md}
          className="storage-warning-icon"
          aria-hidden="true"
        />
      }
      action={
        <button
          type="button"
          className="storage-warning-dismiss"
          onClick={onDismiss}
        >
          Dismiss
        </button>
      }
    >
      <p className="storage-warning-text">{message}</p>
    </StatusNotice>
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
