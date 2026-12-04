import type { ReactNode } from 'react';

import { fileKey, formatBytes } from '../../lib/files';
import { Icon } from '../Icon';

type Props = {
  files: readonly File[];
  /** Removes the file at `index`. Omit to hide the remove buttons. */
  onRemove?: (index: number) => void;
  /**
   * Moves the file at `from` to `to`. When set, each row gets up/down buttons
   * (keyboard and screen-reader friendly), e.g. for the order of PDFs to merge.
   */
  onMove?: (from: number, to: number) => void;
  /** Extra text per file, e.g. "Encrypted by Everything". */
  describe?: (file: File, index: number) => ReactNode;
  disabled?: boolean;
};

const iconButton =
  'flex size-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-indigo-500/60 focus-visible:outline-none disabled:opacity-30 disabled:hover:bg-transparent dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white';

/** The chosen files with name and size; optionally removable and reorderable. */
export function FileList({ files, onRemove, onMove, describe, disabled }: Props) {
  if (files.length === 0) return null;
  return (
    <ul className="flex flex-col divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
      {files.map((file, i) => (
        <li key={fileKey(file)} className="flex items-center gap-3 px-3 py-2.5">
          <Icon name="file-outline" size={22} className="shrink-0 text-zinc-400" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium" title={file.name}>
              {file.name}
            </p>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {formatBytes(file.size)}
              {describe ? <> · {describe(file, i)}</> : null}
            </p>
          </div>
          {onMove ? (
            <>
              <button
                type="button"
                className={iconButton}
                aria-label={`Move ${file.name} up`}
                disabled={disabled || i === 0}
                onClick={() => onMove(i, i - 1)}
              >
                <Icon name="arrow-up" size={20} />
              </button>
              <button
                type="button"
                className={iconButton}
                aria-label={`Move ${file.name} down`}
                disabled={disabled || i === files.length - 1}
                onClick={() => onMove(i, i + 1)}
              >
                <Icon name="arrow-down" size={20} />
              </button>
            </>
          ) : null}
          {onRemove ? (
            <button
              type="button"
              className={iconButton}
              aria-label={`Remove ${file.name}`}
              disabled={disabled}
              onClick={() => onRemove(i)}
            >
              <Icon name="close" size={20} />
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
