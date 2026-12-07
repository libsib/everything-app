/**
 * Draws one document block with native Text/View/Image. Documents are never rendered as HTML
 * (no WebView), so a book's scripts, styles and remote links can't run or load anything.
 */
import { memo, useEffect, useState } from 'react';
import { Image, Platform, ScrollView, StyleSheet, Text, View, type TextStyle } from 'react-native';
import type { Block, Run } from '@everything/docs';

import type { ReadingTheme } from './readingSettings';
import type { ResourceFiles } from './resources';

const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });
const HEADING_SCALE = [1, 1.6, 1.4, 1.22, 1.1, 1.05, 1] as const;

/** Column widths from the longest text in each column (cells wrap past the cap). */
function columnWidths(rows: readonly string[][], size: number): number[] {
  const widths: number[] = [];
  for (const row of rows) {
    row.forEach((cell, c) => {
      const w = Math.min(Math.max(cell.length * size * 0.55 + 16, 72), 240);
      widths[c] = Math.max(widths[c] ?? 0, w);
    });
  }
  return widths;
}

type Props = { block: Block; fontSize: number; theme: ReadingTheme; images: ResourceFiles };

function Runs({ runs }: { runs: readonly Run[] }) {
  return runs.map((r, i) => (
    <Text
      key={i}
      style={[r.bold && styles.bold, r.italic && styles.italic, r.code && { fontFamily: MONO }]}
    >
      {r.text}
    </Text>
  ));
}

function DocImage({
  src,
  alt,
  theme,
  fontSize,
  images,
}: { src: string; alt: string } & Omit<Props, 'block'>) {
  const [uri, setUri] = useState<string | null | undefined>(undefined);
  const [ratio, setRatio] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    void images.get(src).then((u) => live && setUri(u));
    return () => {
      live = false;
    };
  }, [images, src]);

  if (uri === null) {
    return alt ? (
      <Text style={{ color: theme.muted, fontSize: fontSize * 0.85, fontStyle: 'italic' }}>
        [{alt}]
      </Text>
    ) : null;
  }
  return (
    <Image
      source={uri ? { uri } : undefined}
      accessibilityLabel={alt || 'Image'}
      resizeMode="contain"
      onLoad={(e) => {
        const { width, height } = e.nativeEvent.source;
        if (width && height) setRatio(width / height);
      }}
      onError={() => setUri(null)}
      style={[styles.image, { aspectRatio: ratio ?? 1.5, backgroundColor: theme.code }]}
    />
  );
}

export const BlockView = memo(function BlockView({ block, fontSize, theme, images }: Props) {
  const body: TextStyle = { color: theme.text, fontSize, lineHeight: Math.round(fontSize * 1.55) };
  switch (block.kind) {
    case 'heading': {
      const size = Math.round(fontSize * HEADING_SCALE[block.level]);
      return (
        <Text
          accessibilityRole="header"
          style={[body, styles.bold, styles.heading, { fontSize: size, lineHeight: size * 1.3 }]}
        >
          <Runs runs={block.runs} />
        </Text>
      );
    }
    case 'paragraph':
      return (
        <Text style={body} selectable>
          <Runs runs={block.runs} />
        </Text>
      );
    case 'list-item':
      return (
        <View style={[styles.row, { paddingLeft: block.depth * fontSize * 1.2 }]}>
          <Text style={[body, { minWidth: fontSize * 1.4 }]}>{block.marker}</Text>
          <Text style={[body, styles.flex]} selectable>
            <Runs runs={block.runs} />
          </Text>
        </View>
      );
    case 'quote':
      return (
        <View style={[styles.quote, { borderLeftColor: theme.rule }]}>
          <Text style={[body, styles.italic, { color: theme.muted }]} selectable>
            <Runs runs={block.runs} />
          </Text>
        </View>
      );
    case 'code':
      return (
        <ScrollView
          horizontal
          style={[styles.code, { backgroundColor: theme.code }]}
          contentContainerStyle={styles.codeInner}
        >
          <Text
            style={{ color: theme.text, fontFamily: MONO, fontSize: fontSize * 0.85 }}
            selectable
          >
            {block.text}
          </Text>
        </ScrollView>
      );
    case 'table': {
      const size = fontSize * 0.85;
      const widths = columnWidths(block.rows, size);
      return (
        <ScrollView horizontal>
          <View style={[styles.table, { borderColor: theme.rule }]}>
            {block.rows.map((row, r) => (
              <View
                key={r}
                style={[styles.row, r > 0 && { borderTopWidth: 1, borderColor: theme.rule }]}
              >
                {row.map((cell, c) => (
                  <Text
                    key={c}
                    style={[
                      styles.cell,
                      {
                        width: widths[c],
                        color: theme.text,
                        fontSize: size,
                        borderColor: theme.rule,
                      },
                      c > 0 && styles.cellBorder,
                      block.header && r === 0 && [styles.bold, { backgroundColor: theme.code }],
                    ]}
                  >
                    {cell}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      );
    }
    case 'image':
      return (
        <DocImage
          src={block.src}
          alt={block.alt}
          theme={theme}
          fontSize={fontSize}
          images={images}
        />
      );
    case 'rule':
      return <View style={[styles.rule, { backgroundColor: theme.rule }]} />;
  }
});

const styles = StyleSheet.create({
  bold: { fontWeight: '700' },
  italic: { fontStyle: 'italic' },
  heading: { marginTop: 8 },
  flex: { flex: 1 },
  row: { flexDirection: 'row' },
  quote: { borderLeftWidth: 3, paddingLeft: 12 },
  code: { borderRadius: 8 },
  codeInner: { padding: 12 },
  table: { borderWidth: 1, borderRadius: 4 },
  cell: { paddingHorizontal: 8, paddingVertical: 6 },
  cellBorder: { borderLeftWidth: 1 },
  image: { width: '100%', borderRadius: 4 },
  rule: { height: 1, marginVertical: 8 },
});
