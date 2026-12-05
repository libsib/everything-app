import { getTool } from '@everything/catalog';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';

import { Icon } from '../components/Icon';
import { Page, PageHeader } from '../components/Page';
import { SearchBox } from '../components/SearchBox';
import { Button, Card, downloadBlob, formatBytes } from '../components/ui';
import { buttonClass } from '../components/ui/buttonStyles';
import { categoryBadgeClass } from '../lib/categoryTone';
import {
  clearWebOutputHistory,
  deleteWebOutput,
  loadWebOutputHistory,
  subscribeWebHistory,
  type WebHistoryEntry,
} from '../lib/history';

export const Route = createFileRoute('/history')({
  component: HistoryPage,
});

function formatWhen(ts: number): string {
  return new Date(ts).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function HistoryPage() {
  const [entries, setEntries] = useState<WebHistoryEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let active = true;
    const refresh = () => {
      void loadWebOutputHistory().then((items) => {
        if (!active) return;
        setEntries(items);
        setLoaded(true);
      });
    };
    refresh();
    const unsub = subscribeWebHistory(refresh);
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const q = query.trim().toLowerCase();
  const filtered = q
    ? entries.filter((item) => {
        const tool = getTool(item.toolId);
        return (
          item.name.toLowerCase().includes(q) ||
          item.toolId.toLowerCase().includes(q) ||
          (tool?.title.toLowerCase().includes(q) ?? false)
        );
      })
    : entries;

  const totalBytes = entries.reduce((sum, e) => sum + e.size, 0);

  return (
    <Page>
      <PageHeader
        title="Recent outputs"
        description="Files generated in your browser are cached locally in IndexedDB (auto-cleaned after 30 days or 250 MB)."
        meta={
          loaded
            ? `${entries.length} ${entries.length === 1 ? 'file' : 'files'} · ${formatBytes(totalBytes)}`
            : 'Loading…'
        }
      />

      {entries.length > 0 ? (
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex-1">
            <SearchBox value={query} onChange={setQuery} />
          </div>
          <Button
            variant="danger"
            size="sm"
            icon="delete-sweep-outline"
            onClick={() => {
              void clearWebOutputHistory();
            }}
          >
            Clear all
          </Button>
        </div>
      ) : null}

      {!loaded ? (
        <Card>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading saved outputs…</p>
        </Card>
      ) : entries.length === 0 ? (
        <Card>
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              No outputs recorded yet. When you compress a PDF, resize an image, or process media in
              your browser, outputs will appear here for quick re-download.
            </p>
            <Link to="/tools" search={{ web: true }} className={buttonClass('primary')}>
              Browse browser tools
            </Link>
          </div>
        </Card>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
          No outputs match “{query}”.
        </div>
      ) : (
        <ul className="divide-y divide-zinc-200 overflow-hidden rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {filtered.map((entry) => {
            const tool = getTool(entry.toolId);
            return (
              <li
                key={entry.id}
                className="flex flex-wrap items-center gap-3 bg-white px-4 py-3 sm:flex-nowrap dark:bg-zinc-950"
              >
                <span
                  className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${tool ? categoryBadgeClass(tool.category) : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'}`}
                >
                  <Icon name={tool?.icon ?? 'file-outline'} size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium" title={entry.name}>
                    {entry.name}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {[
                      tool?.title ?? entry.toolId,
                      formatBytes(entry.size),
                      formatWhen(entry.createdAt),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon="download"
                    onClick={() => downloadBlob(entry.blob, entry.name)}
                  >
                    Download
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon="delete-outline"
                    aria-label={`Delete ${entry.name}`}
                    onClick={() => {
                      void deleteWebOutput(entry.id);
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}
