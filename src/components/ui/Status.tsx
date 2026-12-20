import type { HTMLAttributes, ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, XCircle } from 'lucide-react';

export type StatusTone = 'neutral' | 'success' | 'warning' | 'error';

export interface StatusProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  title: ReactNode;
  detail?: ReactNode;
  tone?: StatusTone;
}

const ICONS = {
  neutral: Info,
  success: CheckCircle2,
  warning: AlertCircle,
  error: XCircle,
} as const;

/**
 * Tinted semantic callout with leading 3px accent bar, non-color-only icon,
 * and automatic `role="alert"` (error) or `role="status"` (other tones).
 */
export function Status({
  title,
  detail,
  tone = 'neutral',
  role,
  className,
  ...rest
}: StatusProps) {
  const Icon = ICONS[tone];
  const resolvedRole = role ?? (tone === 'error' ? 'alert' : 'status');
  const classes = ['va-status', `va-status--${tone}`, className ?? '']
    .filter(Boolean)
    .join(' ');

  return (
    <div role={resolvedRole} className={classes} {...rest}>
      <Icon size={18} className="va-status__icon" aria-hidden="true" />
      <div className="va-status__body">
        <p className="va-status__title">{title}</p>
        {detail ? <p className="va-status__detail">{detail}</p> : null}
      </div>
    </div>
  );
}
