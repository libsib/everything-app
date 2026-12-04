import { upsertHistoryEntry, type HistoryEntry, type ScanHit } from '@everything/qr';
import { useState, type ReactNode } from 'react';

import { Segmented } from '../../components/ui';
import { browserStore } from '../../lib/storage';
import { CreatePanel } from './CreatePanel';
import { HistoryPanel } from './HistoryPanel';
import { loadHistory, saveHistory } from './lib/glue';
import { ScanPanel } from './ScanPanel';

type Mode = 'scan' | 'create' | 'history';

const MODES = [
  { value: 'scan', label: 'Scan' },
  { value: 'create', label: 'Create' },
  { value: 'history', label: 'History' },
] as const;

/** Keeps every panel mounted so switching doesn't wipe what you typed or scanned. */
function Pane({ active, children }: { active: boolean; children: ReactNode }) {
  return <div className={active ? 'flex flex-col gap-5' : 'hidden'}>{children}</div>;
}

export default function QrCodeTool() {
  const [mode, setMode] = useState<Mode>('scan');
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory(browserStore()));

  /** Applies a change to the latest list and saves it (saving is idempotent). */
  const update = (change: (entries: HistoryEntry[]) => HistoryEntry[]) =>
    setHistory((current) => {
      const next = change(current);
      saveHistory(browserStore(), next);
      return next;
    });

  return (
    <div className="flex flex-col gap-5">
      <Segmented label="Mode" options={MODES} value={mode} onChange={setMode} />
      <Pane active={mode === 'scan'}>
        <ScanPanel onHit={(hit: ScanHit) => update((h) => upsertHistoryEntry(h, hit))} />
      </Pane>
      <Pane active={mode === 'create'}>
        <CreatePanel />
      </Pane>
      <Pane active={mode === 'history'}>
        <HistoryPanel
          entries={history}
          onDelete={(id) => update((h) => h.filter((e) => e.id !== id))}
          onClear={() => update(() => [])}
        />
      </Pane>
    </div>
  );
}
