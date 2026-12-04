import { HASH_ALGORITHMS, sameDigest, type HashAlgorithm } from '@everything/calc/text';
import { useEffect, useRef, useState } from 'react';

import {
  Button,
  ErrorNote,
  FileDrop,
  formatBytes,
  ProgressBar,
  Segmented,
  TextInput,
} from '../../components/ui';
import { JobCancelledError, runWorkerJob } from '../../lib/workerJob';
import { hashText, type HashFileJob } from './lib/hash';
import { ResultBox } from './ResultBox';

export type HashSource = 'text' | 'file';

const SOURCES = [
  { value: 'text', label: 'Text' },
  { value: 'file', label: 'File' },
] as const;

const ALGOS = HASH_ALGORITHMS.map((a) => ({ value: a, label: a }));

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'text-tools-hash' });

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** A text digest tagged with its input, so a stale one is never shown. */
type TextDigest = { key: string; hex: string } | { key: string; error: string };

type FileStatus =
  | { state: 'idle' }
  | { state: 'running'; progress: number }
  | { state: 'done'; hex: string; algorithm: HashAlgorithm; name: string }
  | { state: 'error'; message: string };

type Props = {
  text: string;
  source: HashSource;
  onSourceChange: (source: HashSource) => void;
};

export function HashPanel({ text, source, onSourceChange }: Props) {
  const [algo, setAlgo] = useState<HashAlgorithm>('SHA-256');
  const [textDigest, setTextDigest] = useState<TextDigest | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileStatus, setFileStatus] = useState<FileStatus>({ state: 'idle' });
  const [expected, setExpected] = useState('');
  const job = useRef<AbortController | null>(null);

  useEffect(() => () => job.current?.abort(), []);

  const textKey = `${algo}:${text}`;
  useEffect(() => {
    if (source !== 'text') return;
    let live = true;
    hashText(text, algo).then(
      (hex) => live && setTextDigest({ key: textKey, hex }),
      (e) => live && setTextDigest({ key: textKey, error: messageOf(e) }),
    );
    return () => {
      live = false;
    };
  }, [source, text, algo, textKey]);

  const hashFile = (target: File | null, algorithm: HashAlgorithm) => {
    job.current?.abort();
    job.current = null;
    if (!target) {
      setFileStatus({ state: 'idle' });
      return;
    }
    const controller = new AbortController();
    job.current = controller;
    setFileStatus({ state: 'running', progress: 0 });
    runWorkerJob<HashFileJob, string, number>(
      createWorker,
      { file: target, algorithm },
      {
        signal: controller.signal,
        onProgress: (progress) => setFileStatus({ state: 'running', progress }),
      },
    ).then(
      (hex) => {
        if (job.current === controller) {
          setFileStatus({ state: 'done', hex, algorithm, name: target.name });
        }
      },
      (e) => {
        if (e instanceof JobCancelledError || job.current !== controller) return;
        setFileStatus({ state: 'error', message: messageOf(e) });
      },
    );
  };

  const changeAlgo = (next: HashAlgorithm) => {
    setAlgo(next);
    if (source === 'file') hashFile(file, next);
  };

  const chooseFile = (files: File[]) => {
    const next = files[0] ?? null;
    setFile(next);
    hashFile(next, algo);
  };

  const changeSource = (next: HashSource) => {
    onSourceChange(next);
    const stale = fileStatus.state !== 'done' || fileStatus.algorithm !== algo;
    if (next === 'file' && file && stale && fileStatus.state !== 'running') hashFile(file, algo);
  };

  const cancel = () => {
    job.current?.abort();
    job.current = null;
    setFileStatus({ state: 'idle' });
  };

  const currentText = source === 'text' && textDigest?.key === textKey ? textDigest : null;
  const hex =
    source === 'text'
      ? currentText && 'hex' in currentText
        ? currentText.hex
        : ''
      : fileStatus.state === 'done' && fileStatus.algorithm === algo
        ? fileStatus.hex
        : '';
  const busy = fileStatus.state === 'running';
  const matches = expected.trim() && hex ? sameDigest(hex, expected) : null;

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
        <Segmented
          label="Hash"
          options={SOURCES}
          value={source}
          onChange={changeSource}
          disabled={busy}
        />
        <Segmented label="Algorithm" options={ALGOS} value={algo} onChange={changeAlgo} />
      </div>

      {source === 'file' ? (
        <FileDrop
          files={file ? [file] : []}
          onChange={chooseFile}
          disabled={busy}
          label="Drop a file to get its checksum"
          hint="any file type, any size"
        />
      ) : null}

      {source === 'file' && fileStatus.state === 'running' ? (
        <div className="flex flex-col gap-2" aria-live="polite">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm">
              Hashing {file ? formatBytes(file.size) : ''}… {Math.round(fileStatus.progress * 100)}%
            </p>
            <Button variant="secondary" size="sm" icon="close" onClick={cancel}>
              Cancel
            </Button>
          </div>
          <ProgressBar value={fileStatus.progress} label="Hashing" />
        </div>
      ) : null}

      {source === 'file' && fileStatus.state === 'error' ? (
        <ErrorNote>{fileStatus.message}</ErrorNote>
      ) : null}
      {currentText && 'error' in currentText ? <ErrorNote>{currentText.error}</ErrorNote> : null}

      {hex ? (
        <>
          <ResultBox title={algo} value={hex} mono />
          <TextInput
            label="Compare with an expected hash"
            value={expected}
            onChange={setExpected}
            placeholder="Paste the checksum to check"
            autoComplete="off"
            spellCheck={false}
            className="font-mono text-sm"
            error={matches === false ? '✗ Mismatch: the hashes differ' : undefined}
          />
          {matches ? (
            <p className="font-semibold text-emerald-600 dark:text-emerald-400" role="status">
              ✓ Match
            </p>
          ) : null}
        </>
      ) : source === 'text' && !currentText ? (
        <p className="text-center text-zinc-500 dark:text-zinc-400">Calculating…</p>
      ) : null}
    </>
  );
}
