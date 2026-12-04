import { Stack } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Screen, spacing, type IconName } from '@/core/ui';

import { AgePanel } from '../components/AgePanel';
import { Chips } from '../components/Chips';
import { EmiPanel } from '../components/EmiPanel';
import { GstPanel } from '../components/GstPanel';
import { PercentPanel } from '../components/PercentPanel';
import { SplitPanel } from '../components/SplitPanel';
import { manifest } from '../manifest';

type Mode = 'emi' | 'gst' | 'percent' | 'age' | 'split';

const MODES = [
  { value: 'emi', label: 'EMI / Loan', icon: 'bank-outline' },
  { value: 'gst', label: 'GST', icon: 'receipt-text-outline' },
  { value: 'percent', label: 'Percentage', icon: 'percent-outline' },
  { value: 'age', label: 'Age', icon: 'cake-variant-outline' },
  { value: 'split', label: 'Split bill', icon: 'account-group-outline' },
] as const satisfies readonly { value: Mode; label: string; icon: IconName }[];

/** Keeps every calculator mounted so switching tabs doesn't wipe what you typed. */
function Pane({ active, children }: { active: boolean; children: ReactNode }) {
  return <View style={[styles.pane, active ? null : styles.hidden]}>{children}</View>;
}

export function CalculatorsScreen() {
  const [mode, setMode] = useState<Mode>('emi');

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Chips options={MODES} value={mode} onChange={setMode} accessibilityLabel="Calculator" />

      <Pane active={mode === 'emi'}>
        <EmiPanel />
      </Pane>
      <Pane active={mode === 'gst'}>
        <GstPanel />
      </Pane>
      <Pane active={mode === 'percent'}>
        <PercentPanel />
      </Pane>
      <Pane active={mode === 'age'}>
        <AgePanel />
      </Pane>
      <Pane active={mode === 'split'}>
        <SplitPanel />
      </Pane>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pane: { gap: spacing.md },
  hidden: { display: 'none' },
});
