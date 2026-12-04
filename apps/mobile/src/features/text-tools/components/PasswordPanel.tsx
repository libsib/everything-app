import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { Button, Card, radius, Segmented, spacing, Text, useTheme, type Theme } from '@/core/ui';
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
  type Strength,
} from '@everything/calc/text';

import { secureFill } from '../lib/engine';
import { ResultBox } from './ResultBox';
import { Stepper } from './Stepper';

type Kind = 'password' | 'passphrase';
type ClassKey = 'upper' | 'lower' | 'digits' | 'symbols';

const KINDS = [
  { value: 'password', label: 'Password' },
  { value: 'passphrase', label: 'Passphrase' },
] as const satisfies readonly { value: Kind; label: string }[];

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

const STRENGTH_LEVEL: Record<Strength, number> = { Weak: 1, Okay: 2, Strong: 3, 'Very strong': 4 };

function strengthColor(t: Theme, s: Strength): string {
  if (s === 'Weak') return t.danger;
  if (s === 'Okay') return '#D97706';
  return t.success;
}

export function PasswordPanel() {
  const t = useTheme();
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
  const color = strengthColor(t, level);
  const enabledClasses = CLASS_LABELS.filter(([k]) => pw[k]).length;

  return (
    <>
      <Segmented options={KINDS} value={kind} onChange={setKind} />

      <ResultBox
        title={kind === 'password' ? 'Password' : 'Passphrase'}
        value={kind === 'password' ? password : passphrase}
        mono
        noShare
      />

      <Card>
        <View style={styles.meterRow}>
          <Text style={{ color, fontWeight: '700' }}>{level}</Text>
          <Text variant="caption" muted>
            ~{Math.round(bits)} bits of entropy
          </Text>
        </View>
        <View style={styles.meter}>
          {[1, 2, 3, 4].map((i) => (
            <View
              key={i}
              style={[
                styles.bar,
                { backgroundColor: i <= STRENGTH_LEVEL[level] ? color : t.surface },
              ]}
            />
          ))}
        </View>
      </Card>

      <Button label="Regenerate" icon="refresh" variant="secondary" onPress={regenerate} />

      {kind === 'password' ? (
        <Card>
          <Stepper
            label="Length"
            value={pw.length}
            min={MIN_LENGTH}
            max={MAX_LENGTH}
            bigStep={8}
            onChange={(length) => updatePw({ ...pw, length })}
          />
          {CLASS_LABELS.map(([k, label]) => (
            <ToggleRow
              key={k}
              label={label}
              value={pw[k]}
              // Keep at least one character class on.
              disabled={pw[k] && enabledClasses === 1}
              onChange={(v) => updatePw({ ...pw, [k]: v })}
            />
          ))}
          <ToggleRow
            label="Avoid look-alikes (I l 1 O 0)"
            value={pw.avoidAmbiguous}
            onChange={(avoidAmbiguous) => updatePw({ ...pw, avoidAmbiguous })}
          />
        </Card>
      ) : (
        <Card>
          <Stepper
            label="Words"
            value={pp.words}
            min={MIN_WORDS}
            max={MAX_WORDS}
            onChange={(words) => updatePp({ ...pp, words })}
          />
          <Text variant="caption" muted>
            Separator
          </Text>
          <Segmented
            options={SEPARATORS}
            value={pp.separator}
            onChange={(separator) => updatePp({ ...pp, separator })}
          />
          <ToggleRow
            label="Capitalize words"
            value={pp.capitalize}
            onChange={(capitalize) => updatePp({ ...pp, capitalize })}
          />
        </Card>
      )}

      <Text variant="caption" muted>
        Generated on your device with the system&apos;s secure random generator. Nothing is saved or
        sent anywhere.
      </Text>
    </>
  );
}

function ToggleRow({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.toggle}>
      <Text style={styles.toggleLabel}>{label}</Text>
      <Switch value={value} onValueChange={onChange} disabled={disabled} />
    </View>
  );
}

const styles = StyleSheet.create({
  meterRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  meter: { flexDirection: 'row', gap: spacing.xs },
  bar: { flex: 1, height: 6, borderRadius: radius.full },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 40 },
  toggleLabel: { flex: 1 },
});
