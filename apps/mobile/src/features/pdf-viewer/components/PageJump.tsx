import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { radius, Text, useTheme } from '@/core/ui';

type Props = { page: number; count: number; onJump: (page: number) => void };

/** "3 / 120": the page number is a field; type a number and press Go to jump there. */
export function PageJump({ page, count, onJump }: Props) {
  const t = useTheme();
  const [draft, setDraft] = useState<string | null>(null);

  const submit = () => {
    const n = Number.parseInt(draft ?? '', 10);
    if (Number.isFinite(n)) onJump(Math.min(Math.max(n, 1), count) - 1);
    setDraft(null);
  };

  return (
    <View style={styles.row}>
      <TextInput
        value={draft ?? String(page + 1)}
        onFocus={() => setDraft('')}
        onChangeText={setDraft}
        onSubmitEditing={submit}
        onBlur={() => setDraft(null)}
        keyboardType="number-pad"
        returnKeyType="go"
        selectTextOnFocus
        accessibilityLabel={`Page ${page + 1} of ${count}. Enter a page number to jump to it`}
        style={[styles.input, { color: t.text, borderColor: t.border, backgroundColor: t.card }]}
      />
      <Text muted>/ {count}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  input: {
    minWidth: 48,
    borderWidth: 1,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
    textAlign: 'center',
    fontSize: 15,
  },
});
