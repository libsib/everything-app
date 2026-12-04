import { SMALL_IMAGE_PX } from '@everything/pdf/images/naming';
import { useState } from 'react';

import { Icon } from '../../components/Icon';
import { BlobImage } from '../../components/pdf-preview/BlobImage';
import { BusyCard } from '../../components/pdf-preview/JobCards';
import { PdfPasswordPrompt } from '../../components/pdf-preview/PdfPasswordPrompt';
import { Button, Card, downloadBlob, ErrorNote, FileDrop, Note } from '../../components/ui';
import { baseName, PDF_ACCEPT, plural } from '../../lib/pdfFiles';
import { useWorkerTask } from '../../lib/useWorkerTask';
import { formatLabel, pagesLabel, toItems, zipItems, type ImageItem } from './lib/items';
import type { ExtractJob, ExtractResult } from './worker';

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'pdf-images' });

type Scan = { items: ImageItem[]; found: number; skipped: number };

export default function PdfImagesTool() {
  const [file, setFile] = useState<File | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showSmall, setShowSmall] = useState(false);
  const task = useWorkerTask<ExtractJob, ExtractResult, number>(createWorker);
  const { busy, status } = task;

  const start = async (target: File, pw?: string) => {
    setFile(target);
    setScan(null);
    setSelected(new Set());
    setShowSmall(false);
    const result = await task.run({ file: target, password: pw });
    if (result?.kind !== 'done') return;
    const items = toItems(target.name, result.images);
    setScan({ items, found: result.summary.found, skipped: result.summary.skipped });
    setSelected(new Set(items.filter((i) => !i.small).map((i) => i.id)));
  };

  const choose = (files: File[]) => {
    const next = files[0];
    if (next) void start(next);
    else {
      task.reset();
      setFile(null);
      setScan(null);
    }
  };

  const locked = status.state === 'done' && status.result.kind === 'locked' ? status.result : null;
  const smallCount = scan?.items.filter((i) => i.small).length ?? 0;
  const visible = scan ? scan.items.filter((i) => showSmall || !i.small) : [];
  const chosen = visible.filter((i) => selected.has(i.id));
  const hasCmyk = visible.some((i) => i.cmyk);
  const hasJp2 = visible.some((i) => i.format === 'jp2');

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Pulls out the original photos and pictures inside a PDF at full quality, without
        re-rendering pages.
      </p>

      <FileDrop
        files={file ? [file] : []}
        onChange={choose}
        accept={PDF_ACCEPT}
        disabled={busy}
        label="Drop a PDF"
        hint="PDF files only"
      />

      {busy ? (
        <BusyCard
          label="Finding images…"
          value={status.state === 'running' ? status.progress : null}
          onCancel={() => {
            task.cancel();
            setFile(null);
          }}
        />
      ) : null}

      {locked && file ? (
        <PdfPasswordPrompt
          key={file.name + String(locked.wrongPassword)}
          fileName={file.name}
          wrongPassword={locked.wrongPassword}
          onSubmit={(pw) => void start(file, pw)}
        />
      ) : null}

      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}

      {scan && file ? (
        <>
          <Card aria-live="polite">
            <div>
              <h3 className="font-semibold">
                {scan.items.length === 0
                  ? 'No images we can extract'
                  : `${plural(scan.items.length, 'image')} found`}
              </h3>
              {scan.found === 0 ? (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  This PDF has no embedded pictures. It may be text or vector graphics only.
                </p>
              ) : null}
              {scan.skipped > 0 ? (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  {plural(scan.skipped, 'image')} skipped (unsupported format).
                </p>
              ) : null}
            </div>
            {smallCount > 0 ? (
              <div>
                <Button variant="ghost" size="sm" onClick={() => setShowSmall(!showSmall)}>
                  {showSmall
                    ? `Hide ${plural(smallCount, 'small image')}`
                    : `Show ${plural(smallCount, 'small image')} (under ${SMALL_IMAGE_PX}px)`}
                </Button>
              </div>
            ) : null}
          </Card>

          {visible.length > 0 ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  {chosen.length} of {visible.length} selected
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setSelected(
                      chosen.length === visible.length
                        ? new Set()
                        : new Set(visible.map((i) => i.id)),
                    )
                  }
                >
                  {chosen.length === visible.length ? 'Select none' : 'Select all'}
                </Button>
              </div>

              {hasCmyk || hasJp2 ? (
                <Note>
                  {hasCmyk ? 'CMYK: colours may look inverted in some viewers. ' : ''}
                  {hasJp2
                    ? 'JPEG 2000 images can’t be previewed in most browsers, but download fine.'
                    : ''}
                </Note>
              ) : null}

              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {visible.map((item) => (
                  <ImageTile
                    key={item.id}
                    item={item}
                    selected={selected.has(item.id)}
                    onToggle={() => toggle(item.id)}
                  />
                ))}
              </ul>

              <Button
                block
                icon="folder-zip-outline"
                disabled={chosen.length === 0}
                onClick={() => downloadBlob(zipItems(chosen), `${baseName(file.name)}-images.zip`)}
              >
                Download {plural(chosen.length, 'image')} as zip
              </Button>
            </>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function ImageTile({
  item,
  selected,
  onToggle,
}: {
  item: ImageItem;
  selected: boolean;
  onToggle: () => void;
}) {
  const label = `${formatLabel(item.format)} · ${item.width}×${item.height}`;
  return (
    <li
      className={`flex flex-col overflow-hidden rounded-xl border-2 transition ${
        selected
          ? 'border-indigo-500 dark:border-indigo-400'
          : 'border-zinc-200 dark:border-zinc-800'
      }`}
    >
      <button
        type="button"
        aria-pressed={selected}
        aria-label={`${selected ? 'Deselect' : 'Select'} ${item.name} (${label}, ${pagesLabel(item.pages)})`}
        onClick={onToggle}
        className="relative flex aspect-square items-center justify-center bg-[repeating-conic-gradient(#e4e4e7_0_25%,#fafafa_0_50%)] bg-[length:16px_16px] outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 focus-visible:ring-inset dark:bg-[repeating-conic-gradient(#27272a_0_25%,#18181b_0_50%)]"
      >
        {item.format === 'jp2' ? (
          <span className="flex flex-col items-center gap-1 text-zinc-500">
            <Icon name="image-outline" size={36} />
            <span className="text-xs">No preview</span>
          </span>
        ) : (
          <BlobImage blob={item.blob} alt="" className="max-h-full max-w-full object-contain" />
        )}
        <span
          aria-hidden="true"
          className={`absolute top-2 right-2 flex size-6 items-center justify-center rounded-full border-2 ${
            selected
              ? 'border-indigo-600 bg-indigo-600 text-white'
              : 'border-zinc-400 bg-white/90 dark:bg-zinc-900/90'
          }`}
        >
          {selected ? <Icon name="check" size={16} /> : null}
        </span>
      </button>
      <div className="flex items-center gap-1 p-2">
        <div className="min-w-0 flex-1 text-xs">
          <p className="truncate font-medium">{label}</p>
          <p className="truncate text-zinc-500 dark:text-zinc-400">{pagesLabel(item.pages)}</p>
        </div>
        <button
          type="button"
          aria-label={`Download ${item.name}`}
          title={`Download ${item.name}`}
          onClick={() => downloadBlob(item.blob, item.name)}
          className="flex size-9 shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-indigo-500/60 focus-visible:outline-none dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
        >
          <Icon name="download" size={20} />
        </button>
      </div>
    </li>
  );
}
