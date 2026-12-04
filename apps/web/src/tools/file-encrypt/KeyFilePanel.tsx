import {
  buildKeyFile,
  cipherInfo,
  EncryptError,
  KEY_FILE_EXTENSION,
  KEY_LENGTH,
  MAX_KEY_FILE_BYTES,
  parseKeyFile,
  type CipherId,
} from '@everything/crypto';
import { useRef, useState } from 'react';

import { Icon } from '../../components/Icon';
import { Button, ErrorNote, Note, downloadBlob } from '../../components/ui';
import { randomBytes } from './lib/random';

export type LoadedKey = {
  key: Uint8Array;
  /** File name, for display. */
  label: string;
  alg: CipherId;
  created: string;
  /** Set when the key was generated here (so it can be downloaded again). */
  fileText?: string;
};

type Props = {
  /** Encrypt can make a new key; decrypt can only load one. */
  canGenerate: boolean;
  cipher: CipherId;
  value: LoadedKey | null;
  onChange: (key: LoadedKey | null) => void;
  disabled?: boolean;
};

const NOT_A_KEY = 'This isn’t a key file from this app.';

function saveKeyFile(key: LoadedKey) {
  if (!key.fileText) return;
  downloadBlob(new Blob([key.fileText], { type: 'application/json' }), key.label);
}

export function KeyFilePanel({ canGenerate, cipher, value, onChange, disabled }: Props) {
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const generate = () => {
    setError(null);
    const key = randomBytes(KEY_LENGTH);
    const created = new Date();
    const loaded: LoadedKey = {
      key,
      label: `key-${created.toISOString().slice(0, 10)}${KEY_FILE_EXTENSION}`,
      alg: cipher,
      created: created.toISOString(),
      fileText: buildKeyFile(key, cipher, created),
    };
    onChange(loaded);
    saveKeyFile(loaded);
  };

  const load = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      if (file.size > MAX_KEY_FILE_BYTES) throw new EncryptError(NOT_A_KEY);
      let text: string;
      try {
        text = await file.text();
      } catch {
        throw new EncryptError(NOT_A_KEY);
      }
      onChange({ ...parseKeyFile(text), label: file.name });
    } catch (e) {
      onChange(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {value ? (
        <div className="flex items-center gap-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
          <Icon
            name="key-variant"
            size={22}
            className="shrink-0 text-indigo-600 dark:text-indigo-400"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{value.label}</p>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              256-bit key · made for {cipherInfo(value.alg).label}
              {value.created ? ` · ${value.created.slice(0, 10)}` : ''}
            </p>
          </div>
        </div>
      ) : null}

      {value?.fileText ? (
        <Note icon="download" tone="warning">
          The key file was downloaded. Keep it somewhere safe — you need it to decrypt.{' '}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => saveKeyFile(value)}
          >
            Download it again
          </button>
        </Note>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        {canGenerate ? (
          <Button
            icon="key-plus"
            variant={value ? 'secondary' : 'primary'}
            onClick={generate}
            disabled={disabled}
          >
            Generate new key
          </Button>
        ) : null}
        <Button
          icon="file-key-outline"
          variant="secondary"
          onClick={() => input.current?.click()}
          disabled={disabled}
        >
          {value ? 'Use another key file' : 'Use existing key file'}
        </Button>
        <input
          ref={input}
          type="file"
          className="hidden"
          // No `accept`: phones grey out unknown extensions like .everything-key.
          onChange={(e) => {
            void load(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>

      {error ? <ErrorNote>{error}</ErrorNote> : null}
    </div>
  );
}
