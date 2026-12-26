import { useId, useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

export interface TabOption<T extends string> {
  value: T;
  label: ReactNode;
  id?: string;
  panelId?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

type TabListLabelProps =
  | { ariaLabel: string; ariaLabelledBy?: never }
  | { ariaLabelledBy: string; ariaLabel?: never };

export type TabListProps<T extends string> = TabListLabelProps & {
  tabs: readonly TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  variant?: 'strip' | 'segmented';
  idPrefix?: string;
  className?: string;
  tabClassName?: string;
};

export function TabList<T extends string>({
  tabs,
  value,
  onChange,
  variant = 'strip',
  idPrefix,
  className,
  tabClassName,
  ariaLabel,
  ariaLabelledBy,
}: TabListProps<T>) {
  const autoId = useId();
  const prefix = idPrefix ?? autoId;
  const tabRefs = useRef<Partial<Record<T, HTMLButtonElement | null>>>({});

  const baseListClass = variant === 'segmented' ? 'segmented-control' : 'tab-strip';
  const baseTabClass = variant === 'segmented' ? 'segmented-option' : 'tab-item';
  const listClassName = [baseListClass, className].filter(Boolean).join(' ');

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const count = tabs.length;
    if (count === 0) return;

    const enabledIndices: number[] = [];
    for (let i = 0; i < count; i += 1) {
      if (!tabs[i].disabled) enabledIndices.push(i);
    }
    if (enabledIndices.length === 0) return;

    const currentPos = enabledIndices.indexOf(currentIndex);
    let nextIndex = -1;

    if (event.key === 'ArrowRight') {
      const nextPos = currentPos < 0 ? 0 : (currentPos + 1) % enabledIndices.length;
      nextIndex = enabledIndices[nextPos];
    } else if (event.key === 'ArrowLeft') {
      const prevPos =
        currentPos < 0
          ? enabledIndices.length - 1
          : (currentPos + enabledIndices.length - 1) % enabledIndices.length;
      nextIndex = enabledIndices[prevPos];
    } else if (event.key === 'Home') {
      nextIndex = enabledIndices[0];
    } else if (event.key === 'End') {
      nextIndex = enabledIndices[enabledIndices.length - 1];
    }

    if (nextIndex < 0) return;
    event.preventDefault();
    const nextTab = tabs[nextIndex];
    onChange(nextTab.value);
    tabRefs.current[nextTab.value]?.focus();
  };

  return (
    <div
      role="tablist"
      className={listClassName}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
    >
      {tabs.map((tab, index) => {
        const selected = tab.value === value;
        const tabId = tab.id ?? `${prefix}-tab-${tab.value}`;
        const buttonClassName = [baseTabClass, selected ? 'active' : '', tabClassName]
          .filter(Boolean)
          .join(' ');

        return (
          <button
            key={tab.value}
            ref={(el) => {
              tabRefs.current[tab.value] = el;
            }}
            id={tabId}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={tab.panelId}
            aria-label={tab.ariaLabel}
            tabIndex={selected ? 0 : -1}
            disabled={tab.disabled}
            className={buttonClassName}
            onClick={() => onChange(tab.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
