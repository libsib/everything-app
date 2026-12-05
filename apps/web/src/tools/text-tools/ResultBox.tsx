import type { ReactNode } from 'react';

import { Card, CopyButton } from '../../components/ui';

type Props = {
  title?: string;
  value: string;
  /** Monospace (hashes, base64, passwords). */
  mono?: boolean;
  /** Extra buttons next to Copy. */
  actions?: ReactNode;
  /** Shown when `value` is empty. */
  placeholder?: string;
};

/** A read-only result with a Copy button. */
export function ResultBox({
  title = 'Result',
  value,
  mono,
  actions,
  placeholder = 'Type or paste text above',
}: Props) {
  return (
    <Card aria-live="polite">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="flex-1 text-sm font-semibold text-zinc-500 uppercase dark:text-zinc-400">
          {title}
        </h3>
        {actions}
        {value ? <CopyButton text={value} /> : null}
      </div>
      {value ? (
        <output
          className={`block max-h-96 overflow-auto rounded-lg bg-zinc-50 p-3.5 break-words whitespace-pre-wrap select-all dark:bg-zinc-900 ${
            mono ? 'font-mono text-sm break-all' : ''
          }`}
        >
          {value}
        </output>
      ) : (
        <p className="text-zinc-500 dark:text-zinc-400">{placeholder}</p>
      )}
    </Card>
  );
}
