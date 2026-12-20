export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  inverted?: boolean;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * Token-bound segmented selector with 44px minimum touch targets
 * and accessible pressed state semantics.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  inverted = false,
  ariaLabel,
  disabled = false,
  className,
}: SegmentedControlProps<T>) {
  const classes = [
    'va-segmented',
    inverted ? 'va-segmented--inverted' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div role="group" aria-label={ariaLabel} className={classes}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            className="va-segmented__option"
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
