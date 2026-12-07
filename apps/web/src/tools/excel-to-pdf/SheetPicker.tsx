import { Card } from '../../components/ui';

type Props = {
  names: readonly string[];
  selected: ReadonlySet<number>;
  onChange: (next: Set<number>) => void;
  disabled?: boolean;
};

/** Checkboxes for the sheets to include (all by default). */
export function SheetPicker({ names, selected, onChange, disabled }: Props) {
  const toggle = (i: number) => {
    const next = new Set(selected);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    onChange(next);
  };
  return (
    <Card>
      <fieldset className="flex flex-col gap-2" disabled={disabled}>
        <legend className="mb-1 text-sm font-medium text-zinc-700 dark:text-zinc-300">
          Sheets to include
        </legend>
        {names.map((name, i) => (
          <label key={i} className="flex cursor-pointer items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={selected.has(i)}
              onChange={() => toggle(i)}
              className="size-4 accent-zinc-900 dark:accent-zinc-100"
            />
            <span className="truncate">{name || `Sheet ${i + 1}`}</span>
          </label>
        ))}
        {selected.size === 0 ? (
          <p className="text-sm text-red-700 dark:text-red-400">Pick at least one sheet.</p>
        ) : null}
      </fieldset>
    </Card>
  );
}
