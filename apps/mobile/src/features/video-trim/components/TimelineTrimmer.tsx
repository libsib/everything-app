import { useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { Icon, radius, spacing, Text, useTheme } from '@/core/ui';
import { formatTimestamp } from '@/core/utils/format';

type Props = {
  durationMs: number;
  startMs: number;
  endMs: number;
  currentTimeMs: number;
  thumbs: readonly string[];
  disabled?: boolean;
  onChangeStart: (ms: number) => void;
  onChangeEnd: (ms: number) => void;
  onSeek: (ms: number) => void;
};

const HANDLE_W = 22;
const STRIP_H = 56;
const NUDGE_STEP_MS = 500;
const MIN_GAP_MS = 500;

export function TimelineTrimmer({
  durationMs,
  startMs,
  endMs,
  currentTimeMs,
  thumbs,
  disabled,
  onChangeStart,
  onChangeEnd,
  onSeek,
}: Props) {
  const t = useTheme();
  const [trackWidth, setTrackWidth] = useState(0);
  const startDrag = useRef({ x: 0, ms: 0 });
  const endDrag = useRef({ x: 0, ms: 0 });

  const usableWidth = Math.max(0, trackWidth - HANDLE_W * 2);
  const safeDuration = Math.max(1, durationMs);
  const startFrac = Math.min(1, Math.max(0, startMs / safeDuration));
  const endFrac = Math.min(1, Math.max(startFrac, endMs / safeDuration));
  const playFrac = Math.min(1, Math.max(0, currentTimeMs / safeDuration));

  const leftPx = startFrac * usableWidth;
  const rightPx = endFrac * usableWidth;
  const playX = HANDLE_W + playFrac * usableWidth;

  return (
    <View style={styles.wrap}>
      <View
        style={[styles.trackOuter, { borderColor: t.border, backgroundColor: t.card }]}
        onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
      >
        <Pressable
          disabled={disabled || trackWidth <= 0 || durationMs <= 0}
          onPress={(e) => {
            if (usableWidth <= 0 || durationMs <= 0) return;
            const relX = e.nativeEvent.locationX - HANDLE_W;
            const frac = Math.min(1, Math.max(0, relX / usableWidth));
            onSeek(Math.round(frac * durationMs));
          }}
          style={styles.strip}
        >
          {thumbs.length > 0 ? (
            thumbs.map((uri, i) => (
              <Image key={`${uri}-${i}`} source={{ uri }} style={styles.thumb} resizeMode="cover" />
            ))
          ) : (
            <View style={[styles.thumbPlaceholder, { backgroundColor: t.bg }]}>
              <Text variant="caption" muted>
                Loading timeline…
              </Text>
            </View>
          )}
        </Pressable>

        {trackWidth > 0 && (
          <>
            <View
              pointerEvents="none"
              style={[styles.dim, { left: 0, width: HANDLE_W + leftPx }]}
            />
            <View
              pointerEvents="none"
              style={[styles.dim, { left: HANDLE_W + rightPx, right: 0 }]}
            />

            <View
              pointerEvents="none"
              style={[
                styles.selectionBorder,
                {
                  left: HANDLE_W + leftPx,
                  width: Math.max(0, rightPx - leftPx),
                  borderColor: t.accent,
                },
              ]}
            />

            <View pointerEvents="none" style={[styles.playhead, { left: playX }]} />

            <View
              accessibilityLabel="Trim start handle"
              onStartShouldSetResponder={() => !disabled}
              onMoveShouldSetResponder={() => !disabled}
              onResponderTerminationRequest={() => false}
              onResponderGrant={(e) => {
                startDrag.current = { x: e.nativeEvent.pageX, ms: startMs };
              }}
              onResponderMove={(e) => {
                if (usableWidth <= 0 || durationMs <= 0) return;
                const dx = e.nativeEvent.pageX - startDrag.current.x;
                const next = startDrag.current.ms + (dx / usableWidth) * durationMs;
                const clamped = Math.max(0, Math.min(endMs - MIN_GAP_MS, Math.round(next)));
                onChangeStart(clamped);
                onSeek(clamped);
              }}
              style={[
                styles.handle,
                styles.handleLeft,
                { left: leftPx, backgroundColor: t.accent },
              ]}
            >
              <View style={[styles.grip, { backgroundColor: t.accentText }]} />
            </View>

            <View
              accessibilityLabel="Trim end handle"
              onStartShouldSetResponder={() => !disabled}
              onMoveShouldSetResponder={() => !disabled}
              onResponderTerminationRequest={() => false}
              onResponderGrant={(e) => {
                endDrag.current = { x: e.nativeEvent.pageX, ms: endMs };
              }}
              onResponderMove={(e) => {
                if (usableWidth <= 0 || durationMs <= 0) return;
                const dx = e.nativeEvent.pageX - endDrag.current.x;
                const next = endDrag.current.ms + (dx / usableWidth) * durationMs;
                const clamped = Math.min(
                  durationMs,
                  Math.max(startMs + MIN_GAP_MS, Math.round(next)),
                );
                onChangeEnd(clamped);
                onSeek(clamped);
              }}
              style={[
                styles.handle,
                styles.handleRight,
                { left: HANDLE_W + rightPx, backgroundColor: t.accent },
              ]}
            >
              <View style={[styles.grip, { backgroundColor: t.accentText }]} />
            </View>
          </>
        )}
      </View>

      <View style={styles.readoutRow}>
        <View style={styles.endpoint}>
          <Text variant="caption" muted>
            Start
          </Text>
          <Text style={styles.timeText}>{formatTimestamp(startMs)}</Text>
          <View style={styles.nudgeRow}>
            <NudgeButton
              icon="minus"
              label="Move start earlier"
              disabled={disabled || startMs <= 0}
              onPress={() => {
                const next = Math.max(0, startMs - NUDGE_STEP_MS);
                onChangeStart(next);
                onSeek(next);
              }}
            />
            <NudgeButton
              icon="plus"
              label="Move start later"
              disabled={disabled || startMs + NUDGE_STEP_MS >= endMs - MIN_GAP_MS}
              onPress={() => {
                const next = startMs + NUDGE_STEP_MS;
                onChangeStart(next);
                onSeek(next);
              }}
            />
          </View>
        </View>

        <View style={styles.durationCol}>
          <Text variant="caption" muted>
            Clip length
          </Text>
          <Text variant="heading" style={{ color: t.accent }}>
            {formatTimestamp(Math.max(0, endMs - startMs))}
          </Text>
        </View>

        <View style={[styles.endpoint, { alignItems: 'flex-end' }]}>
          <Text variant="caption" muted>
            End
          </Text>
          <Text style={styles.timeText}>{formatTimestamp(endMs)}</Text>
          <View style={styles.nudgeRow}>
            <NudgeButton
              icon="minus"
              label="Move end earlier"
              disabled={disabled || endMs - NUDGE_STEP_MS <= startMs + MIN_GAP_MS}
              onPress={() => {
                const next = endMs - NUDGE_STEP_MS;
                onChangeEnd(next);
                onSeek(next);
              }}
            />
            <NudgeButton
              icon="plus"
              label="Move end later"
              disabled={disabled || endMs >= durationMs}
              onPress={() => {
                const next = Math.min(durationMs, endMs + NUDGE_STEP_MS);
                onChangeEnd(next);
                onSeek(next);
              }}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

function NudgeButton({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: 'minus' | 'plus';
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.nudgeBtn,
        {
          borderColor: t.border,
          backgroundColor: t.card,
          opacity: disabled ? 0.35 : pressed ? 0.6 : 1,
        },
      ]}
    >
      <Icon name={icon} size={14} color={t.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  trackOuter: {
    height: STRIP_H,
    borderRadius: radius.md,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  strip: {
    flex: 1,
    flexDirection: 'row',
    paddingHorizontal: HANDLE_W,
  },
  thumb: { flex: 1, height: '100%' },
  thumbPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dim: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.52)',
  },
  selectionBorder: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderTopWidth: 3,
    borderBottomWidth: 3,
  },
  playhead: {
    position: 'absolute',
    top: 2,
    bottom: 2,
    width: 2,
    backgroundColor: '#FFFFFF',
  },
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
  readoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  endpoint: { gap: 4 },
  durationCol: { alignItems: 'center', gap: 2 },
  timeText: { fontWeight: '600', fontVariant: ['tabular-nums'] },
  nudgeRow: { flexDirection: 'row', gap: spacing.xs },
  nudgeBtn: {
    width: 30,
    height: 26,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
