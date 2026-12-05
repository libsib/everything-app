import { LEVEL_OPTIONS, type CompressLevel } from '@everything/pdf/compress/presets';
import { percentSaved } from '@everything/shared';
import { useEffect, useRef, useState } from 'react';

import { Icon } from '../../components/Icon';
import { DownloadCard, JobProgress, PasswordPrompt } from '../../components/pdf';
import {
  Button,
  Card,
  downloadBlob,
  ErrorNote,
  FileDrop,
  formatBytes,
  Segmented,
} from '../../components/ui';
import { useHandoff } from '../../lib/handoff';
import { recordWebOutput } from '../../lib/history';
import { baseName, PDF_ACCEPT } from '../../lib/pdfFiles';
import { useWorkerJob } from '../../lib/useWorkerJob';
import type { BatchCompressResult, CompressJob } from './worker';

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'pdf-compress' });

export default function PdfCompressTool() {
  // A PDF handed over by the compress hub opens ready to go.
  const handed = useHandoff('pdf-compress');
  const [files, setFiles] = useState<File[]>(() => handed);
  const [password, setPassword] = useState<string | undefined>(undefined);
  const [level, setLevel] = useState<CompressLevel>('balanced');
  const task = useWorkerJob<CompressJob, BatchCompressResult, number>(createWorker);
  const { busy, status } = task;

  const run = (pw = password) => {
    if (files.length === 0) return;
    setPassword(pw);
    void task.run({
      files: files.map((file) => ({ file, password: files.length === 1 ? pw : undefined })),
      level,
    });
  };

  const result = status.state === 'done' ? status.result : null;
  const recordedBatchRef = useRef<WeakSet<Blob>>(new WeakSet());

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

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Works best on scanned documents and PDFs with photos. Text-only PDFs are already small. Pick
        one or multiple PDFs to batch compress.
      </p>

      <FileDrop
        files={files}
        onChange={(next) => {
          setFiles(next);
          setPassword(undefined);
          task.reset();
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
                if (status.state !== 'done' || !status.result.needsPassword) task.reset();
              }}
              disabled={busy}
            />
          </div>

          {busy ? (
            <JobProgress
              label={files.length > 1 ? `Compressing ${files.length} PDFs…` : 'Compressing images…'}
              value={status.state === 'running' ? status.progress : null}
              onCancel={task.cancel}
            />
          ) : !needsPw ? (
            <Button block icon="file-download-outline" onClick={() => run()}>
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
          onSubmit={(pw) => run(pw)}
        />
      ) : null}

      {singleFile && singleItem?.kind === 'done' ? (
        <DownloadCard
          title={`${percentSaved(singleFile.size, singleItem.blob.size)}% smaller`}
          subtitle={`${formatBytes(singleFile.size)} → ${formatBytes(singleItem.blob.size)} · ${singleItem.stats.recompressed} of ${singleItem.stats.images} images compressed`}
          blob={singleItem.blob}
          name={`${baseName(singleFile.name)}-compressed.pdf`}
        />
      ) : null}

      {singleFile && singleItem?.kind === 'compact' ? (
        <Card aria-live="polite">
          <p className="text-sm">
            {singleItem.stats.images === 0
              ? 'This PDF has no photos we can compress. It’s likely text or vector graphics, which are already compact.'
              : 'Could not make this PDF smaller at this level. Try “Strong”.'}
          </p>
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
