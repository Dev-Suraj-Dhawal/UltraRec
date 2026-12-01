import { useId, type InputHTMLAttributes } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string | null;
  hint?: string;
  loading?: boolean;
}

export function Input({
  label,
  error,
  hint,
  loading = false,
  id,
  className = '',
  ...rest
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;

  return (
    <div className="ui-field">
      {label && (
        <label className="ui-field-label" htmlFor={inputId}>
          {label}
        </label>
      )}
      {loading ? (
        <div className="ui-skeleton ui-input-skeleton" aria-hidden="true" />
      ) : (
        <input
          id={inputId}
          className={['ui-input', error ? 'ui-input-error' : '', className].filter(Boolean).join(' ')}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          {...rest}
        />
      )}
      {error && (
        <span id={errorId} className="ui-field-error" role="alert">
          {error}
        </span>
      )}
      {!error && hint && (
        <span id={hintId} className="ui-field-hint">
          {hint}
        </span>
      )}
    </div>
  );
}
