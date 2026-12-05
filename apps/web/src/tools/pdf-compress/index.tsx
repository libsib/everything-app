import { LEVEL_OPTIONS, type CompressLevel } from '@everything/pdf/compress/presets';
import { percentSaved } from '@everything/shared';
import { useState } from 'react';

import { BusyCard, DownloadCard } from '../../components/pdf-preview/JobCards';
import { PdfPasswordPrompt } from '../../components/pdf-preview/PdfPasswordPrompt';
import { Button, Card, ErrorNote, FileDrop, formatBytes, Segmented } from '../../components/ui';
import { useHandoff } from '../../lib/handoff';
import { baseName, PDF_ACCEPT } from '../../lib/pdfFiles';
import { useWorkerTask } from '../../lib/useWorkerTask';
import type { CompressJob, CompressResult } from './worker';

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'pdf-compress' });

export default function PdfCompressTool() {
  // A PDF handed over by the compress hub opens ready to go.
  const handed = useHandoff('pdf-compress');
  const [file, setFile] = useState<File | null>(handed[0] ?? null);
  const [password, setPassword] = useState<string | undefined>(undefined);
  const [level, setLevel] = useState<CompressLevel>('balanced');
  const task = useWorkerTask<CompressJob, CompressResult, number>(createWorker);
  const { busy, status } = task;

  const run = (pw = password) => {
    if (!file) return;
    setPassword(pw);
    void task.run({ file, password: pw, level });
  };

  const result = status.state === 'done' ? status.result : null;

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Works best on scanned documents and PDFs with photos. Text-only PDFs are already small.
      </p>

      <FileDrop
        files={file ? [file] : []}
        onChange={(files) => {
          setFile(files[0] ?? null);
          setPassword(undefined);
          task.reset();
        }}
        accept={PDF_ACCEPT}
        disabled={busy}
        label="Drop a PDF"
        hint="PDF files only"
      />

      {file ? (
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
                if (status.state !== 'done' || status.result.kind !== 'locked') task.reset();
              }}
              disabled={busy}
            />
          </div>

          {busy ? (
            <BusyCard
              label="Compressing images…"
              value={status.state === 'running' ? status.progress : null}
              onCancel={task.cancel}
            />
          ) : result?.kind !== 'locked' ? (
            <Button block icon="file-download-outline" onClick={() => run()}>
              Compress
            </Button>
          ) : null}
        </>
      ) : null}

      {result?.kind === 'locked' && file ? (
        <PdfPasswordPrompt
          key={String(result.wrongPassword)}
          fileName={file.name}
          wrongPassword={result.wrongPassword}
          onSubmit={(pw) => run(pw)}
        />
      ) : null}

      {result?.kind === 'done' && file && result.blob ? (
        <DownloadCard
          title={`${percentSaved(file.size, result.blob.size)}% smaller`}
          subtitle={`${formatBytes(file.size)} → ${formatBytes(result.blob.size)} · ${result.stats.recompressed} of ${result.stats.images} images compressed`}
          blob={result.blob}
          name={`${baseName(file.name)}-compressed.pdf`}
        />
      ) : null}

      {result?.kind === 'done' && !result.blob ? (
        <Card aria-live="polite">
          <p className="text-sm">
            {result.stats.images === 0
              ? 'This PDF has no photos we can compress. It’s likely text or vector graphics, which are already compact.'
              : 'Could not make this PDF smaller at this level. Try “Strong”.'}
          </p>
        </Card>
      ) : null}

      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}
    </div>
  );
}
