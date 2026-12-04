import {
  cipherInfo,
  DEFAULT_CIPHER,
  passwordStrength,
  peekArmored,
  type CipherId,
  type Header,
  type KeySource,
  type Secret,
} from '@everything/crypto';
import { useEffect, useMemo, useRef, useState } from 'react';

import { Icon } from '../../components/Icon';
import {
  Button,
  Card,
  CopyButton,
  downloadBlob,
  ErrorNote,
  FileDrop,
  formatBytes,
  Note,
  PasswordInput,
  ProgressBar,
  Segmented,
  TextArea,
} from '../../components/ui';
import { JobCancelledError, runWorkerJob } from '../../lib/workerJob';
import { KeyFilePanel, type LoadedKey } from './KeyFilePanel';
import type { EncryptJob, EncryptJobResult } from './lib/jobs';
import { blobSource, peekSource, type Peek, type StreamProgress } from './lib/stream';

type Mode = 'encrypt' | 'decrypt';
type Input = 'file' | 'text';

type Status =
  | { state: 'idle' }
  | { state: 'running'; progress: StreamProgress | null }
  | { state: 'done'; result: EncryptJobResult }
  | { state: 'error'; message: string };

const MODES = [
  { value: 'encrypt', label: 'Encrypt' },
  { value: 'decrypt', label: 'Decrypt' },
] as const;

const INPUTS = [
  { value: 'file', label: 'File' },
  { value: 'text', label: 'Text' },
] as const;

const SOURCES = [
  { value: 'password', label: 'Password' },
  { value: 'keyfile', label: 'Key file' },
] as const;

const CIPHER_OPTIONS = [
  { value: 'aes-256-gcm', label: 'AES-GCM', hint: 'Standard' },
  { value: 'chacha20-poly1305', label: 'ChaCha20', hint: 'Fast' },
  { value: 'xchacha20-poly1305', label: 'XChaCha20', hint: 'Long nonce' },
] as const;

const SOURCE_LABEL: Record<KeySource, string> = { password: 'password', keyfile: 'key file' };

