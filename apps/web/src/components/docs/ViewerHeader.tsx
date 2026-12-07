import type { ReactNode } from 'react';

import { Button } from '../ui';

type Props = { title: string; subtitle?: ReactNode; onClose: () => void; children?: ReactNode };

/** The open file's title, extra controls (`children`) and a Close button. */
export function ViewerHeader({ title, subtitle, onClose, children }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-lg font-semibold" title={title}>
          {title}
        </h2>
        {subtitle ? (
          <p className="truncate text-sm text-zinc-500 dark:text-zinc-400">{subtitle}</p>
        ) : null}
      </div>
      {children}
      <Button variant="secondary" size="sm" icon="close" onClick={onClose}>
        Close
      </Button>
    </div>
  );
}
