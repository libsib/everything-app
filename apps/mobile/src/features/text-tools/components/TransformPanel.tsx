import { useMemo, useState } from 'react';

import { Card, Text, useTheme } from '@/core/ui';
import { applyTransform, type TransformId } from '@everything/calc/text';

import { Chips } from './Chips';
import { ResultBox } from './ResultBox';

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

/** Passes the result back up so it can replace the input (e.g. to chain tools). */
export function TransformPanel({ text, onUse }: { text: string; onUse: (text: string) => void }) {
  const t = useTheme();
  const [id, setId] = useState<TransformId>('base64-encode');
  const result = useMemo(() => applyTransform(text, id), [text, id]);

  return (
    <>
      <Chips options={TRANSFORMS} value={id} onChange={setId} />
      {result.ok ? (
        <>
          <ResultBox value={result.text} mono={MONO.includes(id)} />
          {result.text && result.text !== text ? (
            <Text
              accessibilityRole="button"
              onPress={() => onUse(result.text)}
              style={{ color: t.accent, fontWeight: '600', textAlign: 'center' }}
            >
              Use result as input
            </Text>
          ) : null}
        </>
      ) : (
        <Card>
          <Text style={{ color: t.danger }}>{result.error}</Text>
        </Card>
      )}
    </>
  );
}
