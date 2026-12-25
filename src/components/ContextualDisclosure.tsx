import type { ReactEventHandler, ReactNode } from 'react';
import { SrOnlyContext, type NonEmptyContext, type SrOnlySeparator } from './SrOnlyContext';

export interface ContextualDisclosureProps<T extends string = string> {
  summary: ReactNode;
  context: NonEmptyContext<T>;
  separator?: SrOnlySeparator;
  className?: string;
  summaryClassName?: string;
  open?: boolean;
  onToggle?: ReactEventHandler<HTMLDetailsElement>;
  children: ReactNode;
}

/**
 * Wraps native HTML <details> and <summary> elements and appends visually hidden
 * item context after all visible summary content so repeated disclosure controls
 * expose unique, label-preserving accessible names (WCAG 2.2 SC 2.4.6, 2.5.3, 4.1.2).
 */
export function ContextualDisclosure<T extends string>({
  summary,
  context,
  separator = ' for ',
  className,
  summaryClassName,
  open,
  onToggle,
  children,
}: ContextualDisclosureProps<T>) {
  return (
    <details className={className} open={open} onToggle={onToggle}>
      <summary className={summaryClassName}>
        {summary}
        <SrOnlyContext context={context} separator={separator} />
      </summary>
      {children}
    </details>
  );
}
