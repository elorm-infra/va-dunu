import type { CSSProperties, ReactNode } from 'react';

export interface ToggleOption<T extends string | number> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
  title?: string;
  style?: CSSProperties;
}

type ToggleGroupLabelProps =
  | { ariaLabel: string; ariaLabelledBy?: never }
  | { ariaLabelledBy: string; ariaLabel?: never };

export type ToggleGroupProps<T extends string | number> = ToggleGroupLabelProps & {
  options: readonly ToggleOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  optionClassName?: string;
  activeClassName?: string;
};

export function ToggleGroup<T extends string | number>({
  options,
  value,
  onChange,
  className,
  optionClassName,
  activeClassName = 'active',
  ariaLabel,
  ariaLabelledBy,
}: ToggleGroupProps<T>) {
  return (
    <div
      role="group"
      className={className}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
    >
      {options.map((option) => {
        const selected = option.value === value;
        const buttonClassName = [optionClassName, selected ? activeClassName : '']
          .filter(Boolean)
          .join(' ') || undefined;

        return (
          <button
            key={String(option.value)}
            type="button"
            className={buttonClassName}
            aria-pressed={selected}
            disabled={option.disabled}
            title={option.title}
            style={option.style}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
