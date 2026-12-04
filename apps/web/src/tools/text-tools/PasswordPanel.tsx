import {
  generatePassphrase,
  generatePassword,
  MAX_LENGTH,
  MAX_WORDS,
  MIN_LENGTH,
  MIN_WORDS,
  passphraseEntropy,
  passwordEntropy,
  strength,
  type PassphraseOptions,
  type PasswordOptions,
  type RandomFill,
  type Strength,
} from '@everything/calc/text';
import { useId, useState } from 'react';

import { Button, Card, Segmented, Toggle } from '../../components/ui';
import { ResultBox } from './ResultBox';

/** The browser's CSPRNG (Web Crypto), injected into the package's generators. */
const secureFill: RandomFill = (array) => {
  globalThis.crypto.getRandomValues(array as Uint32Array<ArrayBuffer>);
  return array;
};

type Kind = 'password' | 'passphrase';
type ClassKey = 'upper' | 'lower' | 'digits' | 'symbols';

const KINDS = [
  { value: 'password', label: 'Password' },
  { value: 'passphrase', label: 'Passphrase' },
] as const;

const CLASS_LABELS: readonly [ClassKey, string][] = [
  ['upper', 'Uppercase (A–Z)'],
  ['lower', 'Lowercase (a–z)'],
  ['digits', 'Digits (0–9)'],
  ['symbols', 'Symbols (!@#…)'],
];

const SEPARATORS = [
  { value: '-', label: '-' },
  { value: ' ', label: 'Space' },
  { value: '.', label: '.' },
  { value: '_', label: '_' },
] as const;

type Separator = (typeof SEPARATORS)[number]['value'];
type PhraseOptions = PassphraseOptions & { separator: Separator };

const DEFAULT_PASSWORD: PasswordOptions = {
  length: 16,
  upper: true,
  lower: true,
  digits: true,
  symbols: true,
  avoidAmbiguous: false,
};

const DEFAULT_PASSPHRASE: PhraseOptions = { words: 5, separator: '-', capitalize: false };

const LEVEL: Record<Strength, number> = { Weak: 1, Okay: 2, Strong: 3, 'Very strong': 4 };
const COLOR: Record<Strength, { text: string; bar: string }> = {
  Weak: { text: 'text-red-600 dark:text-red-400', bar: 'bg-red-500' },
  Okay: { text: 'text-amber-600 dark:text-amber-400', bar: 'bg-amber-500' },
  Strong: { text: 'text-emerald-600 dark:text-emerald-400', bar: 'bg-emerald-500' },
  'Very strong': { text: 'text-emerald-600 dark:text-emerald-400', bar: 'bg-emerald-500' },
};

function Slider({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="font-medium">
          {label}
        </label>
        <span className="font-semibold tabular-nums">{value}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-indigo-600"
      />
    </div>
  );
}

export function PasswordPanel() {
  const [kind, setKind] = useState<Kind>('password');
  const [pw, setPw] = useState(DEFAULT_PASSWORD);
  const [pp, setPp] = useState(DEFAULT_PASSPHRASE);
  const [password, setPassword] = useState(() => generatePassword(DEFAULT_PASSWORD, secureFill));
  const [passphrase, setPassphrase] = useState(() =>
    generatePassphrase(DEFAULT_PASSPHRASE, secureFill),
  );

  const updatePw = (next: PasswordOptions) => {
    setPw(next);
    setPassword(generatePassword(next, secureFill));
  };
  const updatePp = (next: PhraseOptions) => {
    setPp(next);
    setPassphrase(generatePassphrase(next, secureFill));
  };
  const regenerate = () => (kind === 'password' ? updatePw(pw) : updatePp(pp));

  const bits = kind === 'password' ? passwordEntropy(pw) : passphraseEntropy(pp.words);
  const level = strength(bits);
  const enabledClasses = CLASS_LABELS.filter(([k]) => pw[k]).length;

  return (
    <>
      <Segmented label="Generate" options={KINDS} value={kind} onChange={setKind} />

      <ResultBox
        title={kind === 'password' ? 'Password' : 'Passphrase'}
        value={kind === 'password' ? password : passphrase}
        mono
        actions={
          <Button variant="secondary" size="sm" icon="refresh" onClick={regenerate}>
            New
          </Button>
        }
      />

      <Card>
        <div className="flex items-baseline justify-between gap-3">
          <span className={`font-bold ${COLOR[level].text}`}>{level}</span>
          <span className="text-sm text-zinc-500 dark:text-zinc-400">
            ~{Math.round(bits)} bits of entropy
          </span>
        </div>
        <div className="flex gap-1.5" aria-hidden="true">
          {[1, 2, 3, 4].map((i) => (
            <span
              key={i}
              className={`h-1.5 flex-1 rounded-full ${i <= LEVEL[level] ? COLOR[level].bar : 'bg-zinc-200 dark:bg-zinc-800'}`}
            />
          ))}
        </div>
      </Card>

      {kind === 'password' ? (
        <Card>
          <Slider
            label="Length"
            value={pw.length}
            min={MIN_LENGTH}
            max={MAX_LENGTH}
            onChange={(length) => updatePw({ ...pw, length })}
          />
          {CLASS_LABELS.map(([k, label]) => (
            <Toggle
              key={k}
              label={label}
              checked={pw[k]}
              // Keep at least one character class on.
              disabled={pw[k] && enabledClasses === 1}
              onChange={(v) => updatePw({ ...pw, [k]: v })}
            />
          ))}
          <Toggle
            label="Avoid look-alikes (I l 1 O 0)"
            checked={pw.avoidAmbiguous}
            onChange={(avoidAmbiguous) => updatePw({ ...pw, avoidAmbiguous })}
          />
        </Card>
      ) : (
        <Card>
          <Slider
            label="Words"
            value={pp.words}
            min={MIN_WORDS}
            max={MAX_WORDS}
            onChange={(words) => updatePp({ ...pp, words })}
          />
          <div className="flex flex-col gap-1.5">
            <span className="font-medium">Separator</span>
            <Segmented
              label="Separator"
              options={SEPARATORS}
              value={pp.separator}
              onChange={(separator) => updatePp({ ...pp, separator })}
            />
          </div>
          <Toggle
            label="Capitalize words"
            checked={pp.capitalize}
            onChange={(capitalize) => updatePp({ ...pp, capitalize })}
          />
        </Card>
      )}

      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        Generated in this page with your browser’s secure random generator (Web Crypto). Nothing is
        saved or sent anywhere.
      </p>
    </>
  );
}
