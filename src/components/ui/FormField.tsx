import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from 'react';
import './FormField.css';

export interface FormFieldControlProps {
  id: string;
  className: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
}

type ControlElementProps = {
  id?: string;
  className?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean | 'true' | 'false' | 'grammar' | 'spelling';
};

export type FormFieldDensity = 'default' | 'compact';

export interface FormFieldProps {
  label: ReactNode;
  id?: string;
  helper?: ReactNode;
  error?: string;
  hideLabel?: boolean;
  density?: FormFieldDensity;
  leadingIcon?: ReactNode;
  className?: string;
  children: ReactElement<ControlElementProps> | ((props: FormFieldControlProps) => ReactNode);
}

function mergeClassNames(...parts: Array<string | undefined>): string {
  const tokens: string[] = [];
  for (const part of parts) {
    if (!part) continue;
    for (const token of part.trim().split(/\s+/)) {
      if (token && !tokens.includes(token)) tokens.push(token);
    }
  }
  return tokens.join(' ');
}

export function FormField({
  label,
  id,
  helper,
  error,
  hideLabel = false,
  density = 'default',
  leadingIcon,
  className,
  children,
}: FormFieldProps) {
  const generatedId = useId();
  const childId = typeof children !== 'function' && isValidElement<ControlElementProps>(children)
    ? children.props.id
    : undefined;
  const controlId = id ?? childId ?? generatedId;
  const helperId = helper ? `${controlId}-helper` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [helperId, errorId].filter(Boolean).join(' ') || undefined;

  const renderControl = (): ReactNode => {
    if (typeof children === 'function') {
      return children({
        id: controlId,
        className: 'input-control',
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : undefined,
      });
    }
    if (isValidElement<ControlElementProps>(children)) {
      const mergedDescribedBy = mergeClassNames(children.props['aria-describedby'], describedBy) || undefined;
      return cloneElement(children, {
        id: children.props.id ?? controlId,
        className: mergeClassNames('input-control', children.props.className),
        'aria-describedby': mergedDescribedBy,
        'aria-invalid': error ? true : children.props['aria-invalid'],
      });
    }
    return children;
  };

  const controlNode = renderControl();

  return (
    <div
      className={mergeClassNames(
        'form-field',
        density === 'compact' ? 'form-field--compact' : undefined,
        leadingIcon ? 'form-field--has-leading-icon' : undefined,
        className
      )}
    >
      <label
        htmlFor={controlId}
        className={hideLabel ? 'sr-only' : 'form-field__label'}
      >
        {label}
      </label>
      {leadingIcon ? (
        <div className="form-field__control-wrap">
          <span className="form-field__leading-icon" aria-hidden="true">
            {leadingIcon}
          </span>
          {controlNode}
        </div>
      ) : (
        controlNode
      )}
      {helper && (
        <p id={helperId} className="form-field__helper">
          {helper}
        </p>
      )}
      {error && (
        <p id={errorId} className="form-field__error" role="alert">
          Error: {error}
        </p>
      )}
    </div>
  );
}
