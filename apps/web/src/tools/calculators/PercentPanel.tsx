import {
  calculatePercent,
  formatNumber,
  parseError,
  parseNumber,
  type PercentMode,
} from '@everything/calc';
import { useState } from 'react';

import { Card, Segmented } from '../../components/ui';
import { NumberField } from './NumberField';
import { ResultCard } from './ResultCard';

const MODES = [
  { value: 'of', label: 'X% of Y' },
  { value: 'whatPercent', label: 'X is ?% of Y' },
  { value: 'change', label: '% change' },
] as const;

const LABELS: Record<PercentMode, { x: string; y: string }> = {
  of: { x: 'Percentage (X %)', y: 'Of value (Y)' },
  whatPercent: { x: 'Value (X)', y: 'Of total (Y)' },
  change: { x: 'From (X)', y: 'To (Y)' },
};

/** Up to 6 decimals so small percentages don't collapse to 0. */
const fmt = (v: number) => formatNumber(v, 6);

export function PercentPanel() {
  const [mode, setMode] = useState<PercentMode>('of');
  const [x, setX] = useState('');
  const [y, setY] = useState('');

  const px = parseNumber(x, { allowNegative: true });
  const py = parseNumber(y, { allowNegative: true });
  const result = px.ok && py.ok ? calculatePercent(mode, px.value, py.value) : null;
  const calcError = result && !result.ok ? result.error : null;
  // The zero that breaks the maths is Y for "what %", X for "% change".
  const xError = parseError(px) ?? (mode === 'change' ? calcError : null);
  const yError = parseError(py) ?? (mode === 'whatPercent' ? calcError : null);

  let headline: string | null = null;
  let headlineLabel = '';
  let copyText: string | undefined;
  if (result?.ok && px.ok && py.ok) {
    if (mode === 'of') {
      headline = fmt(result.value);
      headlineLabel = `${fmt(px.value)}% of ${fmt(py.value)}`;
    } else if (mode === 'whatPercent') {
      headline = `${fmt(result.value)}%`;
      headlineLabel = `${fmt(px.value)} is this much of ${fmt(py.value)}`;
    } else {
      const word =
        result.direction === 'increase'
          ? 'Increase'
          : result.direction === 'decrease'
            ? 'Decrease'
            : 'No change';
      const sign =
        result.direction === 'decrease' ? '−' : result.direction === 'increase' ? '+' : '';
      headline = `${sign}${fmt(result.value)}%`;
      headlineLabel = `${word} from ${fmt(px.value)} to ${fmt(py.value)}`;
    }
    copyText = `${headlineLabel}: ${headline}`;
  }

  return (
    <>
      <Card>
        <Segmented label="Percentage mode" options={MODES} value={mode} onChange={setMode} />
        <NumberField
          label={LABELS[mode].x}
          value={x}
          onChange={setX}
          kind="signed"
          error={xError}
        />
        <NumberField
          label={LABELS[mode].y}
          value={y}
          onChange={setY}
          kind="signed"
          error={yError}
        />
      </Card>
      <ResultCard
        headline={headline}
        headlineLabel={headlineLabel}
        copyText={copyText}
        placeholder={calcError ?? 'Enter X and Y'}
      />
    </>
  );
}
