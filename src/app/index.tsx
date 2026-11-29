import Constants from 'expo-constants';
import { Link, Stack } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import type { ToolCategory, ToolManifest } from '@/core/types/tool';
import {
  Icon,
  type IconName,
  radius,
  Screen,
  Sidebar,
  type SidebarItem,
  spacing,
  Text,
  useTheme,
} from '@/core/ui';
import { TOOLS } from '@/features/registry';

type SectionId = ToolCategory | 'all';

const CATEGORIES: { id: ToolCategory; label: string; icon: IconName }[] = [
  { id: 'pdf', label: 'PDF', icon: 'file-document-outline' },
  { id: 'video', label: 'Video', icon: 'video-outline' },
  { id: 'image', label: 'Image', icon: 'image-outline' },
  { id: 'audio', label: 'Audio', icon: 'music-note-outline' },
];

function ToolRow({ tool }: { tool: ToolManifest }) {
  const t = useTheme();
  const enabled = Boolean(tool.href);

  const body = (
    <View
      style={[
        styles.row,
        { backgroundColor: t.card, borderColor: t.border, opacity: enabled ? 1 : 0.5 },
      ]}
    >
      <View style={[styles.iconWrap, { backgroundColor: t.bg }]}>
        <Icon name={tool.icon} color={t.accent} />
      </View>
      <View style={styles.text}>
        <Text variant="heading">{tool.title}</Text>
        <Text variant="caption" muted>
          {tool.description}
        </Text>
      </View>
      {enabled ? (
        <Icon name="chevron-right" color={t.muted} />
      ) : (
        <Text variant="caption" muted>
          Soon
        </Text>
      )}
    </View>
  );

  if (!tool.href) return body;
  return (
    <Link href={tool.href} asChild>
      <Pressable
        accessibilityRole="button"
        style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
      >
        {body}
      </Pressable>
    </Link>
  );
}

export default function Home() {
  const t = useTheme();
  const [section, setSection] = useState<SectionId>('pdf');
  const [menuOpen, setMenuOpen] = useState(false);

  const groups = CATEGORIES.map((c) => ({
    ...c,
    tools: TOOLS.filter((tool) => tool.category === c.id),
  })).filter((g) => g.tools.length > 0);

  const sidebarItems: SidebarItem<SectionId>[] = [
    ...groups.map((g) => ({ id: g.id, label: g.label, icon: g.icon, count: g.tools.length })),
    {
      id: 'all',
      label: 'All tools',
      icon: 'view-grid-outline',
      count: TOOLS.length,
      dividerBefore: true,
    },
  ];

  const activeGroup = groups.find((g) => g.id === section);
  const title = section === 'all' ? 'All tools' : (activeGroup?.label ?? 'Everything');
  const version = Constants.expoConfig?.version;
  const activeReady = activeGroup ? activeGroup.tools.filter((tool) => tool.href).length : 0;

  return (
    <>
      <Stack.Screen
        options={{
          title,
          headerLeft: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open sections menu"
              hitSlop={10}
              onPress={() => setMenuOpen(true)}
              style={({ pressed }) => [styles.menuButton, { opacity: pressed ? 0.6 : 1 }]}
            >
              <Icon name="menu" size={24} color={t.text} />
            </Pressable>
          ),
        }}
      />

      <Screen>
        {section === 'all' ? (
          groups.map(({ id, label, tools }) => (
            <View key={id} style={styles.section}>
              <Text variant="caption" muted style={styles.sectionLabel}>
                {label.toUpperCase()}
              </Text>
              {tools.map((tool) => (
                <ToolRow key={tool.id} tool={tool} />
              ))}
            </View>
          ))
        ) : activeGroup ? (
          <View style={styles.section}>
            <Text variant="caption" muted>
              {activeReady === 0
                ? 'Coming soon'
                : `${activeGroup.tools.length} tool${activeGroup.tools.length === 1 ? '' : 's'} · Runs on device`}
            </Text>
            {activeGroup.tools.map((tool) => (
              <ToolRow key={tool.id} tool={tool} />
            ))}
          </View>
        ) : null}
      </Screen>

      <Sidebar
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title="Everything"
        subtitle="On-device toolbox"
        footer={version ? `v${version} · Offline` : 'Offline · No uploads'}
        items={sidebarItems}
        selectedId={section}
        onSelect={setSection}
      />
    </>
  );
}

const styles = StyleSheet.create({
  menuButton: {
    padding: spacing.xs,
    marginRight: Platform.OS === 'android' ? spacing.sm : 0,
  },
  section: { gap: spacing.sm },
  sectionLabel: { letterSpacing: 1, marginTop: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
});
