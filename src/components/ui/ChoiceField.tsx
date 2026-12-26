import { useId, type ChangeEventHandler, type ReactNode } from 'react';
import './ChoiceField.css';

export type ChoiceFieldType = 'checkbox' | 'radio';
export type ChoiceFieldVariant = 'row' | 'inline';

export interface ChoiceFieldProps {
  type?: ChoiceFieldType;
  label: ReactNode;
  description?: ReactNode;
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: ChangeEventHandler<HTMLInputElement>;
  name?: string;
  value?: string;
  id?: string;
  disabled?: boolean;
  required?: boolean;
  variant?: ChoiceFieldVariant;
  className?: string;
  inputClassName?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
}

export function ChoiceField({
  type = 'checkbox',
  label,
  description,
  checked,
  defaultChecked,
  onChange,
  name,
  value,
  id,
  disabled = false,
  required = false,
  variant = 'row',
  className,
  inputClassName,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
}: ChoiceFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const descriptionId = description ? `${inputId}-desc` : undefined;
  const mergedDescribedBy = [ariaDescribedBy, descriptionId].filter(Boolean).join(' ') || undefined;

  const rootClass = [
    'choice-field',
    `choice-field--${variant}`,
    checked ? 'choice-field--checked' : undefined,
    disabled ? 'choice-field--disabled' : undefined,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <label htmlFor={inputId} className={rootClass}>
      <input
        id={inputId}
        type={type}
        name={name}
        value={value}
        checked={checked}
        defaultChecked={defaultChecked}
        onChange={onChange}
        disabled={disabled}
        required={required}
        className={['choice-field__input', inputClassName].filter(Boolean).join(' ')}
        aria-label={ariaLabel}
        aria-describedby={mergedDescribedBy}
      />
      <span className="choice-field__content">
        <span className="choice-field__label">{label}</span>
        {description !== undefined && (
          <span id={descriptionId} className="choice-field__description">
            {description}
          </span>
        )}
      </span>
    </label>
  );
}
