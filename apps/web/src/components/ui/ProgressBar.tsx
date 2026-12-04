type Props = {
  /** 0..1, or `null` for an indeterminate bar. */
  value: number | null;
  /** Accessible name, e.g. "Encrypting". */
  label: string;
};

/** A progress bar. Pass `null` while the amount of work is unknown. */
export function ProgressBar({ value, label }: Props) {
  const pct = value === null ? null : Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct ?? undefined}
      className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
    >
      <div
        className={`h-full rounded-full bg-indigo-600 transition-[width] duration-200 ${pct === null ? 'w-1/3 animate-pulse' : ''}`}
        style={pct === null ? undefined : { width: `${pct}%` }}
      />
    </div>
  );
}
