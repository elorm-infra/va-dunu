import { forwardRef, type ButtonHTMLAttributes } from 'react';
import './Button.css';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'forest'
  | 'ghost'
  | 'danger'
  | 'dangerOutline';

export type ButtonSize = 'md' | 'sm';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  loading?: boolean;
}

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: 'va-btn--primary',
  secondary: 'va-btn--secondary',
  forest: 'va-btn--forest',
  ghost: 'va-btn--ghost',
  danger: 'va-btn--danger',
  dangerOutline: 'va-btn--danger-outline',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    fullWidth = false,
    loading = false,
    disabled = false,
    type = 'button',
    className,
    children,
    ...rest
  },
  ref,
) {
  const isDisabled = Boolean(disabled || loading);
  const rootClass = [
    'va-btn',
    VARIANT_CLASS[variant],
    `va-btn--${size}`,
    fullWidth ? 'va-btn--full' : undefined,
    loading ? 'va-btn--loading' : undefined,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      ref={ref}
      type={type}
      className={rootClass}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading && (
        <span className="va-btn__spinner" aria-hidden="true">
          <svg
            className="va-btn__spinner-icon"
            viewBox="0 0 24 24"
            fill="none"
            focusable="false"
            aria-hidden="true"
          >
            <circle
              className="va-btn__spinner-track"
              cx="12"
              cy="12"
              r="9"
              stroke="currentColor"
              strokeWidth="3"
            />
            <path
              className="va-btn__spinner-arc"
              d="M21 12a9 9 0 0 0-9-9"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
        </span>
      )}
      <span className="va-btn__label">{children}</span>
    </button>
  );
});