/** Above this, warn that the output is built in browser memory before the download. */
const BIG_FILE = 1024 ** 3;

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'file-encrypt' });

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function FileEncryptTool() {
  const [mode, setMode] = useState<Mode>('encrypt');
  const [input, setInput] = useState<Input>('file');
  const [file, setFile] = useState<File | null>(null);
  const [peek, setPeek] = useState<{ file: File; result: Peek } | null>(null);
  const [cipher, setCipher] = useState<CipherId>(DEFAULT_CIPHER);
  const [source, setSource] = useState<KeySource>('password');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [key, setKey] = useState<LoadedKey | null>(null);
  const [text, setText] = useState('');
  const [status, setStatus] = useState<Status>({ state: 'idle' });
  const job = useRef<AbortController | null>(null);

  // Stop a running job if the user leaves the page.
  useEffect(() => () => job.current?.abort(), []);

  // Look at the chosen file: if it's one of ours, switch to Decrypt.
  useEffect(() => {
    if (!file) return;
    let active = true;
    peekSource(blobSource(file)).then(
      (result) => {
        if (!active) return;
        setPeek({ file, result });
        setMode(result.kind === 'plain' ? 'encrypt' : 'decrypt');
      },
      (e) => {
        if (active) setPeek({ file, result: { kind: 'broken', message: messageOf(e) } });
      },
    );
    return () => {
      active = false;
    };
  }, [file]);

  const busy = status.state === 'running';
  const filePeek = file && peek?.file === file ? peek.result : null;

  const textPeek = useMemo(() => {
    if (mode !== 'decrypt' || input !== 'text' || !text.trim()) return null;
    try {
      return { header: peekArmored(text).header, error: null };
    } catch (e) {
      return { header: null, error: messageOf(e) };
    }
  }, [mode, input, text]);

  /** Header of what is being decrypted, once known. */
  const decryptHeader: Header | null =
    mode !== 'decrypt'
      ? null
      : input === 'file'
        ? filePeek?.kind === 'encrypted'
          ? filePeek.parsed.header
          : null
        : (textPeek?.header ?? null);

  const activeSource: KeySource | null =
    mode === 'encrypt' ? source : (decryptHeader?.keySource ?? null);

  const secret: Secret | null =
    activeSource === 'password' && password
      ? { kind: 'password', password }
      : activeSource === 'keyfile' && key
        ? { kind: 'keyfile', key: key.key }
        : null;

  const mismatch =
    mode === 'encrypt' && activeSource === 'password' && confirm.length > 0 && confirm !== password;
  const strength = passwordStrength(password);

  const haveInput = input === 'file' ? Boolean(file && filePeek) : text.length > 0;
  const canRun =
    !busy &&
    haveInput &&
    secret !== null &&
    (mode === 'encrypt'
      ? activeSource !== 'password' || confirm === password
      : decryptHeader !== null);

  /** Any edit makes an old result stale. */
  const clearResult = () => {
    if (status.state === 'done' || status.state === 'error') setStatus({ state: 'idle' });
  };
  const edit = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    clearResult();
  };

  const changeMode = (next: Mode) => {
    setMode(next);
    setPassword('');
    setConfirm('');
    if (input === 'text') setText('');
    setStatus({ state: 'idle' });
  };

  const changeInput = (next: Input) => {
    setInput(next);
    setStatus({ state: 'idle' });
  };

  const chooseFiles = (files: File[]) => {
    setPeek(null);
    setFile(files[0] ?? null);
    setStatus({ state: 'idle' });
  };

  const buildJob = (s: Secret): EncryptJob | null => {
    if (input === 'text') {
      return mode === 'encrypt'
        ? { kind: 'encrypt-text', text, cipher, secret: s }
        : { kind: 'decrypt-text', text, secret: s };
    }
    if (!file) return null;
    return mode === 'encrypt'
      ? { kind: 'encrypt-file', file, name: file.name, cipher, secret: s }
      : { kind: 'decrypt-file', file, secret: s };
  };

  const run = () => {
    if (!canRun || !secret) return;
    const request = buildJob(secret);
    if (!request) return;
    const controller = new AbortController();
    job.current = controller;
    setStatus({ state: 'running', progress: null });
    runWorkerJob<EncryptJob, EncryptJobResult, StreamProgress>(createWorker, request, {
      signal: controller.signal,
      onProgress: (progress) => setStatus({ state: 'running', progress }),
    }).then(
      (result) => {
        if (job.current === controller) setStatus({ state: 'done', result });
      },
      (e) => {
        if (e instanceof JobCancelledError || job.current !== controller) return;
        setStatus({ state: 'error', message: messageOf(e) });
      },
    );
  };

  const cancel = () => {
    job.current?.abort();
    job.current = null;
    setStatus({ state: 'idle' });
  };

  const verb = mode === 'encrypt' ? 'Encrypting' : 'Decrypting';
  const progress = status.state === 'running' ? status.progress : null;
  const progressLabel =
    !progress || progress.phase === 'kdf'
      ? activeSource === 'password'
        ? 'Deriving the key from the password… (slow on purpose, to resist guessing)'
        : 'Preparing…'
      : `${verb}… ${Math.round(progress.fraction * 100)}%`;

  const runLabel = `${mode === 'encrypt' ? 'Encrypt' : 'Decrypt'} ${input === 'file' ? 'file' : 'text'}`;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <Segmented
          label="Mode"
          options={MODES}
          value={mode}
          onChange={changeMode}
          disabled={busy}
        />
        <Segmented
          label="Input"
          options={INPUTS}
          value={input}
          onChange={changeInput}
          disabled={busy}
        />
      </div>

      {input === 'file' ? (
        <div className="flex flex-col gap-3">
          <FileDrop
            files={file ? [file] : []}
            onChange={chooseFiles}
            disabled={busy}
            label={mode === 'encrypt' ? 'Drop a file to encrypt' : 'Drop an encrypted file (.enc)'}
            hint="any file type"
            describe={() =>
              !filePeek
                ? 'Checking…'
                : filePeek.kind === 'encrypted'
                  ? 'Encrypted by Everything'
                  : filePeek.kind === 'plain'
                    ? 'Not encrypted'
                    : 'Damaged'
            }
          />
          {filePeek?.kind === 'broken' ? <ErrorNote>{filePeek.message}</ErrorNote> : null}
          {mode === 'decrypt' && filePeek?.kind === 'plain' ? (
            <Note>
              This file isn’t encrypted by this app, so there’s nothing to decrypt. Switch to
              Encrypt to lock it.
            </Note>
          ) : null}
          {file && file.size > BIG_FILE ? (
            <Note tone="warning" icon="memory">
              This is a big file ({formatBytes(file.size)}). It is read in 1 MB chunks, but the
              result is kept by your browser until you download it, so several GB may fail on
              devices with little memory or disk space. The Android app writes straight to disk.
            </Note>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <TextArea
            label={mode === 'encrypt' ? 'Text to encrypt' : 'Encrypted text'}
            value={text}
            onChange={edit(setText)}
            disabled={busy}
            placeholder={
              mode === 'encrypt' ? 'Type or paste text' : 'Paste text starting with EVRYENC1:'
            }
            spellCheck={mode === 'encrypt'}
            className={mode === 'decrypt' ? 'font-mono text-sm' : ''}
            error={textPeek?.error}
          />
          {mode === 'decrypt' ? (
            <div>
              <Button
                variant="secondary"
                size="sm"
                icon="content-paste"
                disabled={busy}
                onClick={() => {
                  navigator.clipboard.readText().then(
                    (s) => {
                      setText(s);
                      setStatus({ state: 'idle' });
                    },
                    () => {},
                  );
                }}
              >
                Paste
              </Button>
            </div>
          ) : null}
        </div>
      )}

      {mode === 'encrypt' ? (
        <Card>
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-zinc-500 uppercase dark:text-zinc-400">
              Algorithm
            </h3>
            <Segmented
              label="Algorithm"
              options={CIPHER_OPTIONS}
              value={cipher}
              onChange={(c) => {
                setCipher(c);
                clearResult();
              }}
              disabled={busy}
            />
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {cipherInfo(cipher).label}: {cipherInfo(cipher).hint}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-zinc-500 uppercase dark:text-zinc-400">
              Lock with
            </h3>
            <Segmented
              label="Lock with"
              options={SOURCES}
              value={source}
              onChange={(s) => {
                setSource(s);
                clearResult();
              }}
              disabled={busy}
            />
          </div>
        </Card>
      ) : decryptHeader ? (
        <Note icon="shield-lock-outline">
          Encrypted with {cipherInfo(decryptHeader.cipher).label} and a{' '}
          {SOURCE_LABEL[decryptHeader.keySource]}.
          {input === 'file' && decryptHeader.name ? ` Restores “${decryptHeader.name}”.` : ''}
        </Note>
      ) : null}

      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
      >
        {activeSource === 'password' ? (
          <Card>
            <PasswordInput
              label="Password"
              value={password}
              onChange={edit(setPassword)}
              disabled={busy}
              hint={
                mode === 'encrypt' && strength.label ? (
                  <span
                    className={
                      strength.level >= 3
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : strength.level >= 2
                          ? ''
                          : 'text-red-600 dark:text-red-400'
                    }
                  >
                    Strength: {strength.label}
                  </span>
                ) : undefined
              }
            />
            {mode === 'encrypt' ? (
              <PasswordInput
                label="Repeat password"
                value={confirm}
                onChange={edit(setConfirm)}
                disabled={busy}
                error={mismatch ? 'Passwords don’t match.' : undefined}
              />
            ) : null}
          </Card>
        ) : null}

        {activeSource === 'keyfile' ? (
          <Card>
            <KeyFilePanel
              canGenerate={mode === 'encrypt'}
              cipher={cipher}
              value={key}
              onChange={(k) => {
                setKey(k);
                clearResult();
              }}
              disabled={busy}
            />
          </Card>
        ) : null}

        {mode === 'encrypt' ? (
          <Note tone="warning" icon="alert-outline">
            If you lose the {activeSource === 'keyfile' ? 'key file' : 'password'}, the data is gone
            for good. Nobody can recover it — not us, not anyone.
          </Note>
        ) : null}

        {busy ? (
          <Card aria-live="polite">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{progressLabel}</p>
            <ProgressBar
              label={verb}
              value={progress?.fraction ?? (activeSource === 'password' ? 0 : null)}
            />
            <Button variant="danger" icon="close" onClick={cancel}>
              Cancel
            </Button>
          </Card>
        ) : (
          <Button
            type="submit"
            block
            icon={mode === 'encrypt' ? 'lock-outline' : 'lock-open-variant-outline'}
            disabled={!canRun}
          >
            {runLabel}
          </Button>
        )}
      </form>

      {status.state === 'done' ? <ResultView result={status.result} mode={mode} /> : null}
      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}
    </div>
  );
}

