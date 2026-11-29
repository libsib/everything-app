import { StyleSheet, View } from 'react-native';

import { radius, useTheme } from './theme';

/** progress: 0..1 */
export function ProgressBar({ progress }: { progress: number }) {
  const t = useTheme();
  const pct = Math.min(1, Math.max(0, progress)) * 100;
  return (
    <View style={[styles.track, { backgroundColor: t.border }]}>
      <View style={[styles.fill, { width: `${pct}%`, backgroundColor: t.accent }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, borderRadius: radius.sm, overflow: 'hidden' },
  fill: { height: '100%' },
});
