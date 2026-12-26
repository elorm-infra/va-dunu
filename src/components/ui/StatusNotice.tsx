import { designFoundations } from '@va-dunu/core';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import './StatusNotice.css';

export type StatusNoticeTone = 'neutral' | 'success' | 'warning' | 'error';

export interface StatusNoticeProps {
  tone?: StatusNoticeTone;
  icon?: ReactNode;
  title?: ReactNode;
  detail?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
  children?: ReactNode;
  role?: 'status' | 'alert' | 'none';
  ariaLive?: 'polite' | 'assertive' | 'off';
  ariaAtomic?: boolean;
  className?: string;
  id?: string;
}

const TONE_ICONS = {
  neutral: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: XCircle,
} as const;

export function StatusNotice({
  tone = 'neutral',
  icon,
  title,
  detail,
  action,
  compact = false,
  children,
  role,
  ariaLive,
  ariaAtomic,
  className,
  id,
}: StatusNoticeProps) {
  const Icon = TONE_ICONS[tone];
  const resolvedRole = role ?? (tone === 'error' ? 'alert' : 'status');
  const rootClass = [
    'status-notice',
    `status-notice--${tone}`,
    compact ? 'status-notice--compact' : undefined,
    action ? 'status-notice--has-action' : undefined,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      id={id}
      className={rootClass}
      role={resolvedRole === 'none' ? undefined : resolvedRole}
      aria-live={ariaLive}
      aria-atomic={ariaAtomic}
    >
      <span className="status-notice__icon" aria-hidden="true">
        {icon ?? <Icon size={compact ? designFoundations.icon.size.md : designFoundations.icon.size.lg} />}
      </span>
      <div className="status-notice__body">
        {title !== undefined && <p className="status-notice__title">{title}</p>}
        {children !== undefined && <div className="status-notice__title">{children}</div>}
        {detail !== undefined && <p className="status-notice__detail">{detail}</p>}
      </div>
      {action !== undefined && <div className="status-notice__action">{action}</div>}
    </div>
  );
}
