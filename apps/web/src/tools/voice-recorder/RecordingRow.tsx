import { formatBytes, formatDuration } from '@everything/shared';
import { useState, type FormEvent } from 'react';

import { Icon } from '../../components/Icon';
import { Button, downloadBlob, ProgressBar, TextInput } from '../../components/ui';
import { displayName, type Recording } from './lib/recordings';

type Props = {
  item: Recording;
  /** This row is loaded in the player. */
  active: boolean;
  playing: boolean;
  positionMs: number;
  disabled?: boolean;
  onTogglePlay: () => void;
  /** Throws a user-facing message if the name is unusable. */
  onRename: (name: string) => void;
  onDelete: () => void;
};

/** One recording: play/pause, name and details, rename, download and delete (confirmed). */
export function RecordingRow({
  item,
  active,
  playing,
  positionMs,
  disabled,
  onTogglePlay,
  onRename,
  onDelete,
}: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const title = displayName(item);
  const date = new Date(item.createdAt).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (draft === null) return;
    try {
      onRename(draft);
      setDraft(null);
      setRenameError(null);
    } catch (err) {
      setRenameError(err instanceof Error ? err.message : 'Could not rename');
    }
  };

  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-3 sm:p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
      <div className="flex items-center gap-3">
        <button
          type="button"
          aria-label={playing ? `Pause ${title}` : `Play ${title}`}
          onClick={onTogglePlay}
          disabled={disabled}
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600 transition outline-none hover:bg-indigo-100 focus-visible:ring-2 focus-visible:ring-indigo-500/60 disabled:opacity-40 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/20"
        >
          <Icon name={playing ? 'pause' : 'play'} size={24} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium" title={item.name}>
            {title}
          </p>
          <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
            {[
              item.durationMs > 0 ? formatDuration(item.durationMs) : null,
              formatBytes(item.blob.size),
              item.ext.replace('.', '').toUpperCase(),
              date,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
      </div>

      {active && item.durationMs > 0 ? (
        <div className="flex items-center gap-3">
          <ProgressBar label={`${title} playback`} value={positionMs / item.durationMs} />
          <span className="shrink-0 text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
            {formatDuration(Math.min(positionMs, item.durationMs))} /{' '}
            {formatDuration(item.durationMs)}
          </span>
        </div>
      ) : null}

      {draft !== null ? (
        <form onSubmit={save} className="flex flex-col gap-2">
          <TextInput
            label="Recording name"
            value={draft}
            onChange={(v) => {
              setDraft(v);
              setRenameError(null);
            }}
            error={renameError}
            aria-invalid={renameError ? true : undefined}
            autoFocus
            onFocus={(e) => e.currentTarget.select()}
            maxLength={120}
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setDraft(null);
                setRenameError(null);
              }}
            >
              Cancel
            </Button>
            <Button size="sm" icon="check" type="submit">
              Save
            </Button>
          </div>
        </form>
      ) : confirmDelete ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <span className="text-sm text-zinc-600 dark:text-zinc-300">Delete this recording?</span>
          <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
            Cancel
          </Button>
          <Button size="sm" variant="danger" icon="delete-outline" onClick={onDelete}>
            Delete
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap justify-end gap-1">
          <Button
            size="sm"
            variant="ghost"
            icon="pencil-outline"
            disabled={disabled}
            onClick={() => setDraft(title)}
          >
            Rename
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon="download"
            onClick={() => downloadBlob(item.blob, item.name)}
          >
            Download
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon="delete-outline"
            disabled={disabled}
            onClick={() => setConfirmDelete(true)}
          >
            Delete
          </Button>
        </div>
      )}
    </li>
  );
}
