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

export type SidebarItem = {
  id: string;
  label: string;
  description?: string;
  icon: IconName;
  badge?: string;
  tone?: { fg: string; bg: string };
  disabled?: boolean;
  onPress?: () => void;
};

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  sectionLabel?: string;
  items: readonly SidebarItem[];
  noteTitle?: string;
  noteBody?: string;
  footer?: string;
};

/** Slide-out utility & about drawer. */
export function Sidebar({
  open,
  onClose,
  title,
  subtitle,
  sectionLabel = 'MENU',
  items,
  noteTitle,
  noteBody,
  footer,
}: Props) {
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
              {sectionLabel}
            </Text>
            {items.map((item) => {
              const badgeFg = item.tone?.fg ?? t.accent;
              const badgeBg = item.tone?.bg ?? t.accentSoft;
              const interactive = Boolean(item.onPress) && !item.disabled;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !interactive }}
                  disabled={!interactive}
                  onPress={item.onPress}
                  style={({ pressed }) => [
                    styles.item,
                    {
                      backgroundColor: t.bg,
                      borderColor: t.border,
                      opacity: item.disabled ? 0.5 : pressed && interactive ? 0.72 : 1,
                    },
                  ]}
                >
                  <View style={[styles.itemIcon, { backgroundColor: badgeBg }]}>
                    <Icon name={item.icon} size={18} color={badgeFg} />
                  </View>
                  <View style={styles.itemBody}>
                    <Text style={{ fontWeight: '600' }}>{item.label}</Text>
                    {item.description ? (
                      <Text variant="caption" muted numberOfLines={2}>
                        {item.description}
                      </Text>
                    ) : null}
                  </View>
                  {item.badge ? (
                    <View style={[styles.countPill, { backgroundColor: t.surface }]}>
                      <Text variant="caption" muted style={{ fontWeight: '700' }}>
                        {item.badge}
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}

            {noteTitle && noteBody ? (
              <View
                style={[styles.noteCard, { backgroundColor: t.surface, borderColor: t.border }]}
              >
                <Text variant="caption" style={{ fontWeight: '700' }}>
                  {noteTitle}
                </Text>
                <Text variant="caption" muted>
                  {noteBody}
                </Text>
              </View>
            ) : null}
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
  list: { padding: spacing.md, gap: spacing.sm },
  sectionHeading: { paddingHorizontal: spacing.xs },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    borderWidth: 1,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.md,
  },
  itemIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemBody: { flex: 1, gap: 2 },
  countPill: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    alignItems: 'center',
  },
  noteCard: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md - 2,
    gap: 4,
    marginTop: spacing.xs,
  },
  footer: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
