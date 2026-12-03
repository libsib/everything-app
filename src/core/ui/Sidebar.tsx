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
  tone?: { fg: string; bg: string };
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
            <View style={[styles.brandBadge, { backgroundColor: t.accent }]}>
              <Icon name="apps" size={20} color={t.accentText} />
            </View>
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
            <Text variant="label" muted style={styles.sectionHeading}>
              CATEGORIES
            </Text>
            {items.map((item) => {
              const selected = item.id === selectedId;
              const badgeFg = item.tone?.fg ?? t.accent;
              const badgeBg = item.tone?.bg ?? t.accentSoft;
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
                        backgroundColor: selected ? t.accentSoft : 'transparent',
                        opacity: pressed ? 0.72 : 1,
                      },
                    ]}
                  >
                    <View
                      style={[styles.itemIcon, { backgroundColor: selected ? badgeBg : t.surface }]}
                    >
                      <Icon name={item.icon} size={18} color={selected ? badgeFg : t.muted} />
                    </View>
                    <Text
                      style={[
                        styles.itemLabel,
                        {
                          color: selected ? t.text : t.text,
                          fontWeight: selected ? '700' : '500',
                        },
                      ]}
                    >
                      {item.label}
                    </Text>
                    {item.count !== undefined ? (
                      <View
                        style={[
                          styles.countPill,
                          { backgroundColor: selected ? t.card : t.surface },
                        ]}
                      >
                        <Text
                          variant="caption"
                          style={{ color: selected ? t.accent : t.muted, fontWeight: '700' }}
                        >
                          {item.count}
                        </Text>
                      </View>
                    ) : null}
                  </Pressable>
                </View>
              );
            })}
          </ScrollView>

          {footer ? (
            <View style={[styles.footer, { borderTopColor: t.border }]}>
              <View style={[styles.statusDot, { backgroundColor: t.success }]} />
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
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  brandBadge: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: { flex: 1, gap: 1 },
  list: { padding: spacing.md, gap: spacing.xs },
  sectionHeading: { marginBottom: spacing.xs, paddingHorizontal: spacing.sm },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: spacing.sm },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  itemIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemLabel: { flex: 1 },
  countPill: {
    minWidth: 26,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    alignItems: 'center',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  statusDot: { width: 8, height: 8, borderRadius: radius.full },
});
