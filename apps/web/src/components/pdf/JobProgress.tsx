import { Button, Card, ProgressBar } from '../ui';

type Props = {
  /** What it's doing, e.g. "Merging…". */
  label: string;
  /** 0..1, or null while unknown (indeterminate). */
  value: number | null;
  /** Shows a Cancel button. Omit for steps that can't be cancelled. */
  onCancel?: () => void;
};

/** A running job: what it's doing, a progress bar and Cancel. */
export function JobProgress({ label, value, onCancel }: Props) {
  return (
    <Card aria-live="polite">
      <div className="flex items-center justify-between gap-3 text-sm text-zinc-600 dark:text-zinc-400">
        <span>{label}</span>
        {value !== null ? <span className="tabular-nums">{Math.round(value * 100)}%</span> : null}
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
