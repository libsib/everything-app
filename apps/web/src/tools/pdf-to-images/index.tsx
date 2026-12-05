import {
  FORMAT_OPTIONS,
  RES_OPTIONS,
  type PageImageFormat,
  type PageResolution,
} from '@everything/pdf/page-images';
import { useEffect, useRef, useState } from 'react';

import { Labelled } from '../../components/media/Labelled';
import {
  BlobImage,
  DownloadCard,
  JobProgress,
  LargePdfNote,
  PageGrid,
  PreviewStatus,
  renderPageImage,
  usePdfPreview,
  type PdfPreviewDoc,
} from '../../components/pdf';
import { Icon } from '../../components/Icon';
import {
  Button,
  Card,
  downloadBlob,
  ErrorNote,
  FileDrop,
  formatBytes,
  Segmented,
} from '../../components/ui';
import { baseName, PDF_ACCEPT, plural } from '../../lib/pdfFiles';
import { exportPages, zipName, zipPageImages, type PageImage } from './lib/pages';

type Status =
  | { state: 'idle' }
  | { state: 'running'; done: number; total: number }
  | { state: 'done'; images: PageImage[] }
  | { state: 'error'; message: string };

const allPages = (count: number) => new Set(Array.from({ length: count }, (_, i) => i));

export default function PdfToImagesTool() {
  const [file, setFile] = useState<File | null>(null);
  const preview = usePdfPreview(file);
  const { doc, pages } = preview;
  // The selection belongs to one document; a new document starts with every page selected.
  const [selection, setSelection] = useState<{ doc: PdfPreviewDoc; pages: Set<number> } | null>(
    null,
  );
  const selected = doc && selection?.doc === doc ? selection.pages : allPages(pages);
  const [resolution, setResolution] = useState<PageResolution>('standard');
  const [format, setFormat] = useState<PageImageFormat>('jpeg');
  const [status, setStatus] = useState<Status>({ state: 'idle' });
  const job = useRef<AbortController | null>(null);
  const busy = status.state === 'running';

  useEffect(() => () => job.current?.abort(), []);

  const stop = () => {
    job.current?.abort();
    job.current = null;
  };

  const reset = () => {
    stop();
    setStatus({ state: 'idle' });
  };

  const choose = (files: File[]) => {
    reset();
    setFile(files[0] ?? null);
  };

  const select = (next: Set<number>) => {
    if (!doc) return;
    reset();
    setSelection({ doc, pages: next });
  };

  const toggle = (i: number) => {
    const next = new Set(selected);
    if (next.has(i)) next.delete(i);
    else next.add(i);
    select(next);
  };

  const run = async () => {
    if (!doc || !file) return;
    stop();
    const controller = new AbortController();
    job.current = controller;
    const mine = () => job.current === controller;
    setStatus({ state: 'running', done: 0, total: selected.size });
    try {
      const images = await exportPages(
        baseName(file.name),
        selected,
        pages,
        { resolution, format },
        (index, options) => renderPageImage(doc, index, { ...options, signal: controller.signal }),
        (done, total) => {
          if (mine()) setStatus({ state: 'running', done, total });
        },
        controller.signal,
      );
      if (mine()) setStatus({ state: 'done', images });
    } catch (e) {
      if (!mine() || controller.signal.aborted) return;
      setStatus({
        state: 'error',
        message: e instanceof Error && e.message ? e.message : 'Could not render the pages.',
      });
    } finally {
      if (mine()) job.current = null;
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <FileDrop
        files={file ? [file] : []}
        onChange={choose}
        accept={PDF_ACCEPT}
        disabled={busy}
        label="Drop a PDF"
        hint="Each selected page becomes a JPEG or PNG image"
        describe={() => (doc ? plural(pages, 'page') : preview.loading ? 'Reading…' : 'PDF')}
      />
      <PreviewStatus file={file} preview={preview} />
      {file ? <LargePdfNote bytes={file.size} /> : null}

      {file && doc ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Click pages to include them · {selected.size} of {pages} selected
            </p>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => select(selected.size === pages ? new Set() : allPages(pages))}
            >
              {selected.size === pages ? 'Clear' : 'Select all'}
            </Button>
          </div>
          <PageGrid
            doc={doc}
            count={pages}
            isSelected={(i) => selected.has(i)}
            onActivate={toggle}
            disabled={busy}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Labelled label="Resolution">
              <Segmented
                label="Resolution"
                options={RES_OPTIONS}
                value={resolution}
                onChange={(r) => {
                  setResolution(r);
                  reset();
                }}
                disabled={busy}
              />
            </Labelled>
            <Labelled label="Format">
              <Segmented
                label="Format"
                options={FORMAT_OPTIONS}
                value={format}
                onChange={(f) => {
                  setFormat(f);
                  reset();
                }}
                disabled={busy}
              />
            </Labelled>
          </div>

          {status.state === 'running' ? (
            <JobProgress
              label={`Rendering page ${Math.min(status.done + 1, status.total)} of ${status.total}…`}
              value={status.total > 0 ? status.done / status.total : null}
              onCancel={reset}
            />
          ) : (
            <Button
              block
              icon="file-export-outline"
              disabled={selected.size === 0}
              onClick={() => void run()}
            >
              Export {plural(selected.size, 'image')}
            </Button>
          )}
        </>
      ) : null}

      {status.state === 'done' && file ? (
        <PageImagesResult images={status.images} pdfBaseName={baseName(file.name)} />
      ) : null}
      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}
    </div>
  );
}

