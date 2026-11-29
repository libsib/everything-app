import { useEffect, useState } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from './Icon';
import { IconButton } from './IconButton';
import { Text } from './Text';
import { radius, spacing, useTheme } from './theme';

export type SidebarItem<T extends string = string> = {
  id: T;
  label: string;
  icon: IconName;
  count?: number;
  dividerBefore?: boolean;
};

type Props<T extends string> = {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  footer?: string;
  items: readonly SidebarItem<T>[];
  selectedId: T;
  onSelect: (id: T) => void;
};

/** Slide-out navigation drawer for switching between tool sections. */
export function Sidebar<T extends string>({
  open,
  onClose,
  title,
  subtitle,
  footer,
  items,
  selectedId,
  onSelect,
}: Props<T>) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const drawerWidth = Math.min(290, Math.round(width * 0.78));

  const [mounted, setMounted] = useState(open);
  const [anim] = useState(() => new Animated.Value(open ? 1 : 0));

  if (open && !mounted) {
    setMounted(true);
  }

  useEffect(() => {
    if (open) {
      Animated.timing(anim, {
        toValue: 1,
        duration: 210,
        useNativeDriver: true,
      }).start();
    } else if (mounted) {
      Animated.timing(anim, {
        toValue: 0,
        duration: 170,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
  }, [open, mounted, anim]);

  if (!mounted) return null;

  const backdropOpacity = anim.interpolate({ inputRange: [0, 1], outputRange: [0, 0.45] });
  const translateX = anim.interpolate({ inputRange: [0, 1], outputRange: [-drawerWidth, 0] });
  const activeBg = t.bg === '#FAFAFA' ? 'rgba(37, 99, 235, 0.10)' : 'rgba(59, 130, 246, 0.16)';

  return (
    <Modal
      visible={mounted}
      transparent
      statusBarTranslucent
      animationType="none"
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: backdropOpacity }]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close menu"
            style={StyleSheet.absoluteFill}
            onPress={onClose}
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.drawer,
            {
              width: drawerWidth,
              backgroundColor: t.card,
              borderRightColor: t.border,
              paddingTop: insets.top + spacing.md,
              paddingBottom: insets.bottom + spacing.md,
              transform: [{ translateX }],
            },
          ]}
        >
          <View style={[styles.header, { borderBottomColor: t.border }]}>
            <View style={styles.headerText}>
              <Text variant="heading">{title}</Text>
              {subtitle ? (
                <Text variant="caption" muted>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <IconButton icon="close" label="Close menu" onPress={onClose} />
          </View>

          <ScrollView contentContainerStyle={styles.list}>
            <Text variant="caption" muted style={styles.sectionHeading}>
              SECTIONS
            </Text>
            {items.map((item) => {
              const selected = item.id === selectedId;
              return (
                <View key={item.id}>
                  {item.dividerBefore ? (
                    <View style={[styles.divider, { backgroundColor: t.border }]} />
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      onSelect(item.id);
                      onClose();
                    }}
                    style={({ pressed }) => [
                      styles.item,
                      {
                        backgroundColor: selected ? activeBg : 'transparent',
                        opacity: pressed ? 0.7 : 1,
                      },
                    ]}
                  >
                    <Icon name={item.icon} size={20} color={selected ? t.accent : t.muted} />
                    <Text
                      style={[
                        styles.itemLabel,
                        {
                          color: selected ? t.accent : t.text,
                          fontWeight: selected ? '600' : '400',
                        },
                      ]}
                    >
                      {item.label}
                    </Text>
                    {item.count !== undefined ? (
                      <Text
                        variant="caption"
                        style={{ color: selected ? t.accent : t.muted, fontWeight: '600' }}
                      >
                        {item.count}
                      </Text>
                    ) : null}
                  </Pressable>
                </View>
              );
            })}
          </ScrollView>

          {footer ? (
            <View style={[styles.footer, { borderTopColor: t.border }]}>
              <Text variant="caption" muted>
                {footer}
              </Text>
            </View>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  backdrop: { backgroundColor: '#000000' },
  drawer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRightWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerText: { flex: 1, gap: 2 },
  list: { padding: spacing.md, gap: spacing.xs },
  sectionHeading: { letterSpacing: 1, marginBottom: spacing.xs, paddingHorizontal: spacing.sm },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: spacing.sm },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.md,
  },
  itemLabel: { flex: 1 },
  footer: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
