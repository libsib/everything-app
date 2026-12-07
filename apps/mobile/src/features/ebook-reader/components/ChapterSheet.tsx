import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, radius, spacing, Text, useTheme } from '@/core/ui';

type Props = {
  visible: boolean;
  titles: readonly string[];
  current: number;
  onPick: (index: number) => void;
  onClose: () => void;
};

/** Bottom sheet listing the chapters (or comic pages) to jump to. */
export function ChapterSheet({ visible, titles, current, onPick, onClose }: Props) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Pressable style={[StyleSheet.absoluteFill, styles.backdrop]} onPress={onClose} />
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
          <Text variant="heading">Contents</Text>
          <FlatList
            data={titles as string[]}
            keyExtractor={(_, i) => String(i)}
            initialScrollIndex={Math.max(0, current - 3)}
            getItemLayout={(_, index) => ({ length: ROW, offset: ROW * index, index })}
            renderItem={({ item, index }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: index === current }}
                onPress={() => onPick(index)}
                style={({ pressed }) => [
                  styles.row,
                  index === current && { backgroundColor: t.accentSoft },
                  { opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={index === current ? { color: t.accent, fontWeight: '600' } : undefined}
                >
                  {item}
                </Text>
              </Pressable>
            )}
          />
          <Button label="Close" variant="secondary" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const ROW = 44;

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.48)' },
  sheet: {
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: 1,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    gap: spacing.sm,
    maxHeight: '78%',
  },
  row: {
    height: ROW,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
});
