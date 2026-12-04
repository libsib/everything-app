import type { Margin, PageSize } from '@everything/pdf/images-to-pdf';
import { useState } from 'react';

import { BlobImage } from '../../components/pdf-preview/BlobImage';
import { BusyCard, DownloadCard } from '../../components/pdf-preview/JobCards';
import { Button, ErrorNote, FileDrop, fileKey, formatBytes, Segmented } from '../../components/ui';
import { plural } from '../../lib/pdfFiles';
import { useWorkerTask } from '../../lib/useWorkerTask';
import type { ImagesJob, ImagesResult } from './worker';

const PAGE_SIZES = [
  { value: 'fit', label: 'Fit image', hint: 'Page = photo shape' },
  { value: 'a4', label: 'A4', hint: 'Standard paper' },
] as const satisfies readonly { value: PageSize; label: string; hint: string }[];

const MARGINS = [
  { value: 'none', label: 'No margin' },
  { value: 'small', label: 'Small margin' },
] as const satisfies readonly { value: Margin; label: string }[];

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'images-to-pdf' });

export default function ImagesToPdfTool() {
  const [images, setImages] = useState<File[]>([]);
  const [pageSize, setPageSize] = useState<PageSize>('a4');
  const [margin, setMargin] = useState<Margin>('small');
  const task = useWorkerTask<ImagesJob, ImagesResult, number>(createWorker);
  const { busy, status } = task;

  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      task.reset();
    };

  const create = () => void task.run({ images, pageSize, margin });

  return (
    <div className="flex flex-col gap-5">
      <FileDrop
        files={images}
        onChange={change(setImages)}
        accept="image/*"
        multiple
        reorderable
        disabled={busy}
        label="Drop photos or scans"
        hint="JPEG, PNG, WebP… each image becomes one page"
        describe={(_, i) => `Page ${i + 1}`}
      />

      {images.length > 0 ? (
        <>
          <Thumbnails images={images} />

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                Page size
              </span>
              <Segmented
                label="Page size"
                options={PAGE_SIZES}
                value={pageSize}
                onChange={change(setPageSize)}
                disabled={busy}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Margin</span>
              <Segmented
                label="Margin"
                options={MARGINS}
                value={margin}
                onChange={change(setMargin)}
                disabled={busy}
              />
            </div>
          </div>

          {busy ? (
            <BusyCard
              label="Creating PDF…"
              value={status.state === 'running' ? status.progress : null}
              onCancel={task.cancel}
            />
          ) : (
            <Button block icon="file-image-outline" onClick={create}>
              Create PDF ({plural(images.length, 'page')})
            </Button>
          )}
        </>
      ) : null}

      {status.state === 'done' ? (
        <DownloadCard
          title="PDF created"
          subtitle={`${plural(status.result.pages, 'page')} · ${formatBytes(status.result.blob.size)}`}
          blob={status.result.blob}
          name="images.pdf"
        />
      ) : null}
      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}
    </div>
  );
}

/** Small previews in page order, so the order is easy to check before creating the PDF. */
function Thumbnails({ images }: { images: readonly File[] }) {
  return (
    <ol className="grid grid-cols-4 gap-2 sm:grid-cols-6" aria-label="Page order">
      {images.map((file, i) => (
        <li key={fileKey(file)} className="flex flex-col items-center gap-1">
          <BlobImage
            blob={file}
            alt={`Page ${i + 1}: ${file.name}`}
            className="aspect-square w-full rounded-lg border border-zinc-200 bg-zinc-50 object-cover dark:border-zinc-800 dark:bg-zinc-900"
          />
          <span className="text-xs text-zinc-500 dark:text-zinc-400">{i + 1}</span>
        </li>
      ))}
    </ol>
  );
}
