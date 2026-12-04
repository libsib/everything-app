import { useDeferredValue, useState } from 'react';

import { Button, Chips, TextArea } from '../../components/ui';
import { HashPanel, type HashSource } from './HashPanel';
import { PasswordPanel } from './PasswordPanel';
import { CasePanel, CountPanel, TransformPanel } from './TextPanels';

type Mode = 'count' | 'case' | 'encode' | 'hash' | 'password';

const MODES = [
  { value: 'count', label: 'Count', icon: 'counter' },
  { value: 'case', label: 'Case', icon: 'format-letter-case' },
  { value: 'encode', label: 'Encode / tidy', icon: 'code-tags' },
  { value: 'hash', label: 'Hash', icon: 'pound' },
  { value: 'password', label: 'Password', icon: 'form-textbox-password' },
] as const;

export default function TextToolsTool() {
  const [mode, setMode] = useState<Mode>('count');
  const [text, setText] = useState('');
  const [hashSource, setHashSource] = useState<HashSource>('text');
  // Keeps typing smooth on long text: panels re-render after the input does.
  const deferred = useDeferredValue(text);

  const showInput = mode !== 'password' && !(mode === 'hash' && hashSource === 'file');

  return (
    <div className="flex flex-col gap-5">
      <Chips label="Tool" options={MODES} value={mode} onChange={setMode} />

      {showInput ? (
        <div className="flex flex-col gap-2">
          <TextArea
            label="Text"
            value={text}
            onChange={setText}
            placeholder="Type or paste text"
            spellCheck={false}
          />
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon="content-paste"
              onClick={() => {
                navigator.clipboard.readText().then(setText, () => {});
              }}
            >
              Paste
            </Button>
            {text ? (
              <Button variant="ghost" size="sm" icon="close" onClick={() => setText('')}>
                Clear
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {mode === 'count' ? <CountPanel text={deferred} /> : null}
      {mode === 'case' ? <CasePanel text={deferred} /> : null}
      {mode === 'encode' ? <TransformPanel text={deferred} onUse={setText} /> : null}
      {mode === 'hash' ? (
        <HashPanel text={deferred} source={hashSource} onSourceChange={setHashSource} />
      ) : null}
      {mode === 'password' ? <PasswordPanel /> : null}
    </div>
  );
}
