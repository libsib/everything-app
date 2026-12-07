import { formatBytes } from '@everything/shared';

import { PDF_MIME } from '../pdf';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { OutputCard } from '../ui/OutputCard';
import { ProgressBar } from '../ui/ProgressBar';
import { Text } from '../ui/Text';
import { useTheme } from '../ui/theme';
import type { useConversion } from './useConversion';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Progress with Cancel while converting, then the result card (or the error). */
export function ConvertStatus({ conversion }: { conversion: ReturnType<typeof useConversion> }) {
  const t = useTheme();
  const { state, progress } = conversion;

  if (state.status === 'running') {
    return (
      <Card>
        <Text>Converting… {Math.round(progress * 100)}%</Text>
        <ProgressBar progress={progress} />
        <Button label="Cancel" variant="secondary" onPress={conversion.cancel} />
      </Card>
    );
  }

  if (state.status === 'error') {
    return (
      <Card>
        <Text style={{ color: t.danger }}>{state.message}</Text>
      </Card>
    );
  }

  if (state.status !== 'done') return null;
  const { file, pages, replaced, skippedImages } = state.result;
  return (
    <>
      <OutputCard
        title="PDF created"
        subtitle={`${plural(pages, 'page')} · ${formatBytes(file.size)}`}
        files={[file]}
        mimeType={PDF_MIME}
      />
      {replaced > 0 && (
        <Text variant="caption" muted>
          {`${plural(replaced, 'character')} ${replaced === 1 ? 'was' : 'were'} replaced with "?" — emoji and non-Latin text aren't supported by the PDF font.`}
        </Text>
      )}
      {skippedImages > 0 && (
        <Text variant="caption" muted>
          {`${plural(skippedImages, 'image')} couldn't be added.`}
        </Text>
      )}
    </>
  );
}
