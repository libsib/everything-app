import type { ReactNode } from 'react';

/** A small heading over a control group (Segmented, Chips…). */
export function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">{label}</span>
      {children}
    </div>
  );
}
