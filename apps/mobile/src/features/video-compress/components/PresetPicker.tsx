import { Pressable, StyleSheet, View } from 'react-native';

import { estimateOutputBytes, PRESETS, type PresetId } from '@everything/media/video/compress';

import { cardShadow, formatBytes, radius, spacing, Text, useTheme } from '../ui';

type Props = {
  value: PresetId;
  onChange: (id: PresetId) => void;
  durationMs: number;
  inputBytes: number;
  disabled?: boolean;
};

export function PresetPicker({ value, onChange, durationMs, inputBytes, disabled }: Props) {
  const t = useTheme();
  return (
    <View style={[styles.track, { backgroundColor: t.surface, borderColor: t.border }]}>
      {PRESETS.map((p) => {
        const selected = p.id === value;
        return (
          <Pressable
            key={p.id}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onChange(p.id)}
            style={({ pressed }) => [
              styles.option,
              selected ? [{ backgroundColor: t.card }, cardShadow(t)] : null,
              { opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
            ]}
          >
            <Text
              variant="heading"
              style={{ color: selected ? t.accent : t.text, fontWeight: '700' }}
            >
              {p.label}
            </Text>
            <Text variant="caption" muted numberOfLines={1}>
              {p.hint}
            </Text>
            <Text
              variant="caption"
              style={{ color: selected ? t.accent : t.muted, fontWeight: '600', marginTop: 2 }}
            >
              ~{formatBytes(estimateOutputBytes(p, durationMs, inputBytes))}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    gap: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.xs,
  },
  option: {
    flex: 1,
    borderRadius: radius.md,
    padding: spacing.sm,
    alignItems: 'center',
    gap: 2,
  },
});
