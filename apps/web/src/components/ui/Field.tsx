import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';

import { fieldDescribedBy, inputBorder, inputClass } from './fieldStyles';

type FieldProps = {
  /** The id of the control inside, so the label points at it. */
  id: string;
  label: ReactNode;
  /** Shown under the control when there is no error. */
  hint?: ReactNode;
  /** Shown under the control in red; the control should set `aria-invalid`. */
  error?: ReactNode;
  children: ReactNode;
};

/**
 * Label + control + hint/error. Give the control `id` and spread
 * `fieldDescribedBy(id, hint, error)` on it so screen readers read the message.
 */
export function Field({ id, label, hint, error, children }: FieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-msg`} className="text-sm text-red-600 dark:text-red-400" aria-live="polite">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-msg`} className="text-sm text-zinc-500 dark:text-zinc-400">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

type TextInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & {
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  hint?: ReactNode;
  error?: ReactNode;
};

/** A labelled single-line input. `onChange` gets the string value. */
export function TextInput({
  label,
  value,
  onChange,
  hint,
  error,
  className = '',
  ...rest
}: TextInputProps) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputClass} ${inputBorder(error)} ${className}`}
        {...fieldDescribedBy(id, hint, error)}
        {...rest}
      />
    </Field>
  );
}

type TextAreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'value'> & {
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  hint?: ReactNode;
  error?: ReactNode;
};

/** A labelled multi-line input. */
export function TextArea({
  label,
  value,
  onChange,
  hint,
  error,
  className = '',
  ...rest
}: TextAreaProps) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputClass} ${inputBorder(error)} min-h-32 resize-y ${className}`}
        {...fieldDescribedBy(id, hint, error)}
        {...rest}
      />
    </Field>
  );
}
