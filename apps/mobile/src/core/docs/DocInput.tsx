import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { fileKindOf, type FileKind } from '@everything/docs';
import { formatBytes } from '@everything/shared';

import { parseSharedFiles } from '../media/sharedInput';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Text } from '../ui/Text';
import { useTheme } from '../ui/theme';
import { pickDoc, type PickedDoc } from './pick';

/**
 * The input file of a converter: from the `shared` route param (it arrives with the screen) or
 * the picker. `onPick` runs when the user picks another file.
 */
export function useDocInput(kinds: readonly FileKind[], onPick?: (file: PickedDoc) => void) {
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [initial] = useState(() => {
    const [item] = parseSharedFiles(shared);
    if (!item) return { file: null, error: null };
    const kind = fileKindOf(item.name, item.mimeType);
    return kind && kinds.includes(kind)
      ? { file: { ...item, kind }, error: null }
      : { file: null, error: 'This tool can’t open that kind of file.' };
  });
  const [file, setFile] = useState<PickedDoc | null>(initial.file);
  const [error, setError] = useState<string | null>(initial.error);
  const kindsKey = kinds.join(',');

  const choose = useCallback(async () => {
    try {
      const picked = await pickDoc(kindsKey.split(',') as FileKind[]);
      if (!picked) return;
      setError(null);
      setFile(picked);
      onPick?.(picked);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [kindsKey, onPick]);

  return { file, error, choose };
}

type Props = { input: ReturnType<typeof useDocInput>; chooseLabel: string; disabled?: boolean };

/** Choose button, the chosen file's name and size, and any pick error. */
export function DocInput({ input, chooseLabel, disabled }: Props) {
  const t = useTheme();
  return (
    <>
      <Button
        label={input.file ? 'Choose another file' : chooseLabel}
        icon="folder-open-outline"
        variant={input.file ? 'secondary' : 'primary'}
        onPress={input.choose}
        disabled={disabled}
      />
      {input.file && (
        <Card>
          <Text variant="heading" numberOfLines={1}>
            {input.file.name}
          </Text>
          <Text muted>{formatBytes(input.file.size)}</Text>
        </Card>
      )}
      {input.error && (
        <Card>
          <Text style={{ color: t.danger }}>{input.error}</Text>
        </Card>
      )}
    </>
  );
}
