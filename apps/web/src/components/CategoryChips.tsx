import { categories, type ToolCategory } from '@everything/catalog';

type Props = {
  selected: ToolCategory | undefined;
  onSelect: (id: ToolCategory | undefined) => void;
};

export const filterChip =
  'inline-flex min-h-8 items-center gap-1.5 rounded-md border px-3 py-1 text-sm font-medium transition-colors outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';
export const filterOn =
  'border-zinc-400 bg-zinc-100 text-zinc-900 dark:border-zinc-500 dark:bg-zinc-800 dark:text-white';
export const filterOff =
  'border-zinc-200 text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-white';

export function CategoryChips({ selected, onSelect }: Props) {
  const options = [{ id: undefined, label: 'All' }, ...categories];
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
      {options.map((option) => {
        const active = option.id === selected;
        return (
          <button
            key={option.id ?? 'all'}
            type="button"
            aria-pressed={active}
            className={`${filterChip} ${active ? filterOn : filterOff}`}
            onClick={() => onSelect(option.id)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
