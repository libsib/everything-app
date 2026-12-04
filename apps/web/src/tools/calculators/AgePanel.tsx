import {
  calculateAge,
  formatDate,
  formatNumber,
  parseDateFields,
  type CivilDate,
} from '@everything/calc';
import { useState } from 'react';

import { Card } from '../../components/ui';
import { DateField, type DateText } from './DateField';
import { ResultCard, type ResultRow } from './ResultCard';

const EMPTY_DATE: DateText = { dd: '', mm: '', yyyy: '' };

function todayCivil(): CivilDate {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

const plural = (n: number, word: string) => `${formatNumber(n, 0)} ${word}${n === 1 ? '' : 's'}`;

export function AgePanel() {
  const [dob, setDob] = useState<DateText>(EMPTY_DATE);
  const [asOf, setAsOf] = useState<DateText>(EMPTY_DATE);
  // Captured once per visit so the result doesn't change under you at midnight.
  const [today] = useState(todayCivil);

  const dobParsed = parseDateFields(dob.dd, dob.mm, dob.yyyy);
  const asOfParsed = parseDateFields(asOf.dd, asOf.mm, asOf.yyyy);
  const asOfEmpty = asOf.dd === '' && asOf.mm === '' && asOf.yyyy === '';
  const asOfDate = asOfParsed.ok ? asOfParsed.date : asOfEmpty ? today : null;

  const age = dobParsed.ok && asOfDate ? calculateAge(dobParsed.date, asOfDate) : null;
  const futureDob = dobParsed.ok && asOfDate !== null && age === null;
  const dobError = dobParsed.ok
    ? futureDob
      ? asOfEmpty
        ? 'Date of birth is in the future'
        : 'Date of birth is after the “as of” date'
      : null
    : dobParsed.error;
  const asOfError = asOfParsed.ok ? null : asOfParsed.error;

  let rows: ResultRow[] = [];
  let headline: string | null = null;
  let copyText: string | undefined;
  if (age && asOfDate) {
    headline = `${plural(age.years, 'year')}, ${plural(age.months, 'month')}, ${plural(age.days, 'day')}`;
    const next =
      age.daysToNextBirthday === 0
        ? 'Today! Happy birthday'
        : `${plural(age.daysToNextBirthday, 'day')} (${formatDate(age.nextBirthday)})`;
    rows = [
      { label: 'Total days', value: formatNumber(age.totalDays, 0) },
      { label: 'Total weeks', value: formatNumber(Math.floor(age.totalDays / 7), 0) },
      { label: 'Total months', value: formatNumber(age.years * 12 + age.months, 0) },
      { label: `Next birthday (turning ${age.nextAge})`, value: next, strong: true },
      { label: 'Born on a', value: age.bornWeekday },
    ];
    copyText = [
      `Age on ${formatDate(asOfDate)}: ${headline}`,
      `Total days: ${formatNumber(age.totalDays, 0)}`,
      `Next birthday: ${next}`,
      `Born on a ${age.bornWeekday}`,
    ].join('\n');
  }

  return (
    <>
      <Card>
        <DateField label="Date of birth" value={dob} onChange={setDob} error={dobError} />
        <DateField
          label="Age as of"
          value={asOf}
          onChange={setAsOf}
          error={asOfError}
          hint={`Leave empty for today (${formatDate(today)})`}
        />
      </Card>
      <ResultCard
        headline={headline}
        headlineLabel={asOfDate ? `Age on ${formatDate(asOfDate)}` : 'Age'}
        rows={rows}
        copyText={copyText}
        placeholder="Enter your date of birth"
      />
    </>
  );
}
