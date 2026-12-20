import { useId } from 'react';
import type {
  InputHTMLAttributes,
  ReactNode,
  Ref,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

interface BaseFieldProps {
  label: string;
  helper?: string;
  error?: string;
  className?: string;
  controlClassName?: string;
}

export type InputFieldProps = BaseFieldProps & {
  as?: 'input';
  ref?: Ref<HTMLInputElement>;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'className'>;

export type SelectFieldProps = BaseFieldProps & {
  as: 'select';
  children: ReactNode;
  ref?: Ref<HTMLSelectElement>;
} & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'className'>;

export type TextareaFieldProps = BaseFieldProps & {
  as: 'textarea';
  ref?: Ref<HTMLTextAreaElement>;
} & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'className'>;

export type FieldProps = InputFieldProps | SelectFieldProps | TextareaFieldProps;

/**
 * Accessible form field primitive wiring `<label htmlFor>`, input/select/textarea controls,
 * helper text, and non-color-only error announcements (`aria-invalid` + `aria-describedby`).
 */
export function Field(props: FieldProps) {
  const generatedId = useId();
  const id = props.id ?? generatedId;
  const helperId = `${id}-helper`;
  const errorId = `${id}-error`;

  const describedBy = [
    props['aria-describedby'],
    props.error ? errorId : undefined,
    !props.error && props.helper ? helperId : undefined,
  ]
    .filter(Boolean)
    .join(' ') || undefined;

  const wrapperClass = ['va-field', props.className ?? ''].filter(Boolean).join(' ');
  const controlClasses = [
    'va-field__control',
    props.as === 'textarea' ? 'va-field__textarea' : '',
    props.error ? 'va-field__control--error' : '',
    props.controlClassName ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  let control: ReactNode;

  if (props.as === 'select') {
    const {
      as: _as,
      label: _label,
      helper: _helper,
      error,
      className: _className,
      controlClassName: _controlClassName,
      children,
      ref,
      ...selectProps
    } = props;
    control = (
      <select
        ref={ref}
        {...selectProps}
        id={id}
        className={controlClasses}
        aria-invalid={error ? true : selectProps['aria-invalid']}
        aria-describedby={describedBy}
      >
        {children}
      </select>
    );
  } else if (props.as === 'textarea') {
    const {
      as: _as,
      label: _label,
      helper: _helper,
      error,
      className: _className,
      controlClassName: _controlClassName,
      ref,
      ...textareaProps
    } = props;
    control = (
      <textarea
        ref={ref}
        {...textareaProps}
        id={id}
        className={controlClasses}
        aria-invalid={error ? true : textareaProps['aria-invalid']}
        aria-describedby={describedBy}
      />
    );
  } else {
    const {
      as: _as,
      label: _label,
      helper: _helper,
      error,
      className: _className,
      controlClassName: _controlClassName,
      ref,
      ...inputProps
    } = props;
    control = (
      <input
        ref={ref}
        {...inputProps}
        id={id}
        className={controlClasses}
        aria-invalid={error ? true : inputProps['aria-invalid']}
        aria-describedby={describedBy}
      />
    );
  }

  return (
    <div className={wrapperClass}>
      <label className="va-field__label" htmlFor={id}>
        {props.label}
      </label>
      {control}
      {props.error ? (
        <p id={errorId} role="alert" className="va-field__error">
          {props.error}
        </p>
      ) : props.helper ? (
        <p id={helperId} className="va-field__helper">
          {props.helper}
        </p>
      ) : null}
    </div>
  );
}
