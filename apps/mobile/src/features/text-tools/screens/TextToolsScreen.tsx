import { Stack } from 'expo-router';
import { useDeferredValue, useState } from 'react';

import { Screen, type IconName } from '@/core/ui';

import { CasePanel } from '../components/CasePanel';
import { Chips } from '../components/Chips';
import { CountPanel } from '../components/CountPanel';
import { HashPanel, type HashSource } from '../components/HashPanel';
import { InputBox } from '../components/InputBox';
import { PasswordPanel } from '../components/PasswordPanel';
import { TransformPanel } from '../components/TransformPanel';
import { manifest } from '../manifest';

type Mode = 'count' | 'case' | 'encode' | 'hash' | 'password';

const MODES = [
  { value: 'count', label: 'Count', icon: 'counter' },
  { value: 'case', label: 'Case', icon: 'format-letter-case' },
  { value: 'encode', label: 'Encode / tidy', icon: 'code-tags' },
  { value: 'hash', label: 'Hash', icon: 'pound' },
  { value: 'password', label: 'Password', icon: 'form-textbox-password' },
] as const satisfies readonly { value: Mode; label: string; icon: IconName }[];

export function TextToolsScreen() {
  const [mode, setMode] = useState<Mode>('count');
  const [text, setText] = useState('');
  const [hashSource, setHashSource] = useState<HashSource>('text');
  // Keeps typing smooth on long text: panels re-render after the input does.
  const deferred = useDeferredValue(text);

  const showInput = mode !== 'password' && !(mode === 'hash' && hashSource === 'file');

  return (
    <Screen>
      <Stack.Screen options={{ title: manifest.title }} />

      <Chips options={MODES} value={mode} onChange={setMode} />

      {showInput ? <InputBox value={text} onChange={setText} /> : null}

      {mode === 'count' ? <CountPanel text={deferred} /> : null}
      {mode === 'case' ? <CasePanel text={deferred} /> : null}
      {mode === 'encode' ? <TransformPanel text={deferred} onUse={setText} /> : null}
      {mode === 'hash' ? (
        <HashPanel text={deferred} source={hashSource} onSourceChange={setHashSource} />
      ) : null}
      {mode === 'password' ? <PasswordPanel /> : null}
    </Screen>
  );
}
