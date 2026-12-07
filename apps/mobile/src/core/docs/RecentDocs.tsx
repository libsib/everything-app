import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { FileKind } from '@everything/docs';
import { formatBytes } from '@everything/shared';

import { Card } from '../ui/Card';
import { Icon, type IconName } from '../ui/Icon';
import { Text } from '../ui/Text';
import { radius, spacing, useTheme } from '../ui/theme';
import { clearRecents, listRecents, type ReadingPosition, type RecentDoc } from './recents';

const KIND_LABEL: Record<FileKind, string> = {
  pdf: 'PDF',
  epub: 'EPUB',
  cbz: 'Comic',
  docx: 'Word',
  markdown: 'Markdown',
  html: 'HTML',
  text: 'Text',
  sheet: 'Spreadsheet',
};

const KIND_ICON: Record<FileKind, IconName> = {
  pdf: 'file-pdf-box',
  epub: 'book-open-page-variant-outline',
  cbz: 'book-open-variant',
  docx: 'file-word-outline',
  markdown: 'language-markdown-outline',
  html: 'language-html5',
  text: 'file-document-outline',
  sheet: 'file-table-outline',
};

function positionLabel(p: ReadingPosition | undefined, kind: FileKind): string | null {
  if (!p) return null;
  if (p.page != null) return `Page ${p.page + 1}`;
  if (p.section != null && p.section > 0)
    return `${kind === 'cbz' ? 'Page' : 'Chapter'} ${p.section + 1}`;
  if (p.sheet != null && p.sheet > 0) return `Sheet ${p.sheet + 1}`;
  return null;
}

function openedLabel(ts: number): string {
  const d = new Date(ts);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString();
}

/** Recent files of some kinds, refreshed whenever the screen regains focus. */
export function useRecentDocs(kinds: readonly FileKind[]) {
  const [recents, setRecents] = useState<RecentDoc[]>([]);
  const key = kinds.join(',');
  const reload = useCallback(() => {
    void listRecents(key.split(',') as FileKind[]).then(setRecents);
  }, [key]);
  useFocusEffect(reload);
  const clear = useCallback(async () => {
    await clearRecents(key.split(',') as FileKind[]);
    setRecents([]);
  }, [key]);
  return { recents, clear };
}

type Props = {
  recents: readonly RecentDoc[];
  onOpen: (doc: RecentDoc) => void;
  onClear: () => void;
  disabled?: boolean;
};

/** "Recent" list shown by a viewer when nothing is open. Stored on this device only. */
export function RecentDocs({ recents, onOpen, onClear, disabled }: Props) {
  const t = useTheme();
  if (recents.length === 0) return null;
  return (
    <Card>
      <View style={styles.header}>
        <Text variant="heading">Recent</Text>
        <Text
          accessibilityRole="button"
          style={{ color: t.accent }}
          onPress={disabled ? undefined : onClear}
        >
          Clear recent
        </Text>
      </View>
      {recents.map((doc) => {
        const position = positionLabel(doc.position, doc.kind);
        return (
          <Pressable
            key={doc.key}
            accessibilityRole="button"
            accessibilityLabel={`Open ${doc.name}`}
            disabled={disabled}
            onPress={() => onOpen(doc)}
            style={({ pressed }) => [
              styles.row,
              { backgroundColor: t.surface, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <Icon name={KIND_ICON[doc.kind]} size={22} color={t.accent} />
            <View style={styles.meta}>
              <Text numberOfLines={1} style={styles.name}>
                {doc.name}
              </Text>
              <Text variant="caption" muted numberOfLines={1}>
                {[KIND_LABEL[doc.kind], formatBytes(doc.size), openedLabel(doc.openedAt), position]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
          </Pressable>
        );
      })}
      <Text variant="caption" muted>
        Kept on this device only.
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm + 2,
    borderRadius: radius.md,
  },
  meta: { flex: 1, gap: 1 },
  name: { fontWeight: '500' },
});
