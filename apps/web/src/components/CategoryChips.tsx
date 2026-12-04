import { categories, type ToolCategory } from '@everything/catalog';

type Props = {
  selected: ToolCategory | undefined;
  onSelect: (id: ToolCategory | undefined) => void;
};

const chip = 'rounded-full border px-3.5 py-1.5 text-sm font-medium transition';
const on = 'border-indigo-600 bg-indigo-600 text-white';
const off =
  'border-zinc-300 text-zinc-700 hover:border-zinc-400 dark:border-zinc-700 dark:text-zinc-300 dark:hover:border-zinc-500';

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
            className={`${chip} ${active ? on : off}`}
            onClick={() => onSelect(option.id)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
