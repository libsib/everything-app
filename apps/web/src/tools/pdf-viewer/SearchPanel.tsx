import { useEffect, useRef, useState } from 'react';

import type { PdfPreviewDoc } from '../../components/pdf';
import { Button, ErrorNote, focusRing, TextInput } from '../../components/ui';
import { plural } from '../../lib/pdfFiles';
import { searchPdf, type SearchMatch } from './lib/search';

type State =
  | { state: 'idle' }
  | { state: 'running'; done: number; total: number }
  | { state: 'done'; query: string; matches: SearchMatch[] }
  | { state: 'error' };

/** Shown at most; the count still covers every match. */
const MAX_LISTED = 200;

/** Finds the pages that contain some text and jumps to them. */
export function SearchPanel({
  doc,
  onJump,
}: {
  doc: PdfPreviewDoc;
  onJump: (page: number) => void;
}) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<State>({ state: 'idle' });
  const cache = useRef(new Map<number, string>());
  const job = useRef<AbortController | null>(null);

  useEffect(() => () => job.current?.abort(), []);

  const stop = () => {
    job.current?.abort();
    job.current = null;
    setStatus({ state: 'idle' });
  };

  const search = async () => {
    const q = query.trim();
    if (!q) return;
    job.current?.abort();
    const controller = new AbortController();
    job.current = controller;
    setStatus({ state: 'running', done: 0, total: doc.numPages });
    try {
      const matches = await searchPdf(doc, q, {
        cache: cache.current,
        signal: controller.signal,
        onProgress: (done, total) => {
          if (job.current === controller) setStatus({ state: 'running', done, total });
        },
      });
      if (job.current === controller) setStatus({ state: 'done', query: q, matches });
    } catch {
      if (job.current === controller) setStatus({ state: 'error' });
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <div className="min-w-0 flex-1">
          <TextInput label="Search the text" value={query} onChange={setQuery} type="search" />
        </div>
        {status.state === 'running' ? (
          <Button variant="secondary" icon="close" onClick={stop}>
            Stop
          </Button>
        ) : (
          <Button type="submit" variant="secondary" icon="magnify" disabled={!query.trim()}>
            Search
          </Button>
        )}
      </form>
      {status.state === 'running' ? (
        <p role="status" className="text-sm text-zinc-500 dark:text-zinc-400">
          Searching… page {status.done} of {status.total}
        </p>
      ) : null}
      {status.state === 'error' ? (
        <ErrorNote>Could not read the text of this PDF.</ErrorNote>
      ) : null}
      {status.state === 'done' ? (
        <div className="flex flex-col gap-2" aria-live="polite">
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {status.matches.length
              ? `“${status.query}” is on ${plural(status.matches.length, 'page')}.`
              : `No text matching “${status.query}”. Scanned pages have no text to search.`}
          </p>
          {status.matches.length ? (
            <ul className="flex max-h-48 flex-col divide-y divide-zinc-200 overflow-auto rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
              {status.matches.slice(0, MAX_LISTED).map((m) => (
                <li key={m.page}>
                  <button
                    type="button"
                    onClick={() => onJump(m.page)}
                    className={`flex w-full gap-3 px-3 py-2 text-left text-sm hover:bg-zinc-50 dark:hover:bg-zinc-900 ${focusRing}`}
                  >
                    <span className="w-16 shrink-0 font-medium tabular-nums">p. {m.page + 1}</span>
                    <span className="min-w-0 truncate text-zinc-600 dark:text-zinc-400">
                      {m.snippet}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
