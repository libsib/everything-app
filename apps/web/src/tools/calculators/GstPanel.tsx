import {
  calculateGst,
  formatINR,
  formatNumber,
  GST_RATES,
  MAX_GST_RATE,
  parseError,
  parseNumber,
  type GstMode,
} from '@everything/calc';
import { useState } from 'react';

import { Card, Chips, Segmented } from '../../components/ui';
import { NumberField } from './NumberField';
import { ResultCard } from './ResultCard';

const MODES = [
  { value: 'add', label: 'Add GST', hint: 'Price excludes GST' },
  { value: 'remove', label: 'Remove GST', hint: 'Price includes GST' },
] as const;

const CUSTOM = 'custom';
const RATE_OPTIONS = [
  ...GST_RATES.map((r) => ({ value: String(r), label: `${r}%` })),
  { value: CUSTOM, label: 'Custom' },
];

export function GstPanel() {
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<GstMode>('add');
  const [rateChoice, setRateChoice] = useState<string>('18');
  const [customRate, setCustomRate] = useState('');

  const a = parseNumber(amount);
  const isCustom = rateChoice === CUSTOM;
  const r = isCustom
    ? parseNumber(customRate, { max: MAX_GST_RATE })
    : ({ ok: true, value: Number(rateChoice) } as const);

  const result = a.ok && r.ok ? calculateGst(a.value, r.value, mode) : null;
  const rateText = r.ok ? `${formatNumber(r.value, 4)}%` : '';
  const halfText = r.ok ? `${formatNumber(r.value / 2, 4)}%` : '';

  const copyText = result
    ? [
        `Net amount: ${formatINR(result.net)}`,
        `GST @ ${rateText}: ${formatINR(result.gst)}`,
        `CGST @ ${halfText}: ${formatINR(result.cgst)}`,
        `SGST @ ${halfText}: ${formatINR(result.sgst)}`,
        `Gross amount: ${formatINR(result.gross)}`,
      ].join('\n')
    : undefined;

  return (
    <>
      <Card>
        <Segmented label="GST mode" options={MODES} value={mode} onChange={setMode} />
        <NumberField
          label={mode === 'add' ? 'Amount before GST (₹)' : 'Amount including GST (₹)'}
          value={amount}
          onChange={setAmount}
          error={parseError(a)}
          placeholder="e.g. 1,000"
        />
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">GST rate</span>
          <Chips
            label="GST rate"
            options={RATE_OPTIONS}
            value={rateChoice}
            onChange={setRateChoice}
          />
        </div>
        {isCustom ? (
          <NumberField
            label="Custom rate (%)"
            value={customRate}
            onChange={setCustomRate}
            error={parseError(r, MAX_GST_RATE)}
            placeholder="e.g. 7.5"
          />
        ) : null}
      </Card>

      <ResultCard
        headline={result ? formatINR(mode === 'add' ? result.gross : result.net) : null}
        headlineLabel={mode === 'add' ? 'Gross amount (incl. GST)' : 'Net amount (excl. GST)'}
        rows={
          result
            ? [
                { label: 'Net amount', value: formatINR(result.net) },
                { label: `GST @ ${rateText}`, value: formatINR(result.gst) },
                { label: `CGST @ ${halfText}`, value: formatINR(result.cgst) },
                { label: `SGST @ ${halfText}`, value: formatINR(result.sgst) },
                { label: 'Gross amount', value: formatINR(result.gross), strong: true },
              ]
            : []
        }
        copyText={copyText}
        placeholder={isCustom && !r.ok ? 'Enter amount and rate' : 'Enter an amount'}
      />
    </>
  );
}
