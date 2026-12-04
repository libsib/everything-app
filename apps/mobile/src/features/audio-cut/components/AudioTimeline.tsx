import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { radius, useTheme } from '@/core/ui';
import { msToFraction, xToMs } from '@everything/media/audio/cut-selection';

type Props = {
  durationMs: number;
  startMs: number;
  endMs: number;
  currentTimeMs: number;
  disabled?: boolean;
  onChangeStart: (ms: number) => void;
  onChangeEnd: (ms: number) => void;
  onSeek: (ms: number) => void;
};

const HANDLE_W = 22;
const TRACK_H = 56;

/** Tap to seek, drag the two handles to choose the part to keep. */
export function AudioTimeline({
  durationMs,
  startMs,
  endMs,
  currentTimeMs,
  disabled,
  onChangeStart,
  onChangeEnd,
  onSeek,
}: Props) {
  const t = useTheme();
  const [trackWidth, setTrackWidth] = useState(0);
  const usable = Math.max(0, trackWidth - HANDLE_W * 2);
  const leftPx = msToFraction(startMs, durationMs) * usable;
  const rightPx = Math.max(leftPx, msToFraction(endMs, durationMs) * usable);
  const playX = HANDLE_W + msToFraction(currentTimeMs, durationMs) * usable;
  const inactive = disabled || usable <= 0 || durationMs <= 0;

  return (
    <View
      style={[styles.track, { borderColor: t.border, backgroundColor: t.surface }]}
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
    >
      <Pressable
        accessibilityLabel="Seek"
        disabled={inactive}
        onPress={(e) => onSeek(xToMs(e.nativeEvent.locationX - HANDLE_W, usable, durationMs))}
        style={StyleSheet.absoluteFill}
      />

      {trackWidth > 0 && (
        <>
          <View
            pointerEvents="none"
            style={[
              styles.selection,
              {
                left: HANDLE_W + leftPx,
                width: rightPx - leftPx,
                backgroundColor: t.accentSoft,
                borderColor: t.accent,
              },
            ]}
          />

          <View
            pointerEvents="none"
            style={[styles.playhead, { left: playX, backgroundColor: t.text }]}
          />

          <DragHandle
            label="Selection start handle"
            edge="start"
            left={leftPx}
            valueMs={startMs}
            msPerPx={durationMs / usable}
            inactive={inactive}
            onChange={onChangeStart}
          />
          <DragHandle
            label="Selection end handle"
            edge="end"
            left={HANDLE_W + rightPx}
            valueMs={endMs}
            msPerPx={durationMs / usable}
            inactive={inactive}
            onChange={onChangeEnd}
          />
        </>
      )}
    </View>
  );
}

function DragHandle({
  label,
  edge,
  left,
  valueMs,
  msPerPx,
  inactive,
  onChange,
}: {
  label: string;
  edge: 'start' | 'end';
  left: number;
  valueMs: number;
  msPerPx: number;
  inactive: boolean;
  onChange: (ms: number) => void;
}) {
  const t = useTheme();
  // Where the finger and the handle were when the touch began; moves are relative to that.
  const drag = useRef({ x: 0, ms: 0 });

  return (
    <View
      accessibilityLabel={label}
      onStartShouldSetResponder={() => !inactive}
      onMoveShouldSetResponder={() => !inactive}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        drag.current = { x: e.nativeEvent.pageX, ms: valueMs };
      }}
      onResponderMove={(e) => {
        if (inactive) return;
        onChange(drag.current.ms + (e.nativeEvent.pageX - drag.current.x) * msPerPx);
      }}
      style={[
        styles.handle,
        edge === 'start' ? styles.handleLeft : styles.handleRight,
        { left, backgroundColor: t.accent, opacity: inactive ? 0.5 : 1 },
      ]}
    >
      <View style={[styles.grip, { backgroundColor: t.accentText }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: TRACK_H,
    borderRadius: radius.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  selection: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderTopWidth: 3,
    borderBottomWidth: 3,
  },
  playhead: { position: 'absolute', top: 4, bottom: 4, width: 2 },
  handle: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: HANDLE_W,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handleLeft: { borderTopLeftRadius: radius.sm, borderBottomLeftRadius: radius.sm },
  handleRight: { borderTopRightRadius: radius.sm, borderBottomRightRadius: radius.sm },
  grip: { width: 3, height: 22, borderRadius: 2 },
});
