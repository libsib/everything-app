import { useState, type ReactNode } from 'react';

import { Chips } from '../../components/ui';
import { AgePanel } from './AgePanel';
import { EmiPanel } from './EmiPanel';
import { GstPanel } from './GstPanel';
import { PercentPanel } from './PercentPanel';
import { SplitPanel } from './SplitPanel';

type Mode = 'emi' | 'gst' | 'percent' | 'age' | 'split';

const MODES = [
  { value: 'emi', label: 'EMI / Loan', icon: 'bank-outline' },
  { value: 'gst', label: 'GST', icon: 'receipt-text-outline' },
  { value: 'percent', label: 'Percentage', icon: 'percent-outline' },
  { value: 'age', label: 'Age', icon: 'cake-variant-outline' },
  { value: 'split', label: 'Split bill', icon: 'account-group-outline' },
] as const;

/** Keeps every calculator mounted so switching doesn't wipe what you typed. */
function Pane({ active, children }: { active: boolean; children: ReactNode }) {
  return <div className={active ? 'flex flex-col gap-5' : 'hidden'}>{children}</div>;
}

export default function CalculatorsTool() {
  const [mode, setMode] = useState<Mode>('emi');
  return (
    <div className="flex flex-col gap-5">
      <Chips label="Calculator" options={MODES} value={mode} onChange={setMode} />
      <Pane active={mode === 'emi'}>
        <EmiPanel />
      </Pane>
      <Pane active={mode === 'gst'}>
        <GstPanel />
      </Pane>
      <Pane active={mode === 'percent'}>
        <PercentPanel />
      </Pane>
      <Pane active={mode === 'age'}>
        <AgePanel />
      </Pane>
      <Pane active={mode === 'split'}>
        <SplitPanel />
      </Pane>
    </div>
  );
}
