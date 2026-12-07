import { baseNameOf } from '@everything/docs';
import type { Workbook } from '@everything/docs/sheets';
import type { Orientation, PageSize, TextSize } from '@everything/docs/to-pdf';
import { useEffect, useState } from 'react';

import { LoadingNote } from '../../components/docs';
import { ORIENTATIONS, PAGE_SIZES, TEXT_SIZES } from '../../components/docs/pdfOptions';
import { PdfNotes } from '../../components/docs/PdfNotes';
import { Labelled } from '../../components/media/Labelled';
import { DownloadCard, JobProgress } from '../../components/pdf';
import { Button, ErrorNote, FileDrop, formatBytes, Segmented, Toggle } from '../../components/ui';
import { acceptFor, MAX_DOC_BYTES, TOO_LARGE_MESSAGE } from '../../lib/docs/files';
import { createReadSheetWorker, type ReadSheetJob } from '../../lib/docs/workers';
import { plural } from '../../lib/pdfFiles';
import { useWorkerJob } from '../../lib/useWorkerJob';
import { SheetPicker } from './SheetPicker';
import type { SheetPdfJob, SheetPdfResult } from './worker';

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'excel-to-pdf' });

export default function ExcelToPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const [pageSize, setPageSize] = useState<PageSize>('a4');
  const [orientation, setOrientation] = useState<Orientation>('landscape');
  const [textSize, setTextSize] = useState<TextSize>('medium');
  const [headerRow, setHeaderRow] = useState(true);
  const [picked, setPicked] = useState<{ book: Workbook; sheets: Set<number> } | null>(null);
  const reader = useWorkerJob<ReadSheetJob, Workbook>(createReadSheetWorker);
  const task = useWorkerJob<SheetPdfJob, SheetPdfResult, number>(createWorker);
  const { busy, status } = task;
  const tooLarge = !!file && file.size > MAX_DOC_BYTES;
  const book = reader.status.state === 'done' ? reader.status.result : null;
  const selected = picked && picked.book === book ? picked.sheets : null;

  const { run: read, cancel: stopReading } = reader;
  useEffect(() => {
    if (file && !tooLarge) void read({ file });
    else stopReading();
  }, [file, tooLarge, read, stopReading]);

  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      task.reset();
    };

  const sheets = selected ? [...selected].sort((a, b) => a - b) : undefined;
  const canCreate = !!book && !busy && (sheets === undefined || sheets.length > 0);

  return (
    <div className="flex flex-col gap-5">
      <FileDrop
        files={file ? [file] : []}
        onChange={(files) => change(setFile)(files[0] ?? null)}
        accept={acceptFor(['sheet'])}
        disabled={busy}
        label="Drop a spreadsheet"
        hint="Excel (.xlsx, .xls), OpenDocument (.ods), CSV or TSV"
        describe={() => (book ? plural(book.sheets.length, 'sheet') : null)}
      />
      {tooLarge ? <ErrorNote>{TOO_LARGE_MESSAGE}</ErrorNote> : null}
      {reader.busy ? <LoadingNote>Reading the spreadsheet…</LoadingNote> : null}
      {reader.status.state === 'error' ? <ErrorNote>{reader.status.message}</ErrorNote> : null}

      {book && book.sheets.length > 1 ? (
        <SheetPicker
          names={book.sheets.map((s) => s.name)}
          selected={selected ?? new Set(book.sheets.map((_, i) => i))}
          onChange={(next) => {
            setPicked({ book, sheets: next });
            task.reset();
          }}
          disabled={busy}
        />
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <Labelled label="Page size">
          <Segmented
            label="Page size"
            options={PAGE_SIZES}
            value={pageSize}
            onChange={change(setPageSize)}
            disabled={busy}
          />
        </Labelled>
        <Labelled label="Orientation">
          <Segmented
            label="Orientation"
            options={ORIENTATIONS}
            value={orientation}
            onChange={change(setOrientation)}
            disabled={busy}
          />
        </Labelled>
        <Labelled label="Text size">
          <Segmented
            label="Text size"
            options={TEXT_SIZES}
            value={textSize}
            onChange={change(setTextSize)}
            disabled={busy}
          />
        </Labelled>
      </div>
      <Toggle
        checked={headerRow}
        onChange={change(setHeaderRow)}
        disabled={busy}
        label="First row is a header"
        hint="Repeat it at the top of every page."
      />

      {busy ? (
        <JobProgress
          label="Creating PDF…"
          value={status.state === 'running' ? status.progress : null}
          onCancel={task.cancel}
        />
      ) : (
        <Button
          block
          icon="file-pdf-box"
          disabled={!canCreate}
          onClick={() => {
            if (!book || !file) return;
            const options = { pageSize, orientation, textSize, headerRow, sheets };
            void task.run({ book, title: baseNameOf(file.name), options });
          }}
        >
          Create PDF
        </Button>
      )}

      {status.state === 'done' && file ? (
        <DownloadCard
          title="PDF created"
          subtitle={`${plural(status.result.pages, 'page')} · ${formatBytes(status.result.blob.size)}`}
          blob={status.result.blob}
          name={`${baseNameOf(file.name)}.pdf`}
        >
          <PdfNotes replaced={status.result.replaced} />
        </DownloadCard>
      ) : null}
      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}
    </div>
  );
}