function PageImagesResult({ images, pdfBaseName }: { images: PageImage[]; pdfBaseName: string }) {
  const [zipping, setZipping] = useState(false);
  const [zipError, setZipError] = useState<string | null>(null);
  const total = images.reduce((s, i) => s + i.blob.size, 0);

  if (images.length === 1) {
    const [img] = images;
    return (
      <DownloadCard
        title="Image ready"
        subtitle={`${img.name} · ${formatBytes(img.blob.size)}`}
        blob={img.blob}
        name={img.name}
      >
        <BlobImage
          blob={img.blob}
          alt={`Page ${img.page + 1}`}
          className="max-h-[50vh] w-auto self-start rounded-lg border border-zinc-200 dark:border-zinc-800"
        />
      </DownloadCard>
    );
  }

  const downloadZip = async () => {
    setZipping(true);
    setZipError(null);
    try {
      downloadBlob(await zipPageImages(images), zipName(pdfBaseName));
    } catch {
      setZipError('Could not build the zip. Download the images one by one instead.');
    } finally {
      setZipping(false);
    }
  };

  return (
    <Card aria-live="polite">
      <div className="flex items-center gap-3">
        <Icon
          name="check-circle-outline"
          size={28}
          className="shrink-0 text-emerald-600 dark:text-emerald-400"
        />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">{images.length} images ready</h3>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">{formatBytes(total)} in total</p>
        </div>
      </div>
      <div>
        <Button icon="folder-zip-outline" disabled={zipping} onClick={() => void downloadZip()}>
          {zipping ? 'Building zip…' : 'Download all as zip'}
        </Button>
      </div>
      {zipError ? <ErrorNote>{zipError}</ErrorNote> : null}
      <ul className="flex max-h-[28rem] flex-col divide-y divide-zinc-200 overflow-auto rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
        {images.map((img) => (
          <li key={img.name} className="flex items-center gap-3 px-3 py-2">
            {/* No previews here: decoding dozens of full-size pages would use a lot of memory. */}
            <Icon name="image-outline" size={22} className="shrink-0 text-zinc-400" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium" title={img.name}>
                {img.name}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Page {img.page + 1} · {formatBytes(img.blob.size)}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              icon="download"
              aria-label={`Download ${img.name}`}
              onClick={() => downloadBlob(img.blob, img.name)}
            >
              Download
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
