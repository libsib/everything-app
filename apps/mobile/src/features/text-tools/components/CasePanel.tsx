import { useMemo, useState } from 'react';

import { convertCase, type CaseStyle } from '@everything/calc/text';

import { Chips } from './Chips';
import { ResultBox } from './ResultBox';

const STYLES = [
  { value: 'upper', label: 'UPPER' },
  { value: 'lower', label: 'lower' },
  { value: 'title', label: 'Title Case' },
  { value: 'sentence', label: 'Sentence case' },
  { value: 'camel', label: 'camelCase' },
  { value: 'snake', label: 'snake_case' },
  { value: 'kebab', label: 'kebab-case' },
] as const satisfies readonly { value: CaseStyle; label: string }[];

export function CasePanel({ text }: { text: string }) {
  const [style, setStyle] = useState<CaseStyle>('upper');
  const result = useMemo(() => convertCase(text, style), [text, style]);
  return (
    <>
      <Chips options={STYLES} value={style} onChange={setStyle} />
      <ResultBox value={result} />
    </>
  );
}
