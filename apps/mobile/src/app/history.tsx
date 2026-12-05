import { Stack } from 'expo-router';

import { HistoryScreen } from '@/core/ui';
import { TOOLS } from '@/features/registry';

export default function HistoryRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Recent outputs' }} />
      <HistoryScreen tools={TOOLS} />
    </>
  );
}
