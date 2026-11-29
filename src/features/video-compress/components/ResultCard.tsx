import { useState } from 'react';
import { Alert, View } from 'react-native';

import { saveVideoToGallery, shareFile } from '@/core/media';

import { Button, Card, formatBytes, percentSaved, spacing, Text, useTheme } from '../ui';

type Props = { inputSize: number; outputUri: string; outputSize: number };

export function ResultCard({ inputSize, outputUri, outputSize }: Props) {
  const t = useTheme();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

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
      <Text variant="heading" style={{ color: t.success }}>
        {percentSaved(inputSize, outputSize)}% smaller
      </Text>
      <Text muted>
        {formatBytes(inputSize)} → {formatBytes(outputSize)}
      </Text>
      <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
        <Button
          label={saved ? 'Saved to gallery' : 'Save to gallery'}
          onPress={onSave}
          loading={saving}
          disabled={saved}
        />
        <Button label="Share" variant="secondary" onPress={onShare} />
      </View>
    </Card>
  );
}
