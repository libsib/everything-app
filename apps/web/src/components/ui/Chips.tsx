import { Icon } from '../Icon';

export type ChipOption<T extends string> = { value: T; label: string; icon?: string };

type Props<T extends string> = {
  options: readonly ChipOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name of the group. */
  label: string;
  disabled?: boolean;
};

const chip =
  'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 disabled:cursor-not-allowed disabled:opacity-60';
const on = 'border-indigo-600 bg-indigo-600 text-white';
const off =
  'border-zinc-300 text-zinc-700 hover:border-zinc-400 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-zinc-500';

/** Pick one of many options, as wrapping pill buttons (e.g. GST rates, calculator kind). */
export function Chips<T extends string>({ options, value, onChange, label, disabled }: Props<T>) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            className={`${chip} ${active ? on : off}`}
            onClick={() => onChange(option.value)}
          >
            {option.icon ? <Icon name={option.icon} size={18} /> : null}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
