import * as Clipboard from 'expo-clipboard';
import { Stack } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button, Card, Icon, IconButton, radius, Screen, spacing, Text, useTheme } from '@/core/ui';

import { CurrencyPickerSheet } from '../components/CurrencyPickerSheet';
import { CurrencySelect } from '../components/CurrencySelect';
import { currencyFlag, currencyName, POPULAR } from '../lib/currencies';
import { formatAmountInput, formatMoney, formatRate, formatRatesDate } from '../lib/format';
import { availableCodes, convertAmount, crossRate, parseAmount, type Rates } from '../lib/rates';
import { getPair, setPair, type Pair } from '../lib/session';
import { fetchLatestRates, loadCachedRates } from '../lib/store';
import { manifest } from '../manifest';

type PickerTarget = 'from' | 'to';

export function CurrencyConvertScreen() {
  const t = useTheme();
  const [rates, setRates] = useState<Rates | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [pair, setPairState] = useState<Pair>(getPair);
  const [input, setInput] = useState('1');
  const [picker, setPicker] = useState<PickerTarget | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // State is only set in the promise callbacks, never synchronously.
  const update = useCallback(
    () =>
      fetchLatestRates()
        .then(
          (fresh) => {
            setRates(fresh);
            setFailed(false);
          },
          () => setFailed(true),
        )
        .finally(() => setLoading(false)),
    [],
  );

  useEffect(() => {
    // Show cached rates at once (unless fresh ones already won the race), refresh meanwhile.
    void loadCachedRates().then((cached) => {
      if (cached) setRates((current) => current ?? cached);
    });
    void update();
  }, [update]);

  const refresh = () => {
    setLoading(true);
    void update();
  };

  const { from, to } = pair;
  const parsed = parseAmount(input);
  const amount = parsed.ok ? parsed.value : null;
  const result = rates && amount !== null ? convertAmount(amount, rates, from, to) : null;
  const rate = rates ? crossRate(rates, from, to) : null;
  const error = !parsed.ok && parsed.reason === 'invalid' ? 'Enter a valid amount' : null;

  const updatePair = (next: Pair) => {
    setPairState(next);
    setPair(next);
  };

  const selectCurrency = (code: string) => {
    if (picker === 'from') updatePair({ from: code, to });
    if (picker === 'to') updatePair({ from, to: code });
    setPicker(null);
  };

  const swap = () => {
    updatePair({ from: to, to: from });
    // Carry the current result over so the swap reads as "convert back".
    if (result !== null) setInput(formatAmountInput(result, to));
  };

  const copy = (key: string, text: string) => {
    void Clipboard.setStringAsync(text);
    setCopied(key);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(null), 1500);
  };

  const status = rates
    ? failed
      ? `Offline · rates from ${formatRatesDate(rates.date)}`
      : `Rates from ${formatRatesDate(rates.date)}`
    : loading
      ? 'Loading rates…'
      : 'No rates yet';

  const resultText = result === null ? '—' : formatMoney(result, to);
  const popular = rates ? POPULAR.filter((c) => c !== from && c in rates.rates) : [];

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <View style={styles.statusRow}>
        <Text variant="caption" muted style={styles.statusText}>
          {status}
        </Text>
        {loading ? (
          <ActivityIndicator size="small" color={t.muted} />
        ) : (
          <IconButton icon="refresh" label="Refresh rates" onPress={refresh} />
        )}
      </View>

      {rates ? (
        <>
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
                accessibilityLabel={`Amount in ${currencyName(from)}`}
                style={[styles.input, { color: t.text }]}
              />
              <Text muted style={styles.inputCode}>
                {from}
              </Text>
            </View>
            {error ? (
              <Text variant="caption" style={{ color: t.danger }}>
                {error}
              </Text>
            ) : null}

            <CurrencySelect label="From" code={from} onPress={() => setPicker('from')} />
            <View style={styles.swapRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Swap currencies"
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
            <CurrencySelect label="To" code={to} onPress={() => setPicker('to')} />

            <View style={[styles.result, { backgroundColor: t.accentSoft }]}>
              <View style={styles.resultText}>
                <Text selectable style={[styles.resultValue, { color: t.accent }]}>
                  {resultText}
                </Text>
                <Text muted numberOfLines={1}>
                  {rate === null ? currencyName(to) : `1 ${from} = ${formatRate(rate)} ${to}`}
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

          {popular.length > 0 ? (
            <>
              <Text variant="label" muted>
                POPULAR · TAP TO COPY
              </Text>
              <Card style={styles.listCard}>
                {popular.map((code, i) => {
                  const converted =
                    amount === null ? null : convertAmount(amount, rates, from, code);
                  const text = converted === null ? '—' : formatMoney(converted, code);
                  const isCopied = copied === code;
                  return (
                    <Pressable
                      key={code}
                      accessibilityRole="button"
                      accessibilityLabel={`${text} ${currencyName(code)}. Copy`}
                      disabled={converted === null}
                      onPress={() => copy(code, text)}
                      style={({ pressed }) => [
                        styles.listRow,
                        i > 0
                          ? { borderTopWidth: StyleSheet.hairlineWidth, borderColor: t.border }
                          : null,
                        { opacity: pressed ? 0.6 : 1 },
                      ]}
                    >
                      <Text style={styles.flag}>{currencyFlag(code)}</Text>
                      <View style={styles.listName}>
                        <Text numberOfLines={1} style={{ fontWeight: code === to ? '700' : '400' }}>
                          {currencyName(code)}
                        </Text>
                        <Text variant="caption" muted>
                          {code}
                        </Text>
                      </View>
                      <Text
                        numberOfLines={1}
                        style={[styles.listValue, { color: isCopied ? t.success : t.text }]}
                      >
                        {isCopied ? 'Copied' : text}
                      </Text>
                    </Pressable>
                  );
                })}
              </Card>
            </>
          ) : null}
        </>
      ) : loading ? (
        <Card style={styles.emptyCard}>
          <ActivityIndicator color={t.accent} />
          <Text muted>Fetching today’s rates…</Text>
        </Card>
      ) : (
        <Card style={styles.emptyCard}>
          <Icon name="wifi-off" size={32} color={t.muted} />
          <Text style={styles.emptyText}>
            Couldn’t load exchange rates. Check your connection and try again — once loaded, rates
            are saved for offline use.
          </Text>
          <Button label="Retry" icon="refresh" onPress={refresh} />
        </Card>
      )}

      <Text variant="caption" muted>
        Rates: European Central Bank, updated on working days. Reference rates only — banks and card
        providers add their own margin.
      </Text>

      {picker && rates ? (
        <CurrencyPickerSheet
          title={picker === 'from' ? 'Convert from' : 'Convert to'}
          codes={availableCodes(rates)}
          selected={picker === 'from' ? from : to}
          onSelect={selectCurrency}
          onDismiss={() => setPicker(null)}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 28 },
  statusText: { flex: 1 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm + 4,
  },
  input: { flex: 1, fontSize: 32, fontWeight: '600', paddingVertical: spacing.sm },
  inputCode: { fontSize: 17, fontWeight: '600' },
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
  listCard: { gap: 0, paddingVertical: spacing.xs },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
    paddingVertical: spacing.sm + 2,
  },
  flag: { fontSize: 22, lineHeight: 28 },
  listName: { flex: 1, gap: 1 },
  listValue: { flexShrink: 1, fontWeight: '600', textAlign: 'right' },
  emptyCard: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.lg },
  emptyText: { textAlign: 'center' },
});
