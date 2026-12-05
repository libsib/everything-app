import { useState } from 'react';

import { JobProgress, LargePdfNote, PasswordPrompt, PdfResult } from '../../components/pdf';
import { Button, ErrorNote, FileDrop, fileKey, Note } from '../../components/ui';
import type { PdfJobResult, PdfProgress } from '../../lib/pdf';
import { useWorkerJob } from '../../lib/useWorkerJob';
import type { MergeJob } from './lib/jobs';

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'pdf-merge' });

export default function PdfMergeTool() {
  const [files, setFiles] = useState<File[]>([]);
  /** Passwords typed for locked files, by file key. */
  const [passwords, setPasswords] = useState<Record<string, string>>({});
  const job = useWorkerJob<MergeJob, PdfJobResult, PdfProgress>(createWorker);
  const { status, busy } = job;
  const total = files.reduce((sum, f) => sum + f.size, 0);

  const merge = (pw = passwords) =>
    void job.run({
      inputs: files.map((file) => ({ file, name: file.name, password: pw[fileKey(file)] })),
    });

  const result = status.state === 'done' ? status.result : null;
  const locked = result?.kind === 'needs-password' ? result : null;
  const lockedFile = locked ? files[locked.index] : undefined;

  return (
    <div className="flex flex-col gap-5">
      <FileDrop
        files={files}
        onChange={(next) => {
          setFiles(next);
          job.reset();
        }}
        accept=".pdf,application/pdf"
        multiple
        reorderable
        disabled={busy}
        label="Drop PDFs to merge"
        hint="PDF files, in the order you want"
        describe={(f, i) =>
          `${i + 1} of ${files.length}${passwords[fileKey(f)] ? ' · unlocked' : ''}`
        }
      />

      <LargePdfNote bytes={total} />

      {files.length === 1 ? <Note>Add at least one more PDF.</Note> : null}

      {busy ? (
        <JobProgress
          label="Merging…"
          value={status.state === 'running' ? status.progress : null}
          onCancel={job.cancel}
        />
      ) : (
        <Button
          block
          icon="file-multiple-outline"
          disabled={files.length < 2}
          onClick={() => merge()}
        >
          {files.length >= 2 ? `Merge ${files.length} PDFs` : 'Merge PDFs'}
        </Button>
      )}

      {locked && lockedFile ? (
        <PasswordPrompt
          key={`${fileKey(lockedFile)}:${locked.wrongPassword}`}
          fileName={lockedFile.name}
          wrongPassword={locked.wrongPassword}
          action="Continue merging"
          onSubmit={(password) => {
            const next = { ...passwords, [fileKey(lockedFile)]: password };
            setPasswords(next);
            merge(next);
          }}
        />
      ) : null}
      {result?.kind === 'files' ? <PdfResult title="PDFs merged" result={result} /> : null}
      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}
    </div>
  );
}
