import * as Clipboard from 'expo-clipboard';
import { StyleSheet, TextInput, View } from 'react-native';

import { IconButton, radius, spacing, Text, useTheme } from '@/core/ui';

type Props = { label: string; value: string; onChange: (text: string) => void };

/** One side of the comparison: a multiline input with paste / clear. */
export function TextBox({ label, value, onChange }: Props) {
  const t = useTheme();
  const paste = async () => {
    const clip = await Clipboard.getStringAsync();
    if (clip) onChange(clip);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Text variant="label" muted>
          {label.toUpperCase()}
        </Text>
        <View style={styles.actions}>
          <IconButton icon="content-paste" label={`Paste into ${label}`} onPress={paste} />
          <IconButton
            icon="close-circle-outline"
            label={`Clear ${label}`}
            onPress={() => onChange('')}
            disabled={!value}
          />
        </View>
      </View>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder="Type or paste text…"
        placeholderTextColor={t.muted}
        multiline
        textAlignVertical="top"
        autoCorrect={false}
        autoCapitalize="none"
        accessibilityLabel={label}
        style={[styles.input, { color: t.text, borderColor: t.border, backgroundColor: t.card }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  actions: { flexDirection: 'row', gap: spacing.sm },
  input: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm + 2,
    fontSize: 15,
    minHeight: 130,
    maxHeight: 260,
  },
});
