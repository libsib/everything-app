import { usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import {
  recordOutputHistory,
  saveVideoToGallery,
  shareFile,
  toolIdFromPathname,
  VIDEO_MIME,
} from '@/core/media';

import {
  Button,
  Card,
  formatBytes,
  Icon,
  percentSaved,
  radius,
  spacing,
  Text,
  useTheme,
} from '../ui';

type Props = { inputSize: number; outputUri: string; outputSize: number };

export function ResultCard({ inputSize, outputUri, outputSize }: Props) {
  const t = useTheme();
  const pathname = usePathname();
  const recordedUrisRef = useRef<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!outputUri || recordedUrisRef.current.has(outputUri)) return;
    recordedUrisRef.current.add(outputUri);
    const rawName = outputUri.split('/').pop() || 'compressed-video.mp4';
    const name = rawName.toLowerCase().endsWith('.mp4') ? rawName : `${rawName}.mp4`;
    void recordOutputHistory({
      uri: outputUri,
      name,
      size: outputSize,
      mimeType: VIDEO_MIME,
      toolId: toolIdFromPathname(pathname),
    });
  }, [outputUri, outputSize, pathname]);

  const onSave = async () => {
    setSaving(true);
    try {
      const ok = await saveVideoToGallery(outputUri);
      if (ok) setSaved(true);
      else Alert.alert('Permission needed', 'Allow access to save videos to your gallery.');
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const onShare = () =>
    shareFile(outputUri, 'video/mp4').catch((e: unknown) =>
      Alert.alert('Could not share', e instanceof Error ? e.message : String(e)),
    );

  return (
    <Card>
      <View style={styles.header}>
        <View style={[styles.badge, { backgroundColor: t.successSoft }]}>
          <Icon name="check-circle-outline" size={20} color={t.success} />
        </View>
        <View style={styles.headerText}>
          <Text variant="heading" style={{ color: t.success }}>
            {percentSaved(inputSize, outputSize)}% smaller
          </Text>
          <Text muted>
            {formatBytes(inputSize)} → {formatBytes(outputSize)}
          </Text>
        </View>
      </View>
      <View style={styles.actions}>
        <View style={{ flex: 1 }}>
          <Button
            label={saved ? 'Saved' : 'Save to gallery'}
            icon={saved ? 'check' : 'download-outline'}
            onPress={onSave}
            loading={saving}
            disabled={saved}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            label="Share"
            icon="share-variant-outline"
            variant="secondary"
            onPress={onShare}
          />
        </View>
      </View>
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
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
});
