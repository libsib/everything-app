import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { radius, spacing, useTheme } from './theme';

type Props = Omit<TextInputProps, 'style' | 'placeholderTextColor'> & { invalid?: boolean };

/** Single-line themed text input. */
export function TextField({ invalid, ...rest }: Props) {
  const t = useTheme();
  return (
    <View
      style={[styles.row, { borderColor: invalid ? t.danger : t.border, backgroundColor: t.bg }]}
    >
      <TextInput
        {...rest}
        placeholderTextColor={t.muted}
        style={[styles.input, { color: t.text }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm + 4,
    minHeight: 46,
    justifyContent: 'center',
  },
  input: { fontSize: 15, paddingVertical: spacing.xs },
});
