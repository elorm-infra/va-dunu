import type { HTMLAttributes, ReactNode } from 'react';

export type BadgeTone =
  | 'neutral'
  | 'fresh'
  | 'fire'
  | 'danger'
  | 'accent'
  | 'gold'
  | 'clay'
  | 'forest';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  label?: string;
  tone?: BadgeTone;
  icon?: ReactNode;
  children?: ReactNode;
}

/**
 * Semantic status pill with 13px caption floor and >= 4.5:1 AA token pairs.
 */
export function Badge({
  label,
  tone = 'neutral',
  icon,
  className,
  children,
  ...rest
}: BadgeProps) {
  const classes = ['va-badge', `va-badge--${tone}`, className ?? '']
    .filter(Boolean)
    .join(' ');

  return (
    <span className={classes} {...rest}>
      {icon}
      {label ?? children}
    </span>
  );
}
