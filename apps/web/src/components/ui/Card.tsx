import type { HTMLAttributes } from 'react';

/** A bordered panel that groups related controls or results. */
export function Card({ className = '', ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900/40 ${className}`}
      {...rest}
    />
  );
}
