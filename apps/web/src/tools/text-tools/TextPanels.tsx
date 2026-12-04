import {
  applyTransform,
  convertCase,
  formatSpan,
  textStats,
  type CaseStyle,
  type TransformId,
} from '@everything/calc/text';
import { useMemo, useState } from 'react';

import { Button, Card, Chips, ErrorNote } from '../../components/ui';
import { ResultBox } from './ResultBox';

export function CountPanel({ text }: { text: string }) {
  const s = useMemo(() => textStats(text), [text]);
  const rows: [string, string][] = [
    ['Characters', s.characters.toLocaleString()],
    ['Without spaces', s.charactersNoSpaces.toLocaleString()],
    ['Words', s.words.toLocaleString()],
    ['Sentences', s.sentences.toLocaleString()],
    ['Paragraphs', s.paragraphs.toLocaleString()],
    ['Lines', s.lines.toLocaleString()],
    ['Reading time', formatSpan(s.readingSeconds)],
    ['Speaking time', formatSpan(s.speakingSeconds)],
  ];
  return (
    <Card aria-live="polite">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4">
        {rows.map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse gap-0.5">
            <dt className="text-sm text-zinc-500 dark:text-zinc-400">{label}</dt>
            <dd className="text-2xl font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        Reading at ~200 words/min, speaking at ~130 words/min.
      </p>
    </Card>
  );
}

const CASES = [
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
      <Chips label="Case" options={CASES} value={style} onChange={setStyle} />
      <ResultBox value={result} />
    </>
  );
}

const TRANSFORMS = [
  { value: 'base64-encode', label: 'Base64 encode' },
  { value: 'base64-decode', label: 'Base64 decode' },
  { value: 'url-encode', label: 'URL encode' },
  { value: 'url-decode', label: 'URL decode' },
  { value: 'tidy-spaces', label: 'Remove extra spaces' },
  { value: 'join-lines', label: 'Remove line breaks' },
  { value: 'sort-lines', label: 'Sort lines' },
  { value: 'dedupe-lines', label: 'Remove duplicate lines' },
  { value: 'reverse', label: 'Reverse text' },
] as const satisfies readonly { value: TransformId; label: string }[];

const MONO: readonly TransformId[] = ['base64-encode', 'url-encode'];

/** `onUse` puts the result back into the input, to chain transforms. */
export function TransformPanel({ text, onUse }: { text: string; onUse: (text: string) => void }) {
  const [id, setId] = useState<TransformId>('base64-encode');
  const result = useMemo(() => applyTransform(text, id), [text, id]);
  return (
    <>
      <Chips label="Transform" options={TRANSFORMS} value={id} onChange={setId} />
      {result.ok ? (
        <ResultBox
          value={result.text}
          mono={MONO.includes(id)}
          actions={
            result.text && result.text !== text ? (
              <Button variant="ghost" size="sm" icon="arrow-up" onClick={() => onUse(result.text)}>
                Use as input
              </Button>
            ) : null
          }
        />
      ) : (
        <ErrorNote>{result.error}</ErrorNote>
      )}
    </>
  );
}
