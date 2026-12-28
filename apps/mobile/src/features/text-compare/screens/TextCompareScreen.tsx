import { compareTexts, type DiffRow } from '@everything/calc/text';
import { Stack } from 'expo-router';
import { useDeferredValue, useMemo, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { Button, Card, Icon, radius, Screen, spacing, Text, useTheme } from '@/core/ui';

import { DiffList } from '../components/DiffList';
import { TextBox } from '../components/TextBox';
import { manifest } from '../manifest';

/** Rows drawn at once; long diffs show more on demand so the screen stays responsive. */
const PAGE = 300;

export function TextCompareScreen() {
  const t = useTheme();
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [onlyChanges, setOnlyChanges] = useState(true);
  const [limit, setLimit] = useState(PAGE);

  // Typing stays smooth on long text: the diff re-runs after the input renders.
  const a = useDeferredValue(left);
  const b = useDeferredValue(right);
  const result = useMemo(
    () => compareTexts(a, b, { ignoreCase, ignoreWhitespace }),
    [a, b, ignoreCase, ignoreWhitespace],
  );
  const rows = useMemo<DiffRow[]>(
    () => (onlyChanges ? result.rows.filter((r) => r.kind !== 'same') : result.rows),
    [result, onlyChanges],
  );

  const empty = !left && !right;
  const { stats } = result;
  const swap = () => {
    setLeft(right);
    setRight(left);
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <TextBox label="Original" value={left} onChange={setLeft} />
      <TextBox label="Changed" value={right} onChange={setRight} />

      <View style={styles.buttons}>
        <View style={styles.cell}>
          <Button
            label="Swap"
            icon="swap-vertical"
            variant="secondary"
            onPress={swap}
            disabled={empty}
          />
        </View>
        <View style={styles.cell}>
          <Button
            label="Clear both"
            icon="close"
            variant="secondary"
            onPress={() => {
              setLeft('');
              setRight('');
            }}
            disabled={empty}
          />
        </View>
      </View>

      <Card>
        <Option label="Ignore case" value={ignoreCase} onChange={setIgnoreCase} />
        <Option
          label="Ignore spaces"
          hint="Extra spaces, tabs and blank lines at the end"
          value={ignoreWhitespace}
          onChange={setIgnoreWhitespace}
        />
      </Card>

      {empty ? (
        <Text muted style={styles.center}>
          Type or paste text on both sides to compare.
        </Text>
      ) : (
        <>
          <View
            accessibilityLiveRegion="polite"
            style={[
              styles.banner,
              {
                backgroundColor: result.identical ? t.successSoft : t.dangerSoft,
                borderColor: result.identical ? t.success : t.danger,
              },
            ]}
          >
            <Icon
              name={result.identical ? 'check-circle-outline' : 'alert-circle-outline'}
              size={26}
              color={result.identical ? t.success : t.danger}
            />
            <View style={styles.bannerText}>
              <Text variant="heading" style={{ color: result.identical ? t.success : t.danger }}>
                {result.identical ? 'Texts are the same' : 'Texts are different'}
              </Text>
              <Text variant="caption" muted>
                {result.identical
                  ? result.exact
                    ? 'Every character matches.'
                    : 'They match with the options above, but not character for character.'
                  : summary(stats)}
              </Text>
            </View>
          </View>

          {result.approximate ? (
            <Text variant="caption" muted>
              These texts are very different, so the changes are shown as one big block.
            </Text>
          ) : null}

          {!result.identical ? (
            <>
              <Option label="Only show differences" value={onlyChanges} onChange={setOnlyChanges} />
              <DiffList rows={rows.slice(0, limit)} />
              {rows.length > limit ? (
                <Button
                  label={`Show more (${rows.length - limit} left)`}
                  variant="secondary"
                  onPress={() => setLimit((n) => n + PAGE)}
                />
              ) : null}
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}

function summary(s: { same: number; changed: number; removed: number; added: number }): string {
  const parts: string[] = [];
  if (s.changed) parts.push(`${s.changed} changed`);
  if (s.removed) parts.push(`${s.removed} removed`);
  if (s.added) parts.push(`${s.added} added`);
  parts.push(`${s.same} same`);
  return `Lines: ${parts.join(' · ')}`;
}

function Option({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.option}>
      <View style={styles.optionText}>
        <Text>{label}</Text>
        {hint ? (
          <Text variant="caption" muted>
            {hint}
          </Text>
        ) : null}
      </View>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', gap: spacing.sm },
  cell: { flex: 1 },
  center: { textAlign: 'center', paddingVertical: spacing.md },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  bannerText: { flex: 1, gap: 2 },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  optionText: { flex: 1, gap: 2 },
});
