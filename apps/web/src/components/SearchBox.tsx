import { Icon } from './Icon';

type Props = { value: string; onChange: (value: string) => void };

export function SearchBox({ value, onChange }: Props) {
  return (
    <label className="relative block">
      <span className="sr-only">Search tools</span>
      <Icon
        name="magnify"
        size={18}
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-400 dark:text-zinc-500"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search tools, e.g. “merge pdf” or “mp3”"
        className="w-full rounded-md border border-zinc-300 bg-white py-2 pr-3 pl-9 text-base outline-none placeholder:text-zinc-400 focus:border-accent focus:ring-1 focus:ring-accent sm:text-[15px] dark:border-zinc-700 dark:bg-zinc-950 dark:placeholder:text-zinc-500"
      />
    </label>
  );
}
