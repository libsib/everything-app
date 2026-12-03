import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { radius, spacing, useTheme } from './theme';

export type ShareChooserOption = {
  id: string;
  title: string;
  description: string;
  icon: IconName;
};

type Props = {
  visible: boolean;
  title: string;
  subtitle?: string;
  options: readonly ShareChooserOption[];
  busy?: boolean;
  onSelect: (id: string) => void;
  onDismiss: () => void;
};

/** Bottom-sheet modal asking which tool should handle an incoming shared file or link. */
export function ShareChooserModal({
  visible,
  title,
  subtitle,
  options,
  busy = false,
  onSelect,
  onDismiss,
}: Props) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const dismiss = () => {
    if (!busy) onDismiss();
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={dismiss}
    >
      <View style={styles.root}>
        <Pressable style={[StyleSheet.absoluteFill, styles.backdrop]} onPress={dismiss} />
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
          <Text variant="heading">{title}</Text>
          {subtitle ? (
            <Text variant="caption" muted numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}

          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {options.map((opt) => (
              <Pressable
                key={opt.id}
                accessibilityRole="button"
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={() => onSelect(opt.id)}
                style={({ pressed }) => [
                  styles.option,
                  {
                    backgroundColor: t.bg,
                    borderColor: t.border,
                    opacity: busy ? 0.5 : pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Icon name={opt.icon} color={t.accent} />
                <View style={styles.optionText}>
                  <Text style={{ fontWeight: '600' }}>{opt.title}</Text>
                  <Text variant="caption" muted>
                    {opt.description}
                  </Text>
                </View>
                <Icon name="chevron-right" color={t.muted} />
              </Pressable>
            ))}
          </ScrollView>

          <Button label="Cancel" variant="secondary" loading={busy} onPress={dismiss} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderTopWidth: 1,
    padding: spacing.md,
    gap: spacing.sm,
    maxHeight: '75%',
  },
  list: { marginVertical: spacing.xs },
  listContent: { gap: spacing.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  optionText: { flex: 1, gap: 2 },
});
