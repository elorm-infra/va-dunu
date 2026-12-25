export type SrOnlySeparator = ' for ' | ': ' | ' ';

export type NonEmptyContext<T extends string> = T extends '' ? never : T;

export interface SrOnlyContextProps<T extends string = string> {
  context: NonEmptyContext<T>;
  separator: SrOnlySeparator;
}

/**
 * Appends visually hidden item, dish, step, or product context after a control's
 * visible label so repeated card buttons and disclosures expose unique accessible
 * names while keeping the exact visible label at the start (WCAG 2.2 SC 2.5.3).
 */
export function SrOnlyContext<T extends string>({
  context,
  separator,
}: SrOnlyContextProps<T>) {
  const trimmed = context.trim();
  if (!trimmed) return null;
  return <span className="sr-only">{`${separator}${trimmed}`}</span>;
}
