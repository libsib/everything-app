import { Stack } from 'expo-router';
import { useState } from 'react';

import { Screen, Segmented } from '@/core/ui';

import { CreatePanel } from '../components/CreatePanel';
import { HistoryPanel } from '../components/HistoryPanel';
import { ScanPanel } from '../components/ScanPanel';
import { manifest } from '../manifest';

type Mode = 'scan' | 'create' | 'history';

const MODES = [
  { value: 'scan', label: 'Scan' },
  { value: 'create', label: 'Create' },
  { value: 'history', label: 'History' },
] as const;

export function QrCodeScreen() {
  const [mode, setMode] = useState<Mode>('scan');

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />
      <Segmented options={MODES} value={mode} onChange={setMode} />
      {mode === 'scan' ? <ScanPanel /> : mode === 'create' ? <CreatePanel /> : <HistoryPanel />}
    </Screen>
  );
}
