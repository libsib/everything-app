import type { FileKind } from '@everything/docs';
import { MAX_COLUMNS, MAX_ROWS, type Workbook } from '@everything/docs/sheets';
import { useMemo, useState } from 'react';

import {
  DocPicker,
  LoadingNote,
  SheetGrid,
  useDocOpener,
  ReaderFrame,
  useReadFile,
  ViewerHeader,
  type OpenedDoc,
} from '../../components/docs';
import { ErrorNote, Note } from '../../components/ui';
import { createReadSheetWorker, type ReadSheetJob } from '../../lib/docs/workers';
import { plural } from '../../lib/pdfFiles';
import { SheetTabs } from './SheetTabs';

const KINDS = ['sheet'] as const satisfies readonly FileKind[];

type Opener = ReturnType<typeof useDocOpener>;

export default function SheetViewerTool() {
  const opener = useDocOpener(KINDS);
  if (!opener.opened) {
    return (
      <DocPicker
        kinds={KINDS}
        opener={opener}
        label="Drop a spreadsheet"
        hint="Excel (.xlsx, .xls), OpenDocument (.ods), CSV or TSV"
      />
    );
  }
  return <Viewer key={opener.opened.key} opened={opener.opened} opener={opener} />;
}

function Viewer({ opened, opener }: { opened: OpenedDoc; opener: Opener }) {
  const job = useMemo<ReadSheetJob>(() => ({ file: opened.file }), [opened]);
  const status = useReadFile<ReadSheetJob, Workbook>(createReadSheetWorker, job, opener.remember);
  if (status.state === 'done') {
    return <Sheets book={status.result} opened={opened} opener={opener} />;
  }
  return (
    <div className="flex flex-col gap-4">
      <ViewerHeader title={opened.file.name} onClose={opener.close} />
      {status.state === 'error' ? (
        <ErrorNote>{status.message}</ErrorNote>
      ) : (
        <LoadingNote>Opening the spreadsheet…</LoadingNote>
      )}
    </div>
  );
}

function Sheets({ book, opened, opener }: { book: Workbook; opened: OpenedDoc; opener: Opener }) {
  const [index, setIndex] = useState(() =>
    Math.min(opened.position?.sheet ?? 0, book.sheets.length - 1),
  );
  const sheet = book.sheets[index];
  const pick = (i: number) => {
    setIndex(i);
    opener.savePosition({ sheet: i });
  };

  return (
    <ReaderFrame
      title={opened.file.name}
      subtitle={`${plural(book.sheets.length, 'sheet')} · ${sheet.rows.length.toLocaleString()} ${sheet.rows.length === 1 ? 'row' : 'rows'} in this one`}
      onClose={opener.close}
      extra={
        sheet.truncated ? (
          <Note tone="warning">
            This sheet is too big to show in full: only the first {MAX_ROWS.toLocaleString()} rows
            and {MAX_COLUMNS} columns are shown.
          </Note>
        ) : null
      }
      toolbar={
        book.sheets.length > 1 ? (
          <div className="min-w-0 flex-1">
            <SheetTabs names={book.sheets.map((s) => s.name)} selected={index} onSelect={pick} />
          </div>
        ) : null
      }
    >
      {(full) =>
        sheet.rows.length === 0 ? (
          <Note>This sheet is empty.</Note>
        ) : (
          <SheetGrid key={index} sheet={sheet} full={full} />
        )
      }
    </ReaderFrame>
  );
}
