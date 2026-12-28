import type { DiffLine, DiffRow } from '@everything/calc/text';
import { Platform, StyleSheet, View } from 'react-native';

import { radius, spacing, Text, useTheme, type Theme } from '@/core/ui';

type Props = { rows: readonly DiffRow[] };

const mono = Platform.select({ ios: 'Menlo', default: 'monospace' });

/** Unified diff: removed lines (−) in red, added (+) in green, changed words highlighted. */
export function DiffList({ rows }: Props) {
  const t = useTheme();
  return (
    <View style={[styles.box, { borderColor: t.border, backgroundColor: t.card }]}>
      {rows.map((row, i) => {
        switch (row.kind) {
          case 'same':
            return <Line key={i} t={t} sign=" " line={row.right} />;
          case 'removed':
            return <Line key={i} t={t} sign="−" line={row.left} />;
          case 'added':
            return <Line key={i} t={t} sign="+" line={row.right} />;
          case 'change':
            return (
              <View key={i}>
                <Line t={t} sign="−" line={row.left} />
                <Line t={t} sign="+" line={row.right} />
              </View>
            );
        }
      })}
    </View>
  );
}

function Line({ t, sign, line }: { t: Theme; sign: ' ' | '−' | '+'; line: DiffLine }) {
  const removed = sign === '−';
  const added = sign === '+';
  const bg = removed ? t.dangerSoft : added ? t.successSoft : 'transparent';
  const fg = removed ? t.danger : added ? t.success : t.muted;
  const strong = removed
    ? t.isDark
      ? 'rgba(248, 113, 113, 0.35)'
      : 'rgba(220, 38, 38, 0.25)'
    : t.isDark
      ? 'rgba(74, 222, 128, 0.32)'
      : 'rgba(22, 163, 74, 0.25)';

  return (
    <View style={[styles.line, { backgroundColor: bg }]}>
      <Text style={[styles.no, { color: t.muted }]}>{line.no}</Text>
      <Text style={[styles.sign, { color: fg }]}>{sign}</Text>
      <Text selectable style={styles.text}>
        {line.segments
          ? line.segments.map((s, i) => (
              <Text key={i} style={s.changed ? { backgroundColor: strong } : undefined}>
                {s.text}
              </Text>
            ))
          : line.text || ' '}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: radius.md, overflow: 'hidden', paddingVertical: spacing.xs },
  line: { flexDirection: 'row', paddingHorizontal: spacing.sm, paddingVertical: 1 },
  no: { width: 34, fontFamily: mono, fontSize: 12, lineHeight: 20, textAlign: 'right' },
  sign: { width: 18, fontFamily: mono, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  text: { flex: 1, fontFamily: mono, fontSize: 13, lineHeight: 20 },
});
