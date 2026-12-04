import type { ReactNode } from 'react';

import { Card, CopyButton } from '../../components/ui';

export type ResultRow = { label: string; value: string; strong?: boolean };

type Props = {
  /** Headline value, shown large. `null` shows the placeholder. */
  headline: string | null;
  headlineLabel: string;
  rows?: readonly ResultRow[];
  /** Plain-text summary for the Copy button. */
  copyText?: string;
  /** Shown instead of results while inputs are incomplete. */
  placeholder?: string;
  children?: ReactNode;
};

/** Live result: a big headline value, detail rows and a Copy button. */
export function ResultCard({
  headline,
  headlineLabel,
  rows = [],
  copyText,
  placeholder = 'Enter values to see the result',
  children,
}: Props) {
  if (headline === null) {
    return (
      <Card aria-live="polite">
        <p className="py-2 text-center text-zinc-500 dark:text-zinc-400">{placeholder}</p>
      </Card>
    );
  }
  return (
    <Card aria-live="polite">
      <div className="flex items-start gap-3 rounded-xl bg-indigo-50 p-4 dark:bg-indigo-500/10">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{headlineLabel}</p>
          <p className="text-3xl font-bold tracking-tight break-words text-indigo-700 dark:text-indigo-300">
            {headline}
          </p>
        </div>
        {copyText ? <CopyButton text={copyText} /> : null}
      </div>
      {rows.length > 0 ? (
        <dl className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center justify-between gap-4 py-2.5">
              <dt className={r.strong ? 'font-semibold' : 'text-zinc-600 dark:text-zinc-400'}>
                {r.label}
              </dt>
              <dd className={`text-right tabular-nums ${r.strong ? 'font-bold' : 'font-semibold'}`}>
                {r.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {children}
    </Card>
  );
}
