import { useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';

import { radius, useTheme } from '@/core/ui';

const THUMB = 22;

/** Tap or drag anywhere on the bar to seek. */
export function SeekBar({
  durationMs,
  positionMs,
  disabled,
  onSeek,
}: {
  durationMs: number;
  positionMs: number;
  disabled?: boolean;
  onSeek: (ms: number) => void;
}) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const fraction = durationMs > 0 ? Math.min(1, Math.max(0, positionMs / durationMs)) : 0;

  const seekFromEvent = (e: GestureResponderEvent) => {
    if (disabled || width <= 0 || durationMs <= 0) return;
    const x = Math.min(width, Math.max(0, e.nativeEvent.locationX));
    onSeek((x / width) * durationMs);
  };

  return (
    <View
      accessibilityRole="adjustable"
      accessibilityLabel="Video position"
      style={[styles.hitArea, { opacity: disabled ? 0.45 : 1 }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => !disabled}
      onMoveShouldSetResponder={() => !disabled}
      onResponderTerminationRequest={() => false}
      onResponderGrant={seekFromEvent}
      onResponderMove={seekFromEvent}
    >
      <View pointerEvents="none" style={[styles.track, { backgroundColor: t.surface }]}>
        <View style={[styles.fill, { width: `${fraction * 100}%`, backgroundColor: t.accent }]} />
      </View>
      <View
        pointerEvents="none"
        style={[
          styles.thumb,
          {
            left: fraction * width - THUMB / 2,
            backgroundColor: t.accent,
            borderColor: t.card,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hitArea: { height: 36, justifyContent: 'center' },
  track: { height: 6, borderRadius: radius.full, overflow: 'hidden' },
  fill: { height: '100%' },
  thumb: {
    position: 'absolute',
    width: THUMB,
    height: THUMB,
    borderRadius: radius.full,
    borderWidth: 3,
  },
});
