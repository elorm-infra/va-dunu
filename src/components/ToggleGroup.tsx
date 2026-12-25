import type { CSSProperties, MouseEvent, ReactNode } from 'react';

export interface ToggleOption<T extends string | number> {
  value: T;
  label: ReactNode;
  ariaLabel?: string;
  disabled?: boolean;
  title?: string;
  style?: CSSProperties;
}

type ToggleGroupLabelProps =
  | { ariaLabel: string; ariaLabelledBy?: never }
  | { ariaLabelledBy: string; ariaLabel?: never };

export type ToggleGroupProps<T extends string | number> = ToggleGroupLabelProps & {
  options: readonly ToggleOption<T>[];
  value: T | null | undefined;
  onChange: (value: T, event: MouseEvent<HTMLButtonElement>) => void;
  className?: string;
  optionClassName?: string;
  activeClassName?: string;
  style?: CSSProperties;
};

export function ToggleGroup<T extends string | number>({
  options,
  value,
  onChange,
  className,
  optionClassName,
  activeClassName = 'active',
  style,
  ariaLabel,
  ariaLabelledBy,
}: ToggleGroupProps<T>) {
  return (
    <div
      role="group"
      className={className}
      style={style}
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
            aria-label={option.ariaLabel}
            aria-pressed={selected}
            disabled={option.disabled}
            title={option.title}
            style={option.style}
            onClick={(event) => onChange(option.value, event)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
