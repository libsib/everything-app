import {
  calculateEmi,
  formatINR,
  formatNumber,
  MAX_RATE,
  MAX_TENURE_MONTHS,
  parseError,
  parseNumber,
  type AmortizationYear,
} from '@everything/calc';
import { useState } from 'react';

import { Card, Segmented } from '../../components/ui';
import { NumberField } from './NumberField';
import { ResultCard } from './ResultCard';

type TenureUnit = 'years' | 'months';

const TENURE_UNITS = [
  { value: 'years', label: 'Years' },
  { value: 'months', label: 'Months' },
] as const;

export function EmiPanel() {
  const [principal, setPrincipal] = useState('');
  const [rate, setRate] = useState('');
  const [tenure, setTenure] = useState('');
  const [unit, setUnit] = useState<TenureUnit>('years');

  const p = parseNumber(principal, { allowZero: false });
  const r = parseNumber(rate, { max: MAX_RATE });
  const maxTenure = unit === 'years' ? MAX_TENURE_MONTHS / 12 : MAX_TENURE_MONTHS;
  const n = parseNumber(tenure, { allowZero: false, integer: true, max: maxTenure });

  const months = n.ok ? (unit === 'years' ? n.value * 12 : n.value) : 0;
  const result =
    p.ok && r.ok && n.ok ? calculateEmi({ principal: p.value, annualRate: r.value, months }) : null;

  const copyText = result
    ? [
        `Loan ${formatINR(p.ok ? p.value : 0)} at ${formatNumber(r.ok ? r.value : 0, 4)}% for ${months} months`,
        `Monthly EMI: ${formatINR(result.emi)}`,
        `Total interest: ${formatINR(result.totalInterest)}`,
        `Total payment: ${formatINR(result.totalPayment)}`,
      ].join('\n')
    : undefined;

  return (
    <>
      <Card>
        <NumberField
          label="Loan amount (₹)"
          value={principal}
          onChange={setPrincipal}
          error={parseError(p)}
          placeholder="e.g. 10,00,000"
        />
        <NumberField
          label="Interest rate (% per year)"
          value={rate}
          onChange={setRate}
          error={parseError(r, MAX_RATE)}
          placeholder="e.g. 8.5"
        />
        <Segmented label="Tenure unit" options={TENURE_UNITS} value={unit} onChange={setUnit} />
        <NumberField
          label={`Tenure (${unit})`}
          value={tenure}
          onChange={setTenure}
          kind="integer"
          error={parseError(n, maxTenure)}
          placeholder={unit === 'years' ? 'e.g. 20' : 'e.g. 240'}
        />
      </Card>

      <ResultCard
        headline={result ? formatINR(result.emi) : null}
        headlineLabel="Monthly EMI"
        rows={
          result
            ? [
                { label: 'Principal', value: formatINR(p.ok ? p.value : 0) },
                { label: 'Total interest', value: formatINR(result.totalInterest) },
                { label: 'Total payment', value: formatINR(result.totalPayment), strong: true },
              ]
            : []
        }
        copyText={copyText}
        placeholder="Enter loan amount, rate and tenure"
      >
        {result ? <Amortization years={result.years} /> : null}
      </ResultCard>
    </>
  );
}

function Amortization({ years }: { years: readonly AmortizationYear[] }) {
  return (
    <details className="group border-t border-zinc-200 pt-2 dark:border-zinc-800">
      <summary className="flex cursor-pointer list-none items-center justify-between py-2 font-semibold text-indigo-600 dark:text-indigo-400 [&::-webkit-details-marker]:hidden">
        Year-by-year breakdown
        <span aria-hidden="true" className="transition group-open:rotate-180">
          ▾
        </span>
      </summary>
      <div className="overflow-x-auto">
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="text-xs text-zinc-500 uppercase dark:text-zinc-400">
              <th scope="col" className="py-2 pr-2 text-left font-semibold">
                Year
              </th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">
                Principal
              </th>
              <th scope="col" className="px-2 py-2 text-right font-semibold">
                Interest
              </th>
              <th scope="col" className="py-2 pl-2 text-right font-semibold">
                Balance
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {years.map((y) => (
              <tr key={y.year}>
                <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                  {y.year}
                </th>
                <td className="px-2 py-1.5 text-right">{formatNumber(y.principal, 0)}</td>
                <td className="px-2 py-1.5 text-right">{formatNumber(y.interest, 0)}</td>
                <td className="py-1.5 pl-2 text-right">{formatNumber(y.balance, 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="pt-2 text-sm text-zinc-500 dark:text-zinc-400">
        Amounts in ₹, rounded to the rupee. Year 1 starts with the first EMI.
      </p>
    </details>
  );
}
