import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import {
  createTrailingAnnounceDebouncer,
  DEFAULT_STEPPER_ANNOUNCE_DEBOUNCE_MS,
  getStepperBoundState,
  stepStepperValue,
  type TrailingAnnounceDebouncer,
} from '../utils/quantityStepper';
import { useStatusAnnouncer } from '../utils/useStatusAnnouncer';

type QuantityStepperLabelProps =
  | { ariaLabel: string; ariaLabelledBy?: never }
  | { ariaLabelledBy: string; ariaLabel?: never };

export type QuantityStepperProps = QuantityStepperLabelProps & {
  value: number;
  onChange: (nextValue: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  decrementLabel: string;
  incrementLabel: string;
  decrementIcon?: ReactNode;
  incrementIcon?: ReactNode;
  renderValue?: (value: number) => ReactNode;
  formatAnnouncement: (nextValue: number) => string;
  announceDebounceMs?: number;
  className?: string;
  buttonClassName?: string;
  buttonStyle?: CSSProperties;
  valueClassName?: string;
  valueStyle?: CSSProperties;
};

export function QuantityStepper({
  ariaLabel,
  ariaLabelledBy,
  value,
  onChange,
  min,
  max,
  step = 1,
  disabled = false,
  decrementLabel,
  incrementLabel,
  decrementIcon = '-',
  incrementIcon = '+',
  renderValue,
  formatAnnouncement,
  announceDebounceMs = DEFAULT_STEPPER_ANNOUNCE_DEBOUNCE_MS,
  className,
  buttonClassName,
  buttonStyle,
  valueClassName,
  valueStyle,
}: QuantityStepperProps) {
  const { announce } = useStatusAnnouncer();
  const announceRef = useRef(announce);
  const debouncerRef = useRef<TrailingAnnounceDebouncer | null>(null);

  useEffect(() => {
    announceRef.current = announce;
  }, [announce]);

  useEffect(() => {
    const debouncer = createTrailingAnnounceDebouncer({
      delayMs: announceDebounceMs,
      onAnnounce: (message) => {
        announceRef.current(message, { politeness: 'polite' });
      },
    });
    debouncerRef.current = debouncer;
    return () => {
      debouncer.dispose();
      if (debouncerRef.current === debouncer) {
        debouncerRef.current = null;
      }
    };
  }, [announceDebounceMs]);

  const { decrementDisabled, incrementDisabled } = getStepperBoundState(value, {
    min,
    max,
    disabled,
  });

  const handleStep = (direction: -1 | 1) => {
    const result = stepStepperValue(value, direction, {
      min,
      max,
      step,
      disabled,
    });
    if (!result.changed) return;
    onChange(result.nextValue);
    const announcement = formatAnnouncement(result.nextValue);
    if (announcement) {
      debouncerRef.current?.schedule(announcement);
    }
  };

  return (
    <div
      role="group"
      className={className}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
    >
      <button
        type="button"
        className={buttonClassName}
        style={buttonStyle}
        aria-label={decrementLabel}
        aria-disabled={decrementDisabled || undefined}
        onClick={() => handleStep(-1)}
      >
        {decrementIcon}
      </button>
      <span className={valueClassName} style={valueStyle}>
        {renderValue ? renderValue(value) : value}
      </span>
      <button
        type="button"
        className={buttonClassName}
        style={buttonStyle}
        aria-label={incrementLabel}
        aria-disabled={incrementDisabled || undefined}
        onClick={() => handleStep(1)}
      >
        {incrementIcon}
      </button>
    </div>
  );
}
