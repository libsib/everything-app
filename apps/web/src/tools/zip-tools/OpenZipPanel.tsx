import type { ZipItem } from '@everything/zip';
import { useState } from 'react';

import { Icon } from '../../components/Icon';
import {
  Button,
  Card,
  downloadBlob,
  ErrorNote,
  FileDrop,
  formatBytes,
  Note,
  ProgressBar,
} from '../../components/ui';
import { canPickFolder, downloadEach, saveToFolder } from './lib/save';
import { useZipJob } from './lib/useZipJob';

/** Long archives are listed partially; "Extract all" still gets everything. */
const MAX_LISTED = 200;

const ZIP_ACCEPT = '.zip,application/zip,application/x-zip-compressed';

type Extraction = { label: string; single: boolean };

export function OpenZipPanel() {
  const [zip, setZip] = useState<File | null>(null);
  const [extraction, setExtraction] = useState<Extraction | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | string>('idle');
  const index = useZipJob<'index'>();
  const extract = useZipJob<'extract'>();
  const busy = index.status.state === 'running' || extract.status.state === 'running';

  const choose = (files: File[]) => {
    const file = files[0] ?? null;
    setZip(file);
    setExtraction(null);
    extract.cancel();
    if (file) void index.run({ kind: 'index', zip: file });
    else index.cancel();
  };

  const run = (items: readonly ZipItem[], label: string, single: boolean) => {
    if (!zip) return;
    setExtraction({ label, single });
    setSaveState('idle');
    void extract.run({ kind: 'extract', zip, items }).then((result) => {
      // One file: download it straight away. Several: the user picks how to save.
      const [first] = result?.files ?? [];
      if (single && first) downloadBlob(first.blob, first.name);
    });
  };

  const save = async (how: 'folder' | 'each') => {
    if (extract.status.state !== 'done') return;
    const { files } = extract.status.result;
    setSaveState('saving');
    try {
      if (how === 'folder') setSaveState((await saveToFolder(files)) ? 'saved' : 'idle');
      else {
        await downloadEach(files);
        setSaveState('saved');
      }
    } catch (e) {
      setSaveState(e instanceof Error ? e.message : String(e));
    }
  };

  const listing = index.status.state === 'done' ? index.status.result.index : null;
  const extractable = listing ? listing.items.filter((i) => !i.encrypted) : [];
  const extracted = extract.status.state === 'done' ? extract.status.result.files : null;
  const saveError = !['idle', 'saving', 'saved'].includes(saveState) ? saveState : null;

  return (
    <div className="flex flex-col gap-4">
      <FileDrop
        files={zip ? [zip] : []}
        onChange={choose}
        accept={ZIP_ACCEPT}
        disabled={busy}
        label="Drop a .zip to open"
        hint="see what’s inside, extract one file or all"
      />

      {index.status.state === 'running' ? (
        <p role="status" className="text-zinc-500 dark:text-zinc-400">
          Reading {zip?.name}…
        </p>
      ) : null}
      {index.status.state === 'error' ? <ErrorNote>{index.status.message}</ErrorNote> : null}

      {zip && listing ? (
        <Card>
          <div>
            <p className="truncate font-semibold" title={zip.name}>
              {zip.name}
            </p>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {listing.items.length} {listing.items.length === 1 ? 'file' : 'files'} ·{' '}
              {formatBytes(listing.totalSize)} unpacked
            </p>
          </div>
          {listing.encryptedCount > 0 ? (
            <Note tone="warning" icon="lock-outline">
              {listing.encryptedCount === listing.items.length
                ? 'This zip is password-protected.'
                : `${listing.encryptedCount} files are password-protected.`}{' '}
              Encrypted zips aren’t supported yet.
            </Note>
          ) : null}
          {listing.unsafeCount > 0 ? (
            <Note tone="warning" icon="shield-lock-outline">
              Skipped {listing.unsafeCount} {listing.unsafeCount === 1 ? 'entry' : 'entries'} with
              unsafe paths (they tried to write outside the folder).
            </Note>
          ) : null}
          {listing.items.length === 0 ? (
            <p className="text-zinc-500 dark:text-zinc-400">This zip has no files.</p>
          ) : (
            <ul className="flex flex-col gap-1" aria-label="Files in the zip">
              {listing.items.slice(0, MAX_LISTED).map((item, i, shown) => (
                <li key={`${item.path}-${item.offset}`} className="flex flex-col gap-1">
                  {item.folder && item.folder !== shown[i - 1]?.folder ? (
                    <p className="mt-1 flex items-center gap-1.5 truncate text-sm text-zinc-500 dark:text-zinc-400">
                      <Icon name="folder-outline" size={16} />
                      {item.folder}
                    </p>
                  ) : null}
                  <div
                    className={`flex items-center gap-3 rounded-xl bg-zinc-50 px-3 py-2 dark:bg-zinc-900 ${item.folder ? 'ml-4' : ''}`}
                  >
                    <Icon
                      name={item.encrypted ? 'lock-outline' : 'file-outline'}
                      size={20}
                      className={`shrink-0 ${item.encrypted ? 'text-red-500' : 'text-indigo-600 dark:text-indigo-400'}`}
                    />
                    <span className="min-w-0 flex-1 truncate" title={item.path}>
                      {item.name}
                    </span>
                    <span className="shrink-0 text-sm text-zinc-500 tabular-nums dark:text-zinc-400">
                      {formatBytes(item.size)}
                    </span>
                    {!item.encrypted ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        icon="download"
                        aria-label={`Extract ${item.name}`}
                        disabled={busy}
                        onClick={() => run([item], item.name, true)}
                      />
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {listing.items.length > MAX_LISTED ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              +{listing.items.length - MAX_LISTED} more files. Use “Extract all” to get everything.
            </p>
          ) : null}
        </Card>
      ) : null}

      {zip && extractable.length > 0 ? (
        <Button
          icon="archive-arrow-down-outline"
          disabled={busy}
          onClick={() => run(extractable, `${extractable.length} files`, false)}
        >
          Extract all ({extractable.length})
        </Button>
      ) : null}

      {extract.status.state === 'running' ? (
        <Card aria-live="polite">
          <div className="flex items-center justify-between gap-3">
            <p>
              Extracting {extraction?.label}…{' '}
              {extract.status.progress === null
                ? ''
                : `${Math.round(extract.status.progress * 100)}%`}
            </p>
            <Button variant="secondary" size="sm" icon="close" onClick={extract.cancel}>
              Cancel
            </Button>
          </div>
          <ProgressBar value={extract.status.progress} label="Extracting" />
        </Card>
      ) : null}

      {extract.status.state === 'error' ? <ErrorNote>{extract.status.message}</ErrorNote> : null}

      {extracted && extraction ? (
        extraction.single ? (
          <Note icon="check-circle-outline">
            Extracted {extraction.label}. The download has started.{' '}
            <button
              type="button"
              className="font-semibold underline"
              onClick={() => extracted[0] && downloadBlob(extracted[0].blob, extracted[0].name)}
            >
              Download again
            </button>
          </Note>
        ) : (
          <Card aria-live="polite">
            <p className="font-semibold">
              Extracted {extracted.length} {extracted.length === 1 ? 'file' : 'files'}
            </p>
            <div className="flex flex-wrap gap-2">
              {canPickFolder() ? (
                <Button
                  icon="folder-outline"
                  disabled={saveState === 'saving'}
                  onClick={() => void save('folder')}
                >
                  Save into a folder…
                </Button>
              ) : null}
              <Button
                variant={canPickFolder() ? 'secondary' : 'primary'}
                icon="download"
                disabled={saveState === 'saving'}
                onClick={() => void save('each')}
              >
                Download all ({extracted.length})
              </Button>
            </div>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {canPickFolder() ? 'Saving into a folder keeps the zip’s sub-folders. ' : ''}
              Downloading saves each file separately; your browser may ask to allow several
              downloads.
            </p>
            {saveState === 'saved' ? (
              <p className="font-semibold text-emerald-600 dark:text-emerald-400" role="status">
                Saved.
              </p>
            ) : null}
            {saveError ? <ErrorNote>{saveError}</ErrorNote> : null}
          </Card>
        )
      ) : null}
    </div>
  );
}
