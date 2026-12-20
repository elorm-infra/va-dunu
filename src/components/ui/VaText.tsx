import type { ComponentPropsWithoutRef, ElementType, ReactNode } from 'react';
import type { TypographyRole } from '../../../packages/core/src/design/tokens';

export type { TypographyRole };

export type VaTextTone =
  | 'primary'
  | 'muted'
  | 'onForest'
  | 'onForestMuted'
  | 'accent'
  | 'accentInk'
  | 'accentOnForest'
  | 'measure'
  | 'measureOnForest'
  | 'fresh'
  | 'freshOnForest'
  | 'fire'
  | 'fireOnForest'
  | 'danger'
  | 'dangerOnForest'
  | 'clay'
  | 'gold'
  | 'goldOnForest';

export type VaTextProps<T extends ElementType = 'p'> = {
  as?: T;
  role?: TypographyRole;
  tone?: VaTextTone;
  tabular?: boolean;
  align?: 'left' | 'center' | 'right';
  className?: string;
  children?: ReactNode;
} & Omit<ComponentPropsWithoutRef<T>, 'as' | 'role' | 'children' | 'className'>;

/**
 * Canonical editorial typography primitive for Va Dunu ("Accra Atelier").
 * Binds exclusively to CSS custom properties in src/styles/tokens.css
 * (Bricolage Grotesque + Plus Jakarta Sans, 13px caption floor, tabular-nums).
 */
export function VaText<T extends ElementType = 'p'>({
  as,
  role = 'body',
  tone = 'primary',
  tabular,
  align,
  className,
  children,
  ...rest
}: VaTextProps<T>) {
  const Component = as ?? 'p';
  const classes = [
    'va-text',
    `va-text--${role}`,
    `va-text--tone-${tone}`,
    tabular ? 'va-text--tabular' : '',
    align ? `va-text--align-${align}` : '',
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
