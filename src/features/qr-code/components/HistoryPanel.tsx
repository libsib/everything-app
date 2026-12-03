import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import {
  Button,
  Card,
  Icon,
  IconButton,
  type IconName,
  radius,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';

import { openScanAction, shareScanData } from '../lib/actions';
import {
  clearHistory,
  deleteHistoryEntry,
  filterHistory,
  loadHistory,
  type HistoryEntry,
} from '../lib/history';
import { barcodeLabel, parseScan } from '../lib/parse';

function formatScannedAt(ts: number): string {
  return new Date(ts).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function ActionChip({
  icon,
  label,
  onPress,
  tone = 'neutral',
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  tone?: 'neutral' | 'accent' | 'success';
}) {
  const t = useTheme();
  const bg = tone === 'accent' ? t.accentSoft : tone === 'success' ? t.successSoft : t.surface;
  const fg = tone === 'accent' ? t.accent : tone === 'success' ? t.success : t.text;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, { backgroundColor: bg, opacity: pressed ? 0.75 : 1 }]}
    >
      <Icon name={icon} size={15} color={fg} />
      <Text variant="caption" style={{ color: fg, fontWeight: '600' }}>
        {label}
      </Text>
    </Pressable>
  );
}

function HistoryEntryCard({
  entry,
  copied,
  onCopy,
  onDelete,
}: {
  entry: HistoryEntry;
  copied: boolean;
  onCopy: (entry: HistoryEntry) => void;
  onDelete: (id: string) => void;
}) {
  const t = useTheme();
  const parsed = parseScan(entry.data);
  const linkAction = parsed.kind === 'url' ? parsed.action : undefined;
  const previewText =
    parsed.kind !== 'url' && parsed.fields.length > 0
      ? parsed.fields.map((f) => `${f.label}: ${f.value}`).join('\n')
      : entry.data;

  return (
    <Card>
      <View style={styles.cardHeader}>
        <View style={styles.flex}>
          <Text variant="heading" numberOfLines={1}>
            {parsed.title}
          </Text>
          <Text variant="caption" muted numberOfLines={1}>
            {formatScannedAt(entry.scannedAt)}
          </Text>
        </View>
        <View style={[styles.badge, { backgroundColor: t.accentSoft }]}>
          <Text variant="caption" style={{ color: t.accent, fontWeight: '600' }}>
            {barcodeLabel(entry.type)}
          </Text>
        </View>
      </View>

      <View style={[styles.previewBox, { backgroundColor: t.surface }]}>
        <Text selectable numberOfLines={4}>
          {previewText}
        </Text>
      </View>

      <View style={styles.actions}>
        <ActionChip
          icon={copied ? 'check' : 'content-copy'}
          label={copied ? 'Copied' : 'Copy'}
          tone={copied ? 'success' : 'neutral'}
          onPress={() => onCopy(entry)}
        />
        {linkAction ? (
          <ActionChip
            icon="open-in-new"
            label="Open link"
            tone="accent"
            onPress={() => openScanAction(linkAction)}
          />
        ) : null}
        <ActionChip
          icon="share-variant-outline"
          label="Share"
          onPress={() => shareScanData(entry.data)}
        />
        <View style={styles.flex} />
        <IconButton
          icon="trash-can-outline"
          label="Delete scan"
          onPress={() => onDelete(entry.id)}
        />
      </View>
    </Card>
  );
}

export function HistoryPanel() {
  const t = useTheme();
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadHistory().then((items) => {
      if (cancelled) return;
      setEntries(items);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, []);

  const onCopy = async (entry: HistoryEntry) => {
    await Clipboard.setStringAsync(entry.data);
    setCopiedId(entry.id);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => {
      setCopiedId((current) => (current === entry.id ? null : current));
    }, 2000);
  };

  const onDelete = (id: string) => {
    void deleteHistoryEntry(id).then(setEntries);
  };

  const onClearAll = () => {
    Alert.alert(
      'Clear scan history?',
      `All ${entries.length} saved ${entries.length === 1 ? 'scan' : 'scans'} will be removed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear all',
          style: 'destructive',
          onPress: () => {
            void clearHistory().then(() => {
              setEntries([]);
              setQuery('');
            });
          },
        },
      ],
    );
  };

  if (!loaded) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={t.accent} />
      </View>
    );
  }

  if (entries.length === 0) {
    return (
      <Card style={styles.emptyCard}>
        <Icon name="history" size={30} color={t.muted} />
        <Text variant="heading">No scans yet</Text>
        <Text muted style={styles.centerText}>
          Codes you scan with the camera or from an image will be saved here.
        </Text>
      </Card>
    );
  }

  const filtered = filterHistory(entries, query);
  const hasQuery = query.trim().length > 0;

  return (
    <>
      <View style={[styles.searchBox, { backgroundColor: t.card, borderColor: t.border }]}>
        <Icon name="magnify" size={20} color={t.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search scans, links, barcodes…"
          placeholderTextColor={t.muted}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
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

      <View style={styles.toolbar}>
        <Text variant="caption" muted>
          {hasQuery
            ? `${filtered.length} of ${entries.length} ${entries.length === 1 ? 'scan' : 'scans'}`
            : `${entries.length} ${entries.length === 1 ? 'scan' : 'scans'}`}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear all scan history"
          hitSlop={8}
          onPress={onClearAll}
          style={({ pressed }) => [styles.clearBtn, { opacity: pressed ? 0.65 : 1 }]}
        >
          <Icon name="trash-can-outline" size={16} color={t.danger} />
          <Text variant="caption" style={{ color: t.danger, fontWeight: '600' }}>
            Clear all
          </Text>
        </Pressable>
      </View>

      {filtered.length === 0 ? (
        <Card style={styles.emptyCard}>
          <Icon name="magnify" size={26} color={t.muted} />
          <Text variant="heading">No matching scans</Text>
          <Text muted style={styles.centerText}>
            No saved codes match &ldquo;{query.trim()}&rdquo;.
          </Text>
          <Button label="Clear search" variant="secondary" onPress={() => setQuery('')} />
        </Card>
      ) : (
        <View style={styles.list}>
          {filtered.map((entry) => (
            <HistoryEntryCard
              key={entry.id}
              entry={entry}
              copied={copiedId === entry.id}
              onCopy={onCopy}
              onDelete={onDelete}
            />
          ))}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { paddingVertical: spacing.xl, alignItems: 'center' },
  centerText: { textAlign: 'center' },
  emptyCard: { alignItems: 'center', paddingVertical: spacing.lg },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm + 4,
    minHeight: 46,
  },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: spacing.xs },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
  },
  clearBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  list: { gap: spacing.sm },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  badge: { borderRadius: radius.full, paddingHorizontal: spacing.sm + 2, paddingVertical: 2 },
  previewBox: { borderRadius: radius.md, padding: spacing.sm + 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2, flexWrap: 'wrap' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
  },
});
