import { Pressable, StyleSheet, View } from 'react-native';

import { formatBytes, radius, spacing, Text, useTheme } from '../ui';
import { estimateOutputBytes, PRESETS, type PresetId } from '../lib/presets';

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
    <View style={styles.row}>
      {PRESETS.map((p) => {
        const selected = p.id === value;
        return (
          <Pressable
            key={p.id}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled }}
            disabled={disabled}
            onPress={() => onChange(p.id)}
            style={[
              styles.option,
              {
                borderColor: selected ? t.accent : t.border,
                backgroundColor: t.card,
                opacity: disabled ? 0.5 : 1,
              },
            ]}
          >
            <Text variant="heading">{p.label}</Text>
            <Text variant="caption" muted>
              {p.hint}
            </Text>
            <Text variant="caption">
              ~{formatBytes(estimateOutputBytes(p, durationMs, inputBytes))}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm },
  option: { flex: 1, borderWidth: 2, borderRadius: radius.md, padding: spacing.sm, gap: 2 },
});
