import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  pickAnyFile,
  pickPhotoOrVideo,
  type PickedAnyFile,
  type SharedFileItem,
} from '@/core/media';
import { Button, Card, Icon, type IconName, Screen, spacing, Text, useTheme } from '@/core/ui';
import { formatBytes } from '@/core/utils/format';

import { COMPRESS_ROUTE, detectKind, KIND_LABEL, type CompressKind } from '../lib/route';
import { manifest } from '../manifest';

const SUPPORTED: { kind: CompressKind; icon: IconName; formats: string }[] = [
  { kind: 'video', icon: 'video-outline', formats: 'MP4, MOV, MKV, WebM…' },
  { kind: 'pdf', icon: 'file-document-outline', formats: 'PDF with photos or scans' },
  { kind: 'image', icon: 'image-outline', formats: 'JPEG, PNG, WebP, HEIC…' },
  { kind: 'audio', icon: 'music-note-outline', formats: 'MP3, M4A, WAV, OGG…' },
];

export function CompressHubScreen() {
  const t = useTheme();
  const [unsupported, setUnsupported] = useState<PickedAnyFile | null>(null);
  const [picking, setPicking] = useState(false);

  const open = async (pick: () => Promise<PickedAnyFile | null>) => {
    if (picking) return;
    setPicking(true);
    try {
      const file = await pick();
      if (!file) return;
      const kind = detectKind(file.name, file.mimeType);
      if (!kind) {
        setUnsupported(file);
        return;
      }
      setUnsupported(null);
      // Same hand-off shape as "Share to Everything", so every compressor already accepts it.
      const item: SharedFileItem = {
        id: file.id,
        uri: file.uri,
        name: file.name,
        size: file.size,
        mimeType: file.mimeType,
      };
      router.push({
        pathname: COMPRESS_ROUTE[kind],
        params: { shared: JSON.stringify([item]), ts: String(Date.now()) },
      });
    } finally {
      setPicking(false);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Text muted>Pick any file and it opens in the right compressor, ready to go.</Text>

      <Button
        label="Choose a file"
        icon="folder-open-outline"
        onPress={() => open(pickAnyFile)}
        loading={picking}
      />
      <Button
        label="Choose from gallery"
        icon="image-multiple-outline"
        variant="secondary"
        onPress={() => open(pickPhotoOrVideo)}
        disabled={picking}
      />

      {unsupported && (
        <Card>
          <Text variant="heading" numberOfLines={1}>
            {unsupported.name}
          </Text>
          <Text style={{ color: t.danger }}>
            Can’t compress this type yet
            {unsupported.size ? ` (${formatBytes(unsupported.size)})` : ''}. Try a video, PDF,
            image, or audio file.
          </Text>
        </Card>
      )}

      <Card>
        <Text variant="heading">What it handles</Text>
        {SUPPORTED.map((s) => (
          <View key={s.kind} style={styles.row}>
            <Icon name={s.icon} size={20} color={t.muted} />
            <View style={styles.rowText}>
              <Text>{KIND_LABEL[s.kind]}</Text>
              <Text variant="caption" muted>
                {s.formats}
              </Text>
            </View>
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowText: { flex: 1, gap: 2 },
});
