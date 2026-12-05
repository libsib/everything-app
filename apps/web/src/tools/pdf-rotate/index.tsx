import { useState } from 'react';

import {
  JobProgress,
  LargePdfNote,
  PageGrid,
  PasswordPrompt,
  PdfResult,
  PreviewStatus,
  usePdfPreview,
} from '../../components/pdf';
import { Button, ErrorNote, FileDrop } from '../../components/ui';
import type { PdfJobResult, PdfProgress } from '../../lib/pdf';
import { plural } from '../../lib/pdfFiles';
import { useWorkerJob } from '../../lib/useWorkerJob';
import type { RotateJob } from './lib/jobs';
import { addRotation } from './lib/rotations';

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'pdf-rotate' });

export default function PdfRotateTool() {
  const [file, setFile] = useState<File | null>(null);
  const [rotations, setRotations] = useState<Record<number, number>>({});
  const preview = usePdfPreview(file);
  const job = useWorkerJob<RotateJob, PdfJobResult, PdfProgress>(createWorker);
  const { status, busy } = job;
  const { doc, pages } = preview;

  const rotate = (delta: number, i?: number) => {
    job.reset();
    setRotations((prev) => addRotation(prev, delta, pages, i));
  };

  const run = (password = preview.password) => {
    if (!file) return;
    void job.run({ input: { file, name: file.name, password }, rotations });
  };

  const changed = Object.keys(rotations).length;
  const result = status.state === 'done' ? status.result : null;

  return (
    <div className="flex flex-col gap-5">
      <FileDrop
        files={file ? [file] : []}
        onChange={(files) => {
          setFile(files[0] ?? null);
          setRotations({});
          job.cancel();
        }}
        accept=".pdf,application/pdf"
        disabled={busy}
        label="Drop a PDF to rotate"
        hint="PDF"
        describe={() => (doc ? plural(pages, 'page') : preview.loading ? 'Reading…' : 'PDF')}
      />
      <PreviewStatus file={file} preview={preview} />
      {file ? <LargePdfNote bytes={file.size} /> : null}

      {file && doc ? (
        <>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              icon="rotate-left"
              disabled={busy}
              onClick={() => rotate(-90)}
            >
              All −90°
            </Button>
            <Button
              variant="secondary"
              icon="rotate-right"
              disabled={busy}
              onClick={() => rotate(90)}
            >
              All +90°
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => rotate(180)}>
              All 180°
            </Button>
            <Button
              variant="ghost"
              icon="refresh"
              disabled={busy || changed === 0}
              onClick={() => {
                job.reset();
                setRotations({});
              }}
            >
              Reset
            </Button>
          </div>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Click a page to rotate it 90° clockwise.
          </p>
          <PageGrid
            doc={doc}
            count={pages}
            onActivate={(i) => rotate(90, i)}
            rotationAt={(i) => rotations[i] ?? 0}
            badgeAt={(i) => (rotations[i] ? `+${rotations[i]}°` : undefined)}
            labelAt={(i) =>
              `Page ${i + 1}${rotations[i] ? `, rotated ${rotations[i]}°` : ''}. Rotate 90° clockwise`
            }
            disabled={busy}
          />

          {busy ? (
            <JobProgress label="Saving…" value={null} onCancel={job.cancel} />
          ) : (
            <Button block icon="rotate-right" disabled={changed === 0} onClick={() => run()}>
              {changed > 0 ? `Save (${plural(changed, 'page')} rotated)` : 'Save rotated PDF'}
            </Button>
          )}
        </>
      ) : null}

      {result?.kind === 'needs-password' && file ? (
        <PasswordPrompt
          fileName={file.name}
          wrongPassword={result.wrongPassword}
          action="Continue"
          onSubmit={run}
        />
      ) : null}
      {result?.kind === 'files' ? <PdfResult title="PDF rotated" result={result} /> : null}
      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}
    </div>
  );
}
