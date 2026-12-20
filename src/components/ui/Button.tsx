import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'forest' | 'ghost';
export type ButtonSize = 'md' | 'sm';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  loading?: boolean;
  align?: 'center' | 'left';
  icon?: ReactNode;
  trailingIcon?: ReactNode;
  ref?: Ref<HTMLButtonElement>;
}

/**
 * Token-bound web button primitive with 44px minimum tap target,
 * semantic Accra Atelier variants, and consistent keyboard focus ring.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  loading = false,
  align = 'center',
  icon,
  trailingIcon,
  type = 'button',
  disabled,
  className,
  children,
  ref,
  ...rest
}: ButtonProps) {
  const isDisabled = Boolean(disabled || loading);
  const classes = [
    'va-btn',
    `va-btn--${variant}`,
    size === 'sm' ? 'va-btn--sm' : '',
    fullWidth ? 'va-btn--full' : '',
    align === 'left' ? 'va-btn--align-left' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={classes}
      {...rest}
    >
      {icon}
      {children}
      {trailingIcon}
    </button>
  );
}
