import { useId, useRef } from 'react';

import { inputBorder, inputClass } from '../../components/ui';

export type DateText = { dd: string; mm: string; yyyy: string };

const PARTS = [
  { key: 'dd', placeholder: 'DD', max: 2, name: 'day', width: 'w-16' },
  { key: 'mm', placeholder: 'MM', max: 2, name: 'month', width: 'w-16' },
  { key: 'yyyy', placeholder: 'YYYY', max: 4, name: 'year', width: 'w-24' },
] as const;

type Props = {
  label: string;
  value: DateText;
  onChange: (value: DateText) => void;
  error?: string | null;
  hint?: string;
};

/** DD / MM / YYYY number fields (same as the app); focus moves on once a part is full. */
export function DateField({ label, value, onChange, error, hint }: Props) {
  const id = useId();
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  const change = (index: number, text: string) => {
    const part = PARTS[index];
    const digits = text.replace(/\D/g, '').slice(0, part.max);
    onChange({ ...value, [part.key]: digits });
    if (digits.length === part.max && index < PARTS.length - 1) refs.current[index + 1]?.focus();
  };

  const message = error || hint;
  return (
    <fieldset
      className="flex flex-col gap-1.5"
      aria-describedby={message ? `${id}-msg` : undefined}
    >
      <legend className="mb-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-300">
        {label}
      </legend>
      <div className="flex items-center gap-2">
        {PARTS.map((p, i) => (
          <div key={p.key} className="flex items-center gap-2">
            {i > 0 ? (
              <span aria-hidden="true" className="text-lg text-zinc-400">
                /
              </span>
            ) : null}
            <span className={p.width}>
              <input
                ref={(el) => {
                  refs.current[i] = el;
                }}
                value={value[p.key]}
                onChange={(e) => change(i, e.target.value)}
                onFocus={(e) => e.target.select()}
                inputMode="numeric"
                maxLength={p.max}
                placeholder={p.placeholder}
                aria-label={`${label} ${p.name}`}
                aria-invalid={error ? true : undefined}
                autoComplete="off"
                className={`${inputClass} ${inputBorder(error)} text-center tabular-nums`}
              />
            </span>
          </div>
        ))}
      </div>
      {error ? (
        <p id={`${id}-msg`} className="text-sm text-red-600 dark:text-red-400" aria-live="polite">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-msg`} className="text-sm text-zinc-500 dark:text-zinc-400">
          {hint}
        </p>
      ) : null}
    </fieldset>
  );
}
