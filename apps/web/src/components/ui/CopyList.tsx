import { useEffect, useRef, useState, type ReactNode } from 'react';

export type CopyItem = {
  key: string;
  /** Main text on the left, e.g. "Kilogram". */
  label: ReactNode;
  /** Smaller text under it, e.g. "kg". */
  sublabel?: ReactNode;
  /** Shown on the right and copied on click; `null` shows "—" and disables the row. */
  value: string | null;
  /** Shown before the label (e.g. a flag). */
  leading?: ReactNode;
  /** Bold label (e.g. the current target). */
  strong?: boolean;
};

type Props = {
  items: readonly CopyItem[];
  /** Accessible name of the list, e.g. "All units". */
  label: string;
};

/** Rows of label + value; clicking a row copies its value and shows "Copied" briefly. */
export function CopyList({ items, label }: Props) {
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = (key: string, value: string) => {
    navigator.clipboard.writeText(value).then(
      () => {
        setCopied(key);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(null), 1500);
      },
      () => {},
    );
  };

  return (
    <ul
      aria-label={label}
      className="flex flex-col divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800"
    >
      {items.map((item) => {
        const isCopied = copied === item.key;
        return (
          <li key={item.key}>
            <button
              type="button"
              disabled={item.value === null}
              onClick={() => item.value !== null && copy(item.key, item.value)}
              className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors outline-none hover:bg-zinc-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent disabled:cursor-default disabled:hover:bg-transparent dark:hover:bg-zinc-900"
            >
              {item.leading ? <span className="shrink-0 text-xl">{item.leading}</span> : null}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={`truncate ${item.strong ? 'font-semibold' : ''}`}>
                  {item.label}
                </span>
                {item.sublabel ? (
                  <span className="text-sm text-zinc-500 dark:text-zinc-400">{item.sublabel}</span>
                ) : null}
              </span>
              <span
                className={`shrink-0 text-right font-semibold break-all tabular-nums ${isCopied ? 'text-zinc-500 dark:text-zinc-400' : ''}`}
              >
                {isCopied ? 'Copied' : (item.value ?? '—')}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
