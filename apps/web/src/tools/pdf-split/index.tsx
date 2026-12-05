import type { SplitMode } from '@everything/pdf';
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
import { Button, ErrorNote, FileDrop, Segmented } from '../../components/ui';
import type { PdfJobResult, PdfProgress } from '../../lib/pdf';
import { plural } from '../../lib/pdfFiles';
import { useWorkerJob } from '../../lib/useWorkerJob';
import type { SplitJob } from './lib/jobs';

const MODES = [
  { value: 'keep', label: 'Extract', hint: 'Keep selected' },
  { value: 'remove', label: 'Remove', hint: 'Delete selected' },
  { value: 'each', label: 'Split all', hint: '1 file per page' },
] as const satisfies readonly { value: SplitMode; label: string; hint: string }[];

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'pdf-split' });

export default function PdfSplitTool() {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<SplitMode>('keep');
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const preview = usePdfPreview(file);
  const job = useWorkerJob<SplitJob, PdfJobResult, PdfProgress>(createWorker);
  const { status, busy } = job;
  const { doc, pages } = preview;

  const choose = (files: File[]) => {
    setFile(files[0] ?? null);
    setSelected(new Set());
    job.cancel();
  };

  const toggle = (i: number) => {
    job.reset();
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  };

  const run = (password = preview.password) => {
    if (!file) return;
    void job.run({ input: { file, name: file.name, password }, mode, selected: [...selected] });
  };

  const actionLabel =
    mode === 'each'
      ? `Split into ${plural(pages, 'file')}`
      : `${mode === 'keep' ? 'Extract' : 'Remove'} ${plural(selected.size, 'page')}`;
  const result = status.state === 'done' ? status.result : null;

  return (
    <div className="flex flex-col gap-5">
      <FileDrop
        files={file ? [file] : []}
        onChange={choose}
        accept=".pdf,application/pdf"
        disabled={busy}
        label="Drop a PDF to split"
        hint="PDF"
        describe={() => (doc ? plural(pages, 'page') : preview.loading ? 'Reading…' : 'PDF')}
      />
      <PreviewStatus file={file} preview={preview} />
      {file ? <LargePdfNote bytes={file.size} /> : null}

      {file && doc ? (
        <>
          <Segmented
            label="Split mode"
            options={MODES}
            value={mode}
            onChange={(m) => {
              setMode(m);
              job.reset();
            }}
            disabled={busy}
          />

          {mode !== 'each' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Click pages to select them · {selected.size} of {pages} selected
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    job.reset();
                    setSelected(
                      selected.size === pages
                        ? new Set()
                        : new Set(Array.from({ length: pages }, (_, i) => i)),
                    );
                  }}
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
            </>
          ) : (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Every page becomes its own PDF. Download them one by one or all as a zip.
            </p>
          )}

          {busy ? (
            <JobProgress
              label="Splitting…"
              value={status.state === 'running' ? status.progress : null}
              onCancel={job.cancel}
            />
          ) : (
            <Button
              block
              icon="file-document-multiple-outline"
              disabled={mode !== 'each' && selected.size === 0}
              onClick={() => run()}
            >
              {actionLabel}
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
      {result?.kind === 'files' ? (
        <PdfResult
          title={result.files.length > 1 ? `Split into ${result.files.length} files` : 'Done'}
          result={result}
        />
      ) : null}
      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}
    </div>
  );
}
