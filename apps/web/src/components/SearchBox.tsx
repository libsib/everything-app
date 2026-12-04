import { Icon } from './Icon';

type Props = { value: string; onChange: (value: string) => void };

export function SearchBox({ value, onChange }: Props) {
  return (
    <label className="relative block">
      <span className="sr-only">Search tools</span>
      <Icon
        name="magnify"
        size={20}
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search tools, e.g. “merge pdf” or “mp3”"
        className="w-full rounded-xl border border-zinc-300 bg-white py-3 pr-4 pl-10 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-900"
      />
    </label>
  );
}
