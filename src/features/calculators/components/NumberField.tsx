import { StyleSheet, View, type KeyboardTypeOptions } from 'react-native';

import { spacing, Text, TextField, useTheme } from '@/core/ui';

type Props = {
  label: string;
  value: string;
  onChange: (text: string) => void;
  error?: string | null;
  placeholder?: string;
  /** `decimal` (default), `integer`, or `signed` (allows a minus sign). */
  kind?: 'decimal' | 'integer' | 'signed';
  hint?: string;
};

const KEYBOARDS: Record<NonNullable<Props['kind']>, KeyboardTypeOptions> = {
  decimal: 'decimal-pad',
  integer: 'number-pad',
  // Android's numeric keyboard has a minus key; decimal-pad doesn't.
  signed: 'numeric',
};

/** Labelled numeric input with an inline validation message. */
export function NumberField({
  label,
  value,
  onChange,
  error,
  placeholder = '0',
  kind = 'decimal',
  hint,
}: Props) {
  const t = useTheme();
  return (
    <View style={styles.field}>
      <Text variant="caption" muted>
        {label}
      </Text>
      <TextField
        value={value}
        onChangeText={onChange}
        keyboardType={KEYBOARDS[kind]}
        placeholder={placeholder}
        invalid={Boolean(error)}
        accessibilityLabel={label}
        selectTextOnFocus
      />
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
});
