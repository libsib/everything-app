import * as Clipboard from 'expo-clipboard';
import { StyleSheet, TextInput, View } from 'react-native';

import { IconButton, radius, spacing, Text, useTheme } from '@/core/ui';

type Props = { value: string; onChange: (text: string) => void; placeholder?: string };

/** Shared multiline input with paste / clear. */
export function InputBox({ value, onChange, placeholder = 'Type or paste text…' }: Props) {
  const t = useTheme();
  const paste = async () => {
    const clip = await Clipboard.getStringAsync();
    if (clip) onChange(value ? `${value}${clip}` : clip);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Text variant="label" muted>
          TEXT
        </Text>
        <View style={styles.actions}>
          <IconButton icon="content-paste" label="Paste" onPress={paste} />
          <IconButton
            icon="close-circle-outline"
            label="Clear"
            onPress={() => onChange('')}
            disabled={!value}
          />
        </View>
      </View>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={t.muted}
        multiline
        textAlignVertical="top"
        autoCorrect={false}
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
    minHeight: 150,
    maxHeight: 320,
  },
});
