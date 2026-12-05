import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { filterOutputHistory, formatBytes, type OutputHistoryEntry } from '@everything/shared';

import {
  clearOutputHistory,
  deleteOutputHistoryEntry,
  loadOutputHistory,
  saveToFolder,
  shareFile,
} from '../media';
import type { ToolManifest } from '../types/tool';
import { Button } from './Button';
import { Card } from './Card';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { Screen } from './Screen';
import { Text } from './Text';
import { cardShadow, categoryTone, radius, spacing, useTheme } from './theme';

type Props = {
  tools: readonly ToolManifest[];
};

function formatDateTime(ts: number): string {
  const date = new Date(ts);
  return `${date.toLocaleDateString()} · ${date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

/** Recent outputs screen listing generated files with search, share, save, and delete actions. */
export function HistoryScreen({ tools }: Props) {
  const t = useTheme();
  const [entries, setEntries] = useState<OutputHistoryEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState('');
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [clearing, setClearing] = useState(false);

  const toolMap = useMemo(() => {
    const map = new Map<string, ToolManifest>();
    for (const tool of tools) map.set(tool.id, tool);
    return map;
  }, [tools]);

  const toolTitles = useMemo(() => {
    const record: Record<string, string> = {};
    for (const tool of tools) record[tool.id] = tool.title;
    return record;
  }, [tools]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadOutputHistory().then((items) => {
        if (!active) return;
        setEntries(items);
        setLoaded(true);
      });
      return () => {
        active = false;
      };
    }, []),
  );

  const filtered = useMemo(
    () => filterOutputHistory(entries, query, toolTitles),
    [entries, query, toolTitles],
  );

  const totalBytes = useMemo(() => entries.reduce((sum, item) => sum + item.size, 0), [entries]);

  const fail = (what: string) => (e: unknown) =>
    Alert.alert(`Could not ${what}`, e instanceof Error ? e.message : String(e));

  const onSave = async (entry: OutputHistoryEntry) => {
    try {
      const ok = await saveToFolder(
        { uri: entry.uri, name: entry.name, size: entry.size },
        entry.mimeType,
      );
      if (ok) {
        setSavedIds((prev) => ({ ...prev, [entry.id]: true }));
      }
    } catch (e) {
      if (!(e instanceof Error && /cancel/i.test(e.message))) {
        fail('save')(e);
      }
    }
  };

  const onDelete = (entry: OutputHistoryEntry) => {
    Alert.alert('Delete output?', `Delete "${entry.name}" from device storage?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void deleteOutputHistoryEntry(entry.id).then(setEntries);
        },
      },
    ]);
  };

  const onClearAll = () => {
    if (entries.length === 0) return;
    Alert.alert(
      'Clear all outputs?',
      `Delete all ${entries.length} saved output ${entries.length === 1 ? 'file' : 'files'} (${formatBytes(totalBytes)})?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear all',
          style: 'destructive',
          onPress: () => {
            setClearing(true);
            void clearOutputHistory()
              .then(() => setEntries([]))
              .finally(() => setClearing(false));
          },
        },
      ],
    );
  };

  return (
    <Screen>
      {/* Summary & Clear all */}
      <Card>
        <View style={styles.summaryRow}>
          <View style={styles.summaryMeta}>
            <Text variant="heading">
              {entries.length} {entries.length === 1 ? 'output' : 'outputs'}
            </Text>
            <Text variant="caption" muted>
              {entries.length > 0
                ? `${formatBytes(totalBytes)} stored locally`
                : 'Files you generate appear here automatically'}
            </Text>
          </View>
          {entries.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear all outputs"
              disabled={clearing}
              onPress={onClearAll}
              style={({ pressed }) => [
                styles.clearBtn,
                {
                  backgroundColor: t.dangerSoft,
                  borderColor: t.danger,
                  opacity: clearing ? 0.5 : pressed ? 0.78 : 1,
                },
              ]}
            >
              <Icon name="delete-sweep-outline" size={16} color={t.danger} />
              <Text variant="caption" style={{ color: t.danger, fontWeight: '700' }}>
                Clear all
              </Text>
            </Pressable>
          ) : null}
        </View>
      </Card>

      {/* Search bar */}
      {entries.length > 0 ? (
        <View
          style={[
            styles.searchBox,
            { backgroundColor: t.card, borderColor: t.border },
            cardShadow(t),
          ]}
        >
          <Icon name="magnify" size={20} color={t.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Filter by file name or tool…"
            placeholderTextColor={t.muted}
            returnKeyType="search"
            autoCorrect={false}
            style={[styles.searchInput, { color: t.text }]}
          />
          {query.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              hitSlop={8}
              onPress={() => setQuery('')}
            >
              <Icon name="close-circle" size={18} color={t.muted} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* List / Empty states */}
      {loaded && entries.length === 0 ? (
        <Card style={styles.emptyCard}>
          <View style={[styles.emptyIcon, { backgroundColor: t.surface }]}>
            <Icon name="history" size={28} color={t.muted} />
          </View>
          <Text variant="heading">No recent outputs yet</Text>
          <Text variant="caption" muted style={styles.emptyText}>
            Compressed PDFs, trimmed videos, converted audio, and other exported files will appear
            here for quick sharing and saving.
          </Text>
        </Card>
      ) : loaded && filtered.length === 0 ? (
        <Card style={styles.emptyCard}>
          <Icon name="magnify-close" size={28} color={t.muted} />
          <Text variant="heading">No matching outputs</Text>
          <Text variant="caption" muted style={styles.emptyText}>
            Try another file name or tool keyword.
          </Text>
        </Card>
      ) : (
        filtered.map((entry) => {
          const tool = toolMap.get(entry.toolId);
          const tone = tool ? categoryTone(t, tool.category) : { fg: t.accent, bg: t.accentSoft };
          const toolLabel = tool?.title ?? (entry.toolId !== 'unknown' ? entry.toolId : 'Output');
          const saved = Boolean(savedIds[entry.id]);

          return (
            <Card key={entry.id}>
              <View style={styles.itemTop}>
                <View style={[styles.toolIcon, { backgroundColor: tone.bg }]}>
                  <Icon name={tool?.icon ?? 'file-document-outline'} size={20} color={tone.fg} />
                </View>
                <View style={styles.itemMeta}>
                  <Text style={styles.fileName} numberOfLines={1}>
                    {entry.name}
                  </Text>
                  <View style={styles.badgeRow}>
                    <View style={[styles.toolBadge, { backgroundColor: tone.bg }]}>
                      <Text variant="caption" style={{ color: tone.fg, fontWeight: '700' }}>
                        {toolLabel}
                      </Text>
                    </View>
                    <Text variant="caption" muted>
                      {formatBytes(entry.size)}
                    </Text>
                  </View>
                  <Text variant="caption" muted>
                    {formatDateTime(entry.createdAt)}
                  </Text>
                </View>
                <IconButton
                  icon="trash-can-outline"
                  label={`Delete ${entry.name}`}
                  onPress={() => onDelete(entry)}
                />
              </View>

              <View style={styles.actions}>
                <View style={styles.flex1}>
                  <Button
                    label="Share"
                    icon="share-variant-outline"
                    onPress={() => shareFile(entry.uri, entry.mimeType).catch(fail('share'))}
                  />
                </View>
                {Platform.OS === 'android' ? (
                  <View style={styles.flex1}>
                    <Button
                      label={saved ? 'Saved' : 'Save'}
                      icon={saved ? 'check' : 'folder-download-outline'}
                      variant="secondary"
                      disabled={saved}
                      onPress={() => onSave(entry)}
                    />
                  </View>
                ) : null}
              </View>
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  summaryMeta: { flex: 1, gap: 2 },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 7,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md - 2,
    minHeight: 46,
  },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: spacing.sm },
  emptyCard: { alignItems: 'center', paddingVertical: spacing.lg },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: { textAlign: 'center' },
  itemTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm + 2 },
  toolIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  itemMeta: { flex: 1, gap: 3 },
  fileName: { fontWeight: '600' },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  toolBadge: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  flex1: { flex: 1 },
});
