import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, spacing, Text } from '@/core/ui';
import { formatSpan, textStats } from '@everything/calc/text';

export function CountPanel({ text }: { text: string }) {
  const s = useMemo(() => textStats(text), [text]);
  const rows: [string, string][] = [
    ['Characters', s.characters.toLocaleString()],
    ['Without spaces', s.charactersNoSpaces.toLocaleString()],
    ['Words', s.words.toLocaleString()],
    ['Sentences', s.sentences.toLocaleString()],
    ['Paragraphs', s.paragraphs.toLocaleString()],
    ['Lines', s.lines.toLocaleString()],
    ['Reading time', formatSpan(s.readingSeconds)],
    ['Speaking time', formatSpan(s.speakingSeconds)],
  ];

  return (
    <Card>
      <View style={styles.grid}>
        {rows.map(([label, value]) => (
          <View key={label} style={styles.cell}>
            <Text variant="heading">{value}</Text>
            <Text variant="caption" muted>
              {label}
            </Text>
          </View>
        ))}
      </View>
      <Text variant="caption" muted>
        Reading at ~200 words/min, speaking at ~130 words/min.
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md },
  cell: { width: '50%', gap: 2 },
});
