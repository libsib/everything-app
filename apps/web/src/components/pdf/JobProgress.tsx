import { Button, Card, ProgressBar } from '../ui';

type Props = {
  /** e.g. "Merging". */
  label: string;
  /** 0..1, or null while unknown. */
  value: number | null;
  onCancel: () => void;
};

/** A running job: what it's doing, a progress bar and Cancel. */
export function JobProgress({ label, value, onCancel }: Props) {
  return (
    <Card aria-live="polite">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {label}…{value === null ? '' : ` ${Math.round(value * 100)}%`}
      </p>
      <ProgressBar label={label} value={value} />
      <div>
        <Button variant="danger" icon="close" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </Card>
  );
}
