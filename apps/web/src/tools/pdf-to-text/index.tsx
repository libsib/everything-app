import { useRef, useState } from 'react';

import { BusyCard } from '../../components/pdf-preview/JobCards';
import { PdfPasswordPrompt } from '../../components/pdf-preview/PdfPasswordPrompt';
import {
  Button,
  Card,
  CopyButton,
  downloadBlob,
  ErrorNote,
  FileDrop,
  Note,
  TextArea,
} from '../../components/ui';
import { baseName, PDF_ACCEPT, plural } from '../../lib/pdfFiles';
import { useWorkerTask } from '../../lib/useWorkerTask';
import { summarizePages, textStats, type TextSummary } from './lib/summary';
import type { PageProgress, TextJob, TextResult } from './worker';

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'pdf-to-text' });

type Outcome = TextSummary & { pageCount: number; cancelled: boolean };

export default function PdfToTextTool() {
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState<string | undefined>(undefined);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [text, setText] = useState('');
  const pages = useRef<string[]>([]);
  const total = useRef(0);
  const task = useWorkerTask<TextJob, TextResult, PageProgress>(createWorker);
  const { busy, status } = task;

  const finish = (pageCount: number, cancelled: boolean) => {
    const summary = summarizePages(pages.current);
    setOutcome({ ...summary, pageCount, cancelled });
    setText(summary.text);
  };

  const start = async (target: File, pw?: string) => {
    setFile(target);
    setPassword(pw);
    setOutcome(null);
    setText('');
    pages.current = [];
    total.current = 0;
    const result = await task.run(
      { file: target, password: pw },
      {
        onProgress: (p) => {
          pages.current.push(p.text);
          total.current = p.totalPages;
        },
      },
    );
    if (result?.kind === 'done') finish(result.pageCount, false);
  };

  const cancel = () => {
    task.cancel();
    finish(total.current, true);
  };

  const choose = (files: File[]) => {
    const next = files[0];
    if (next) void start(next);
    else {
      task.reset();
      setFile(null);
      setOutcome(null);
    }
  };

  const locked = status.state === 'done' && status.result.kind === 'locked' ? status.result : null;
  const progress = status.state === 'running' ? status.progress : null;

  return (
    <div className="flex flex-col gap-5">
      <Note icon="text-recognition">
        Reads the text layer of the PDF: the selectable text that PDFs made from documents have.
        Scanned pages are pictures of text and need OCR, which the website doesn’t do. The Android
        app has on-device OCR for those.
      </Note>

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
          label={
            progress ? `Reading page ${progress.page} of ${progress.totalPages}…` : 'Opening PDF…'
          }
          value={progress ? progress.page / Math.max(1, progress.totalPages) : null}
          onCancel={cancel}
        />
      ) : null}

      {locked && file ? (
        <PdfPasswordPrompt
          key={String(locked.wrongPassword)}
          fileName={file.name}
          wrongPassword={locked.wrongPassword}
          onSubmit={(pw) => void start(file, pw)}
        />
      ) : null}

      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}

      {outcome?.cancelled && file ? (
        <Card>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {outcome.textPages > 0
              ? `Cancelled. Showing the text from ${outcome.pagesRead} of ${outcome.pageCount} pages.`
              : 'Extraction cancelled.'}
          </p>
          <div>
            <Button variant="secondary" icon="refresh" onClick={() => void start(file, password)}>
              Extract again
            </Button>
          </div>
        </Card>
      ) : null}

      {outcome && !outcome.cancelled && outcome.textPages === 0 ? (
        <Card aria-live="polite">
          <h3 className="font-semibold">No text found in this PDF</h3>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {outcome.pageCount === 0
              ? 'The PDF has no pages.'
              : 'This looks like a scanned PDF: its pages are images without a text layer. Text in images needs OCR, which isn’t available in the browser. Use the Android app’s PDF to text, which runs OCR on the device.'}
          </p>
        </Card>
      ) : null}

      {outcome && outcome.textPages > 0 ? (
        <Card aria-live="polite">
          {!outcome.cancelled && outcome.emptyPages > 0 ? (
            <Note tone="warning" icon="alert-outline">
              {plural(outcome.emptyPages, 'page')} had no text layer (likely scanned) and{' '}
              {outcome.emptyPages === 1 ? 'was' : 'were'} skipped. The browser can’t OCR them.
            </Note>
          ) : null}
          <TextArea
            label="Extracted text"
            value={text}
            onChange={setText}
            className="min-h-72 text-sm"
            hint={textStats(text, outcome.pageCount)}
          />
          <div className="flex flex-wrap gap-2">
            <CopyButton text={text} />
            <Button
              variant="secondary"
              icon="download"
              disabled={!text}
              onClick={() =>
                downloadBlob(
                  new Blob([text], { type: 'text/plain;charset=utf-8' }),
                  `${file ? baseName(file.name) : 'document'}-text.txt`,
                )
              }
            >
              Download .txt
            </Button>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
