import { Stack } from 'expo-router';
import { useState } from 'react';
import { baseNameOf, type DocKind } from '@everything/docs';
import { docToPdf, type PageSize, type TextSize } from '@everything/docs/to-pdf';

import { savePdf } from '../pdf';
import { Button } from '../ui/Button';
import { Screen } from '../ui/Screen';
import { Segmented } from '../ui/Segmented';
import { Text } from '../ui/Text';
import { ConvertStatus } from './ConvertStatus';
import { DocInput, useDocInput } from './DocInput';
import { loadDoc } from './load';
import { convertImageForPdf } from './resources';
import { PAGE_SIZES, TEXT_SIZES, useConversion } from './useConversion';

type Props = {
  title: string;
  hint: string;
  chooseLabel: string;
  kinds: readonly DocKind[];
  /** Comics are page images: no text size. */
  textOptions?: boolean;
};

/** The one screen behind Word, EPUB, Markdown/HTML/text and comic → PDF. */
export function DocConvertScreen({ title, hint, chooseLabel, kinds, textOptions = true }: Props) {
  const conversion = useConversion();
  const input = useDocInput(kinds, conversion.reset);
  const [pageSize, setPageSize] = useState<PageSize>('a4');
  const [textSize, setTextSize] = useState<TextSize>('medium');
  const { busy } = conversion;
  const file = input.file;

  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      conversion.reset();
    };

  const convert = () => {
    if (!file) return;
    conversion.run(async ({ signal, onProgress }) => {
      const doc = await loadDoc(file.uri, file.kind as DocKind, file.name);
      if (signal.aborted) throw new Error('Cancelled');
      const result = await docToPdf(doc, {
        pageSize,
        textSize,
        convertImage: convertImageForPdf,
        onProgress,
        signal,
      });
      const out = await savePdf(result.doc, `${baseNameOf(file.name)}.pdf`);
      return { ...result, file: out };
    });
  };

  return (
    <Screen>
      <Stack.Screen options={{ title }} />
      <Text muted>{hint}</Text>
      <DocInput input={input} chooseLabel={chooseLabel} disabled={busy} />

      {file && (
        <>
          <Text variant="heading">Page size</Text>
          <Segmented
            options={PAGE_SIZES}
            value={pageSize}
            onChange={change(setPageSize)}
            disabled={busy}
          />
          {textOptions && (
            <>
              <Text variant="heading">Text size</Text>
              <Segmented
                options={TEXT_SIZES}
                value={textSize}
                onChange={change(setTextSize)}
                disabled={busy}
              />
            </>
          )}
          <Button label="Convert to PDF" onPress={convert} disabled={busy} />
          <ConvertStatus conversion={conversion} />
        </>
      )}
    </Screen>
  );
}