function ResultView({ result, mode }: { result: EncryptJobResult; mode: Mode }) {
  if (result.kind === 'text') {
    const title = mode === 'encrypt' ? 'Encrypted text' : 'Decrypted text';
    return (
      <Card aria-live="polite">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold">{title}</h3>
          <CopyButton text={result.text} />
        </div>
        <pre
          className={`max-h-80 overflow-auto rounded-xl bg-zinc-50 p-3 text-sm break-all whitespace-pre-wrap dark:bg-zinc-950 ${mode === 'encrypt' ? 'font-mono' : 'font-sans'}`}
        >
          {result.text}
        </pre>
      </Card>
    );
  }
  return (
    <Card aria-live="polite">
      <div className="flex items-center gap-3">
        <Icon
          name="check-circle-outline"
          size={28}
          className="shrink-0 text-emerald-600 dark:text-emerald-400"
        />
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">
            {mode === 'encrypt' ? 'File encrypted' : 'File decrypted'}
          </h3>
          <p className="truncate text-sm text-zinc-500 dark:text-zinc-400" title={result.name}>
            {result.name} · {formatBytes(result.blob.size)}
          </p>
        </div>
      </div>
      <Button icon="download" onClick={() => downloadBlob(result.blob, result.name)}>
        Download {result.name}
      </Button>
    </Card>
  );
}
