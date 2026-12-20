import type { ComponentPropsWithoutRef, ElementType, ReactNode } from 'react';
import type { ElevationLevel } from '../../../packages/core/src/design/tokens';

export type CardTone = 'paper' | 'surface' | 'tinted' | 'forest';
export type CardPadding = 'none' | 'md' | 'lg' | 'xl';

export type CardProps<T extends ElementType = 'div'> = {
  as?: T;
  tone?: CardTone;
  elevation?: Exclude<ElevationLevel, 'sheet'>;
  padding?: CardPadding;
  className?: string;
  children?: ReactNode;
} & Omit<ComponentPropsWithoutRef<T>, 'as' | 'children' | 'className'>;

/**
 * Semantic surface container aligned with AdaptiveCard (`paper | surface | tinted | forest`).
 */
export function Card<T extends ElementType = 'div'>({
  as,
  tone = 'paper',
  elevation,
  padding = 'lg',
  className,
  children,
  ...rest
}: CardProps<T>) {
  const Component = as ?? 'div';
  const resolvedElevation = elevation ?? (tone === 'tinted' || tone === 'forest' ? 'flat' : 'raised');
  const classes = [
    'va-card',
    `va-card--${tone}`,
    `va-card--elevation-${resolvedElevation}`,
    `va-card--pad-${padding}`,
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Component className={classes} {...rest}>
      {children}
    </Component>
  );
}
