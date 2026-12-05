import { formatTimestamp, parseTimestamp } from '@everything/shared';
import { useId, useState } from 'react';

import { inputBorder, inputClass } from '../ui';

type Props = {
  label: string;
  valueMs: number;
  /** Called with the typed time (ms) when the field is committed (blur or Enter). */
  onCommit: (ms: number) => void;
  disabled?: boolean;
};

/** A "m:ss.s" time box. Invalid input snaps back to the current value. */
export function TimeField({ label, valueMs, onCommit, disabled }: Props) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    if (draft === null) return;
    const ms = parseTimestamp(draft);
    setDraft(null);
    if (ms !== null) onCommit(ms);
  };

  return (
    <div className="flex w-32 flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
        {label}
      </label>
      <input
        id={id}
        inputMode="decimal"
        className={`${inputClass} ${inputBorder()} tabular-nums`}
        value={draft ?? formatTimestamp(valueMs)}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') setDraft(null);
        }}
      />
    </div>
  );
}
