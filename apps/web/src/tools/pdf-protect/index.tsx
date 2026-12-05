import type { PdfLockState } from '@everything/pdf';
import { useState } from 'react';

import { JobProgress, LargePdfNote, PdfResult } from '../../components/pdf';
import {
  Button,
  Card,
  ErrorNote,
  FileDrop,
  Note,
  PasswordInput,
  Segmented,
} from '../../components/ui';
import type { PdfProgress } from '../../lib/pdf';
import { useWorkerJob } from '../../lib/useWorkerJob';
import type { ProtectJob, ProtectResult } from './lib/jobs';

type Mode = 'lock' | 'unlock';

const MODES = [
  { value: 'lock', label: 'Lock', hint: 'Add password' },
  { value: 'unlock', label: 'Unlock', hint: 'Remove password' },
] as const;

const STATE_LABEL: Record<PdfLockState, string> = {
  none: 'Not protected',
  restricted: 'Restricted (opens without a password, but printing or copying may be blocked)',
  password: 'Password-protected',
};

const createWorker = () =>
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'pdf-protect' });

export default function PdfProtectTool() {
  const [file, setFile] = useState<File | null>(null);
  const [chosenMode, setChosenMode] = useState<Mode | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const inspect = useWorkerJob<ProtectJob, ProtectResult, PdfProgress>(createWorker);
  const job = useWorkerJob<ProtectJob, ProtectResult, PdfProgress>(createWorker);
  const { status, busy } = job;

  const lockState =
    inspect.status.state === 'done' && inspect.status.result.kind === 'lock-state'
      ? inspect.status.result.state
      : null;
  // Pick the sensible mode for the file unless the user switched.
  const mode: Mode = chosenMode ?? (lockState && lockState !== 'none' ? 'unlock' : 'lock');

  const choose = (files: File[]) => {
    const next = files[0] ?? null;
    setFile(next);
    setChosenMode(null);
    setPassword('');
    setConfirm('');
    job.cancel();
    if (next) void inspect.run({ kind: 'inspect', file: next });
    else inspect.cancel();
  };

  const changeMode = (next: Mode) => {
    setChosenMode(next);
    setPassword('');
    setConfirm('');
    job.reset();
  };

  const edit = (setter: (v: string) => void) => (v: string) => {
    setter(v);
    job.reset();
  };

  const mismatch = mode === 'lock' && confirm.length > 0 && confirm !== password;
  const lockBlocked = mode === 'lock' && lockState === 'password';
  const unlockNotNeeded = mode === 'unlock' && lockState === 'none';
  const needsPassword = mode === 'lock' || lockState === 'password';
  const canRun =
    Boolean(file && lockState) &&
    !busy &&
    !lockBlocked &&
    !unlockNotNeeded &&
    (mode === 'lock'
      ? password.length > 0 && confirm === password
      : !needsPassword || password.length > 0);

  const run = () => {
    if (!file || !canRun) return;
    const input = { file, name: file.name };
    void job.run(
      mode === 'lock'
        ? { kind: 'lock', input, newPassword: password }
        : { kind: 'unlock', input: needsPassword ? { ...input, password } : input },
    );
  };

  const result = status.state === 'done' && status.result.kind === 'files' ? status.result : null;

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        Add a password to a PDF, or remove one you know. Encryption (AES-256) runs in your browser.
      </p>
      <FileDrop
        files={file ? [file] : []}
        onChange={choose}
        accept=".pdf,application/pdf"
        disabled={busy}
        label="Drop a PDF to lock or unlock"
        hint="PDF"
        describe={() => (lockState ? STATE_LABEL[lockState] : inspect.busy ? 'Checking…' : 'PDF')}
      />
      {file ? <LargePdfNote bytes={file.size} /> : null}
      {inspect.status.state === 'error' ? <ErrorNote>{inspect.status.message}</ErrorNote> : null}

      {file && lockState ? (
        <>
          <Segmented
            label="Mode"
            options={MODES}
            value={mode}
            onChange={changeMode}
            disabled={busy}
          />

          {lockBlocked ? (
            <Note>This PDF already has a password. Unlock it first, then lock it again.</Note>
          ) : unlockNotNeeded ? (
            <Note>This PDF has no password to remove.</Note>
          ) : (
            <form
              className="flex flex-col gap-5"
              onSubmit={(e) => {
                e.preventDefault();
                run();
              }}
            >
              <Card>
                {needsPassword ? (
                  <>
                    <PasswordInput
                      label={mode === 'lock' ? 'New password' : 'Current password'}
                      value={password}
                      onChange={edit(setPassword)}
                      disabled={busy}
                    />
                    {mode === 'lock' ? (
                      <PasswordInput
                        label="Repeat password"
                        value={confirm}
                        onChange={edit(setConfirm)}
                        disabled={busy}
                        error={mismatch ? 'Passwords don’t match.' : undefined}
                      />
                    ) : null}
                    {mode === 'lock' ? (
                      <p className="text-sm text-zinc-500 dark:text-zinc-400">
                        There’s no way to recover a forgotten password. Keep it somewhere safe.
                      </p>
                    ) : null}
                  </>
                ) : (
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    No password needed. The restrictions will be removed.
                  </p>
                )}
              </Card>

              {busy ? (
                <JobProgress
                  label={mode === 'lock' ? 'Locking…' : 'Unlocking…'}
                  value={null}
                  onCancel={job.cancel}
                />
              ) : (
                <Button
                  type="submit"
                  block
                  icon={mode === 'lock' ? 'lock-outline' : 'lock-open-variant-outline'}
                  disabled={!canRun}
                >
                  {mode === 'lock' ? 'Lock PDF' : 'Remove password'}
                </Button>
              )}
            </form>
          )}
        </>
      ) : null}

      {result ? (
        <PdfResult title={mode === 'lock' ? 'PDF locked' : 'Password removed'} result={result} />
      ) : null}
      {status.state === 'error' ? <ErrorNote>{status.message}</ErrorNote> : null}
    </div>
  );
}
