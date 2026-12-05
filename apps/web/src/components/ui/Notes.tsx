import type { ReactNode } from 'react';

import { Icon } from '../Icon';

/** An error message for the user. Announced by screen readers when it appears. */
export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
    >
      <Icon name="alert-circle-outline" size={18} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

type NoteProps = {
  children: ReactNode;
  /** MaterialCommunityIcons name. Defaults to an info icon, or an alert icon for warnings. */
  icon?: string;
  tone?: 'info' | 'warning';
};

/** A short informational or warning note (both neutral gray; warnings get a stronger border). */
export function Note({ children, icon, tone = 'info' }: NoteProps) {
  const tones = {
    info: 'border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300',
    warning:
      'border-zinc-300 bg-zinc-50 text-zinc-900 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100',
  };
  const iconName = icon ?? (tone === 'warning' ? 'alert-outline' : 'information-outline');
  return (
    <div
      className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm ${tones[tone]}`}
    >
      <Icon
        name={iconName}
        size={18}
        className="mt-0.5 shrink-0 text-zinc-500 dark:text-zinc-400"
      />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
