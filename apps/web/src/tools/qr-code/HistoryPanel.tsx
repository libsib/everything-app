import { filterHistory, type HistoryEntry } from '@everything/qr';
import { useState } from 'react';

import { Icon } from '../../components/Icon';
import { Button, Card, TextInput } from '../../components/ui';
import { ScanResult } from './ScanResult';

type Props = {
  entries: readonly HistoryEntry[];
  onDelete: (id: string) => void;
  onClear: () => void;
};

const when = (ts: number) =>
  new Date(ts).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** Past scans, kept only in this browser (localStorage). */
export function HistoryPanel({ entries, onDelete, onClear }: Props) {
  const [query, setQuery] = useState('');
  const shown = filterHistory(entries, query);

  if (entries.length === 0) {
    return (
      <Card className="items-center py-8 text-center text-zinc-500 dark:text-zinc-400">
        <Icon name="history" size={32} />
        <p>No scans yet. Codes you scan here are listed, only in this browser.</p>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <TextInput
            label="Search history"
            type="search"
            value={query}
            onChange={setQuery}
            placeholder="Text, link, network name…"
            autoComplete="off"
          />
        </div>
        <Button
          variant="danger"
          icon="delete-outline"
          onClick={() => {
            if (window.confirm('Delete all saved scans from this browser?')) onClear();
          }}
        >
          Clear all
        </Button>
      </div>
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        {entries.length} {entries.length === 1 ? 'scan' : 'scans'}, saved only in this browser.
      </p>
      {shown.length === 0 ? (
        <p className="text-zinc-500 dark:text-zinc-400">No scans match “{query}”.</p>
      ) : null}
      {shown.map((entry) => (
        <div key={entry.id} className="flex flex-col gap-1">
          <p className="text-sm text-zinc-500 dark:text-zinc-400">{when(entry.scannedAt)}</p>
          <ScanResult hit={entry}>
            <Button variant="ghost" icon="delete-outline" onClick={() => onDelete(entry.id)}>
              Delete
            </Button>
          </ScanResult>
        </div>
      ))}
    </div>
  );
}
