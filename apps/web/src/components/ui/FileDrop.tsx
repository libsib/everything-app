import { useId, useState, type DragEvent, type ReactNode } from 'react';

import { fileKey, matchesAccept, moveItem } from '../../lib/files';
import { Icon } from '../Icon';
import { FileList } from './FileList';

type Props = {
  /** The chosen files (controlled). */
  files: readonly File[];
  onChange: (files: File[]) => void;
  /** Same syntax as `<input accept>`: ".pdf,image/*". Also applied to dropped files. */
  accept?: string;
  /** Allow several files; new picks are appended. Otherwise a new pick replaces the file. */
  multiple?: boolean;
  /** Show up/down buttons to reorder the list (e.g. pages to merge). */
  reorderable?: boolean;
  /** Main text in the drop zone. */
  label?: string;
  /** Smaller text under it, e.g. "PDF files only". */
  hint?: ReactNode;
  /** Extra text per file in the list. */
  describe?: (file: File, index: number) => ReactNode;
  disabled?: boolean;
};

/**
 * Drag-and-drop zone plus click-to-pick (a real `<input type="file">`, so it's
 * keyboard accessible), followed by the chosen files with remove buttons.
 * Files are only read locally by the tool; nothing is uploaded.
 */
export function FileDrop({
  files,
  onChange,
  accept,
  multiple = false,
  reorderable = false,
  label,
  hint,
  describe,
  disabled,
}: Props) {
  const id = useId();
  const [dragging, setDragging] = useState(false);
  const [rejected, setRejected] = useState<string | null>(null);

  const add = (picked: File[]) => {
    const ok = picked.filter((f) => matchesAccept(f, accept));
    const skipped = picked.length - ok.length;
    setRejected(
      skipped > 0
        ? `${skipped === 1 ? 'One file was' : `${skipped} files were`} skipped (wrong type).`
        : null,
    );
    if (ok.length === 0) return;
    if (!multiple) {
      onChange([ok[0]]);
      return;
    }
    const seen = new Set(files.map(fileKey));
    onChange([...files, ...ok.filter((f) => !seen.has(fileKey(f)))]);
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    add(Array.from(e.dataTransfer.files));
  };

  const onDragOver = (e: DragEvent) => {
    e.preventDefault();
    if (!disabled) setDragging(true);
  };

  const chosen = files.length > 0;
  const text = label ?? (multiple ? 'Drop files here' : 'Drop a file here');

  return (
    <div className="flex flex-col gap-3">
      <label
        htmlFor={id}
        onDragOver={onDragOver}
        onDragEnter={onDragOver}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed px-4 text-center transition focus-within:ring-2 focus-within:ring-indigo-500/60 ${
          chosen && !multiple ? 'py-5' : 'py-10'
        } ${
          dragging
            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/10'
            : 'border-zinc-300 hover:border-indigo-400 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900'
        } ${disabled ? 'pointer-events-none opacity-60' : ''}`}
      >
        <Icon
          name="file-upload-outline"
          size={32}
          className="text-indigo-600 dark:text-indigo-400"
        />
        <span className="font-semibold">
          {chosen && !multiple ? 'Drop another file to replace it' : text}
        </span>
        <span className="text-sm text-zinc-500 dark:text-zinc-400">
          or{' '}
          <span className="font-medium text-indigo-600 dark:text-indigo-400">click to choose</span>
          {hint ? <> · {hint}</> : null}
        </span>
        <input
          id={id}
          type="file"
          className="sr-only"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          onChange={(e) => {
            add(Array.from(e.target.files ?? []));
            // Allow picking the same file again after removing it.
            e.target.value = '';
          }}
        />
      </label>
      {rejected ? <p className="text-sm text-red-600 dark:text-red-400">{rejected}</p> : null}
      <FileList
        files={files}
        describe={describe}
        disabled={disabled}
        onRemove={(i) => onChange(files.filter((_, j) => j !== i))}
        onMove={reorderable ? (from, to) => onChange(moveItem(files, from, to)) : undefined}
      />
    </div>
  );
}
