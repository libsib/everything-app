import type { ReactNode } from 'react';

import { Icon } from '../Icon';
import { Button, Card, downloadBlob, ProgressBar } from '../ui';

/** Progress of a running job with a Cancel button. `value` null = indeterminate. */
export function BusyCard({
  label,
  value,
  onCancel,
}: {
  label: string;
  value: number | null;
  onCancel?: () => void;
}) {
  return (
    <Card aria-live="polite">
      <div className="flex items-center justify-between gap-3 text-sm text-zinc-600 dark:text-zinc-400">
        <span>{label}</span>
        {value !== null ? <span>{Math.round(value * 100)}%</span> : null}
      </div>
      <ProgressBar label={label} value={value} />
      {onCancel ? (
        <div>
          <Button variant="secondary" icon="close" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

/** A finished file: what it is, and a button to save it. */
export function DownloadCard({
  title,
  subtitle,
  blob,
  name,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  blob: Blob;
  name: string;
  children?: ReactNode;
}) {
  return (
    <Card aria-live="polite">
      <div className="flex items-center gap-3">
        <Icon
          name="check-circle-outline"
          size={28}
          className="shrink-0 text-emerald-600 dark:text-emerald-400"
        />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">{title}</h3>
          {subtitle ? <p className="text-sm text-zinc-500 dark:text-zinc-400">{subtitle}</p> : null}
        </div>
      </div>
      {children}
      <div>
        <Button icon="download" onClick={() => downloadBlob(blob, name)}>
          <span className="max-w-[16rem] truncate sm:max-w-md">Download {name}</span>
        </Button>
      </div>
    </Card>
  );
}
