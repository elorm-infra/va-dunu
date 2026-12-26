import type { MouseEvent, ReactNode } from 'react';
import './SubNav.css';

export interface SubNavItem<T extends string> {
  value: T;
  label: ReactNode;
  href: string;
  ariaLabel?: string;
}

type SubNavLabelProps =
  | { ariaLabel: string; ariaLabelledBy?: never }
  | { ariaLabelledBy: string; ariaLabel?: never };

export type SubNavProps<T extends string> = SubNavLabelProps & {
  items: readonly SubNavItem<T>[];
  activeValue: T;
  onSelect?: (value: T, event: MouseEvent<HTMLAnchorElement>) => void;
  className?: string;
};

export function SubNav<T extends string>({
  items,
  activeValue,
  onSelect,
  className,
  ariaLabel,
  ariaLabelledBy,
}: SubNavProps<T>) {
  const navClassName = ['sub-nav', className].filter(Boolean).join(' ');

  return (
    <nav className={navClassName} aria-label={ariaLabel} aria-labelledby={ariaLabelledBy}>
      {items.map((item) => {
        const current = item.value === activeValue;
        return (
          <a
            key={item.value}
            href={item.href}
            className={`sub-nav-link${current ? ' is-current' : ''}`}
            aria-current={current ? 'page' : undefined}
            aria-label={item.ariaLabel}
            onClick={(event) => {
              if (!onSelect) return;
              if (
                event.button !== 0 ||
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey
              ) {
                return;
              }
              event.preventDefault();
              onSelect(item.value, event);
            }}
          >
            {item.label}
          </a>
        );
      })}
    </nav>
  );
}
