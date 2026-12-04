import {
  defaultArchiveName,
  MAX_ZIP_BYTES,
  toArchiveFileName,
  type Compression,
} from '@everything/zip';
import { useState } from 'react';

import {
  Button,
  Card,
  downloadBlob,
  ErrorNote,
  FileDrop,
  formatBytes,
  Note,
  ProgressBar,
  Segmented,
  TextInput,
} from '../../components/ui';
import { useZipJob } from './lib/useZipJob';

const COMPRESSION = [
  { value: 'store', label: 'Store', hint: 'Fastest' },
  { value: 'normal', label: 'Normal', hint: 'Smaller' },
] as const;

/** Above this, warn that the zip is built in browser memory before the download. */
const BIG = 1024 ** 3;

export function CreateZipPanel() {
  const [files, setFiles] = useState<File[]>([]);
  const [name, setName] = useState(defaultArchiveName);
  const [compression, setCompression] = useState<Compression>('normal');
  const [made, setMade] = useState<{ name: string; count: number; input: number } | null>(null);
  const job = useZipJob<'create'>();
  const busy = job.status.state === 'running';
  const total = files.reduce((sum, f) => sum + f.size, 0);
  const archiveName = toArchiveFileName(name);

  const edit = () => {
    job.reset();
    setMade(null);
  };

  const create = () => {
    const snapshot = { name: archiveName, count: files.length, input: total };
    void job.run({ kind: 'create', files, compression }).then((result) => {
      if (!result) return;
      setMade(snapshot);
      downloadBlob(result.blob, snapshot.name);
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <FileDrop
        files={files}
        multiple
        disabled={busy}
        onChange={(next) => {
          setFiles(next);
          edit();
        }}
        label="Drop files to zip"
        hint="any type, as many as you like"
      />

      {files.length > 0 ? (
        <Card>
          <p className="font-semibold">
            {files.length} {files.length === 1 ? 'file' : 'files'} · {formatBytes(total)}
          </p>
          <TextInput
            label="Archive name"
            value={name}
            onChange={(v) => {
              setName(v);
              edit();
            }}
            placeholder={defaultArchiveName()}
            autoComplete="off"
            spellCheck={false}
            disabled={busy}
            hint={`Saved as ${archiveName}`}
          />
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Compression
            </span>
            <Segmented
              label="Compression"
              options={COMPRESSION}
              value={compression}
              onChange={(v) => {
                setCompression(v);
                edit();
              }}
              disabled={busy}
            />
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Photos, videos, PDFs and other already-compressed files are always stored as-is.
            </p>
          </div>
        </Card>
      ) : null}

      {total > BIG && total <= MAX_ZIP_BYTES ? (
        <Note tone="warning" icon="memory">
          These files add up to {formatBytes(total)}. They are read in chunks, but the zip is kept
          by your browser until you download it, so this may fail on devices with little memory.
        </Note>
      ) : null}

      {total > MAX_ZIP_BYTES ? (
        <ErrorNote>
          These files add up to {formatBytes(total)}. A zip can hold up to 4 GB. Remove some files.
        </ErrorNote>
      ) : files.length > 0 && !busy ? (
        <Button icon="folder-zip-outline" onClick={create}>
          Create {archiveName}
        </Button>
      ) : null}

      {job.status.state === 'running' ? (
        <Card aria-live="polite">
          <div className="flex items-center justify-between gap-3">
            <p>
              Zipping…{' '}
              {job.status.progress === null ? '' : `${Math.round(job.status.progress * 100)}%`}
            </p>
            <Button variant="secondary" size="sm" icon="close" onClick={job.cancel}>
              Cancel
            </Button>
          </div>
          <ProgressBar value={job.status.progress} label="Zipping" />
        </Card>
      ) : null}

      {job.status.state === 'error' ? <ErrorNote>{job.status.message}</ErrorNote> : null}

      {job.status.state === 'done' && made ? (
        <Card aria-live="polite">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Zip ready: {made.name}</p>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                {made.count} {made.count === 1 ? 'file' : 'files'} · {formatBytes(made.input)} →{' '}
                {formatBytes(job.status.result.blob.size)}. The download has started.
              </p>
            </div>
          </div>
          <Button
            variant="secondary"
            icon="download"
            onClick={() =>
              job.status.state === 'done' && downloadBlob(job.status.result.blob, made.name)
            }
          >
            Download again
          </Button>
        </Card>
      ) : null}
    </div>
  );
}
