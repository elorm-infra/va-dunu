import type { HTMLAttributes, ReactNode } from 'react';

export interface ScrollableRegionProps
  extends Omit<HTMLAttributes<HTMLDivElement>, 'role' | 'tabIndex' | 'aria-label'> {
  label: string;
  /** Disallowed: `ScrollableRegion` always exposes `role="region"`. */
  role?: never;
  /** Disallowed: `ScrollableRegion` is always keyboard-focusable (`tabIndex={0}`). */
  tabIndex?: never;
  children?: ReactNode;
}

export function ScrollableRegion({
  label,
  children,
  ...rest
}: ScrollableRegionProps) {
  return (
    <div role="region" tabIndex={0} aria-label={label} {...rest}>
      {children}
    </div>
  );
}
