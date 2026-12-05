import {
  MODE_OPTIONS,
  NUMBER_FORMAT_OPTIONS,
  NUMBER_POSITION_OPTIONS,
  STRENGTH_OPTIONS,
  WATERMARK_MAX_LENGTH,
  WATERMARK_POSITION_OPTIONS,
  type NumberFormat,
  type NumberPosition,
  type StampMode,
  type WatermarkPosition,
  type WatermarkStrength,
} from '@everything/pdf/stamp';
import { useState, type ReactNode } from 'react';

import { JobProgress, LargePdfNote, PasswordPrompt, PdfResult } from '../../components/pdf';
import { Button, Card, ErrorNote, FileDrop, Segmented, TextInput } from '../../components/ui';
import type { PdfJobResult, PdfProgress } from '../../lib/pdf';
import { useWorkerJob } from '../../lib/useWorkerJob';
import type { StampJob } from './lib/jobs';

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'pdf-stamp' });

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-zinc-500 uppercase dark:text-zinc-400">{title}</h3>
      {children}
    </div>
  );
}

export default function PdfStampTool() {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<StampMode>('watermark');
  const [text, setText] = useState('CONFIDENTIAL');
  const [strength, setStrength] = useState<WatermarkStrength>('medium');
  const [wmPosition, setWmPosition] = useState<WatermarkPosition>('diagonal');
  const [format, setFormat] = useState<NumberFormat>('plain');
  const [numPosition, setNumPosition] = useState<NumberPosition>('bottom-center');
  /** Password typed for this file, if it turned out to need one. */
  const [password, setPassword] = useState<string | undefined>(undefined);
  const job = useWorkerJob<StampJob, PdfJobResult, PdfProgress>(createWorker);
  const { status, busy } = job;

  /** Wraps a setter so any option change clears a stale result. */
  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      job.reset();
    };

  const run = (pw = password) => {
    if (!file) return;
    const input = { file, name: file.name, password: pw };
    void job.run(
      mode === 'watermark'
        ? { input, mode, options: { text: text.trim(), strength, position: wmPosition } }
        : { input, mode, options: { format, position: numPosition } },
    );
  };

  const canRun = Boolean(file) && (mode === 'numbers' || text.trim().length > 0);
  const result = status.state === 'done' ? status.result : null;

  return (
    <div className="flex flex-col gap-5">
      <FileDrop
        files={file ? [file] : []}
        onChange={(files) => {
          setFile(files[0] ?? null);
          setPassword(undefined);
          job.cancel();
        }}
        accept=".pdf,application/pdf"
        disabled={busy}
        label="Drop a PDF to stamp"
        hint="PDF"
      />
      {file ? <LargePdfNote bytes={file.size} /> : null}

      <Segmented
        label="Stamp"
        options={MODE_OPTIONS}
        value={mode}
        onChange={change(setMode)}
        disabled={busy}
      />

      <Card>
        {mode === 'watermark' ? (
          <>
            <TextInput
              label="Watermark text"
              value={text}
              onChange={change(setText)}
              maxLength={WATERMARK_MAX_LENGTH}
              placeholder="CONFIDENTIAL"
              disabled={busy}
              error={text.trim() ? undefined : 'Enter the text to stamp.'}
            />
            <Section title="Strength">
              <Segmented
                label="Strength"
                options={STRENGTH_OPTIONS}
                value={strength}
                onChange={change(setStrength)}
                disabled={busy}
              />
            </Section>
            <Section title="Position">
              <Segmented
                label="Watermark position"
                options={WATERMARK_POSITION_OPTIONS}
                value={wmPosition}
                onChange={change(setWmPosition)}
                disabled={busy}
              />
            </Section>
          </>
        ) : (
          <>
            <Section title="Format">
              <Segmented
                label="Number format"
                options={NUMBER_FORMAT_OPTIONS}
                value={format}
                onChange={change(setFormat)}
                disabled={busy}
              />
            </Section>
            <Section title="Position">
              <Segmented
                label="Number position"
                options={NUMBER_POSITION_OPTIONS}
                value={numPosition}
                onChange={change(setNumPosition)}
                disabled={busy}
              />
            </Section>
          </>
        )}
      </Card>

      {busy ? (
        <JobProgress label="Stamping…" value={null} onCancel={job.cancel} />
      ) : (
        <Button block icon="watermark" disabled={!canRun} onClick={() => run()}>
          {mode === 'watermark' ? 'Add watermark' : 'Add page numbers'}
        </Button>
      )}

      {result?.kind === 'needs-password' && file ? (
        <PasswordPrompt
          fileName={file.name}
          wrongPassword={result.wrongPassword}
          action="Continue"
          onSubmit={(pw) => {
            setPassword(pw);
            run(pw);
          }}
        />
      ) : null}
      {result?.kind === 'files' ? (
        <PdfResult
          title={mode === 'watermark' ? 'Watermark added' : 'Page numbers added'}
          result={result}
        />
      ) : null}
      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}
    </div>
  );
}
