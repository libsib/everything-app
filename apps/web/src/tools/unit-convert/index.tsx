import {
  CATEGORIES,
  convert,
  formatNumber,
  getCategory,
  getUnit,
  parseInput,
  type ParseResult,
  type UnitCategory,
  type UnitCategoryId,
} from '@everything/calc/units';
import { useState } from 'react';

import { Icon } from '../../components/Icon';
import { Button, Card, Chips, CopyButton, CopyList, Select, TextInput } from '../../components/ui';
import { getLastCategory, getPair, setLastCategory, setPair, type Pair } from './lib/session';

const CATEGORY_OPTIONS = CATEGORIES.map((c) => ({ value: c.id, label: c.label }));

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

export default function UnitConvertTool() {
  const [categoryId, setCategoryId] = useState<UnitCategoryId>(getLastCategory);
  const [pair, setPairState] = useState<Pair>(() => getPair(getLastCategory()));
  const [input, setInput] = useState('1');

  const category = getCategory(categoryId);
  const from = getUnit(category, pair.from);
  const to = getUnit(category, pair.to);
  const unitOptions = category.units.map((u) => ({
    value: u.id,
    label: `${u.name} (${u.symbol})`,
  }));

  const parsed = parseInput(input, category.allowNegative);
  const value = parsed.ok ? parsed.value : null;
  const result = value === null ? null : convert(value, from, to, category);
  const error =
    inputError(parsed) ?? (value !== null && result === null ? outOfRangeMessage(category) : null);
  const resultText = result === null ? null : formatNumber(result);

  const updatePair = (next: Pair) => {
    setPairState(next);
    setPair(categoryId, next);
  };

  const changeCategory = (id: UnitCategoryId) => {
    setCategoryId(id);
    setPairState(getPair(id));
    setLastCategory(id);
  };

  const swap = () => {
    updatePair({ from: pair.to, to: pair.from });
    // Carry the result over so the swap reads as "convert back".
    if (resultText !== null) setInput(resultText);
  };

  const toggleSign = () =>
    setInput((s) => (s.trimStart().startsWith('-') ? s.trimStart().slice(1) : `-${s.trimStart()}`));

  return (
    <div className="flex flex-col gap-5">
      <Chips
        label="Category"
        options={CATEGORY_OPTIONS}
        value={categoryId}
        onChange={changeCategory}
      />

      <Card>
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <TextInput
              label={`Value in ${from.name.toLowerCase()}`}
              value={input}
              onChange={setInput}
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              error={error}
              className="text-2xl font-semibold"
            />
          </div>
          {category.allowNegative ? (
            <Button
              variant="secondary"
              icon="plus-minus-variant"
              aria-label="Toggle negative"
              onClick={toggleSign}
              className={error ? 'mb-7' : ''}
            />
          ) : null}
        </div>

        <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
          <Select
            label="From"
            options={unitOptions}
            value={from.id}
            onChange={(id) => updatePair({ from: id, to: pair.to })}
          />
          <Button
            variant="secondary"
            aria-label="Swap units"
            onClick={swap}
            className="justify-self-center"
          >
            <Icon name="swap-horizontal" size={20} className="hidden sm:block" />
            <Icon name="swap-vertical" size={20} className="sm:hidden" />
          </Button>
          <Select
            label="To"
            options={unitOptions}
            value={to.id}
            onChange={(id) => updatePair({ from: pair.from, to: id })}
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
              {to.symbol} · {to.name}
            </p>
          </div>
          {resultText !== null ? <CopyButton text={resultText} /> : null}
        </div>
      </Card>

      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-zinc-500 uppercase dark:text-zinc-400">
          All units · click to copy
        </h3>
        <CopyList
          label={`${category.label} in all units`}
          items={category.units.map((u) => {
            const converted = value === null ? null : convert(value, from, u, category);
            return {
              key: u.id,
              label: u.name,
              sublabel: u.symbol,
              value: converted === null ? null : formatNumber(converted),
              strong: u.id === to.id,
            };
          })}
        />
      </section>
    </div>
  );
}
