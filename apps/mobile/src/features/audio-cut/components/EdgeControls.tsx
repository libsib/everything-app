import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, radius, spacing, Text, useTheme } from '@/core/ui';
import { formatTimestamp } from '@/core/utils/format';

const NUDGES = [
  { label: '−1s', ms: -1000 },
  { label: '−0.1', ms: -100 },
  { label: '+0.1', ms: 100 },
  { label: '+1s', ms: 1000 },
] as const;

type Props = {
  title: string;
  valueMs: number;
  disabled?: boolean;
  /** Receives the wanted time; the caller clamps it. */
  onChange: (ms: number) => void;
  onSetAtPlayhead: () => void;
};

/** One edge of the selection: its time, fine nudges and "set at playhead". */
export function EdgeControls({ title, valueMs, disabled, onChange, onSetAtPlayhead }: Props) {
  const t = useTheme();
  return (
    <View style={styles.row}>
      <View style={styles.label}>
        <Text variant="caption" muted>
          {title}
        </Text>
        <Text style={styles.time}>{formatTimestamp(valueMs)}</Text>
      </View>
      {NUDGES.map((n) => (
        <Chip
          key={n.label}
          label={n.label}
          accessibilityLabel={`${title} ${n.ms > 0 ? 'later' : 'earlier'} by ${Math.abs(n.ms) / 1000} seconds`}
          disabled={disabled}
          onPress={() => onChange(valueMs + n.ms)}
        />
      ))}
      <Chip
        icon
        label="Set at playhead"
        accessibilityLabel={`Set ${title.toLowerCase()} at playhead`}
        disabled={disabled}
        onPress={onSetAtPlayhead}
        color={t.accent}
      />
    </View>
  );
}

function Chip({
  label,
  accessibilityLabel,
  disabled,
  onPress,
  icon,
  color,
}: {
  label: string;
  accessibilityLabel: string;
  disabled?: boolean;
  onPress: () => void;
  icon?: boolean;
  color?: string;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.chip,
        {
          borderColor: t.border,
          backgroundColor: t.card,
          opacity: disabled ? 0.4 : pressed ? 0.6 : 1,
        },
      ]}
    >
      {icon ? (
        <Icon name="crosshairs-gps" size={16} color={color ?? t.text} />
      ) : (
        <Text variant="caption" style={{ color: color ?? t.text }}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  label: { flex: 1, gap: 2 },
  time: { fontWeight: '600', fontVariant: ['tabular-nums'] },
  chip: {
    minWidth: 40,
    height: 32,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
