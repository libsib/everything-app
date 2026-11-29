import { useState } from 'react';
import { Alert, Platform, View } from 'react-native';

import { saveToFolder, shareFile, type OutputFile } from '../media';
import { formatBytes } from '../utils/format';
import { Button } from './Button';
import { Card } from './Card';
import { Text } from './Text';
import { spacing, useTheme } from './theme';

type Props = {
  title: string;
  files: readonly OutputFile[];
  mimeType: string;
  /** Optional line under the title, e.g. "62% smaller". */
  subtitle?: string;
};

/** Result card for generated files: share each, and (Android) save to a folder. */
export function OutputCard({ title, files, mimeType, subtitle }: Props) {
  const t = useTheme();
  const [saved, setSaved] = useState<Record<string, boolean>>({});

  const fail = (what: string) => (e: unknown) =>
    Alert.alert(`Could not ${what}`, e instanceof Error ? e.message : String(e));

  const onSave = async (file: OutputFile) => {
    try {
      if (await saveToFolder(file, mimeType)) setSaved((s) => ({ ...s, [file.uri]: true }));
    } catch (e) {
      // Closing the folder picker without choosing is not an error worth showing.
      if (!(e instanceof Error && /cancel/i.test(e.message))) fail('save')(e);
    }
  };

  return (
    <Card>
      <Text variant="heading" style={{ color: t.success }}>
        {title}
      </Text>
      {subtitle ? <Text muted>{subtitle}</Text> : null}
      {files.map((file) => (
        <View key={file.uri} style={{ gap: spacing.sm, marginTop: spacing.sm }}>
          <Text numberOfLines={1}>
            {file.name} · {formatBytes(file.size)}
          </Text>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button
                label="Share"
                onPress={() => shareFile(file.uri, mimeType).catch(fail('share'))}
              />
            </View>
            {Platform.OS === 'android' ? (
              <View style={{ flex: 1 }}>
                <Button
                  label={saved[file.uri] ? 'Saved' : 'Save to folder'}
                  variant="secondary"
                  disabled={saved[file.uri]}
                  onPress={() => onSave(file)}
                />
              </View>
            ) : null}
          </View>
        </View>
      ))}
    </Card>
  );
}
