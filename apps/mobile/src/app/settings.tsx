import { Stack } from 'expo-router';

import { SettingsScreen } from '@/core/ui';

export default function SettingsRoute() {
  return (
    <>
      <Stack.Screen options={{ title: 'Settings' }} />
      <SettingsScreen />
    </>
  );
}
