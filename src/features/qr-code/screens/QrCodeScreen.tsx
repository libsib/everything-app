import { Stack } from 'expo-router';
import { useState } from 'react';

import { Screen, Segmented } from '@/core/ui';

import { CreatePanel } from '../components/CreatePanel';
import { ScanPanel } from '../components/ScanPanel';
import { manifest } from '../manifest';

type Mode = 'scan' | 'create';

const MODES = [
  { value: 'scan', label: 'Scan' },
  { value: 'create', label: 'Create' },
] as const;

export function QrCodeScreen() {
  const [mode, setMode] = useState<Mode>('scan');

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />
      <Segmented options={MODES} value={mode} onChange={setMode} />
      {mode === 'scan' ? <ScanPanel /> : <CreatePanel />}
    </Screen>
  );
}
