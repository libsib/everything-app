import { Link } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import type { ToolManifest } from '@/core/types/tool';
import { Card, Screen, spacing, Text } from '@/core/ui';
import { TOOLS } from '@/features/registry';

const CATEGORY_LABEL: Record<ToolManifest['category'], string> = {
  video: 'Video',
  audio: 'Audio',
  pdf: 'PDF',
  image: 'Image',
};

function ToolTile({ tool }: { tool: ToolManifest }) {
  const body = (
    <Card style={!tool.href ? styles.disabled : undefined}>
      <View style={styles.tileHeader}>
        <Text variant="caption" muted>
          {CATEGORY_LABEL[tool.category]}
        </Text>
        {!tool.href && (
          <Text variant="caption" muted>
            Soon
          </Text>
        )}
      </View>
      <Text variant="heading">{tool.title}</Text>
      <Text muted>{tool.description}</Text>
    </Card>
  );

  if (!tool.href) return body;
  return (
    <Link href={tool.href} asChild>
      <Pressable accessibilityRole="button">{body}</Pressable>
    </Link>
  );
}

export default function Home() {
  return (
    <Screen>
      {TOOLS.map((tool) => (
        <ToolTile key={tool.id} tool={tool} />
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  disabled: { opacity: 0.5 },
  tileHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.xs },
});
