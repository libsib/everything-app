import { useRef, type ComponentRef } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { radius, spacing, Text, useTheme } from '@/core/ui';

export type DateText = { dd: string; mm: string; yyyy: string };
export const EMPTY_DATE: DateText = { dd: '', mm: '', yyyy: '' };

type Props = {
  label: string;
  value: DateText;
  onChange: (value: DateText) => void;
  error?: string | null;
  hint?: string;
};

const PARTS = [
  { key: 'dd', placeholder: 'DD', max: 2, name: 'day' },
  { key: 'mm', placeholder: 'MM', max: 2, name: 'month' },
  { key: 'yyyy', placeholder: 'YYYY', max: 4, name: 'year' },
] as const;

/** DD / MM / YYYY numeric fields; focus jumps to the next part once one is full. */
export function DateField({ label, value, onChange, error, hint }: Props) {
  const t = useTheme();
  const refs = useRef<(ComponentRef<typeof TextInput> | null)[]>([]);

  const change = (index: number, text: string) => {
    const part = PARTS[index];
    const digits = text.replace(/\D/g, '').slice(0, part.max);
    onChange({ ...value, [part.key]: digits });
    if (digits.length === part.max && index < PARTS.length - 1) refs.current[index + 1]?.focus();
  };

  return (
    <View style={styles.field}>
      <Text variant="caption" muted>
        {label}
      </Text>
      <View style={styles.row}>
        {PARTS.map((p, i) => (
          <View key={p.key} style={styles.partWrap}>
            {i > 0 ? (
              <Text muted style={styles.sep}>
                /
              </Text>
            ) : null}
            <TextInput
              ref={(el) => {
                refs.current[i] = el;
              }}
              value={value[p.key]}
              onChangeText={(s) => change(i, s)}
              keyboardType="number-pad"
              maxLength={p.max}
              placeholder={p.placeholder}
              placeholderTextColor={t.muted}
              accessibilityLabel={`${label} ${p.name}`}
              selectTextOnFocus
              style={[
                styles.input,
                p.max === 4 ? styles.year : null,
                {
                  color: t.text,
                  backgroundColor: t.bg,
                  borderColor: error ? t.danger : t.border,
                },
              ]}
            />
          </View>
        ))}
      </View>
      {error ? (
        <Text variant="caption" style={{ color: t.danger }} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" muted>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center' },
  partWrap: { flexDirection: 'row', alignItems: 'center' },
  sep: { marginHorizontal: spacing.sm, fontSize: 18 },
  input: {
    width: 56,
    minHeight: 46,
    borderWidth: 1,
    borderRadius: radius.md,
    fontSize: 16,
    textAlign: 'center',
    paddingVertical: spacing.xs,
  },
  year: { width: 80 },
});
