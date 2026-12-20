import { useId } from 'react';
import { Minus, Plus } from 'lucide-react';
import { VaText } from './VaText';

export interface StepperProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (next: number) => void;
  label?: string;
  unitLabel?: string;
  formatValue?: (n: number) => string;
  forest?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * Accessible numeric stepper with 44px tap targets and tabular-nums readout.
 */
export function Stepper({
  value,
  min,
  max,
  step = 1,
  onChange,
  label,
  unitLabel,
  formatValue,
  forest = false,
  disabled = false,
  className,
}: StepperProps) {
  const labelId = useId();
  const canDec = !disabled && value > min;
  const canInc = !disabled && value < max;
  const targetName = label ?? unitLabel ?? 'value';
  const formatted = formatValue
    ? formatValue(value)
    : unitLabel
      ? `${value} ${unitLabel}`
      : String(value);

  const classes = [
    'va-stepper',
    forest ? 'va-stepper--forest' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classes}>
      {label ? (
        <VaText
          as="span"
          id={labelId}
          role="label"
          tone={forest ? 'onForest' : 'primary'}
        >
          {label}
        </VaText>
      ) : null}
      <div
        className="va-stepper__track"
        role="group"
        aria-labelledby={label ? labelId : undefined}
        aria-label={label ? undefined : `Adjust ${targetName}`}
      >
        <button
          type="button"
          className="va-stepper__btn"
          disabled={!canDec}
          aria-label={`Decrease ${targetName}`}
          onClick={() => onChange(Math.max(min, value - step))}
        >
          <Minus size={18} aria-hidden="true" />
        </button>
        <span className="va-stepper__value" role="status" aria-live="polite">
          {formatted}
        </span>
        <button
          type="button"
          className="va-stepper__btn"
          disabled={!canInc}
          aria-label={`Increase ${targetName}`}
          onClick={() => onChange(Math.min(max, value + step))}
        >
          <Plus size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
