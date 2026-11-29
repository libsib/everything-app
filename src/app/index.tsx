import { Link } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ToolCategory, ToolManifest } from '@/core/types/tool';
import { Icon, radius, Screen, spacing, Text, useTheme } from '@/core/ui';
import { TOOLS } from '@/features/registry';

const CATEGORIES: { id: ToolCategory; label: string }[] = [
  { id: 'video', label: 'Video' },
  { id: 'pdf', label: 'PDF' },
  { id: 'image', label: 'Image' },
  { id: 'audio', label: 'Audio' },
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
  return (
    <Screen>
      {CATEGORIES.map(({ id, label }) => {
        const tools = TOOLS.filter((tool) => tool.category === id);
        if (tools.length === 0) return null;
        return (
          <View key={id} style={styles.section}>
            <Text variant="caption" muted style={styles.sectionLabel}>
              {label.toUpperCase()}
            </Text>
            {tools.map((tool) => (
              <ToolRow key={tool.id} tool={tool} />
            ))}
          </View>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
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
