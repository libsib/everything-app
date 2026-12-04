import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, Icon, Segmented, spacing, Text, useTheme } from '@/core/ui';

import { calculateEmi, MAX_RATE, MAX_TENURE_MONTHS, type AmortizationYear } from '../lib/emi';
import { formatINR, formatNumber, parseError, parseNumber } from '../lib/number';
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
        <Segmented options={TENURE_UNITS} value={unit} onChange={setUnit} />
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
  const t = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.amort, { borderColor: t.border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
        style={({ pressed }) => [styles.amortHeader, { opacity: pressed ? 0.7 : 1 }]}
      >
        <Text style={{ flex: 1, fontWeight: '600', color: t.accent }}>Year-by-year breakdown</Text>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={t.accent} />
      </Pressable>
      {open ? (
        <View>
          <View style={styles.tableRow}>
            <Text variant="label" muted style={styles.colYear}>
              YEAR
            </Text>
            <Text variant="label" muted style={styles.col}>
              PRINCIPAL
            </Text>
            <Text variant="label" muted style={styles.col}>
              INTEREST
            </Text>
            <Text variant="label" muted style={styles.col}>
              BALANCE
            </Text>
          </View>
          {years.map((y) => (
            <View
              key={y.year}
              style={[
                styles.tableRow,
                { borderTopWidth: StyleSheet.hairlineWidth, borderColor: t.border },
              ]}
            >
              <Text variant="caption" style={styles.colYear}>
                {y.year}
              </Text>
              <Text variant="caption" style={styles.col}>
                {formatNumber(y.principal, 0)}
              </Text>
              <Text variant="caption" style={styles.col}>
                {formatNumber(y.interest, 0)}
              </Text>
              <Text variant="caption" style={styles.col}>
                {formatNumber(y.balance, 0)}
              </Text>
            </View>
          ))}
          <Text variant="caption" muted style={styles.note}>
            Amounts in ₹, rounded to the rupee. Year 1 starts with the first EMI.
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  amort: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.xs },
  amortHeader: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm },
  tableRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, gap: spacing.xs },
  colYear: { width: 40 },
  col: { flex: 1, textAlign: 'right' },
  note: { paddingTop: spacing.sm },
});
