import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, radius, spacing, Text, TextField, useTheme } from '@/core/ui';
import { currencyFlag, currencyName } from '@everything/calc/currency';

type Props = {
  title: string;
  codes: readonly string[];
  selected: string;
  onSelect: (code: string) => void;
  onDismiss: () => void;
};

/** Bottom sheet with a searchable currency list. Mount it only while open. */
export function CurrencyPickerSheet({ title, codes, selected, onSelect, onDismiss }: Props) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();
  const filtered = q
    ? codes.filter(
        (code) => code.toLowerCase().includes(q) || currencyName(code).toLowerCase().includes(q),
      )
    : codes;

  return (
    <Modal visible transparent statusBarTranslucent animationType="fade" onRequestClose={onDismiss}>
      <View style={styles.root}>
        <Pressable style={[StyleSheet.absoluteFill, styles.backdrop]} onPress={onDismiss} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: t.card,
              borderColor: t.border,
              paddingBottom: insets.bottom + spacing.md,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: t.border }]} />
          <Text variant="heading">{title}</Text>
          <TextField
            value={query}
            onChangeText={setQuery}
            placeholder="Search currencies"
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
          />
          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
          >
            {filtered.length === 0 ? (
              <Text muted style={styles.empty}>
                No matching currencies
              </Text>
            ) : (
              filtered.map((code) => {
                const isSelected = code === selected;
                return (
                  <Pressable
                    key={code}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => onSelect(code)}
                    style={({ pressed }) => [
                      styles.option,
                      {
                        backgroundColor: isSelected ? t.accentSoft : t.bg,
                        borderColor: isSelected ? t.accent : t.border,
                        opacity: pressed ? 0.78 : 1,
                      },
                    ]}
                  >
                    <Text style={styles.flag}>{currencyFlag(code)}</Text>
                    <View style={styles.optionText}>
                      <Text style={{ fontWeight: '600' }}>{code}</Text>
                      <Text variant="caption" muted>
                        {currencyName(code)}
                      </Text>
                    </View>
                    {isSelected ? <Icon name="check" size={20} color={t.accent} /> : null}
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.48)' },
  sheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: 1,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm + 2,
    gap: spacing.sm,
    maxHeight: '80%',
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: radius.full,
    alignSelf: 'center',
    marginBottom: spacing.xs,
  },
  list: { marginTop: spacing.xs },
  listContent: { gap: spacing.sm, paddingBottom: spacing.xs },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: spacing.sm + 2,
  },
  flag: { fontSize: 24, lineHeight: 30 },
  optionText: { flex: 1, gap: 2 },
  empty: { textAlign: 'center', paddingVertical: spacing.md },
});
