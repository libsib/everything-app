import { useRef, type KeyboardEvent } from 'react';

export type SegmentOption<T extends string> = { value: T; label: string; hint?: string };

type Props<T extends string> = {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name of the group, e.g. "Mode". */
  label: string;
  disabled?: boolean;
};

/**
 * Pick one of a few options (a radio group drawn as a segmented control).
 * Arrow keys move between options, like native radios.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  disabled,
}: Props<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (e: KeyboardEvent, index: number) => {
    const step =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0;
    if (!step) return;
    e.preventDefault();
    const next = (index + step + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex w-full gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800/70"
    >
      {options.map((option, i) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={`flex min-h-10 flex-1 flex-col items-center justify-center rounded-lg px-2 py-1.5 text-sm font-semibold transition outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 disabled:cursor-not-allowed disabled:opacity-60 ${
              active
                ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-950 dark:text-white'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'
            }`}
          >
            {option.label}
            {option.hint ? (
              <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">
                {option.hint}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
