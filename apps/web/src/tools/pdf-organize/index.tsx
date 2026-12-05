import { isReordered } from '@everything/pdf';
import { useState } from 'react';

import { Icon } from '../../components/Icon';
import {
  JobProgress,
  LargePdfNote,
  PageGrid,
  PasswordPrompt,
  PdfResult,
  PreviewStatus,
  usePdfPreview,
  type PdfPreviewDoc,
} from '../../components/pdf';
import { Button, ErrorNote, FileDrop, Note } from '../../components/ui';
import type { PdfJobResult, PdfProgress } from '../../lib/pdf';
import { plural } from '../../lib/pdfFiles';
import { useWorkerJob } from '../../lib/useWorkerJob';
import type { OrganizeJob } from './lib/jobs';
import { duplicatePage, identityOrder, movePage, removePage } from './lib/order';

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'pdf-organize' });

const toolButton =
  'flex size-10 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-indigo-500/60 focus-visible:outline-none disabled:opacity-30 disabled:hover:bg-transparent dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white';

type Edit = { doc: PdfPreviewDoc; order: number[]; selected: number | null };

export default function PdfOrganizeTool() {
  const [file, setFile] = useState<File | null>(null);
  const [edit, setEdit] = useState<Edit | null>(null);
  const preview = usePdfPreview(file);
  const job = useWorkerJob<OrganizeJob, PdfJobResult, PdfProgress>(createWorker);
  const { status, busy } = job;
  const { doc, pages } = preview;

  // The edit belongs to the open document; a new file starts from its natural order.
  const mine = edit && edit.doc === doc ? edit : null;
  const order = mine?.order ?? identityOrder(pages);
  const selected = mine?.selected ?? null;

  const apply = (next: number[], nextSelected: number | null) => {
    if (!doc) return;
    job.reset();
    setEdit({ doc, order: next, selected: nextSelected });
  };

  const select = (i: number) => {
    if (doc) setEdit({ doc, order, selected: selected === i ? null : i });
  };

  const run = (password = preview.password) => {
    if (!file) return;
    void job.run({ input: { file, name: file.name, password }, order });
  };

  const changed = doc ? isReordered(order, pages) : false;
  const result = status.state === 'done' ? status.result : null;

  return (
    <div className="flex flex-col gap-5">
      <FileDrop
        files={file ? [file] : []}
        onChange={(files) => {
          setFile(files[0] ?? null);
          setEdit(null);
          job.cancel();
        }}
        accept=".pdf,application/pdf"
        disabled={busy}
        label="Drop a PDF to organize"
        hint="PDF"
        describe={() =>
          doc
            ? `${plural(pages, 'page')} → ${plural(order.length, 'page')}`
            : preview.loading
              ? 'Reading…'
              : 'PDF'
        }
      />
      <PreviewStatus file={file} preview={preview} />
      {file ? <LargePdfNote bytes={file.size} /> : null}

      {file && doc ? (
        <>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Click a page to select it, then move, duplicate or delete it. With a mouse you can also
            drag pages into place.
          </p>

          <div
            role="toolbar"
            aria-label="Selected page"
            className="sticky top-2 z-10 flex items-center gap-1 rounded-xl border border-zinc-200 bg-white/95 px-3 py-1.5 shadow-sm backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95"
          >
            <p className="min-w-0 flex-1 truncate text-sm" aria-live="polite">
              {selected === null
                ? 'No page selected'
                : `Page ${selected + 1} (original ${order[selected] + 1})`}
            </p>
            <button
              type="button"
              className={toolButton}
              aria-label="Move left"
              title="Move left"
              disabled={busy || selected === null || selected === 0}
              onClick={() =>
                selected !== null && apply(movePage(order, selected, selected - 1), selected - 1)
              }
            >
              <Icon name="arrow-left" size={20} />
            </button>
            <button
              type="button"
              className={toolButton}
              aria-label="Move right"
              title="Move right"
              disabled={busy || selected === null || selected === order.length - 1}
              onClick={() =>
                selected !== null && apply(movePage(order, selected, selected + 1), selected + 1)
              }
            >
              <Icon name="arrow-right" size={20} />
            </button>
            <button
              type="button"
              className={toolButton}
              aria-label="Duplicate"
              title="Duplicate"
              disabled={busy || selected === null}
              onClick={() =>
                selected !== null && apply(duplicatePage(order, selected), selected + 1)
              }
            >
              <Icon name="content-duplicate" size={20} />
            </button>
            <button
              type="button"
              className={toolButton}
              aria-label="Delete"
              title="Delete"
              disabled={busy || selected === null}
              onClick={() => selected !== null && apply(removePage(order, selected), null)}
            >
              <Icon name="delete-outline" size={20} />
            </button>
          </div>

          {order.length === 0 ? (
            <Note>All pages removed. Reset to start over.</Note>
          ) : (
            <PageGrid
              doc={doc}
              count={order.length}
              pageAt={(i) => order[i]}
              isSelected={(i) => i === selected}
              onActivate={select}
              onMove={(from, to) => apply(movePage(order, from, to), to)}
              badgeAt={(i) => (order[i] !== i ? `p.${order[i] + 1}` : undefined)}
              labelAt={(i) => `Page ${i + 1}, original page ${order[i] + 1}`}
              disabled={busy}
            />
          )}

          {busy ? (
            <JobProgress label="Saving…" value={null} onCancel={job.cancel} />
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                variant="secondary"
                icon="refresh"
                disabled={!changed}
                onClick={() => apply(identityOrder(pages), null)}
              >
                Reset
              </Button>
              <Button
                className="flex-1"
                icon="view-grid-outline"
                disabled={!changed || order.length === 0}
                onClick={() => run()}
              >
                {changed ? `Save (${plural(order.length, 'page')})` : 'Save organized PDF'}
              </Button>
            </div>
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
      {result?.kind === 'files' ? <PdfResult title="PDF organized" result={result} /> : null}
      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}
    </div>
  );
}
