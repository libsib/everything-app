import {
  availableCodes,
  convertAmount,
  crossRate,
  currencyFlag,
  currencyName,
  formatAmountInput,
  formatMoney,
  formatRate,
  parseAmount,
  POPULAR,
  type Rates,
} from '@everything/calc/currency';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { Icon } from '../../components/Icon';
import { Button, Card, CopyButton, CopyList, Note, Select, TextInput } from '../../components/ui';
import { browserStore } from '../../lib/storage';
import { fetchLatestRates, loadCachedRates, ratesStatus } from './lib/rates';
import { getPair, setPair, type Pair } from './lib/session';

const fetchRates = (url: string, init?: { signal?: AbortSignal }) =>
  fetch(url, { ...init, credentials: 'omit', referrerPolicy: 'no-referrer' });

export default function CurrencyConvertTool() {
  // Saved rates show at once; a refresh runs straight after.
  const [rates, setRates] = useState<Rates | null>(() => loadCachedRates(browserStore()));
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [pair, setPairState] = useState<Pair>(getPair);
  const [input, setInput] = useState('1');

  // State is only set in the promise callbacks, never synchronously in the effect.
  const update = useCallback(
    () =>
      fetchLatestRates(fetchRates, browserStore())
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
  const resultText = result === null ? null : formatMoney(result, to);

  const options = useMemo(
    () =>
      rates
        ? availableCodes(rates).map((code) => ({
            value: code,
            label: `${currencyFlag(code)} ${code} · ${currencyName(code)}`.trim(),
          }))
        : [],
    [rates],
  );

  const updatePair = (next: Pair) => {
    setPairState(next);
    setPair(next);
  };

  const swap = () => {
    updatePair({ from: to, to: from });
    // Carry the result over so the swap reads as "convert back".
    if (result !== null) setInput(formatAmountInput(result, to));
  };

  const popular = rates ? POPULAR.filter((c) => c !== from && c in rates.rates) : [];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <p className="flex-1 text-sm text-zinc-600 dark:text-zinc-400" aria-live="polite">
          {ratesStatus(rates, loading, failed)}
        </p>
        <Button
          variant="ghost"
          size="sm"
          icon="refresh"
          onClick={refresh}
          disabled={loading}
          aria-label="Refresh rates"
        >
          {loading ? 'Updating…' : 'Refresh'}
        </Button>
      </div>

      {rates ? (
        <>
          <Card>
            <TextInput
              label={`Amount in ${currencyName(from)}`}
              value={input}
              onChange={setInput}
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              error={error}
              className="text-2xl font-semibold"
            />
            <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
              <Select
                label="From"
                options={options}
                value={from}
                onChange={(code) => updatePair({ from: code, to })}
              />
              <Button
                variant="secondary"
                aria-label="Swap currencies"
                onClick={swap}
                className="justify-self-center"
              >
                <Icon name="swap-horizontal" size={20} className="hidden sm:block" />
                <Icon name="swap-vertical" size={20} className="sm:hidden" />
              </Button>
              <Select
                label="To"
                options={options}
                value={to}
                onChange={(code) => updatePair({ from, to: code })}
              />
            </div>

            <div
              aria-live="polite"
              className="flex items-center gap-3 rounded-lg border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="min-w-0 flex-1">
                <p className="text-3xl font-bold tracking-tight break-all text-zinc-900 dark:text-zinc-100">
                  {resultText ?? '—'}
                </p>
                <p className="truncate text-zinc-600 dark:text-zinc-400">
                  {rate === null ? currencyName(to) : `1 ${from} = ${formatRate(rate)} ${to}`}
                </p>
              </div>
              {resultText !== null ? <CopyButton text={resultText} /> : null}
            </div>
          </Card>

          {popular.length > 0 ? (
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold text-zinc-500 uppercase dark:text-zinc-400">
                Popular · click to copy
              </h3>
              <CopyList
                label="Amount in popular currencies"
                items={popular.map((code) => {
                  const converted =
                    amount === null ? null : convertAmount(amount, rates, from, code);
                  return {
                    key: code,
                    leading: currencyFlag(code),
                    label: currencyName(code),
                    sublabel: code,
                    value: converted === null ? null : formatMoney(converted, code),
                    strong: code === to,
                  };
                })}
              />
            </section>
          ) : null}
        </>
      ) : loading ? (
        <Card role="status" className="items-center py-8 text-zinc-500 dark:text-zinc-400">
          <span className="size-6 animate-spin rounded-full border-2 border-zinc-300 border-t-accent dark:border-zinc-700" />
          Fetching today’s rates…
        </Card>
      ) : (
        <Card className="items-center py-8 text-center">
          <Icon name="wifi-off" size={32} className="text-zinc-400" />
          <p>
            Couldn’t load exchange rates. Check your connection and try again. Once loaded, rates
            are saved in this browser for offline use.
          </p>
          <Button icon="refresh" onClick={refresh}>
            Retry
          </Button>
        </Card>
      )}

      <Note icon="web">
        This is the one tool here that goes online: it downloads the European Central Bank’s
        reference rates from the{' '}
        <a className="underline" href="https://frankfurter.dev" target="_blank" rel="noreferrer">
          Frankfurter API
        </a>
        , updated on working days. The request contains nothing about you, and the amounts you type
        never leave this page. The last rates are saved in this browser so the converter works
        offline. Reference rates only: banks and card providers add their own margin.
      </Note>
    </div>
  );
}
