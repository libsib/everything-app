import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { radius, useTheme } from '@/core/ui';

/** Relative height of each bar, so the meter reads as a little waveform. */
const BARS = [0.35, 0.55, 0.75, 0.9, 1, 0.9, 0.75, 0.55, 0.35];
const HEIGHT = 56;

/** Live input level, `level` 0..1. */
export function LevelMeter({ level, color }: { level: number; color?: string }) {
  const t = useTheme();
  const [value] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(value, { toValue: level, duration: 100, useNativeDriver: true }).start();
  }, [value, level]);

  return (
    <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no">
      {BARS.map((weight, i) => (
        <Animated.View
          key={i}
          style={[
            styles.bar,
            {
              backgroundColor: color ?? t.accent,
              transform: [
                { scaleY: value.interpolate({ inputRange: [0, 1], outputRange: [0.08, weight] }) },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    height: HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  bar: { width: 8, height: HEIGHT, borderRadius: radius.full },
});
