import { useRef, type KeyboardEvent } from 'react';

import { focusRing } from '../../components/ui';

type Props = { names: readonly string[]; selected: number; onSelect: (index: number) => void };

/** The workbook's sheets as tabs (arrow keys move between them), scrolling sideways if many. */
export function SheetTabs({ names, selected, onSelect }: Props) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (selected + step + names.length) % names.length;
    onSelect(next);
    refs.current[next]?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label="Sheets"
      className="flex gap-1 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800"
    >
      {names.map((name, i) => {
        const active = i === selected;
        return (
          <button
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onSelect(i)}
            onKeyDown={onKeyDown}
            className={`-mb-px max-w-48 shrink-0 truncate border-b-2 px-3 py-2 text-sm font-medium ${focusRing} ${
              active
                ? 'border-accent text-zinc-900 dark:text-white'
                : 'border-transparent text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white'
            }`}
            title={name}
          >
            {name || `Sheet ${i + 1}`}
          </button>
        );
      })}
    </div>
  );
}
