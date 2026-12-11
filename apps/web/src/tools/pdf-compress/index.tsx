import { LEVEL_OPTIONS, RASTER_LEVELS, type CompressLevel } from '@everything/pdf/compress/presets';
import { percentSaved } from '@everything/shared';
import { useEffect, useRef, useState } from 'react';

import { Icon } from '../../components/Icon';
import {
  DownloadCard,
  JobProgress,
  PasswordPrompt,
  PreviewPasswordError,
} from '../../components/pdf';
import {
  Button,
  Card,
  downloadBlob,
  ErrorNote,
  FileDrop,
  formatBytes,
  Segmented,
  Toggle,
} from '../../components/ui';
import { useHandoff } from '../../lib/handoff';
import { recordWebOutput } from '../../lib/history';
import { baseName, PDF_ACCEPT } from '../../lib/pdfFiles';
import { JobCancelledError, runWorkerJob } from '../../lib/workerJob';
import { renderPdfPages } from './lib/flattenPages';
import type { BatchCompressResult, CompressJob, RasterCompressInput } from './worker';

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'pdf-compress' });

type RunState =
  | { state: 'idle' }
  | { state: 'running'; label: string; progress: number | null }
  | { state: 'done'; result: BatchCompressResult }
  | { state: 'error'; message: string };

