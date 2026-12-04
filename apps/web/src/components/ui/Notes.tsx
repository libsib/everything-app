import type { ReactNode } from 'react';

import { Icon } from '../Icon';

/** An error message for the user. Announced by screen readers when it appears. */
export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
    >
      <Icon name="alert-circle-outline" size={20} className="mt-px shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

type NoteProps = {
  children: ReactNode;
  /** MaterialCommunityIcons name. */
  icon?: string;
  tone?: 'info' | 'warning';
};

/** A short informational or warning note. */
export function Note({ children, icon = 'information-outline', tone = 'info' }: NoteProps) {
  const tones = {
    info: 'border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300',
    warning:
      'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200',
  };
  return (
    <div className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm ${tones[tone]}`}>
      <Icon name={icon} size={20} className="mt-px shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
