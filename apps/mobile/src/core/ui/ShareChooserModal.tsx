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
  tone?: { fg: string; bg: string };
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
          <View style={[styles.handle, { backgroundColor: t.border }]} />
          <Text variant="heading">{title}</Text>
          {subtitle ? (
            <View style={[styles.subtitlePill, { backgroundColor: t.surface }]}>
              <Text variant="caption" muted numberOfLines={2}>
                {subtitle}
              </Text>
            </View>
          ) : null}

          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {options.map((opt) => {
              const fg = opt.tone?.fg ?? t.accent;
              const bg = opt.tone?.bg ?? t.accentSoft;
              return (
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
                      opacity: busy ? 0.5 : pressed ? 0.78 : 1,
                    },
                  ]}
                >
                  <View style={[styles.optionIcon, { backgroundColor: bg }]}>
                    <Icon name={opt.icon} color={fg} />
                  </View>
                  <View style={styles.optionText}>
                    <Text style={{ fontWeight: '600' }}>{opt.title}</Text>
                    <Text variant="caption" muted>
                      {opt.description}
                    </Text>
                  </View>
                  <Icon name="chevron-right" color={t.muted} />
                </Pressable>
              );
            })}
          </ScrollView>

          <Button label="Cancel" variant="secondary" loading={busy} onPress={dismiss} />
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
    maxHeight: '78%',
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: radius.full,
    alignSelf: 'center',
    marginBottom: spacing.xs,
  },
  subtitlePill: {
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
  },
  list: { marginVertical: spacing.xs },
  listContent: { gap: spacing.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.sm + 4,
  },
  optionIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: { flex: 1, gap: 2 },
});
