import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import {
  Button,
  Card,
  Icon,
  IconButton,
  ProgressBar,
  spacing,
  Text,
  TextField,
  useTheme,
} from '@/core/ui';
import { formatBytes, formatDuration } from '@/core/utils/format';

import type { Recording } from '../lib/catalog';
import { stripExtension } from '../lib/naming';

type Props = {
  item: Recording;
  /** This row is loaded in the player. */
  active: boolean;
  playing: boolean;
  positionMs: number;
  playerDurationMs: number;
  disabled?: boolean;
  onTogglePlay: () => void;
  /** Throws if the name is unusable. */
  onRename: (newName: string) => void;
  onShare: () => void;
  onSave: () => void;
  onDelete: () => void;
};

export function RecordingRow({
  item,
  active,
  playing,
  positionMs,
  playerDurationMs,
  disabled,
  onTogglePlay,
  onRename,
  onShare,
  onSave,
  onDelete,
}: Props) {
  const t = useTheme();
  const [draft, setDraft] = useState<string | null>(null);
  const [renameError, setRenameError] = useState<string | null>(null);

  const durationMs = item.durationMs ?? (active ? playerDurationMs : 0);
  const date = new Date(item.createdAt).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const saveName = () => {
    if (draft === null) return;
    try {
      onRename(draft);
      setDraft(null);
      setRenameError(null);
    } catch (e) {
      setRenameError(e instanceof Error ? e.message : 'Could not rename');
    }
  };

  return (
    <Card>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={playing ? `Pause ${item.name}` : `Play ${item.name}`}
          disabled={disabled}
          onPress={onTogglePlay}
          style={({ pressed }) => [
            styles.play,
            { backgroundColor: t.accentSoft, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 },
          ]}
        >
          <Icon name={playing ? 'pause' : 'play'} size={24} color={t.accent} />
        </Pressable>
        <View style={styles.meta}>
          <Text variant="heading" numberOfLines={1}>
            {stripExtension(item.name)}
          </Text>
          <Text variant="caption" muted numberOfLines={1}>
            {[durationMs > 0 ? formatDuration(durationMs) : null, formatBytes(item.size), date]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      </View>

      {active && (
        <View style={styles.progress}>
          <ProgressBar progress={durationMs > 0 ? positionMs / durationMs : 0} />
          <Text variant="caption" muted>
            {formatDuration(positionMs)} / {formatDuration(durationMs)}
          </Text>
        </View>
      )}

      {draft !== null ? (
        <View style={{ gap: spacing.sm }}>
          <TextField
            value={draft}
            onChangeText={setDraft}
            autoFocus
            selectTextOnFocus
            returnKeyType="done"
            onSubmitEditing={saveName}
            invalid={Boolean(renameError)}
            accessibilityLabel="Recording name"
          />
          {renameError ? <Text style={{ color: t.danger }}>{renameError}</Text> : null}
          <View style={styles.renameActions}>
            <View style={{ flex: 1 }}>
              <Button
                label="Cancel"
                variant="secondary"
                onPress={() => {
                  setDraft(null);
                  setRenameError(null);
                }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Save" icon="check" onPress={saveName} />
            </View>
          </View>
        </View>
      ) : (
        <View style={styles.actions}>
          <IconButton
            icon="pencil-outline"
            label="Rename"
            disabled={disabled}
            onPress={() => setDraft(stripExtension(item.name))}
          />
          <IconButton icon="share-variant-outline" label="Share" onPress={onShare} />
          {Platform.OS === 'android' ? (
            <IconButton icon="folder-download-outline" label="Save to folder" onPress={onSave} />
          ) : null}
          <IconButton
            icon="trash-can-outline"
            label="Delete"
            disabled={disabled}
            onPress={onDelete}
          />
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4 },
  play: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  meta: { flex: 1, gap: 2 },
  progress: { gap: spacing.xs },
  renameActions: { flexDirection: 'row', gap: spacing.sm },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.md },
});
