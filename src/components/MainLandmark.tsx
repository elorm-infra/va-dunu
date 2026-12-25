import type { HTMLAttributes, ReactNode } from 'react';

export interface MainLandmarkProps
  extends Omit<HTMLAttributes<HTMLElement>, 'id' | 'role' | 'tabIndex'> {
  /**
   * When false, renders an inactive `<div>` without `id="main-content"` or `tabIndex={-1}`.
   * Defaults to true.
   */
  active?: boolean;
  /** Disallowed: `<main>` must keep its native landmark role. */
  role?: never;
  /** Disallowed: managed by `MainLandmark` (`id="main-content"` when active). */
  id?: never;
  /** Disallowed: managed by `MainLandmark` (`tabIndex={-1}` when active). */
  tabIndex?: never;
  children?: ReactNode;
  [key: `data-${string}`]: string | number | boolean | undefined;
}

export function MainLandmark({
  active = true,
  children,
  ...rest
}: MainLandmarkProps) {
  if (!active) {
    return <div {...rest}>{children}</div>;
  }

  return (
    <main id="main-content" tabIndex={-1} {...rest}>
      {children}
    </main>
  );
}
