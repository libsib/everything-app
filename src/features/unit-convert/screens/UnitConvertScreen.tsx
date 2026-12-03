import * as Clipboard from 'expo-clipboard';
import { Stack } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Card, Icon, radius, Screen, spacing, Text, useTheme } from '@/core/ui';

import { CategoryChips } from '../components/CategoryChips';
import { UnitPickerSheet } from '../components/UnitPickerSheet';
import { UnitSelect } from '../components/UnitSelect';
import { convert, formatNumber, parseInput, type ParseResult } from '../lib/convert';
import { getLastCategory, getPair, setLastCategory, setPair } from '../lib/session';
import { getCategory, getUnit, type UnitCategory, type UnitCategoryId } from '../lib/units';
import { manifest } from '../manifest';

type PickerTarget = 'from' | 'to';

function inputError(parsed: ParseResult): string | null {
  if (parsed.ok) return null;
  if (parsed.reason === 'invalid') return 'Enter a valid number';
  if (parsed.reason === 'negative') return 'Negative values don’t apply here';
  return null;
}

function outOfRangeMessage(category: UnitCategory): string {
  if (category.id === 'temperature') return 'That’s below absolute zero';
  if (category.id === 'fuel') return 'Fuel economy must be greater than zero';
  return 'Out of range';
}

export function UnitConvertScreen() {
  const t = useTheme();
  const [categoryId, setCategoryId] = useState<UnitCategoryId>(getLastCategory);
  const [pair, setPairState] = useState(() => getPair(categoryId));
  const [input, setInput] = useState('1');
  const [picker, setPicker] = useState<PickerTarget | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const category = getCategory(categoryId);
  const from = getUnit(category, pair.from);
  const to = getUnit(category, pair.to);

  const parsed = parseInput(input, category.allowNegative);
  const value = parsed.ok ? parsed.value : null;
  const result = value === null ? null : convert(value, from, to, category);
  const error =
    inputError(parsed) ?? (value !== null && result === null ? outOfRangeMessage(category) : null);

  const updatePair = (next: { from: string; to: string }) => {
    setPairState(next);
    setPair(categoryId, next);
  };

  const changeCategory = (id: UnitCategoryId) => {
    if (id === categoryId) return;
    setCategoryId(id);
    setPairState(getPair(id));
    setLastCategory(id);
  };

  const selectUnit = (id: string) => {
    if (picker === 'from') updatePair({ from: id, to: pair.to });
    if (picker === 'to') updatePair({ from: pair.from, to: id });
    setPicker(null);
  };

  const swap = () => {
    updatePair({ from: pair.to, to: pair.from });
    // Carry the current result over so the swap reads as "convert back".
    if (result !== null) setInput(formatNumber(result));
  };

  const toggleSign = () => {
    setInput((s) => (s.trimStart().startsWith('-') ? s.trimStart().slice(1) : `-${s.trimStart()}`));
  };

  const copy = (key: string, text: string) => {
    void Clipboard.setStringAsync(text);
    setCopied(key);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(null), 1500);
  };

  const resultText = result === null ? '—' : formatNumber(result);

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <CategoryChips value={categoryId} onChange={changeCategory} />

      <Card>
        <View
          style={[
            styles.inputRow,
            { backgroundColor: t.bg, borderColor: error ? t.danger : t.border },
          ]}
        >
          <TextInput
            value={input}
            onChangeText={setInput}
            keyboardType="decimal-pad"
            placeholder="0"
            placeholderTextColor={t.muted}
            selectTextOnFocus
            accessibilityLabel={`Value in ${from.name}`}
            style={[styles.input, { color: t.text }]}
          />
          {category.allowNegative ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Toggle negative"
              hitSlop={8}
              onPress={toggleSign}
              style={({ pressed }) => [
                styles.signBtn,
                { backgroundColor: t.surface, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Icon name="plus-minus-variant" size={20} color={t.text} />
            </Pressable>
          ) : null}
        </View>
        {error ? (
          <Text variant="caption" style={{ color: t.danger }}>
            {error}
          </Text>
        ) : null}

        <UnitSelect label="From" unit={from} onPress={() => setPicker('from')} />
        <View style={styles.swapRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Swap units"
            hitSlop={8}
            onPress={swap}
            style={({ pressed }) => [
              styles.swapBtn,
              { backgroundColor: t.accentSoft, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Icon name="swap-vertical" size={22} color={t.accent} />
          </Pressable>
        </View>
        <UnitSelect label="To" unit={to} onPress={() => setPicker('to')} />

        <View style={[styles.result, { backgroundColor: t.accentSoft }]}>
          <View style={styles.resultText}>
            <Text selectable style={[styles.resultValue, { color: t.accent }]}>
              {resultText}
            </Text>
            <Text muted numberOfLines={1}>
              {to.symbol} · {to.name}
            </Text>
          </View>
          {result !== null ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Copy result"
              hitSlop={8}
              onPress={() => copy('result', resultText)}
            >
              <Icon
                name={copied === 'result' ? 'check' : 'content-copy'}
                size={20}
                color={copied === 'result' ? t.success : t.muted}
              />
            </Pressable>
          ) : null}
        </View>
      </Card>

      <Text variant="label" muted>
        ALL UNITS · TAP TO COPY
      </Text>
      <Card style={styles.allCard}>
        {category.units.map((u, i) => {
          const converted = value === null ? null : convert(value, from, u, category);
          const text = converted === null ? '—' : formatNumber(converted);
          const isCopied = copied === u.id;
          return (
            <Pressable
              key={u.id}
              accessibilityRole="button"
              accessibilityLabel={`${text} ${u.name}. Copy`}
              disabled={converted === null}
              onPress={() => copy(u.id, text)}
              style={({ pressed }) => [
                styles.allRow,
                i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderColor: t.border } : null,
                { opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <View style={styles.allName}>
                <Text numberOfLines={1} style={{ fontWeight: u.id === to.id ? '700' : '400' }}>
                  {u.name}
                </Text>
                <Text variant="caption" muted>
                  {u.symbol}
                </Text>
              </View>
              <Text
                numberOfLines={1}
                style={[styles.allValue, { color: isCopied ? t.success : t.text }]}
              >
                {isCopied ? 'Copied' : text}
              </Text>
            </Pressable>
          );
        })}
      </Card>

      {picker ? (
        <UnitPickerSheet
          title={picker === 'from' ? 'Convert from' : 'Convert to'}
          units={category.units}
          selectedId={picker === 'from' ? from.id : to.id}
          onSelect={selectUnit}
          onDismiss={() => setPicker(null)}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm + 4,
  },
  input: { flex: 1, fontSize: 32, fontWeight: '600', paddingVertical: spacing.sm },
  signBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swapRow: { alignItems: 'center', marginVertical: -spacing.xs },
  swapBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    padding: spacing.md - 2,
  },
  resultText: { flex: 1, gap: 2 },
  resultValue: { fontSize: 30, lineHeight: 36, fontWeight: '700', letterSpacing: -0.5 },
  allCard: { gap: 0, paddingVertical: spacing.xs },
  allRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm + 2,
  },
  allName: { flex: 1, gap: 1 },
  allValue: { flexShrink: 1, fontWeight: '600', textAlign: 'right' },
});