export default function PdfCompressTool() {
  // A PDF handed over by the compress hub opens ready to go.
  const handed = useHandoff('pdf-compress');
  const [files, setFiles] = useState<File[]>(() => handed);
  const [password, setPassword] = useState<string | undefined>(undefined);
  const [level, setLevel] = useState<CompressLevel>('balanced');
  const [flattenPages, setFlattenPages] = useState(false);
  const [status, setStatus] = useState<RunState>({ state: 'idle' });
  const abortRef = useRef<AbortController | null>(null);
  const recordedBatchRef = useRef<WeakSet<Blob>>(new WeakSet());

  const busy = status.state === 'running';

  useEffect(() => () => abortRef.current?.abort(), []);

  const cancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus({ state: 'idle' });
  };

  const reset = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatus({ state: 'idle' });
  };

  const run = async (pw = password, flatten = flattenPages) => {
    if (files.length === 0) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const isCurrent = () => abortRef.current === controller;
    setPassword(pw);

    if (!flatten) {
      setStatus({
        state: 'running',
        label: files.length > 1 ? `Compressing ${files.length} PDFs…` : 'Compressing PDF…',
        progress: null,
      });
      try {
        const result = await runWorkerJob<CompressJob, BatchCompressResult, number>(
          createWorker,
          {
            kind: 'optimize',
            files: files.map((file) => ({ file, password: files.length === 1 ? pw : undefined })),
            level,
          },
          {
            signal: controller.signal,
            onProgress: (p) => {
              if (isCurrent()) {
                setStatus({
                  state: 'running',
                  label:
                    files.length > 1 ? `Compressing ${files.length} PDFs…` : 'Compressing PDF…',
                  progress: p,
                });
              }
            },
          },
        );
        if (isCurrent()) {
          abortRef.current = null;
          setStatus({ state: 'done', result });
        }
      } catch (e) {
        if (e instanceof JobCancelledError || !isCurrent()) return;
        abortRef.current = null;
        setStatus({
          state: 'error',
          message: e instanceof Error && e.message ? e.message : 'Compression failed.',
        });
      }
      return;
    }

    // Rasterize / "Flatten pages" mode: renders pages via pdf.js, builds compressed PDF in worker.
    const preset = RASTER_LEVELS[level];
    const rasterInputs: RasterCompressInput[] = [];
    try {
      for (const [idx, file] of files.entries()) {
        try {
          const pages = await renderPdfPages(file, {
            maxWidth: preset.maxWidth,
            quality: preset.quality,
            password: files.length === 1 ? pw : undefined,
            signal: controller.signal,
            onProgress: (p) => {
              if (isCurrent()) {
                setStatus({
                  state: 'running',
                  label: `Flattening ${files.length > 1 ? `PDF ${idx + 1}/${files.length}` : 'pages'}…`,
                  progress: ((idx + p) / files.length) * 0.85,
                });
              }
            },
          });
          rasterInputs.push({ fileName: file.name, beforeBytes: file.size, pages });
        } catch (e) {
          if (e instanceof PreviewPasswordError) {
            if (files.length === 1 && isCurrent()) {
              abortRef.current = null;
              setStatus({
                state: 'done',
                result: {
                  items: [
                    { kind: 'needs-password', fileName: file.name, wrongPassword: e.wrongPassword },
                  ],
                  needsPassword: {
                    kind: 'needs-password',
                    index: 0,
                    wrongPassword: e.wrongPassword,
                  },
                },
              });
              return;
            }
            throw e;
          }
          throw e;
        }
      }

      const transfer: Transferable[] = [];
      for (const item of rasterInputs) {
        for (const page of item.pages) transfer.push(page.jpeg.buffer);
      }

      if (isCurrent()) {
        setStatus({ state: 'running', label: 'Saving PDF…', progress: 0.9 });
      }
      const result = await runWorkerJob<CompressJob, BatchCompressResult, number>(
        createWorker,
        { kind: 'rasterize', files: rasterInputs },
        {
          signal: controller.signal,
          transfer,
          onProgress: (p) => {
            if (isCurrent()) {
              setStatus({ state: 'running', label: 'Saving PDF…', progress: 0.85 + p * 0.15 });
            }
          },
        },
      );
      if (isCurrent()) {
        abortRef.current = null;
        setStatus({ state: 'done', result });
      }
    } catch (e) {
      if (e instanceof JobCancelledError || controller.signal.aborted || !isCurrent()) return;
      abortRef.current = null;
      setStatus({
        state: 'error',
        message: e instanceof Error && e.message ? e.message : 'Compression failed.',
      });
    }
  };

  const result = status.state === 'done' ? status.result : null;

  useEffect(() => {
    if (!result || files.length <= 1) return;
    for (const item of result.items) {
      if (item.kind !== 'done' || recordedBatchRef.current.has(item.blob)) continue;
      recordedBatchRef.current.add(item.blob);
      void recordWebOutput({
        blob: item.blob,
        name: `${baseName(item.fileName)}-compressed.pdf`,
        toolId: 'pdf-compress',
      });
    }
  }, [result, files.length]);

  const singleFile = files.length === 1 ? files[0] : null;
  const singleItem = result && result.items.length === 1 ? result.items[0] : null;
  const needsPw = result?.needsPassword;

  const canSuggestFlatten =
    !!singleFile &&
    singleItem &&
    (singleItem.kind === 'compact' ||
      (singleItem.kind === 'done' &&
        percentSaved(singleFile.size, singleItem.blob.size) < 15 &&
        singleItem.blob.size >= 512 * 1024)) &&
    !singleItem.flattened;

  const singleDoneSubtitle = (
    item: Extract<typeof singleItem, { kind: 'done' }>,
    sizeBefore: number,
  ) => {
    const sizes = `${formatBytes(sizeBefore)} → ${formatBytes(item.blob.size)}`;
    if (item.flattened && item.pageCount) return `${sizes} · Flattened ${item.pageCount} pages`;
    if (item.stats.recompressed > 0) {
      return `${sizes} · ${item.stats.recompressed} of ${item.stats.images} images compressed`;
    }
    return `${sizes} · Optimized PDF streams & structure`;
  };

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Compresses photos, lossless raster images, and bloated PDF streams while keeping text crisp.
        Turn on page flattening for vector-heavy or stubborn PDFs.
      </p>

      <FileDrop
        files={files}
        onChange={(next) => {
          setFiles(next);
          setPassword(undefined);
          reset();
        }}
        multiple
        accept={PDF_ACCEPT}
        disabled={busy}
        label="Drop PDFs here"
        hint="One or more PDF files"
      />

      {files.length > 0 ? (
        <>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              Compression
            </span>
            <Segmented
              label="Compression"
              options={LEVEL_OPTIONS}
              value={level}
              onChange={(l) => {
                setLevel(l);
                if (!needsPw) reset();
              }}
              disabled={busy}
            />
          </div>

          <Card>
            <Toggle
              checked={flattenPages}
              disabled={busy}
              onChange={(v) => {
                setFlattenPages(v);
                if (!needsPw) reset();
              }}
              label="Flatten pages as images"
              hint="Rebuilds each page as a compressed image for minimum file size (text becomes non-selectable)"
            />
          </Card>

          {busy ? (
            <JobProgress label={status.label} value={status.progress} onCancel={cancel} />
          ) : !needsPw ? (
            <Button block icon="file-download-outline" onClick={() => void run()}>
              {files.length > 1 ? `Compress ${files.length} PDFs` : 'Compress'}
            </Button>
          ) : null}
        </>
      ) : null}

      {needsPw && singleFile ? (
        <PasswordPrompt
          key={String(needsPw.wrongPassword)}
          fileName={singleFile.name}
          wrongPassword={needsPw.wrongPassword}
          onSubmit={(pw) => void run(pw)}
        />
      ) : null}

      {singleFile && singleItem?.kind === 'done' ? (
        <DownloadCard
          title={`${percentSaved(singleFile.size, singleItem.blob.size)}% smaller`}
          subtitle={singleDoneSubtitle(singleItem, singleFile.size)}
          blob={singleItem.blob}
          name={`${baseName(singleFile.name)}-compressed.pdf`}
        >
          {canSuggestFlatten ? (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Still large? Flattening pages can shrink dense vectors or fonts much further.
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setFlattenPages(true);
                  void run(password, true);
                }}
              >
                Flatten pages
              </Button>
            </div>
          ) : null}
        </DownloadCard>
      ) : null}

      {singleFile && singleItem?.kind === 'compact' ? (
        <Card aria-live="polite" className="flex flex-col gap-3">
          <p className="text-sm">
            {singleItem.flattened
              ? 'Flattening pages did not shrink this PDF further at this level. Try “Strong”.'
              : singleItem.stats.images === 0
                ? 'This PDF has no raster photos and its streams are already compact.'
                : 'Could not make this PDF smaller at this level. Try “Strong” or flatten pages.'}
          </p>
          {!singleItem.flattened ? (
            <div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setFlattenPages(true);
                  void run(password, true);
                }}
              >
                Flatten pages as images
              </Button>
            </div>
          ) : null}
        </Card>
      ) : null}

      {result && files.length > 1 ? (
        <Card aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold">Batch complete</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {result.items.filter((i) => i.kind === 'done').length} of {result.items.length} PDFs
                compressed
              </p>
            </div>
            {result.zip ? (
              <Button
                icon="folder-zip-outline"
                onClick={() => result.zip && downloadBlob(result.zip.blob, result.zip.name)}
              >
                Download zip ({formatBytes(result.zip.blob.size)})
              </Button>
            ) : null}
          </div>

          <ul className="divide-y divide-zinc-200 overflow-hidden rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {result.items.map((item, idx) => (
              <li key={`${item.fileName}-${idx}`} className="flex items-center gap-3 px-3 py-2.5">
                <Icon name="file-pdf-box" size={20} className="shrink-0 text-zinc-400" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{item.fileName}</p>
                  {item.kind === 'done' ? (
                    <p className="text-xs text-emerald-600 dark:text-emerald-400">
                      {percentSaved(item.beforeBytes, item.blob.size)}% smaller (
                      {formatBytes(item.beforeBytes)} → {formatBytes(item.blob.size)})
                    </p>
                  ) : item.kind === 'compact' ? (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Already compact ({formatBytes(item.beforeBytes)})
                    </p>
                  ) : item.kind === 'needs-password' ? (
                    <p className="text-xs text-amber-600 dark:text-amber-400">
                      Password-protected (unlock or compress individually)
                    </p>
                  ) : (
                    <p className="text-xs text-red-600 dark:text-red-400">{item.message}</p>
                  )}
                </div>
                {item.kind === 'done' ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon="download"
                    onClick={() =>
                      downloadBlob(item.blob, `${baseName(item.fileName)}-compressed.pdf`)
                    }
                  >
                    Download
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}
    </div>
  );
}
