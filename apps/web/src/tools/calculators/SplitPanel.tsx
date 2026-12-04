import {
  calculateSplit,
  formatINR,
  formatNumber,
  MAX_PEOPLE,
  MAX_TIP,
  parseError,
  parseNumber,
  TIP_RATES,
} from '@everything/calc';
import { useState } from 'react';

import { Card, Chips, Toggle } from '../../components/ui';
import { NumberField } from './NumberField';
import { ResultCard } from './ResultCard';

const CUSTOM = 'custom';
const TIP_OPTIONS = [
  ...TIP_RATES.map((r) => ({ value: String(r), label: r === 0 ? 'No tip' : `${r}%` })),
  { value: CUSTOM, label: 'Custom' },
];

export function SplitPanel() {
  const [total, setTotal] = useState('');
  const [tipChoice, setTipChoice] = useState<string>('0');
  const [customTip, setCustomTip] = useState('');
  const [people, setPeople] = useState('2');
  const [roundUp, setRoundUp] = useState(false);

  const a = parseNumber(total);
  const isCustom = tipChoice === CUSTOM;
  const tip = isCustom
    ? parseNumber(customTip, { max: MAX_TIP })
    : ({ ok: true, value: Number(tipChoice) } as const);
  const n = parseNumber(people, { allowZero: false, integer: true, max: MAX_PEOPLE });

  const result =
    a.ok && tip.ok && n.ok
      ? calculateSplit({ total: a.value, tipPercent: tip.value, people: n.value, roundUp })
      : null;

  const rows = result
    ? [
        { label: 'Bill', value: formatINR(a.ok ? a.value : 0) },
        {
          label: `Tip (${formatNumber(tip.ok ? tip.value : 0, 2)}%)`,
          value: formatINR(result.tip),
        },
        { label: 'Total with tip', value: formatINR(result.grandTotal), strong: true },
        ...(roundUp
          ? [
              { label: 'Collected', value: formatINR(result.collected) },
              { label: 'Extra from rounding', value: formatINR(result.extra) },
            ]
          : []),
      ]
    : [];

  const copyText =
    result && n.ok
      ? [
          `Total with tip: ${formatINR(result.grandTotal)}`,
          `Split ${n.value} ways: ${formatINR(result.perPerson)} each`,
        ].join('\n')
      : undefined;

  return (
    <>
      <Card>
        <NumberField
          label="Bill total (₹)"
          value={total}
          onChange={setTotal}
          error={parseError(a)}
          placeholder="e.g. 2,450"
        />
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Tip</span>
          <Chips label="Tip" options={TIP_OPTIONS} value={tipChoice} onChange={setTipChoice} />
        </div>
        {isCustom ? (
          <NumberField
            label="Custom tip (%)"
            value={customTip}
            onChange={setCustomTip}
            error={parseError(tip, MAX_TIP)}
            placeholder="e.g. 12.5"
          />
        ) : null}
        <NumberField
          label="Number of people"
          value={people}
          onChange={setPeople}
          kind="integer"
          error={parseError(n, MAX_PEOPLE)}
          placeholder="2"
        />
        <Toggle
          checked={roundUp}
          onChange={setRoundUp}
          label="Round up per person"
          hint="Each share rounded up to the next rupee"
        />
      </Card>
      <ResultCard
        headline={result ? formatINR(result.perPerson) : null}
        headlineLabel={n.ok ? `Each of ${formatNumber(n.value, 0)} pays` : 'Each pays'}
        rows={rows}
        copyText={copyText}
        placeholder="Enter the bill total and number of people"
      />
    </>
  );
}
