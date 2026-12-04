import type { FontSize, PageSize } from '@everything/pdf/text-to-pdf';
import { useRef, useState } from 'react';

import { BusyCard, DownloadCard } from '../../components/pdf-preview/JobCards';
import {
  Button,
  ErrorNote,
  formatBytes,
  Segmented,
  TextArea,
  TextInput,
} from '../../components/ui';
import { baseName, plural } from '../../lib/pdfFiles';
import { useWorkerTask } from '../../lib/useWorkerTask';
import type { TextJob, TextResult } from './worker';

const PAGE_SIZES = [
  { value: 'a4', label: 'A4' },
  { value: 'letter', label: 'Letter' },
] as const satisfies readonly { value: PageSize; label: string }[];

const FONT_SIZES = [
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
] as const satisfies readonly { value: FontSize; label: string }[];

/** Plenty for long notes; beyond this the text box gets sluggish (same limit as the app). */
const MAX_TEXT_BYTES = 1024 * 1024;

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'text-to-pdf' });

export default function TextToPdfTool() {
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [pageSize, setPageSize] = useState<PageSize>('a4');
  const [fontSize, setFontSize] = useState<FontSize>('medium');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const task = useWorkerTask<TextJob, TextResult>(createWorker);
  const { busy, status } = task;

  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      task.reset();
    };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    if (file.size > MAX_TEXT_BYTES) {
      setImportError('This file is too large. Pick a text file under 1 MB.');
      return;
    }
    try {
      change(setText)(await file.text());
      if (!title.trim()) setTitle(baseName(file.name));
    } catch {
      setImportError('Could not read this file.');
    }
  };

  const canCreate = !busy && (text.trim() !== '' || title.trim() !== '');

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (canCreate) void task.run({ text, title, pageSize, fontSize });
      }}
    >
      <TextInput
        label="Title (optional)"
        value={title}
        onChange={change(setTitle)}
        disabled={busy}
        placeholder="e.g. Meeting notes"
      />
      <TextArea
        label="Text"
        value={text}
        onChange={change(setText)}
        disabled={busy}
        placeholder="Start typing or paste text…"
        className="min-h-64"
        hint="Emoji and non-Latin scripts can’t be drawn by the standard PDF font and become “?”."
      />
      <div className="flex flex-col gap-2">
        <div>
          <Button
            variant="secondary"
            icon="file-upload-outline"
            disabled={busy}
            onClick={() => fileInput.current?.click()}
          >
            {text ? 'Replace with a .txt file' : 'Import .txt file'}
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".txt,text/plain"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              void importFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
        {importError ? <ErrorNote>{importError}</ErrorNote> : null}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Page size</span>
          <Segmented
            label="Page size"
            options={PAGE_SIZES}
            value={pageSize}
            onChange={change(setPageSize)}
            disabled={busy}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Text size</span>
          <Segmented
            label="Text size"
            options={FONT_SIZES}
            value={fontSize}
            onChange={change(setFontSize)}
            disabled={busy}
          />
        </div>
      </div>

      {busy ? (
        <BusyCard label="Creating PDF…" value={null} onCancel={task.cancel} />
      ) : (
        <Button type="submit" block icon="file-document-edit-outline" disabled={!canCreate}>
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
          {status.result.replaced > 0 ? (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {status.result.replaced === 1
                ? '1 character was'
                : `${status.result.replaced} characters were`}{' '}
              replaced with “?”: emoji and non-Latin text aren’t supported by the PDF font.
            </p>
          ) : null}
        </DownloadCard>
      ) : null}
      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}
    </form>
  );
}
