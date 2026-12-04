import { useId, type ReactNode, type SelectHTMLAttributes } from 'react';

import { Field } from './Field';
import { fieldDescribedBy, inputBorder, inputClass } from './fieldStyles';

export type SelectOption<T extends string> = { value: T; label: string };

type Props<T extends string> = Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  'onChange' | 'value'
> & {
  label: ReactNode;
  options: readonly SelectOption<T>[];
  value: T;
  onChange: (value: T) => void;
  hint?: ReactNode;
};

/**
 * A labelled native `<select>`: keyboard and screen-reader friendly everywhere, and
 * phones show their own picker. Use it for long lists (units, currencies).
 */
export function Select<T extends string>({
  label,
  options,
  value,
  onChange,
  hint,
  className = '',
  ...rest
}: Props<T>) {
  const id = useId();
  return (
    <Field id={id} label={label} hint={hint}>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className={`${inputClass} ${inputBorder()} cursor-pointer ${className}`}
        {...fieldDescribedBy(id, hint)}
        {...rest}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}
