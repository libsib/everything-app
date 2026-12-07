import type { DocKind } from '@everything/docs';
import type { PageSize, TextSize } from '@everything/docs/to-pdf';
import { useState } from 'react';

import { acceptFor, kindIn, MAX_DOC_BYTES, TOO_LARGE_MESSAGE } from '../../lib/docs/files';
import {
  createDocPdfWorker,
  type DocPdfJob,
  type DocPdfProgress,
  type DocPdfResult,
} from '../../lib/docs/workers';
import { plural } from '../../lib/pdfFiles';
import { useWorkerJob } from '../../lib/useWorkerJob';
import { Labelled } from '../media/Labelled';
import { DownloadCard, JobProgress } from '../pdf';
import { Button, ErrorNote, FileDrop, formatBytes, Segmented } from '../ui';
import { PAGE_SIZES, TEXT_SIZES } from './pdfOptions';
import { PdfNotes } from './PdfNotes';

type Props = {
  kinds: readonly DocKind[];
  /** Main text of the drop zone, e.g. "Drop a Word document". */
  label: string;
  hint: string;
  /** Comics are page images: no text size. */
  textOptions?: boolean;
};

/**
 * The one "document → PDF" converter (Word, EPUB, Markdown/HTML/text, comics): pick a file,
 * choose page and text size, convert in a worker with progress, then download.
 */
export function DocConverter({ kinds, label, hint, textOptions = true }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [pageSize, setPageSize] = useState<PageSize>('a4');
  const [textSize, setTextSize] = useState<TextSize>('medium');
  const task = useWorkerJob<DocPdfJob, DocPdfResult, DocPdfProgress>(createDocPdfWorker);
  const { busy, status } = task;
  const kind = file ? (kindIn(file, kinds) as DocKind | null) : null;
  const pickError =
    file && !kind
      ? 'This file type can’t be converted here.'
      : file && file.size > MAX_DOC_BYTES
        ? TOO_LARGE_MESSAGE
        : null;

  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      task.reset();
    };

  const progress = status.state === 'running' ? status.progress : null;

  return (
    <div className="flex flex-col gap-5">
      <FileDrop
        files={file ? [file] : []}
        onChange={(files) => change(setFile)(files[0] ?? null)}
        accept={acceptFor(kinds)}
        disabled={busy}
        label={label}
        hint={hint}
      />
      {pickError ? <ErrorNote>{pickError}</ErrorNote> : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Labelled label="Page size">
          <Segmented
            label="Page size"
            options={PAGE_SIZES}
            value={pageSize}
            onChange={change(setPageSize)}
            disabled={busy}
          />
        </Labelled>
        {textOptions ? (
          <Labelled label="Text size">
            <Segmented
              label="Text size"
              options={TEXT_SIZES}
              value={textSize}
              onChange={change(setTextSize)}
              disabled={busy}
            />
          </Labelled>
        ) : null}
      </div>

      {busy ? (
        <JobProgress
          label={progress === null ? 'Reading the file…' : 'Creating PDF…'}
          value={progress}
          onCancel={task.cancel}
        />
      ) : (
        <Button
          block
          icon="file-pdf-box"
          disabled={!file || !!pickError}
          onClick={() => {
            if (file && kind) void task.run({ file, kind, pageSize, textSize });
          }}
        >
          Create PDF
        </Button>
      )}

      {status.state === 'done' ? (
        <DownloadCard
          title="PDF created"
          subtitle={`${plural(status.result.pages, 'page')} · ${formatBytes(status.result.blob.size)}`}
          blob={status.result.blob}
          name={status.result.name}
        >
          <PdfNotes replaced={status.result.replaced} skippedImages={status.result.skippedImages} />
        </DownloadCard>
      ) : null}
      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}
    </div>
  );
}
