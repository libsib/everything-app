import { useState } from 'react';

import { Segmented } from '../../components/ui';
import { CreateZipPanel } from './CreateZipPanel';
import { OpenZipPanel } from './OpenZipPanel';

type Mode = 'create' | 'open';

const MODES = [
  { value: 'create', label: 'Create zip' },
  { value: 'open', label: 'Open zip' },
] as const;

export default function ZipToolsTool() {
  const [mode, setMode] = useState<Mode>('create');
  // Both panels stay mounted so switching keeps picked files and results.
  return (
    <div className="flex flex-col gap-5">
      <Segmented label="Mode" options={MODES} value={mode} onChange={setMode} />
      <div className={mode === 'create' ? '' : 'hidden'}>
        <CreateZipPanel />
      </div>
      <div className={mode === 'open' ? '' : 'hidden'}>
        <OpenZipPanel />
      </div>
    </div>
  );
}
