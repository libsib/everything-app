import { useId, type ReactNode } from 'react';

type Props = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
};

/** An on/off switch (a checkbox with `role="switch"`) with a label and optional hint. */
export function Toggle({ checked, onChange, label, hint, disabled }: Props) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center gap-4">
      <span className="flex flex-1 flex-col gap-0.5">
        <span className="font-medium">{label}</span>
        {hint ? <span className="text-sm text-zinc-500 dark:text-zinc-400">{hint}</span> : null}
      </span>
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="relative h-7 w-12 shrink-0 rounded-full bg-zinc-300 transition peer-checked:bg-indigo-600 peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500/60 peer-disabled:opacity-50 after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5 dark:bg-zinc-700"
      />
    </label>
  );
}
