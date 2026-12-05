import { usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Platform, StyleSheet, View } from 'react-native';

import {
  recordOutputHistory,
  saveToFolder,
  shareFile,
  toolIdFromPathname,
  type OutputFile,
} from '../media';
import { formatBytes } from '@everything/shared';
import { Button } from './Button';
import { Card } from './Card';
import { Icon } from './Icon';
import { Text } from './Text';
import { radius, spacing, useTheme } from './theme';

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
  const pathname = usePathname();
  const recordedUrisRef = useRef<Set<string>>(new Set());
  const [saved, setSaved] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const toolId = toolIdFromPathname(pathname);
    for (const file of files) {
      if (!file.uri || recordedUrisRef.current.has(file.uri)) continue;
      recordedUrisRef.current.add(file.uri);
      void recordOutputHistory({
        uri: file.uri,
        name: file.name,
        size: file.size,
        mimeType,
        toolId,
      });
    }
  }, [files, mimeType, pathname]);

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
      <View style={styles.header}>
        <View style={[styles.badge, { backgroundColor: t.successSoft }]}>
          <Icon name="check-circle-outline" size={20} color={t.success} />
        </View>
        <View style={styles.headerText}>
          <Text variant="heading" style={{ color: t.success }}>
            {title}
          </Text>
          {subtitle ? <Text muted>{subtitle}</Text> : null}
        </View>
      </View>

      {files.map((file) => (
        <View key={file.uri} style={[styles.fileRow, { backgroundColor: t.surface }]}>
          <View style={styles.fileMeta}>
            <Icon name="file-check-outline" size={18} color={t.accent} />
            <Text numberOfLines={1} style={styles.fileName}>
              {file.name}
            </Text>
            <Text variant="caption" muted>
              {formatBytes(file.size)}
            </Text>
          </View>
          <View style={styles.actions}>
            <View style={{ flex: 1 }}>
              <Button
                label="Share"
                icon="share-variant-outline"
                onPress={() => shareFile(file.uri, mimeType).catch(fail('share'))}
              />
            </View>
            {Platform.OS === 'android' ? (
              <View style={{ flex: 1 }}>
                <Button
                  label={saved[file.uri] ? 'Saved' : 'Save'}
                  icon={saved[file.uri] ? 'check' : 'folder-download-outline'}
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

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2 },
  badge: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1, gap: 1 },
  fileRow: { borderRadius: radius.md, padding: spacing.sm + 2, gap: spacing.sm },
  fileMeta: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
  fileName: { flex: 1, fontWeight: '500' },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
