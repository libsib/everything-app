import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { parseSharedFiles } from '@/core/media';
import { Screen, Segmented, spacing } from '@/core/ui';

import { manifest } from '../manifest';
import { CreateZipPanel } from './CreateZipPanel';
import { OpenZipPanel } from './OpenZipPanel';

type Mode = 'create' | 'open';

const MODES = [
  { value: 'create', label: 'Create zip' },
  { value: 'open', label: 'Open zip' },
] as const;

export function ZipToolsScreen() {
  const { shared } = useLocalSearchParams<{ shared?: string }>();
  const [sharedZip] = useState(() => parseSharedFiles(shared)[0] ?? null);
  const [mode, setMode] = useState<Mode>(sharedZip ? 'open' : 'create');

  // Both panels stay mounted so switching tabs keeps picked files and results.
  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />
      <Segmented options={MODES} value={mode} onChange={setMode} />
      <View style={mode === 'create' ? styles.panel : styles.hidden}>
        <CreateZipPanel />
      </View>
      <View style={mode === 'open' ? styles.panel : styles.hidden}>
        <OpenZipPanel initial={sharedZip} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  panel: { gap: spacing.md },
  hidden: { display: 'none' },
});
