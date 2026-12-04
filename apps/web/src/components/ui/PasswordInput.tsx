import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';

import { Icon } from '../Icon';
import { Field } from './Field';
import { fieldDescribedBy, inputBorder, inputClass } from './fieldStyles';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'type'> & {
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  hint?: ReactNode;
  error?: ReactNode;
};

/** A password field with a show/hide toggle. */
export function PasswordInput({ label, value, onChange, hint, error, ...rest }: Props) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className={`${inputClass} ${inputBorder(error)} pr-12`}
          {...fieldDescribedBy(id, hint, error)}
          {...rest}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          disabled={rest.disabled}
          className="absolute top-1/2 right-1 flex size-10 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-indigo-500/60 focus-visible:outline-none dark:text-zinc-400 dark:hover:text-white"
        >
          <Icon name={visible ? 'eye-off-outline' : 'eye-outline'} size={20} />
        </button>
      </div>
    </Field>
  );
}
